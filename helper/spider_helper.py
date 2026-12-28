#!/usr/bin/env python3
"""Spider helper -- the part of Spider that runs on your PC.

Edge (or Chrome) starts this program when the Spider panel needs it, through
the browser's own channel for extensions ("native messaging"). It gives Spider:

  * a Python workbench: save a script, run it, capture its output and errors,
    keep the versions that work. (Every run asks you first, in Spider.)
  * a requirements check for tools: is this module / this program installed?
  * an independent check of Spider's silk ledger (Python re-checks every code
    the extension wrote)
  * Windows desktop basics: list windows, bring one to the front, open a
    program, cursor, mouse, keyboard. (Each one asks you first, in Spider.)
  * the test pages for "Prove it on this PC" (127.0.0.1 only, only while a
    self-test runs)
  * the link to Spider Desktop (spider_desktop.py), the note on your screen
    that you and Spider write to each other: a local pipe only your account
    can open, after both sides prove they know a secret key

Standard library only. Small, and it only runs while the Spider panel is open.

  python spider_helper.py install      set it up for Edge and Chrome (once)
  python spider_helper.py status       is it set up?
  python spider_helper.py test         quick check without the browser
  python spider_helper.py uninstall    remove the set-up
"""

import argparse
import base64
import datetime
import hashlib
import importlib.util
import json
import os
import platform
import re
import shutil
import tempfile
import signal
import struct
import subprocess
import sys
import threading
import time
import traceback
import uuid
import zipfile
from pathlib import Path

VERSION = "3.4.0"
HOST = "com.cavemanfocus.spider"
HERE = Path(__file__).resolve().parent
WIN = os.name == "nt"
MAX_MSG = 900 * 1024            # the browser takes at most 1 MB per message


def now():
    return datetime.datetime.now().astimezone().isoformat(timespec="seconds")


def workspace():
    ws = Path(os.environ.get("SPIDER_WORKSPACE") or (Path.home() / "SpiderWorkspace"))
    for sub in ("scripts", "runs", "files", "evidence", "skills", "shots", "reports", "tmp"):
        (ws / sub).mkdir(parents=True, exist_ok=True)
    return ws


def clean_name(s, n=60):
    s = re.sub(r"[^A-Za-z0-9_-]+", "_", str(s or "").strip()).strip("_")
    return (s or "script")[:n]


def tail(s, n):
    return s if len(s) <= n else "...(earlier output cut)...\n" + s[-n:]


def read_json(path, default):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except Exception:
        return default


def write_json(path, data):
    path = Path(path)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, path)


# ---------------------------------------------------------------------- silk
GENESIS = "0" * 64
KINDS = ("INTENT", "RESULT", "DECISION", "NOTE", "SYSTEM")


def verify_silk(text):
    """Check a silk_ledger.txt the way the Python O.S.S. silk does, byte for byte:
    SILK|seq|timestamp|actor|kind|summary|prev|hash, hash = sha256(seq|..|prev)."""
    prev, n = GENESIS, 0
    for i, line in enumerate(str(text or "").splitlines(), 1):
        if not line.strip():
            continue
        parts = line.split("|")
        if len(parts) != 8 or parts[0] != "SILK":
            return {"ok": False, "at": i, "msg": "line %d is not a silk line" % i}
        _, seq, ts, actor, kind, summary, prv, h = parts
        if not seq.isdigit() or int(seq) != n + 1:
            return {"ok": False, "at": n + 1, "msg": "entry %d is missing (found %s)" % (n + 1, seq)}
        if kind not in KINDS:
            return {"ok": False, "at": n + 1, "msg": "entry %s has an unknown kind %s" % (seq, kind)}
        if prv != prev:
            return {"ok": False, "at": n + 1, "msg": "entry %s points at a code that is not the previous entry's code" % seq}
        calc = hashlib.sha256("|".join([seq, ts, actor, kind, summary, prv]).encode("utf-8")).hexdigest()
        if calc != h:
            return {"ok": False, "at": n + 1, "msg": "entry %s was edited (its code does not match its contents)" % seq}
        prev, n = h, n + 1
    return {"ok": True, "count": n, "last": prev, "msg": "OK: %d entries, chain intact" % n}


# ---------------------------------------------------------------------- requirements
PIP_TO_IMPORT = {"beautifulsoup4": "bs4", "pillow": "PIL", "pyyaml": "yaml", "opencv-python": "cv2",
                 "scikit-learn": "sklearn", "python-docx": "docx", "pywin32": "win32api", "python-pptx": "pptx",
                 "pymupdf": "fitz", "python-dateutil": "dateutil", "attrs": "attr", "pyserial": "serial"}


def check_requirements(mods, cmds):
    out_m = {}
    for m in mods or []:
        m = str(m).strip()
        if not m:
            continue
        name = PIP_TO_IMPORT.get(m.lower(), m).replace("-", "_").split(".")[0]
        found, ver = False, ""
        try:
            found = importlib.util.find_spec(name) is not None
        except Exception:
            found = False
        if found:
            try:
                import importlib.metadata as md
                ver = md.version(m)
            except Exception:
                ver = ""
        out_m[m] = {"found": found, "import": name, "version": ver}
    out_c = {}
    for c in cmds or []:
        c = str(c).strip()
        if c:
            out_c[c] = shutil.which(c)
    return {"python_modules": out_m, "commands": out_c, "python": sys.version.split()[0],
            "all_found": all(v["found"] for v in out_m.values()) and all(out_c.values())}


# ---------------------------------------------------------------------- the Python workbench
class Workbench:
    OWN = {"script.py", "stdout.txt", "stderr.txt", "run.json"}

    def __init__(self, ws):
        self.ws = ws
        self.lock = threading.Lock()
        self.procs = {}
        self.tokens = {}           # Spider's own name for a run that is going on -> run id
        self.stopped = set()

    @property
    def registry_path(self):
        return self.ws / "scripts" / "registry.json"

    def registry(self):
        return read_json(self.registry_path, {})

    def next_run_id(self):
        n = 0
        for d in (self.ws / "runs").iterdir():
            m = re.match(r"R-(\d+)$", d.name)
            if m:
                n = max(n, int(m.group(1)))
        rid = "R-%04d" % (n + 1)
        (self.ws / "runs" / rid).mkdir()
        return rid

    def script_code(self, name, version=None):
        reg = self.registry()
        rec = reg.get(name)
        if not rec:
            raise ValueError('there is no saved script called "%s"' % name)
        vs = rec["versions"]
        v = next((x for x in vs if x["v"] == int(version)), None) if version else vs[-1]
        if not v:
            raise ValueError("script %s has no version %s" % (name, version))
        return (self.ws / "scripts" / v["file"]).read_text(encoding="utf-8"), v["v"]

    def save(self, name, code, purpose, run, verified, tool):
        with self.lock:
            reg = self.registry()
            rec = reg.get(name) or {"name": name, "purpose": purpose, "created": now(), "versions": [],
                                    "runs": 0, "passes": 0, "fails": 0, "tool": tool or ""}
            sha = hashlib.sha256(code.encode("utf-8")).hexdigest()
            if rec["versions"] and rec["versions"][-1]["sha"] == sha:
                v = rec["versions"][-1]
                v["verified"] = v.get("verified") or verified
            else:
                v = {"v": len(rec["versions"]) + 1, "sha": sha, "at": now(), "run": run, "verified": verified}
                v["file"] = "%s_v%d.py" % (name, v["v"])
                (self.ws / "scripts" / v["file"]).write_text(code, encoding="utf-8")
                rec["versions"].append(v)
            rec["purpose"] = purpose or rec.get("purpose", "")
            if tool:
                rec["tool"] = tool
            rec["updated"] = now()
            reg[name] = rec
            write_json(self.registry_path, reg)
            return {"name": name, "version": v["v"], "verified": v["verified"]}

    def count_run(self, name, passed, exit_code, rid):
        with self.lock:
            reg = self.registry()
            rec = reg.get(name)
            if not rec:
                return
            rec["runs"] = rec.get("runs", 0) + 1
            ok = passed is True or (passed is None and exit_code == 0)
            rec["passes" if ok else "fails"] = rec.get("passes" if ok else "fails", 0) + 1
            rec["last_run"], rec["last_status"] = rid, ("passed" if passed else ("ran" if ok else "failed"))
            rec["updated"] = now()
            write_json(self.registry_path, reg)

    def kill(self, p):
        try:
            if WIN:
                subprocess.run(["taskkill", "/F", "/T", "/PID", str(p.pid)], capture_output=True,
                               creationflags=0x08000000)
            else:
                os.killpg(p.pid, signal.SIGKILL)
        except Exception:
            pass
        try:
            p.kill()
        except Exception:
            pass

    def run(self, a):
        code, name, from_script, version = a.get("code"), a.get("name"), None, None
        if a.get("script") and not code:
            name = clean_name(a["script"])
            code, version = self.script_code(name, a.get("version"))
            from_script = name
        if not code or not str(code).strip():
            raise ValueError("there is no code to run")
        if a.get("sha") and hashlib.sha256(code.encode("utf-8")).hexdigest()[:16] != a["sha"]:
            raise ValueError("the saved script changed after you approved it, so nothing was run")
        name = clean_name(name or "script")
        purpose = str(a.get("purpose") or "")[:300]
        timeout = max(1, min(604800, int(a.get("timeout") or 120)))     # Spider's Settings: Python, longest run (up to a week)
        out_chars = max(500, min(500000, int(a.get("out_chars") or 8000)))
        most = a.get("max_args")                                         # Spider's Settings: Sizes and amounts
        args = [str(x) for x in (a.get("args") or [])][:20 if most is None else max(0, int(most))]
        max_files = max(1, int(a.get("max_files") or 50))
        expect = str(a.get("expect") or "")
        with self.lock:
            rid = self.next_run_id()
        rdir = self.ws / "runs" / rid
        (rdir / "script.py").write_text(code, encoding="utf-8")
        env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUTF8="1", SPIDER_RUN_DIR=str(rdir),
                   SPIDER_WORKSPACE=str(self.ws), SPIDER_FILES=str(self.ws / "files"))
        kw = {"creationflags": 0x08000000} if WIN else {"start_new_session": True}
        t0 = time.time()
        p = subprocess.Popen([sys.executable, "-B", str(rdir / "script.py")] + args, cwd=str(rdir),
                             stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env, **kw)
        tok = str(a["token"]) if a.get("token") else None
        with self.lock:
            self.procs[rid] = p
            if tok:
                self.tokens[tok] = rid
        timed_out = False
        try:
            out, err = p.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
            self.kill(p)
            out, err = p.communicate()
        finally:
            with self.lock:
                self.procs.pop(rid, None)
                if tok and self.tokens.get(tok) == rid:
                    self.tokens.pop(tok, None)
        with self.lock:
            stopped = rid in self.stopped
            self.stopped.discard(rid)
        secs = round(time.time() - t0, 2)
        out_s, err_s = out.decode("utf-8", "replace"), err.decode("utf-8", "replace")
        (rdir / "stdout.txt").write_text(out_s, encoding="utf-8")
        (rdir / "stderr.txt").write_text(err_s, encoding="utf-8")
        files = []
        for f in sorted(rdir.rglob("*")):
            if f.is_file() and f.name not in self.OWN and len(files) < max_files:
                files.append({"name": str(f.relative_to(rdir)).replace("\\", "/"), "size": f.stat().st_size})
        rc = p.returncode
        ok_exit = rc == 0 and not timed_out and not stopped
        passed = (ok_exit and expect in out_s) if expect else None
        kept = None
        if a.get("keep") and ok_exit and passed is not False:
            kept = self.save(name, code, purpose, rid, passed is True, a.get("tool") or "")
        if from_script:
            self.count_run(from_script, passed, rc if ok_exit else 1, rid)
        res = {"run": rid, "name": name, "purpose": purpose, "exit_code": rc, "timed_out": timed_out,
               "stopped": stopped, "seconds": secs, "expect": expect, "passed": passed, "kept": kept,
               "from_script": from_script, "version": version, "files": files, "run_dir": str(rdir),
               "code_sha": hashlib.sha256(code.encode("utf-8")).hexdigest()[:16], "task": a.get("task") or "",
               "tool": a.get("tool") or "", "at": now(), "args": args}
        write_json(rdir / "run.json", res)
        res = dict(res, stdout=tail(out_s, out_chars), stderr=tail(err_s, max(500, out_chars // 2)))
        return res

    def stop(self, rid):
        with self.lock:
            rid = self.tokens.get(rid, rid)
            p = self.procs.get(rid)
            if not p:
                return False
            self.stopped.add(rid)
        self.kill(p)
        return True

    def stop_all(self):
        with self.lock:
            rids = list(self.procs)
        for rid in rids:
            self.stop(rid)

    def runs(self, limit=30):
        out = []
        ds = sorted((d for d in (self.ws / "runs").iterdir() if re.match(r"R-\d+$", d.name)),
                    key=lambda d: int(d.name[2:]), reverse=True)
        for d in ds[:limit]:
            r = read_json(d / "run.json", None)
            if r:
                out.append(r)
        return out

    def run_detail(self, rid):
        if not re.match(r"R-\d+$", str(rid)):
            raise ValueError("bad run id")
        d = self.ws / "runs" / rid
        r = read_json(d / "run.json", None)
        if r is None:
            raise ValueError("no run " + rid)

        def rd(n, lim):
            try:
                return tail((d / n).read_text(encoding="utf-8", errors="replace"), lim)
            except Exception:
                return ""
        return dict(r, code=rd("script.py", 200000), stdout=rd("stdout.txt", 60000), stderr=rd("stderr.txt", 30000))


# ---------------------------------------------------------------------- Windows desktop
class Desktop:
    """Windows only. Coordinates are real screen pixels (Spider is DPI-aware)."""

    def __init__(self):
        self.ok = False
        self.why = "desktop control is only built for Windows"
        if not WIN:
            return
        try:
            self._setup()
            self.ok = True
            self.why = ""
        except Exception as e:
            self.why = "could not load Windows desktop functions: %s" % e

    def _setup(self):
        import ctypes
        from ctypes import wintypes as W
        self.c, self.W = ctypes, W
        try:
            ctypes.WinDLL("shcore").SetProcessDpiAwareness(2)
        except Exception:
            try:
                ctypes.WinDLL("user32").SetProcessDPIAware()
            except Exception:
                pass
        u = self.u = ctypes.WinDLL("user32", use_last_error=True)
        k = self.k = ctypes.WinDLL("kernel32", use_last_error=True)
        try:
            self.dwm = ctypes.WinDLL("dwmapi")
        except Exception:
            self.dwm = None
        self.ENUM = ctypes.WINFUNCTYPE(W.BOOL, W.HWND, W.LPARAM)
        u.EnumWindows.argtypes = [self.ENUM, W.LPARAM]
        u.EnumChildWindows.argtypes = [W.HWND, self.ENUM, W.LPARAM]
        for f in ("IsWindowVisible", "GetWindowTextLengthW", "IsIconic", "BringWindowToTop", "SetForegroundWindow", "IsWindow"):
            getattr(u, f).argtypes = [W.HWND]
        u.GetWindowTextW.argtypes = [W.HWND, W.LPWSTR, ctypes.c_int]
        u.GetClassNameW.argtypes = [W.HWND, W.LPWSTR, ctypes.c_int]
        u.GetWindowThreadProcessId.argtypes = [W.HWND, ctypes.POINTER(W.DWORD)]
        u.GetWindowThreadProcessId.restype = W.DWORD
        u.GetWindowRect.argtypes = [W.HWND, ctypes.POINTER(W.RECT)]
        u.GetForegroundWindow.restype = W.HWND
        u.GetWindow.argtypes = [W.HWND, W.UINT]
        u.GetWindow.restype = W.HWND
        u.GetWindowLongW.argtypes = [W.HWND, ctypes.c_int]
        u.GetWindowLongW.restype = ctypes.c_long
        u.ShowWindow.argtypes = [W.HWND, ctypes.c_int]
        u.GetCursorPos.argtypes = [ctypes.POINTER(W.POINT)]
        u.SetCursorPos.argtypes = [ctypes.c_int, ctypes.c_int]
        u.AttachThreadInput.argtypes = [W.DWORD, W.DWORD, W.BOOL]
        u.keybd_event.argtypes = [W.BYTE, W.BYTE, W.DWORD, ctypes.c_size_t]
        u.VkKeyScanW.argtypes = [W.WCHAR]
        u.VkKeyScanW.restype = ctypes.c_short
        u.SendMessageTimeoutW.argtypes = [W.HWND, W.UINT, W.WPARAM, W.LPARAM, W.UINT, W.UINT, ctypes.POINTER(ctypes.c_size_t)]
        u.SendMessageTimeoutW.restype = ctypes.c_size_t
        k.GetCurrentThreadId.restype = W.DWORD
        k.OpenProcess.argtypes = [W.DWORD, W.BOOL, W.DWORD]
        k.OpenProcess.restype = W.HANDLE
        k.QueryFullProcessImageNameW.argtypes = [W.HANDLE, W.DWORD, W.LPWSTR, ctypes.POINTER(W.DWORD)]
        k.CloseHandle.argtypes = [W.HANDLE]
        ULONG_PTR = ctypes.c_size_t

        class MOUSEINPUT(ctypes.Structure):
            _fields_ = [("dx", W.LONG), ("dy", W.LONG), ("mouseData", W.DWORD), ("dwFlags", W.DWORD),
                        ("time", W.DWORD), ("dwExtraInfo", ULONG_PTR)]

        class KEYBDINPUT(ctypes.Structure):
            _fields_ = [("wVk", W.WORD), ("wScan", W.WORD), ("dwFlags", W.DWORD), ("time", W.DWORD),
                        ("dwExtraInfo", ULONG_PTR)]

        class HARDWAREINPUT(ctypes.Structure):
            _fields_ = [("uMsg", W.DWORD), ("wParamL", W.WORD), ("wParamH", W.WORD)]

        class U(ctypes.Union):
            _fields_ = [("mi", MOUSEINPUT), ("ki", KEYBDINPUT), ("hi", HARDWAREINPUT)]

        class INPUT(ctypes.Structure):
            _fields_ = [("type", W.DWORD), ("u", U)]
        self.MOUSEINPUT, self.KEYBDINPUT, self.INPUT = MOUSEINPUT, KEYBDINPUT, INPUT
        u.SendInput.argtypes = [W.UINT, ctypes.c_void_p, ctypes.c_int]
        u.SendInput.restype = W.UINT

    # ---- reading
    def _text(self, hwnd):
        n = self.u.GetWindowTextLengthW(hwnd)
        buf = self.c.create_unicode_buffer(n + 1)
        self.u.GetWindowTextW(hwnd, buf, n + 1)
        return buf.value

    def _cls(self, hwnd):
        buf = self.c.create_unicode_buffer(256)
        self.u.GetClassNameW(hwnd, buf, 256)
        return buf.value

    def _rect(self, hwnd):
        r = self.W.RECT()
        self.u.GetWindowRect(hwnd, self.c.byref(r))
        return {"x": r.left, "y": r.top, "w": r.right - r.left, "h": r.bottom - r.top}

    def _pid(self, hwnd):
        pid = self.W.DWORD()
        self.u.GetWindowThreadProcessId(hwnd, self.c.byref(pid))
        return pid.value

    def _exe(self, pid):
        h = self.k.OpenProcess(0x1000, False, pid)
        if not h:
            return ""
        try:
            buf = self.c.create_unicode_buffer(600)
            size = self.W.DWORD(600)
            if self.k.QueryFullProcessImageNameW(h, 0, buf, self.c.byref(size)):
                return os.path.basename(buf.value)
            return ""
        finally:
            self.k.CloseHandle(h)

    def _cloaked(self, hwnd):
        if not self.dwm:
            return False
        v = self.c.c_int(0)
        try:
            self.dwm.DwmGetWindowAttribute(self.W.HWND(hwnd), 14, self.c.byref(v), self.c.sizeof(v))
        except Exception:
            return False
        return v.value != 0

    def windows(self):
        out = []
        fg = self.u.GetForegroundWindow() or 0

        def cb(hwnd, _):
            try:
                if not self.u.IsWindowVisible(hwnd) or self.u.GetWindow(hwnd, 4):   # 4 = GW_OWNER
                    return True
                if self.u.GetWindowLongW(hwnd, -20) & 0x80:                       # WS_EX_TOOLWINDOW
                    return True
                title = self._text(hwnd)
                if not title or self._cloaked(hwnd):
                    return True
                pid = self._pid(hwnd)
                out.append({"hwnd": int(hwnd), "title": title, "class": self._cls(hwnd), "pid": pid,
                            "program": self._exe(pid), "rect": self._rect(hwnd),
                            "minimized": bool(self.u.IsIconic(hwnd)), "front": int(hwnd) == int(fg)})
            except Exception:
                pass
            return True
        self.u.EnumWindows(self.ENUM(cb), 0)
        return out

    def find(self, query):
        if query is None or query == "":
            raise ValueError("say which window (part of its title)")
        if isinstance(query, int) or str(query).isdigit():
            h = int(query)
            if self.u.IsWindow(h):
                return h
            raise ValueError("that window is gone")
        q = str(query).lower()
        ws = self.windows()
        for test in (lambda t: t == q, lambda t: t.startswith(q), lambda t: q in t):
            for w in ws:
                if test(w["title"].lower()):
                    return w["hwnd"]
        for w in ws:
            if q in w["program"].lower():
                return w["hwnd"]
        raise ValueError('no open window matches "%s"' % query)

    def window_text(self, hwnd, limit=4000):
        parts, total = [], [0]

        def cb(ch, _):
            try:
                if total[0] > limit:
                    return False
                cls = self._cls(ch)
                if cls.lower().startswith("edit") and self.u.GetWindowLongW(ch, -16) & 0x20:   # ES_PASSWORD
                    parts.append("[%s] (password box: not read)" % cls)
                    return True
                n = self.c.c_size_t(0)
                self.u.SendMessageTimeoutW(ch, 0x000E, 0, 0, 2, 300, self.c.byref(n))      # WM_GETTEXTLENGTH
                ln = min(int(n.value), limit)
                if ln:
                    buf = self.c.create_unicode_buffer(ln + 1)
                    got = self.c.c_size_t(0)
                    self.u.SendMessageTimeoutW(ch, 0x000D, ln + 1, self.c.cast(buf, self.c.c_void_p).value or 0,
                                               2, 300, self.c.byref(got))                  # WM_GETTEXT
                    if buf.value.strip():
                        parts.append("[%s] %s" % (cls, buf.value.strip()))
                        total[0] += len(buf.value)
            except Exception:
                pass
            return True
        self.u.EnumChildWindows(hwnd, self.ENUM(cb), 0)
        return {"title": self._text(hwnd), "text": "\n".join(parts)[:limit], "controls": len(parts)}

    # ---- acting
    def focus(self, hwnd):
        u = self.u
        if u.IsIconic(hwnd):
            u.ShowWindow(hwnd, 9)                                    # SW_RESTORE
        front = lambda: int(u.GetForegroundWindow() or 0) == int(hwnd)
        if front():
            return True
        u.SetForegroundWindow(hwnd)
        time.sleep(0.15)
        if front():
            return True
        fg = u.GetForegroundWindow()
        if fg:
            fg_tid = u.GetWindowThreadProcessId(fg, None)
            me = self.k.GetCurrentThreadId()
            u.AttachThreadInput(me, fg_tid, True)
            u.BringWindowToTop(hwnd)
            u.SetForegroundWindow(hwnd)
            u.AttachThreadInput(me, fg_tid, False)
            time.sleep(0.15)
            if front():
                return True
        u.keybd_event(0x12, 0, 0, 0)                               # tap Alt: Windows then lets us switch
        u.keybd_event(0x12, 0, 2, 0)
        u.SetForegroundWindow(hwnd)
        time.sleep(0.2)
        return front()

    def cursor(self):
        p = self.W.POINT()
        self.u.GetCursorPos(self.c.byref(p))
        return {"x": p.x, "y": p.y}

    def move(self, x, y):
        self.u.SetCursorPos(int(x), int(y))
        time.sleep(0.05)
        return self.cursor()

    def _send(self, items):
        arr = (self.INPUT * len(items))(*items)
        n = self.u.SendInput(len(items), self.c.byref(arr), self.c.sizeof(self.INPUT))
        if n != len(items):
            raise OSError("Windows blocked the input (%d of %d went through)" % (n, len(items)))

    def _mouse(self, flags):
        i = self.INPUT(type=0)
        i.u.mi = self.MOUSEINPUT(0, 0, 0, flags, 0, 0)
        return i

    def click(self, x, y, button="left", double=False):
        self.move(x, y)
        down, up = (0x0008, 0x0010) if button == "right" else (0x0002, 0x0004)
        seq = [self._mouse(down), self._mouse(up)]
        self._send(seq * (2 if double else 1))
        time.sleep(0.1)
        return self.cursor()

    def _key(self, vk, up=False, ext=False, scan=0, unicode=False):
        i = self.INPUT(type=1)
        flags = (0x0002 if up else 0) | (0x0001 if ext else 0) | (0x0004 if unicode else 0)
        i.u.ki = self.KEYBDINPUT(vk, scan, flags, 0, 0)
        return i

    def type_text(self, text, halted=None):
        for chunk_start in range(0, len(text), 20):
            if halted is not None and halted():           # 3.4.0: STOP in Spider: the rest is not typed
                raise RuntimeError("STOP: typing stopped after %d of %d characters; the mouse and keyboard are yours again" % (chunk_start, len(text)))
            items = []
            for ch in text[chunk_start:chunk_start + 20]:
                if ch == "\n":
                    items += [self._key(0x0D), self._key(0x0D, up=True)]
                    continue
                r = self.u.VkKeyScanW(ch) if ord(ch) < 0x10000 else -1
                if r != -1 and (r & 0xFF) != 0xFF:
                    vk, shift = r & 0xFF, (r >> 8) & 0xFF
                    mods = [m for bit, m in ((1, 0x10), (2, 0x11), (4, 0x12)) if shift & bit]
                    items += [self._key(m) for m in mods] + [self._key(vk), self._key(vk, up=True)]
                    items += [self._key(m, up=True) for m in reversed(mods)]
                else:
                    for unit in struct.unpack("<%dH" % (len(ch.encode("utf-16-le")) // 2), ch.encode("utf-16-le")):
                        items += [self._key(0, scan=unit, unicode=True), self._key(0, scan=unit, unicode=True, up=True)]
            self._send(items)
            time.sleep(0.03)
        return len(text)

    VK = {"enter": 0x0D, "return": 0x0D, "tab": 0x09, "esc": 0x1B, "escape": 0x1B, "backspace": 0x08,
          "delete": 0x2E, "del": 0x2E, "insert": 0x2D, "home": 0x24, "end": 0x23, "pageup": 0x21, "pagedown": 0x22,
          "up": 0x26, "down": 0x28, "left": 0x25, "right": 0x27, "space": 0x20, "ctrl": 0x11, "control": 0x11,
          "shift": 0x10, "alt": 0x12, "win": 0x5B, "windows": 0x5B}
    EXT = {0x2E, 0x2D, 0x24, 0x23, 0x21, 0x22, 0x26, 0x28, 0x25, 0x27}

    def key(self, combo):
        names = [x.strip().lower() for x in str(combo).replace(" ", "").split("+") if x.strip()]
        if not names:
            raise ValueError("no key given")
        vks = []
        for n in names:
            if n in self.VK:
                vks.append(self.VK[n])
            elif re.match(r"f([1-9]|1[0-2])$", n):
                vks.append(0x70 + int(n[1:]) - 1)
            elif len(n) == 1 and n.isalnum():
                vks.append(ord(n.upper()))
            else:
                raise ValueError('Spider does not know the key "%s"' % n)
        items = [self._key(v, ext=v in self.EXT) for v in vks]
        items += [self._key(v, up=True, ext=v in self.EXT) for v in reversed(vks)]
        self._send(items)
        time.sleep(0.1)
        return "+".join(names)

    def open(self, target):
        target = str(target or "").strip()
        if not target:
            raise ValueError("say what to open (a program, a file, or a web address)")
        before = {w["hwnd"] for w in self.windows()}
        os.startfile(target)          # noqa -- Windows only
        new = []
        for _ in range(25):
            time.sleep(0.2)
            new = [w for w in self.windows() if w["hwnd"] not in before]
            if new:
                break
        return {"opened": target, "new_windows": [{"hwnd": w["hwnd"], "title": w["title"], "program": w["program"]} for w in new]}


# ---------------------------------------------------------------------- Spider Desktop (the note on your screen)
# What Spider in the browser may send to the note. Nothing else goes through.
# "owner": a message or task as if typed in the note's box. The note itself decides whether to take it
# (Spider's Settings, Security checks: "Only the note's own box speaks for you").
DESK_TO_NOTE = ("status", "reply", "ack", "note", "stopped", "show", "hide", "card", "card-done", "config", "owner")


class DesktopLink:
    """The helper's end of the link to Spider Desktop (spider_desktop.py).

    Spider Desktop is its own small program, so it stays on your screen when the
    Spider panel closes; this helper (started by the browser) connects to it,
    starting it first if needed. Messages are JSON over a local pipe that only
    your account can open, after a key handshake (see spider_desktop.py)."""

    def __init__(self, host):
        self.host = host
        self.conn = None
        self.info = None
        self.lock = threading.Lock()          # opening the link
        self.wlock = threading.Lock()         # writing to it
        self.waits = {}
        self.n = 0
        self.proc = None

    @staticmethod
    def sd():
        if str(HERE) not in sys.path:
            sys.path.insert(0, str(HERE))
        import spider_desktop
        return spider_desktop

    def start_app(self):
        if importlib.util.find_spec("tkinter") is None:
            raise RuntimeError("this Python has no tkinter (Tcl/Tk), so Spider Desktop can't open its window. "
                               "Re-run the Python installer, choose Modify, tick 'tcl/tk and IDLE', then try again")
        exe = sys.executable
        if WIN:
            w = Path(exe).with_name("pythonw.exe")             # a window program: no black console window
            if w.exists():
                exe = str(w)
        log = open(self.sd().desk_dir() / "desktop.log", "ab")
        kw = dict(stdin=subprocess.DEVNULL, stdout=log, stderr=log, cwd=str(HERE), close_fds=True)
        args = [exe, str(HERE / "spider_desktop.py")]
        if WIN:
            base = 0x00000008 | 0x00000200                      # DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP: it outlives the helper
            try:
                self.proc = subprocess.Popen(args, creationflags=base | 0x01000000, **kw)   # + CREATE_BREAKAWAY_FROM_JOB
            except OSError:
                self.proc = subprocess.Popen(args, creationflags=base, **kw)
        else:
            self.proc = subprocess.Popen(args, start_new_session=True, **kw)
        log.close()
        self.host.log("started Spider Desktop, pid %s" % self.proc.pid)

    def ensure(self, start=True, wait=20):
        """Connect (starting Spider Desktop when allowed). True if it had to be started."""
        with self.lock:
            if self.conn is not None:
                return False
            sd = self.sd()
            started, last, conn, info = False, None, None, None
            end = time.time() + wait
            while time.time() < end:
                try:
                    conn, info = sd.connect(timeout=5, need_key=getattr(self.host, "note_need_key", True))
                    break
                except Exception as e:
                    last = e
                    if not start:
                        raise RuntimeError("Spider Desktop is not running")
                    if not started:
                        self.start_app()
                        started = True
                    elif self.proc is not None and self.proc.poll() is not None:
                        raise RuntimeError("Spider Desktop stopped right after it started (see %s)" % (sd.desk_dir() / "desktop.log"))
                    time.sleep(0.3)
            if conn is None:
                raise RuntimeError("Spider Desktop did not answer (%s)" % last)
            self.conn, self.info = conn, info
            threading.Thread(target=self.read_loop, args=(conn,), daemon=True).start()
            origin = next((x for x in sys.argv[1:] if x.startswith("chrome-extension://")), "")
            self.send({"t": "hello", "who": "helper", "version": VERSION, "origin": origin, "pid": os.getpid()})
            return started

    def read_loop(self, conn):
        sd = self.sd()
        while True:
            try:
                m = sd.recv(conn)
            except Exception:
                break
            t = m.get("t")
            if t in ("pong", "state") and m.get("n") in self.waits:
                w = self.waits.pop(m["n"])
                w[1] = m
                w[0].set()
                continue
            if t == "stop":                                     # STOP on the desktop: Python runs end now, here
                self.host.bench.stop_all()
                self.host.log("STOP from Spider Desktop (%s)" % m.get("how", ""))
            if t in ("owner", "stop", "closed", "answer", "pause", "resume", "not-taken"):   # what you did on the note (or it refused)
                self.host.send({"event": "desktop", "data": m})
        if self.conn is conn:
            self.conn = None
        self.host.send({"event": "desktop", "data": {"t": "gone"}})

    def send(self, obj):
        conn = self.conn
        if conn is None:
            raise RuntimeError("Spider Desktop is not connected")
        with self.wlock:
            self.sd().send(conn, obj)

    def ask(self, obj, wait=5):
        self.n += 1
        n = self.n
        w = self.waits[n] = [threading.Event(), None]
        self.send(dict(obj, n=n))
        if not w[0].wait(wait):
            self.waits.pop(n, None)
            raise RuntimeError("Spider Desktop did not answer in %ds" % wait)
        return w[1]

    def close(self):
        conn, self.conn = self.conn, None
        if conn is not None:
            try:
                with self.wlock:
                    self.sd().send(conn, {"t": "bye"})
                conn.close()
            except Exception:
                pass


# ---------------------------------------------------------------------- the host
class Host:
    def __init__(self, out):
        self.out = out
        self.wlock = threading.Lock()
        self.ws = workspace()
        self.bench = Workbench(self.ws)
        self.desk = None
        self.input_halt = 0            # 3.4.0: the arrival number of the newest desktop.release (STOP in Spider)
        self.fixtures = None
        self.testwin = None
        self.testform = None
        self._winui = None
        self.controls_cache = {}
        self.dlink = None
        self.note_need_key = True      # Spider's Settings, Security checks: the note's secret key
        self.log_path = self.ws / "helper.log"

    def log(self, text):
        try:
            with open(self.log_path, "a", encoding="utf-8") as f:
                f.write("%s %s\n" % (now(), text))
        except Exception:
            pass

    def send(self, obj):
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        if len(data) > MAX_MSG:
            for k in ("stdout", "stderr", "code", "text", "data"):
                if isinstance(obj.get(k), str):
                    obj[k] = tail(obj[k], 20000)
            obj["truncated"] = True
            data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            if len(data) > MAX_MSG:
                data = json.dumps({"id": obj.get("id"), "ok": False, "error": "the answer was too big to send"}).encode()
        with self.wlock:
            self.out.write(struct.pack("=I", len(data)))
            self.out.write(data)
            self.out.flush()

    def desktop(self):
        if self.desk is None:
            self.desk = Desktop()
        if not self.desk.ok:
            raise RuntimeError(self.desk.why)
        return self.desk

    def handle(self, msg):
        threading.current_thread().spider_seq = int(msg.get("_seq") or 0)    # 3.4.0: when it arrived (desktop.release)
        mid = msg.get("id")
        op = str(msg.get("op") or "")
        args = msg.get("args") or {}
        fn = getattr(self, "op_" + op.replace(".", "_"), None)
        if fn is None:
            self.send({"id": mid, "ok": False, "error": "the helper does not know \"%s\" (helper %s)" % (op, VERSION)})
            return
        try:
            res = fn(args) or {}
            out = {"id": mid, "ok": True}
            out.update(res)
        except Exception as e:
            self.log("%s failed: %s" % (op, traceback.format_exc()))
            out = {"id": mid, "ok": False, "error": "%s" % e if str(e) else type(e).__name__}
        self.send(out)

    # ---- basics
    # ---- 6.6: "Who am I": which Spider copies call this helper, and its own files as shipped
    CALLER_KEEP_DAYS = 30

    def caller_id(self):
        origin = next((x for x in sys.argv[1:] if x.startswith("chrome-extension://")), "")
        return origin.split("/")[2] if origin.count("/") >= 3 else ""

    def note_caller(self, version):
        """Each Spider says hello with its version; the helper keeps who called and when (callers.json in its workspace)."""
        cid = self.caller_id()
        if not cid:
            return
        path = self.ws / "callers.json"
        try:
            got = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
        except (OSError, ValueError):
            got = {}
        t = int(time.time() * 1000)
        keep = {k: v for k, v in (got if isinstance(got, dict) else {}).items()
                if isinstance(v, dict) and t - int(v.get("last") or 0) <= self.CALLER_KEEP_DAYS * 86400000}
        c = keep.get(cid) or {"first": t, "n": 0}
        c.update({"last": t, "n": int(c.get("n") or 0) + 1, "version": re.sub(r"[^0-9A-Za-z.\-]", "", str(version or ""))[:20]})
        keep[cid] = c
        try:
            tmp = path.with_name("callers.json.tmp%d" % os.getpid())
            tmp.write_text(json.dumps(dict(sorted(keep.items(), key=lambda kv: -kv[1]["last"])[:20]), indent=1), encoding="utf-8")
            os.replace(tmp, path)
        except OSError:
            pass

    def op_callers_list(self, a):
        try:
            got = json.loads((self.ws / "callers.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            got = {}
        out = [dict(v, id=k) for k, v in (got if isinstance(got, dict) else {}).items() if isinstance(v, dict)]
        return {"me": self.caller_id(), "callers": sorted(out, key=lambda c: -int(c.get("last") or 0))}

    def op_files_check(self, a):
        """The helper's own files, fingerprinted the way tools/make_files.py does (Spider compares them with FILES.json)."""
        text = {".py", ".pyw", ".bat", ".sh", ".json", ".txt", ".md"}
        files = {}
        for p in sorted(HERE.iterdir()):
            if not p.is_file() or p.suffix.lower() not in (".py", ".pyw", ".bat", ".sh"):
                continue
            if p.name in MACHINE_NAMES:                 # made on this PC by the install or Settings: never shipped, never listed
                continue
            try:
                b = p.read_bytes()
            except OSError:
                continue
            if p.suffix.lower() in text:
                b = b.replace(b"\r\n", b"\n")
            files[p.name] = hashlib.sha256(b).hexdigest()[:16]
        return {"dir": str(HERE), "files": files, "version": VERSION}

    # ---- 6.6.1: Who am I also reads back where the browser loaded this Spider from (which browser, which profile
    # folder, which folder on disk), other Spider copies loaded there, and the Auto Clicker's pairing. Chrome does
    # not tell an extension its profile; the browser's own profile files do. Only the entries of Spider's own IDs
    # (and of other extensions named Spider) are read out; never a profile's display name, never another setting.
    LOCATION_WORDS = {1: "installed from a store", 2: "installed by a program (file)", 3: "installed by a program (registry)", 4: "loaded unpacked",
                      5: "built in", 6: "installed by a policy", 7: "installed by a program (update)", 8: "loaded from the command line",
                      9: "installed by a policy (download)", 10: "built in (external)"}

    @staticmethod
    def user_data_dirs():
        """Where Chromium browsers keep their profiles: the folder this helper's browser was started with (read
        from its parent processes' command lines, where the system shows them), then the usual folders."""
        out = []
        if sys.platform.startswith("linux"):
            pid = os.getppid()
            for _ in range(4):
                try:
                    for x in Path("/proc/%d/cmdline" % pid).read_bytes().split(b"\0"):
                        if x.startswith(b"--user-data-dir="):
                            out.append(("started with", Path(os.fsdecode(x.split(b"=", 1)[1]))))
                    pid = int(Path("/proc/%d/stat" % pid).read_text().rsplit(")", 1)[1].split()[1])
                except (OSError, ValueError, IndexError):
                    break
                if pid <= 1:
                    break
        home = Path.home()
        if WIN:
            base = Path(os.environ.get("LOCALAPPDATA") or (home / "AppData" / "Local"))
            usual = [base / "Google" / "Chrome" / "User Data", base / "Microsoft" / "Edge" / "User Data",
                     base / "BraveSoftware" / "Brave-Browser" / "User Data", base / "Chromium" / "User Data"]
        elif sys.platform == "darwin":
            sup = home / "Library" / "Application Support"
            usual = [sup / "Google" / "Chrome", sup / "Microsoft Edge", sup / "BraveSoftware" / "Brave-Browser", sup / "Chromium"]
        else:
            cfg = Path(os.environ.get("XDG_CONFIG_HOME") or (home / ".config"))
            usual = [cfg / "google-chrome", cfg / "microsoft-edge", cfg / "BraveSoftware" / "Brave-Browser", cfg / "chromium"]
        seen, uniq = set(), []
        for how, d in out + [("usual", d) for d in usual]:
            if str(d) not in seen and d.is_dir():
                seen.add(str(d))
                uniq.append((how, d))
        return uniq

    @staticmethod
    def _manifest_of(folder):
        try:
            m = json.loads((Path(folder) / "manifest.json").read_text(encoding="utf-8-sig")[:200000])
            return {"name": str(m.get("name", ""))[:60], "version": str(m.get("version", ""))[:20]}
        except (OSError, ValueError, TypeError):
            return {}

    def op_browser_profile(self, a):
        me = self.caller_id()
        want = {me} | {x for x in (a.get("ids") or [])[:8] if isinstance(x, str) and re.fullmatch(r"[a-p]{32}", x)}
        found, others, looked = [], [], []
        for how, udd in self.user_data_dirs():
            looked.append({"data": str(udd), "how": how})
            try:
                profiles = sorted(p for p in udd.iterdir() if p.is_dir() and ((p / "Preferences").is_file() or (p / "Secure Preferences").is_file()))
            except OSError:
                continue
            for prof in profiles[:40]:
                ext = {}
                for name in ("Preferences", "Secure Preferences"):
                    f = prof / name
                    try:
                        if f.stat().st_size > 40 * 1024 * 1024:
                            continue
                        d = json.loads(f.read_text(encoding="utf-8"))
                    except (OSError, ValueError):
                        continue
                    got = ((d.get("extensions") or {}).get("settings") or {}) if isinstance(d, dict) else {}
                    for k, v in (got.items() if isinstance(got, dict) else []):
                        if isinstance(v, dict):
                            ext.setdefault(k, {}).update({x: v[x] for x in ("path", "location", "disable_reasons", "state") if x in v})
                for k, v in ext.items():
                    loc, path = v.get("location"), v.get("path")
                    if not isinstance(path, str):
                        continue
                    folder = Path(path) if Path(path).is_absolute() else prof / "Extensions" / path
                    reasons = v.get("disable_reasons")
                    entry = {"id": k, "profile": prof.name, "data": str(udd), "how": how, "path": str(folder),
                             "loaded": self.LOCATION_WORDS.get(loc, ""), "off": bool(reasons) or v.get("state") == 0}
                    if k in want:
                        entry["me"] = k == me
                        entry.update(self._manifest_of(folder))
                        found.append(entry)
                    elif loc in (4, 8):
                        m = self._manifest_of(folder)
                        if m.get("name", "").startswith("Spider"):
                            entry.update(m)
                            others.append(entry)
        return {"me": me, "found": found, "others": others[:10], "looked": looked}

    def op_clicker_pairing(self, a):
        """The Auto Clicker's pairing, read back: the pairing file (never its token), and whether the Clicker answers."""
        c = self._clicker()
        out = {"file": str(c.session), "present": c.session.is_file()}
        if not out["present"]:
            return out
        out["since"] = datetime.datetime.fromtimestamp(c.session.stat().st_mtime, datetime.timezone.utc).isoformat(timespec="seconds")
        try:
            pair = json.loads(c.session.read_text(encoding="utf-8-sig"))
        except (OSError, ValueError):
            pair = None
        origin, token = (str(pair.get("origin", "")), str(pair.get("token", ""))) if isinstance(pair, dict) else ("", "")
        out["valid"] = bool(re.fullmatch(r"http://127\.0\.0\.1:187(?:6[5-9]|7[0-5])", origin) and re.fullmatch(r"[0-9a-f]{64}", token))
        if not out["valid"]:
            out["why"] = "the pairing file is not a valid local Clicker pairing (it needs a 127.0.0.1 address and its token)"
            return out
        out["origin"] = origin
        t0 = time.time()
        try:
            st = c.status()
            out.update(answering=True, state={k: st.get(k) for k in ("running", "paused", "recording", "scheduled", "error")})
        except RuntimeError as e:
            out.update(answering=False, why=str(e))
        out["ms"] = int((time.time() - t0) * 1000)
        return out

    def op_hello(self, a):
        if a.get("spider") is not None or self.caller_id():
            self.note_caller(a.get("spider") or "")
        d = Desktop() if self.desk is None else self.desk
        self.desk = d
        tk = importlib.util.find_spec("tkinter") is not None
        return {"version": VERSION, "python": sys.version.split()[0], "executable": sys.executable,
                "platform": sys.platform, "os": platform.platform(), "machine": platform.machine(),
                "hostname": platform.node(), "workspace": str(self.ws), "files": str(self.ws / "files"),
                "desktop": d.ok, "desktop_why": d.why, "tkinter": tk, "helper": str(Path(__file__).resolve()),
                "root": str(install_root()), "powershell": bool(WIN and shutil.which("powershell.exe")),
                "desknote": (HERE / "spider_desktop.py").exists() and tk,
                "caller": self.caller_id(),
                "features": ["python", "tools", "desktop", "uia", "ocr", "shots", "skills", "update", "report", "shadow-dom", "key-combos", "silk-inspector", "desknote",
                             "whoami", "profile", "clicker-pairing"]}

    def op_ping(self, a):
        return {"pong": True, "at": now()}

    # ---- Spider Desktop: the note on your screen (note.*; desktop.* are the Windows controls)
    def notelink(self):
        if self.dlink is None:
            self.dlink = DesktopLink(self)
        return self.dlink

    def op_note_open(self, a):
        """Connect to Spider Desktop (starting it if needed) and check it really answers."""
        if "need_key" in a:
            self.note_need_key = a.get("need_key") is not False
        link = self.notelink()
        started = link.ensure(start=a.get("start", True) is not False)
        t0 = time.time()
        pong = link.ask({"t": "ping"}, 5)
        if a.get("show", True):
            link.send({"t": "show", "greet": a.get("greet", True) is not False})
        return {"connected": True, "started": started, "pid": pong.get("pid"), "version": pong.get("version"),
                "ping_ms": int((time.time() - t0) * 1000)}

    def op_note_status(self, a):
        self.notelink().send({"t": "status", "spider": a.get("spider") or {}})
        return {"sent": True}

    def op_note_send(self, a):
        m = a.get("msg") or {}
        if m.get("t") not in DESK_TO_NOTE:
            raise ValueError("Spider Desktop does not take \"%s\" messages" % m.get("t"))
        if m.get("t") == "config":
            self.note_need_key = (m.get("settings") or {}).get("noteNeedsKey") is not False
        self.notelink().send(m)
        return {"sent": True}

    def op_note_state(self, a):
        return {"state": self.notelink().ask({"t": "state?"}, 5)}

    def op_note_verify(self, a):
        """Check Spider Desktop's ledger with the helper's own silk check (independent of the note's code)."""
        p = DesktopLink.sd().desk_dir() / "desktop_silk.txt"
        text = p.read_text(encoding="utf-8") if p.exists() else ""
        r = verify_silk(text)
        r["path"] = str(p)
        r["tail"] = text.splitlines()[-int(a.get("tail", 0)):] if a.get("tail") else []
        return r

    # ---- direct Auto Clicker integration (explicit pairing; no browser tab)
    def _clicker(self):
        from clicker_bridge import ClickerBridge
        return ClickerBridge()

    def _clicker_preset_path(self, name):
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,60}", str(name)):
            raise ValueError("Use a short preset name with letters, numbers, hyphens or underscores")
        folder = self.ws / "clicker-presets"
        folder.mkdir(exist_ok=True)
        return folder / (str(name) + ".json")

    def _clicker_target(self, title):
        if not isinstance(title, str) or not title.strip():
            raise ValueError("Give the exact target window title from windows")
        d = self.desktop()
        matches = [w for w in d.windows() if w["title"] == title]
        if len(matches) != 1 or not matches[0]["program"]:
            raise RuntimeError("Target window missing or ambiguous; list windows again")
        return d, matches[0], os.path.splitext(matches[0]["program"])[0]

    def op_clicker_status(self, a):
        s = self._clicker().status()
        return {k: s.get(k) for k in ("running", "paused", "recording", "updating", "scheduled", "runId", "stopEpoch", "executedSteps", "completed", "error", "desktopDryRun")}

    @staticmethod
    def _clicker_limits(a):
        return dict(max_rows=a.get("max_rows") or 40, max_timing_ms=a.get("max_timing_ms") or 5000, max_secs=a.get("max_secs") or 30,
                    any_key=a.get("any_key") is True)          # Spider's Settings, Auto Clicker: let presets use any key

    def op_clicker_preset(self, a):
        name, title = a.get("name"), a.get("window")
        path = self._clicker_preset_path(name)
        d, w, proc = self._clicker_target(title)
        c = self._clicker()
        config = c.preset(a.get("steps"), proc, **self._clicker_limits(a))
        record = {"window": title, "process": proc, "steps": config["Steps"]}
        # Immutable names avoid a previously reviewed preset changing underneath a run,
        # unless you allowed replacing presets (Settings: Auto Clicker).
        if path.exists() and a.get("replace") is not True:
            raise FileExistsError('a preset named "%s" already exists; pick a new name (or allow replacing presets in Settings)' % name)
        with path.open("w" if a.get("replace") is True else "x", encoding="utf-8") as f:
            json.dump(record, f, allow_nan=False)
        return {"name": name, "window": title, "steps": len(record["steps"]), "validated": True, "started": False}

    def op_clicker_run(self, a):
        path = self._clicker_preset_path(a.get("name"))
        record = json.loads(path.read_text(encoding="utf-8"))
        d, w, proc = self._clicker_target(record["window"])
        if a.get("same_program") is not False and proc.lower() != record["process"].lower():
            raise RuntimeError("the window now belongs to another program (%s, not %s), so the preset did not run "
                               "(Settings, Auto Clicker: only play a preset in the program it was made for)" % (proc, record["process"]))
        live = a.get("live") is True
        c = self._clicker()
        limits = self._clicker_limits(a)
        config = c.preset(record["steps"], proc, live, **limits)
        if live and not d.focus(w["hwnd"]):
            raise RuntimeError("Cannot focus exact target window")
        # Settings: Auto Clicker, "Stop if the target window changes". The paired Auto Clicker
        # (v1.5.25) refuses a live run without the exact window ("Target window not in front")
        # and then always stops it if that window leaves the front, so a live run always sends
        # the window: the setting can only matter for a dry run, and the result says so.
        watch_setting = a.get("watch_window") is not False
        watch = live or watch_setting
        result = c.command("spider_once", config, w["hwnd"] if watch else 0, w["title"] if watch else "")
        run = result.get("runId")
        note = ("this Auto Clicker always stops a live run when its window leaves the front "
                "(your setting cannot switch that off)") if live and not watch_setting else ""
        deadline = time.monotonic() + max(1, min(86400, int(limits["max_secs"]))) + 8
        # Wait locally so the AI conversation does not steal focus mid-run.
        while time.monotonic() < deadline:
            s = c.status()
            if s.get("runId") != run:
                raise RuntimeError("Run identity changed; verify before retrying")
            if not s.get("running"):
                out = {"runId": run, "running": False, "dryRun": not live, "windowWatched": watch,
                       "completed": s.get("completed"), "executedSteps": s.get("executedSteps"), "error": s.get("error")}
                if note:
                    out["note"] = note
                return out
            time.sleep(0.5)
        c.command("spider_stop")
        raise RuntimeError("Run exceeded observation deadline; stop requested")

    def op_clicker_stop(self, a):
        return self._clicker().command("spider_stop")

    # ---- python workbench
    def op_python_run(self, a):
        return self.bench.run(a)

    def op_python_stop(self, a):
        return {"stopped": self.bench.stop(str(a.get("token") or a.get("run") or ""))}

    def op_scripts_list(self, a):
        reg = self.bench.registry()
        return {"scripts": sorted(reg.values(), key=lambda r: r.get("updated", ""), reverse=True)}

    def op_scripts_get(self, a):
        name = clean_name(a.get("name"))
        code, v = self.bench.script_code(name, a.get("version"))
        return {"name": name, "version": v, "code": code, "record": self.bench.registry().get(name)}

    def op_runs_list(self, a):
        return {"runs": self.bench.runs(int(a.get("limit") or 30))}

    def op_runs_get(self, a):
        return self.bench.run_detail(a.get("run"))

    def op_files_list(self, a):
        base = self.ws / "files"
        out = []
        most = max(1, int(a.get("max") or 200))                    # Spider's Settings: Sizes and amounts
        for f in sorted(base.rglob("*")):
            if f.is_file() and len(out) < most:
                st = f.stat()
                out.append({"name": str(f.relative_to(base)).replace("\\", "/"), "size": st.st_size,
                            "modified": datetime.datetime.fromtimestamp(st.st_mtime).astimezone().isoformat(timespec="seconds")})
        return {"folder": str(base), "files": out}

    def op_requirements_check(self, a):
        return check_requirements(a.get("python_modules") or a.get("python") or [], a.get("commands") or [])

    def op_silk_verify(self, a):
        v = verify_silk(a.get("text") or "")      # "ok" is the channel's own word, so: intact
        return {"intact": v["ok"], "count": v.get("count", 0), "at": v.get("at"), "msg": v["msg"]}

    # ---- records Spider keeps as plain files too
    def op_tools_save(self, a):
        write_json(self.ws / "tools.json", a.get("tools") or {})
        return {"saved": str(self.ws / "tools.json")}

    def op_evidence_save(self, a):
        env = clean_name(a.get("env") or "this-pc", 80)
        path = self.ws / "evidence" / (env + ".json")
        write_json(path, a.get("data") or {})
        return {"saved": str(path)}

    # ---- test pages for the self-test
    def op_fixtures_start(self, a):
        if self.fixtures is None:
            sys.path.insert(0, str(HERE))
            import selftest_fixtures
            self.fixtures = selftest_fixtures.Server().__enter__()
        return {"base": self.fixtures.base}

    def op_fixtures_stop(self, a):
        if self.fixtures is not None:
            try:
                self.fixtures.__exit__()
            finally:
                self.fixtures = None
        return {"stopped": True}

    # ---- Windows desktop
    def op_desktop_windows(self, a):
        return {"windows": self.desktop().windows()}

    def op_desktop_text(self, a):
        d = self.desktop()
        return d.window_text(d.find(a.get("window") if a.get("window") is not None else a.get("hwnd")), max(200, int(a.get("limit") or 4000)))

    def op_desktop_focus(self, a):
        self._not_halted("bringing the window to the front")
        d = self.desktop()
        h = d.find(a.get("window") if a.get("window") is not None else a.get("hwnd"))
        ok = d.focus(h)
        return {"hwnd": h, "front": ok, "title": d._text(h)}

    def op_desktop_cursor(self, a):
        return self.desktop().cursor()

    def op_desktop_move(self, a):
        return self.desktop().move(a["x"], a["y"])

    def op_desktop_click(self, a):
        self._not_halted("the click")
        return self.desktop().click(a["x"], a["y"], a.get("button") or "left", bool(a.get("double")))

    # ---- 3.4.0: STOP in Spider gives the mouse and keyboard back at once. Typing asked for before the STOP stops
    # between its chunks of 20 characters, and a key, click or window change asked for before it is not done at all.
    # Requests are told apart by when they arrived, so a STOP that arrives just after a request still stops it.
    @staticmethod
    def _seq():
        return getattr(threading.current_thread(), "spider_seq", 0)

    def _halted(self, seq):
        return lambda: self.input_halt > seq if seq else False

    def _not_halted(self, what):
        if self._halted(self._seq())():
            raise RuntimeError("STOP: %s was not done; the mouse and keyboard are yours again" % what)

    def op_desktop_release(self, a):
        self.input_halt = max(self.input_halt, self._seq())
        return {"released": True}

    def _front_or_fail(self, a):
        self._not_halted("bringing the window to the front")
        d = self.desktop()
        if a.get("window") is None and a.get("hwnd") is None:
            return d, None
        h = d.find(a.get("window") if a.get("window") is not None else a.get("hwnd"))
        if not d.focus(h):
            raise RuntimeError('could not bring "%s" to the front, so nothing was typed' % d._text(h))
        return d, h

    def op_desktop_type(self, a):
        seq = self._seq()
        d, h = self._front_or_fail(a)
        n = d.type_text(str(a.get("text") or ""), halted=self._halted(seq))
        if a.get("enter"):
            self._not_halted("pressing Enter")
            d.key("enter")
        return {"typed": n, "hwnd": h, "front": int(d.u.GetForegroundWindow() or 0) == int(h or 0) if h else None}

    def op_desktop_key(self, a):
        d, h = self._front_or_fail(a)
        self._not_halted("pressing %s" % a.get("key"))
        return {"pressed": d.key(a.get("key")), "hwnd": h}

    def op_desktop_open(self, a):
        return self.desktop().open(a.get("target"))

    def op_desktop_test_start(self, a):
        self.desktop()
        if importlib.util.find_spec("tkinter") is None:
            raise RuntimeError("this Python has no tkinter, so the desktop test window can't open")
        self.op_desktop_test_stop({})
        nonce = uuid.uuid4().hex[:6]
        state = self.ws / "evidence" / ("desktop-test-%s.json" % nonce)
        kw = {"creationflags": 0x08000000} if WIN else {}
        p = subprocess.Popen([sys.executable, str(HERE / "desktop_testwin.py"), nonce, str(state)],
                             stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **kw)
        self.testwin = (p, state)
        return {"nonce": nonce, "title": "Spider desktop test " + nonce, "state_file": str(state)}

    def op_desktop_test_state(self, a):
        if not self.testwin:
            return {"running": False}
        p, state = self.testwin
        return {"running": p.poll() is None, "state": read_json(state, {})}

    def op_desktop_test_stop(self, a):
        if self.testwin:
            p, state = self.testwin
            try:
                p.kill()
            except Exception:
                pass
            try:
                os.remove(state)
            except Exception:
                pass
            self.testwin = None
        return {"stopped": True}

    # ---- pictures for the AI
    def op_image_save(self, a):
        name = clean_name(a.get("name") or "picture", 80)
        ext = ".png" if str(a.get("mime") or "").endswith("png") else ".jpg"
        path = self.ws / "shots" / (name + ext)
        path.write_bytes(base64.b64decode(a.get("b64") or ""))
        return {"path": str(path), "bytes": path.stat().st_size}

    # ---- Windows: controls, pictures, text (UI Automation, screenshots, OCR)
    def winui(self):
        d = self.desktop()
        if self._winui is None:
            import winui
            self._winui = winui.WinUI(d, self.ws)
        return d, self._winui

    def _hwnd(self, a):
        d = self.desktop()
        return d.find(a.get("window") if a.get("window") not in (None, "") else a.get("hwnd"))

    def op_desktop_controls(self, a):
        d, w = self.winui()
        h = self._hwnd(a)
        title, items = w.controls(h, max(10, int(a.get("limit") or 300)))
        for i, c in enumerate(items, 1):
            c["n"] = i
        self.controls_cache[int(h)] = items
        out = [{k: c.get(k) for k in ("n", "type", "name", "value", "enabled", "x", "y", "w", "h", "patterns", "pw", "aid", "cls")} for c in items]
        return {"hwnd": h, "title": title or d._text(h), "controls": out}

    def op_desktop_use(self, a):
        seq = self._seq()
        self._not_halted("using the control")
        d, w = self.winui()
        h = self._hwnd(a)
        items = self.controls_cache.get(int(h))
        if not items:
            raise RuntimeError("list this window's controls first (desktop_controls)")
        n = int(a.get("n") or 0)
        if n < 1 or n > len(items):
            raise ValueError("there is no control [%s] in the list" % n)
        item, do, text = items[n - 1], str(a.get("do") or "click"), str(a.get("text") or "")
        if item.get("pw") and a.get("allow_secret") is not True:
            raise RuntimeError("that is a password box, and your Spider settings say not to fill those (Settings, Protections)")
        if do not in ("click", "set", "focus"):
            raise ValueError('"do" must be click, set or focus')
        r = w.act(h, item, do, text)
        if not r.get("ok"):
            raise RuntimeError("could not use [%d] %s: %s" % (n, item.get("name") or item.get("type"), r.get("why")))
        if r.get("how") == "mouse":                      # no button behaviour exposed: a real click on its middle
            self._not_halted("the click")
            if not d.focus(h):
                raise RuntimeError("could not bring the window to the front to click it")
            d.click(r["x"], r["y"])
            r["how"] = "clicked with the mouse"
        elif r.get("how") == "type":                     # no value behaviour exposed: real typing into it
            if not d.focus(h):
                raise RuntimeError("could not bring the window to the front to type into it")
            d.type_text(text, halted=self._halted(seq))
            r["how"] = "typed with the keyboard"
        return {"hwnd": h, "n": n, "name": item.get("name") or "", "type": item.get("type"), "how": r["how"], "value": r.get("value")}

    def op_desktop_shot(self, a):
        d, w = self.winui()
        h = self._hwnd(a) if (a.get("window") not in (None, "") or a.get("hwnd")) else None
        r = w.shot(h, name=clean_name(a.get("name") or ("screen-" + uuid.uuid4().hex[:6]), 60) + ".png")
        if a.get("b64") and r["bytes"] < 700000:          # small enough to travel back (pages take a file path otherwise)
            r["b64"] = base64.b64encode(Path(r["path"]).read_bytes()).decode("ascii")
        return r

    def op_desktop_ocr(self, a):
        d, w = self.winui()
        if a.get("path"):
            shot = {"path": a["path"], "x": 0, "y": 0}
        else:
            h = self._hwnd(a) if (a.get("window") not in (None, "") or a.get("hwnd")) else None
            shot = w.shot(h, name="ocr-%s.png" % uuid.uuid4().hex[:6])
        r = w.ocr(shot["path"])
        if not r.get("ok"):
            raise RuntimeError(r.get("why") or "text recognition failed")
        for ln in r.get("lines") or []:
            ln["x"] += shot.get("x", 0)
            ln["y"] += shot.get("y", 0)
        return {"lines": r.get("lines") or [], "text": "\n".join(ln["text"] for ln in r.get("lines") or []), "shot": shot["path"]}

    def op_desktop_form_start(self, a):
        d, w = self.winui()
        self.op_desktop_form_stop({})
        nonce = uuid.uuid4().hex[:6]
        word = "SPIDER " + "".join(str(int(c, 16) % 10) for c in nonce[:4])
        state = self.ws / "evidence" / ("control-test-%s.json" % nonce)
        p, script_path = w.test_form(nonce, state, word)
        self.testform = (p, state, script_path)
        return {"nonce": nonce, "title": "Spider control test " + nonce, "word": word}

    def op_desktop_form_state(self, a):
        if not self.testform:
            return {"running": False}
        p, state = self.testform[0], self.testform[1]
        st = {}
        try:
            st = json.loads(Path(state).read_text(encoding="utf-8-sig"))
        except Exception:
            st = {}
        return {"running": p.poll() is None, "state": st}

    def op_desktop_form_stop(self, a):
        if self.testform:
            p, state, script_path = self.testform
            try:
                p.kill()
            except Exception:
                pass
            for f in (state, script_path):
                try:
                    os.remove(f)
                except Exception:
                    pass
            self.testform = None
        return {"stopped": True}

    # ---- skills as plain folders: drop one in and Spider picks it up
    def op_skills_scan(self, a):
        base = self.ws / "skills"
        out = []
        for d in sorted(base.iterdir()):
            f = d / "SKILL.md"
            if d.is_dir() and not d.name.startswith("_") and f.exists():
                text = f.read_text(encoding="utf-8", errors="replace")[:60000]
                out.append({"key": d.name, "text": text, "sha": hashlib.sha256(text.encode("utf-8")).hexdigest()[:16],
                            "files": sorted(str(x.relative_to(d)).replace("\\", "/") for x in d.rglob("*") if x.is_file())[:50],
                            "folder": str(d)})
        return {"folder": str(base), "skills": out}

    def op_skills_write(self, a):
        key = clean_name(a.get("key"), 60)
        d = self.ws / "skills" / key
        d.mkdir(parents=True, exist_ok=True)
        for name, text in (a.get("files") or {}).items():
            base = Path(str(name)).name
            if base.upper() == "SKILL.MD":
                base = "SKILL.md"
            else:
                suffix = Path(base).suffix.lower()
                base = clean_name(Path(base).stem, 60) + (suffix if suffix in (".md", ".json", ".py", ".txt") else ".txt")
            (d / base).write_text(str(text), encoding="utf-8")
        return {"folder": str(d)}

    def op_skills_read(self, a):
        key = clean_name(a.get("key"), 60)
        name = Path(str(a.get("file") or "")).name
        f = self.ws / "skills" / key / name
        if not name or not f.is_file():
            raise ValueError('the skill "%s" has no file "%s"' % (key, name))
        return {"text": f.read_text(encoding="utf-8", errors="replace")[:200000], "path": str(f)}

    def op_skills_delete(self, a):
        key = clean_name(a.get("key"), 60)
        d = self.ws / "skills" / key
        if d.is_dir():
            dest = self.ws / "skills" / "_removed" / ("%s-%s" % (key, time.strftime("%Y%m%d-%H%M%S")))
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(d), str(dest))      # moved aside, never destroyed
            return {"moved_to": str(dest)}
        return {"moved_to": None}

    # ---- updates: a newer Spider zip in your Downloads folder, installed with one click
    def op_update_find(self, a):
        cur = installed_version()
        found = []
        for z in downloads_dir().glob("*.zip"):
            if not re.match(r"(?i)spider", z.name):
                continue
            v = zip_version(z)
            if v:
                found.append({"path": str(z), "name": z.name, "version": v, "newer": vtuple(v) > vtuple(cur),
                              "size": z.stat().st_size, "modified": datetime.datetime.fromtimestamp(z.stat().st_mtime).isoformat(timespec="seconds")})
        found.sort(key=lambda x: (vtuple(x["version"]), x["modified"]), reverse=True)
        return {"current": cur, "folder": str(downloads_dir()), "zips": found[:10]}

    def op_update_apply(self, a):
        # Spider's Settings: Security checks (inside_only) and Updates (keep_setup, backups).
        return apply_update(Path(str(a.get("path") or "")), inside_only=a.get("inside_only") is not False,
                            keep_setup=a.get("keep_setup") is not False, backups=3 if a.get("backups") is None else int(a.get("backups")))

    # ---- which extensions may start this helper (Spider's Settings, Security checks)
    def op_helper_allow(self, a):
        origin = next((x for x in sys.argv[1:] if x.startswith("chrome-extension://")), "")
        caller = origin.split("/")[2] if origin.count("/") >= 3 else ""
        return set_extra_ids(a.get("extra") or [], caller)

    # ---- problem reports
    def op_log_tail(self, a):
        path = self.log_path
        if a.get("which") == "desktop":                 # Spider Desktop's own log (what went wrong when it started)
            path = self.ws / "desktop" / "desktop.log"
        try:
            lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            lines = []
        return {"lines": lines[-int(a.get("lines") or 120):]}

    def op_report_save(self, a):
        name = clean_name(a.get("name") or "spider-report", 80) + ".txt"
        path = self.ws / "reports" / name
        path.write_text(str(a.get("text") or ""), encoding="utf-8")
        return {"path": str(path)}

    def close(self):
        self.bench.stop_all()
        if self.dlink is not None:
            self.dlink.close()                 # the note shows "browser not connected" right away
        try:
            self.op_fixtures_stop({})
            self.op_desktop_test_stop({})
            self.op_desktop_form_stop({})
        except Exception:
            pass


def serve():
    """Native messaging: 4-byte length (native order) + UTF-8 JSON, both ways."""
    if WIN:
        import msvcrt
        msvcrt.setmode(sys.stdin.fileno(), os.O_BINARY)
        msvcrt.setmode(sys.stdout.fileno(), os.O_BINARY)
    inp, out = sys.stdin.buffer, sys.stdout.buffer
    sys.stdout = sys.stderr            # a stray print() must never corrupt the channel
    host = Host(out)
    host.log("started (helper %s, python %s, %s)" % (VERSION, sys.version.split()[0], " ".join(sys.argv[1:2])))
    seq = 0
    try:
        while True:
            raw = inp.read(4)
            if len(raw) < 4:
                break
            n = struct.unpack("=I", raw)[0]
            data = inp.read(n)
            if len(data) < n:
                break
            try:
                msg = json.loads(data.decode("utf-8"))
            except Exception:
                host.send({"id": None, "ok": False, "error": "could not read the message"})
                continue
            seq += 1
            if isinstance(msg, dict):
                msg["_seq"] = seq           # 3.4.0: the order they arrived in (desktop.release stops what came before it)
            threading.Thread(target=host.handle, args=(msg,), daemon=True).start()
    finally:
        host.close()
        host.log("stopped")


# ---------------------------------------------------------------------- updates
def install_root():
    return Path(os.environ.get("SPIDER_UPDATE_ROOT") or HERE.parent)


def downloads_dir():
    return Path(os.environ.get("SPIDER_DOWNLOADS") or (Path.home() / "Downloads"))


def vtuple(v):
    return tuple(int(x) for x in re.findall(r"\d+", str(v))[:4]) or (0,)


def installed_version():
    m = read_json(install_root() / "extension" / "manifest.json", {})
    return m.get("version", "0")


def zip_version(path):
    try:
        with zipfile.ZipFile(path) as z:
            names = [n for n in z.namelist() if n.endswith("extension/manifest.json")]
            if not names:
                return None
            m = json.loads(z.read(sorted(names, key=len)[0]).decode("utf-8-sig"))
            return m.get("version") if m.get("name") == "Spider" else None
    except Exception:
        return None


# Made on this PC by "install" (PART 5): your Python's path and your Spider's ID. An update never
# overwrites them, or the helper would point at someone else's Python and say "set up for another copy".
MACHINE_FILES = ("helper/" + HOST + ".json", "helper/spider_helper.bat", "helper/spider_helper.sh", "helper/allowed_extra_ids.json")
MACHINE_NAMES = {f.split("/")[-1] for f in MACHINE_FILES}
EXTRA_IDS_FILE = HERE / "allowed_extra_ids.json"


def load_extra():
    """Spider's Settings, Security checks: other extensions you let use the helper, and where install registered it."""
    try:
        v = json.loads(EXTRA_IDS_FILE.read_text(encoding="utf-8"))
        return v if isinstance(v, dict) else {}
    except (OSError, ValueError):
        return {}


def set_extra_ids(extra, caller=""):
    """Write the extensions allowed to start the helper into its browser registration: Spider's own (from
    install, and the copy that is asking) plus the ones you added in Settings. The browser reads the list
    when it next starts the helper. Edge and Chrome need each extension named: there is no "any"."""
    extra = sorted({str(x).strip().lower() for x in (extra or []) if re.fullmatch(r"[a-p]{32}", str(x).strip().lower())})
    side = load_extra()
    before = set(side.get("extra") or [])
    main = HERE / (HOST + ".json")
    try:
        m = json.loads(main.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raise RuntimeError("the helper is not set up on this PC yet (run install first)")
    have = [o.split("/")[2] for o in m.get("allowed_origins", []) if o.startswith("chrome-extension://") and o.count("/") >= 3]
    base = {i for i in have if i not in before}
    if caller:
        base.add(caller)
    allowed = sorted(base | set(extra))
    origins = ["chrome-extension://%s/" % i for i in allowed]
    changed = origins != m.get("allowed_origins")
    paths = [main] + [Path(p) for p in side.get("copies") or [] if Path(p) != main]
    if not WIN:
        paths += [d / (HOST + ".json") for d in manifest_dirs([]) if d / (HOST + ".json") not in paths]
    wrote = []
    for p in paths:
        try:
            mm = json.loads(p.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if mm.get("name") != HOST:
            continue
        if mm.get("allowed_origins") != origins:
            mm["allowed_origins"] = origins
            write_json(p, mm)
        wrote.append(str(p))
    write_json(EXTRA_IDS_FILE, dict(side, extra=extra, at=now()))
    return {"allowed": allowed, "extra": extra, "changed": changed, "files": wrote}


def apply_update(zpath, inside_only=True, keep_setup=True, backups=3):
    """Install a Spider zip over this installation. As Spider ships: checked, with a backup, never outside
    the folder, and this PC's own setup kept. Spider's Settings can change each of those:
    inside_only (Security checks), keep_setup and backups (Updates)."""
    if not zpath.is_file() or zpath.suffix.lower() != ".zip":
        raise ValueError("that is not a zip file")
    new = zip_version(zpath)
    if not new:
        raise ValueError("that zip is not a Spider version")
    root = install_root()
    old = installed_version()
    with zipfile.ZipFile(zpath) as z:
        names = z.namelist()
        man = sorted((n for n in names if n.endswith("extension/manifest.json")), key=len)[0]
        prefix = man[: -len("extension/manifest.json")]          # usually "Spider2/"
        members = []
        for n in names:
            if not n.startswith(prefix) or n.endswith("/"):
                continue
            rel = n[len(prefix):]
            parts = Path(rel).parts
            if not rel:
                continue
            outside = rel.startswith(("/", "\\")) or ".." in parts or ":" in rel
            if outside and inside_only:
                raise ValueError("the zip has a file that would go outside the Spider folder: %s "
                                 "(Settings, Security checks: updates only write inside Spider's own folders)" % n)
            if inside_only and parts[0] not in ("extension", "helper", "tests", "tools", "site") and len(parts) > 1:
                continue
            if keep_setup and rel.replace("\\", "/") in MACHINE_FILES and (root / rel).exists():
                continue                                              # this PC's own: kept (Settings, Updates)
            members.append((n, rel))
        backup = None
        if backups > 0:
            backup = root / "backup" / ("%s-%s" % (old, time.strftime("%Y%m%d-%H%M%S")))
            for sub in ("extension", "helper"):
                if (root / sub).is_dir():
                    shutil.copytree(root / sub, backup / sub, ignore=shutil.ignore_patterns("__pycache__"))
        # Read and CRC-check all members before touching installed files. Publish
        # the manifest last. This rolls back caught errors, not power loss.
        stage = Path(tempfile.mkdtemp(prefix=".spider-update-", dir=root))
        retain = False
        plan, written, targets = [], [], set()
        try:
            for i, (n, rel) in enumerate(sorted(members, key=lambda item: item[0] == man)):
                dest = root / rel
                target = dest.resolve()
                if inside_only and root.resolve() not in target.parents:
                    raise ValueError("update destination outside Spider: %s" % rel)
                if target in targets:
                    raise ValueError("duplicate update destination: %s" % rel)
                targets.add(target)
                incoming = stage / ("%s.new" % i)
                with z.open(n) as src, open(incoming, "wb") as out:
                    shutil.copyfileobj(src, out)
                original = None
                if dest.exists():
                    original = stage / ("%s.old" % i)
                    shutil.copy2(dest, original)
                plan.append((dest, incoming, original))
            with open(stage / "paths.json", "w", encoding="utf-8") as out:
                json.dump([str(dest) for dest, _, _ in plan], out)
            for dest, incoming, original in plan:
                dest.parent.mkdir(parents=True, exist_ok=True)
                os.replace(incoming, dest)
                written.append((dest, original))
        except Exception as failure:
            unrestored = []
            for dest, original in reversed(written):
                try:
                    if original is None:
                        dest.unlink()
                    else:
                        os.replace(original, dest)
                except OSError:
                    unrestored.append(str(dest))
            if unrestored:
                retain = True
                raise RuntimeError("Update failed and rollback is incomplete. Stop Spider. "
                                   "Recovery copies in %s. Check %s" % (stage, unrestored)) from failure
            raise
        finally:
            if not retain:
                shutil.rmtree(stage, ignore_errors=True)
    olds = sorted((root / "backup").iterdir()) if (root / "backup").is_dir() else []
    if backups > 0:
        for d in olds[:-backups]:                                 # keep the newest ones (Settings, Updates)
            shutil.rmtree(d, ignore_errors=True)
    return {"from": old, "to": new, "files": len(members), "backup": str(backup) if backup else "", "root": str(root)}


# ---------------------------------------------------------------------- install
def ext_id_for_path(p):
    """The ID Edge/Chrome gives an extension loaded with "Load unpacked" from folder p."""
    p = os.path.abspath(str(p))
    if WIN:
        if len(p) >= 2 and p[1] == ":":
            p = p[0].upper() + p[1:]
        data = p.encode("utf-16-le")
    else:
        data = os.path.realpath(p).encode("utf-8")
    h = hashlib.sha256(data).hexdigest()[:32]
    return "".join(chr(ord("a") + int(c, 16)) for c in h)


def browser_roots():
    if WIN:
        la = Path(os.environ.get("LOCALAPPDATA", ""))
        return [la / "Microsoft" / "Edge" / "User Data", la / "Google" / "Chrome" / "User Data",
                la / "Chromium" / "User Data"]
    if sys.platform == "darwin":
        a = Path.home() / "Library" / "Application Support"
        return [a / "Microsoft Edge", a / "Google" / "Chrome", a / "Chromium"]
    c = Path.home() / ".config"
    return [c / "microsoft-edge", c / "google-chrome", c / "chromium", c / "google-chrome-for-testing"]


def is_spider(folder):
    try:
        m = json.loads((Path(folder) / "manifest.json").read_text(encoding="utf-8"))
        return m.get("name") == "Spider" and "side_panel" in m
    except Exception:
        return False


def scan_profiles(extra_profile_dirs=()):
    """Spider IDs found in the browsers' own settings files (any folder you loaded Spider from)."""
    found = set()
    dirs = []
    for root in browser_roots():
        if root.is_dir():
            dirs += [d for d in root.iterdir() if d.is_dir() and (d / "Preferences").exists()]
    for d in extra_profile_dirs:
        d = Path(d)
        if d.is_dir():
            dirs += [d] + [x for x in d.iterdir() if x.is_dir() and (x / "Preferences").exists()]
    for d in dirs:
        for fn in ("Secure Preferences", "Preferences"):
            data = read_json(d / fn, {})
            settings = ((data.get("extensions") or {}).get("settings") or {}) if isinstance(data, dict) else {}
            for ext_id, s in settings.items():
                path = isinstance(s, dict) and s.get("path")
                if path and re.match(r"^[a-p]{32}$", ext_id) and is_spider(path):
                    found.add(ext_id)
    return found


def manifest_dirs(profile_dirs):
    if WIN:
        return []
    out = [Path(d) / "NativeMessagingHosts" for d in profile_dirs]
    roots = [r for r in browser_roots() if r.is_dir()] or browser_roots()[:2]
    out += [r / "NativeMessagingHosts" for r in roots]
    return out


REG_KEYS = [r"Software\Microsoft\Edge\NativeMessagingHosts", r"Software\Google\Chrome\NativeMessagingHosts",
            r"Software\Chromium\NativeMessagingHosts"]


def install(args):
    ids = set(args.id or [])
    side = load_extra()
    ids |= set(side.get("extra") or [])          # extensions you allowed in Spider's Settings (Security checks)
    ext = HERE.parent / "extension"
    if is_spider(ext):
        ids.add(ext_id_for_path(ext))
    ids |= scan_profiles(args.profile_dir or [])
    py = Path(sys.executable)
    if py.name.lower() == "pythonw.exe" and (py.parent / "python.exe").exists():
        py = py.parent / "python.exe"
    if WIN:
        launcher = HERE / "spider_helper.bat"
        text = '@echo off\r\n"%s" -u "%s" %%*\r\n' % (py, Path(__file__).resolve())
        try:
            launcher.write_bytes(text.encode("oem"))
        except (UnicodeEncodeError, LookupError):
            launcher.write_bytes(text.encode("utf-8"))
    else:
        launcher = HERE / "spider_helper.sh"
        launcher.write_text('#!/bin/sh\nexec "%s" -u "%s" "$@"\n' % (py, Path(__file__).resolve()), encoding="utf-8")
        launcher.chmod(0o755)
    manifest = {"name": HOST, "description": "Spider helper (Python workbench, desktop, self-test)",
                "path": str(launcher), "type": "stdio",
                "allowed_origins": ["chrome-extension://%s/" % i for i in sorted(ids)]}
    mpath = HERE / (HOST + ".json")
    write_json(mpath, manifest)
    where = []
    if WIN:
        import winreg
        for k in REG_KEYS:
            key = winreg.CreateKey(winreg.HKEY_CURRENT_USER, k + "\\" + HOST)
            winreg.SetValueEx(key, "", 0, winreg.REG_SZ, str(mpath))
            winreg.CloseKey(key)
            where.append("HKCU\\" + k + "\\" + HOST)
    else:
        for d in manifest_dirs(args.profile_dir or []):
            try:
                d.mkdir(parents=True, exist_ok=True)
                write_json(d / (HOST + ".json"), manifest)
                where.append(str(d))
            except Exception:
                pass
    copies = [str(Path(w) / (HOST + ".json")) for w in where if not w.startswith("HKCU")]
    write_json(EXTRA_IDS_FILE, dict(side, copies=copies, at=now()))
    ws = workspace()
    print("Spider helper is set up.")
    print("  Python:      %s (%s)" % (py, sys.version.split()[0]))
    print("  Workspace:   %s" % ws)
    print("  Spider IDs:  %s" % (", ".join(sorted(ids)) or "NONE FOUND"))
    print("  Registered:  %s" % ("; ".join(where) or "nowhere"))
    if not ids:
        print("\nSpider's ID was not found. Open Spider's panel, click 'Helper', copy the install")
        print("command shown there (it includes the ID) and run it.")
    else:
        print("\nNow close Spider's panel and open it again. The footer should say: Helper ready.")
    return 0


def uninstall(args):
    if WIN:
        import winreg
        for k in REG_KEYS:
            try:
                winreg.DeleteKey(winreg.HKEY_CURRENT_USER, k + "\\" + HOST)
            except OSError:
                pass
    else:
        for d in manifest_dirs(args.profile_dir or []):
            try:
                (d / (HOST + ".json")).unlink()
            except OSError:
                pass
    for f in (HOST + ".json", "spider_helper.bat", "spider_helper.sh"):
        try:
            (HERE / f).unlink()
        except OSError:
            pass
    print("Spider helper removed. (Your workspace folder %s was left alone.)" % workspace())
    return 0


def status(args):
    m = read_json(HERE / (HOST + ".json"), None)
    print("Helper %s, Python %s at %s" % (VERSION, sys.version.split()[0], sys.executable))
    print("Workspace: %s" % workspace())
    if not m:
        print("NOT SET UP: run  python \"%s\" install" % Path(__file__).resolve())
        return 1
    print("Manifest: %s" % (HERE / (HOST + ".json")))
    print("Allowed Spider IDs: %s" % ", ".join(o.split("/")[2] for o in m.get("allowed_origins", [])))
    if WIN:
        import winreg
        for k in REG_KEYS:
            try:
                key = winreg.OpenKey(winreg.HKEY_CURRENT_USER, k + "\\" + HOST)
                print("  %s -> %s" % (k.split("\\")[1], winreg.QueryValue(key, None)))
                winreg.CloseKey(key)
            except OSError:
                print("  %s -> (not registered)" % k.split("\\")[1])
    return 0


def selfcheck(args):
    """A quick check of the workbench without the browser."""
    ws = workspace()
    b = Workbench(ws)
    r = b.run({"code": "print('TOTAL=%d' % sum(range(1, 101)))", "name": "helper_check", "expect": "TOTAL=5050"})
    print("python run:   %s (exit %s, %.2fs) -> %s" % (r["run"], r["exit_code"], r["seconds"], "PASS" if r["passed"] else "FAIL"))
    req = check_requirements(["json", "spider_no_such_module"], [])
    ok_req = req["python_modules"]["json"]["found"] and not req["python_modules"]["spider_no_such_module"]["found"]
    print("requirements: %s" % ("PASS" if ok_req else "FAIL"))
    lines, prev = [], GENESIS
    for i, s in enumerate(["first", "second"], 1):
        body = "|".join([str(i), now(), "SPIDER", "NOTE", s, prev])
        h = hashlib.sha256(body.encode()).hexdigest()
        lines.append("SILK|%s|%s" % (body, h))
        prev = h
    good = verify_silk("\n".join(lines))["ok"]
    bad = not verify_silk("\n".join(lines).replace("second", "SECOND"))["ok"]
    print("silk check:   %s" % ("PASS" if good and bad else "FAIL"))
    print("desktop:      %s" % ("available" if Desktop().ok else "not available (%s)" % Desktop().why))
    return 0 if r["passed"] and ok_req and good and bad else 1


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if argv and argv[0] in ("install", "uninstall", "status", "test"):
        ap = argparse.ArgumentParser(prog="spider_helper.py")
        ap.add_argument("cmd")
        ap.add_argument("--id", action="append", help="Spider's extension ID (shown in Spider's panel)")
        ap.add_argument("--profile-dir", action="append", help="a browser profile folder (advanced)")
        a = ap.parse_args(argv)
        return {"install": install, "uninstall": uninstall, "status": status, "test": selfcheck}[a.cmd](a)
    serve()            # started by the browser: chrome-extension://<id>/ [--parent-window=...]
    return 0


if __name__ == "__main__":
    sys.exit(main())
