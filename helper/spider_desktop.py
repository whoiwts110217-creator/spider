#!/usr/bin/env python3
"""Spider Desktop -- Spider on your desktop: a small spider you can click, a note
Spider writes to you, and a box where you write back.

  * Only what you type into THIS window's box and send is a message to Spider.
    Text in other programs or on web pages never is.
  * It talks to Spider in the browser through the Spider helper, over a local
    pipe that only your Windows account can open. Both sides prove they know
    a secret key (SpiderWorkspace/desktop/desktop.key) before anything else is
    said. Nothing listens on the network.
  * Every message, reply, STOP and connection is written to a hash-chained
    ledger (SpiderWorkspace/desktop/desktop_silk.txt), in the same format as
    Spider's silk, so the helper can check it independently.
  * It runs no programs and no commands. Desktop actions (clicks, typing,
    Python) stay in the helper, and each one still asks you first in Spider.

Standard library only (tkinter). The helper opens it when the Spider panel
starts; you can also double-click "Spider Desktop.pyw".

  python spider_desktop.py            open it (or bring the one that runs forward)
  python spider_desktop.py --verify   check its ledger
"""

import datetime
import hashlib
import hmac
import json
import os
import platform
import queue
import sys
import threading
import time
from multiprocessing.connection import Client, Listener
from pathlib import Path

VERSION = "1.2.2"
WIN = os.name == "nt"
GENESIS = "0" * 64
LOCAL_REPLY = "Yes. I received your message through the desktop interface."
MAX_MSG = 1 << 20
FRESH_S = 15                     # the browser counts as connected if it was heard from this recently
WM_HOTKEY = 0x0312               # Windows: a desktop key was pressed
WM_KEYS_SETTING = 0x8001         # Windows (WM_APP + 1): "Desktop keys" changed, take or let go of the keys


# ---------------------------------------------------------------- places and the key
def now():
    return datetime.datetime.now().astimezone().isoformat(timespec="seconds")


def workspace():
    return Path(os.environ.get("SPIDER_WORKSPACE") or (Path.home() / "SpiderWorkspace"))


def load_note_settings():
    """The note's own settings, as Spider's Settings page last sent them (or none yet)."""
    try:
        v = json.loads((desk_dir() / "note_settings.json").read_text(encoding="utf-8"))
        return v if isinstance(v, dict) else {}
    except (OSError, ValueError):
        return {}


def save_note_settings(cfg):
    try:
        (desk_dir() / "note_settings.json").write_text(json.dumps(cfg, sort_keys=True), encoding="utf-8")
    except OSError:
        pass


def desk_dir():
    d = workspace() / "desktop"
    d.mkdir(parents=True, exist_ok=True)
    if not WIN:
        try:
            os.chmod(d, 0o700)
        except OSError:
            pass
    return d


def secret():
    """The shared key: made once, kept in your own profile folder. The helper and
    Spider Desktop may both start at the same moment the very first time: only one
    of them can create the file, and the other reads what it wrote."""
    p = desk_dir() / "desktop.key"
    for _ in range(40):
        try:
            k = p.read_text(encoding="ascii").strip()
            if len(k) >= 64:
                return k.encode("ascii")
        except OSError:
            pass
        try:
            fd = os.open(str(p), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        except FileExistsError:
            time.sleep(0.05)                 # the other one is writing it right now
            continue
        k = os.urandom(32).hex()
        with os.fdopen(fd, "w", encoding="ascii") as f:
            f.write(k)
        return k.encode("ascii")
    raise RuntimeError("could not read Spider Desktop's key file %s" % p)


def address():
    """A Windows named pipe (only your account may open it), or a socket file elsewhere."""
    if WIN:
        who = (os.environ.get("USERNAME", "") + "|" + str(workspace())).lower().encode("utf-8")
        return r"\\.\pipe\spider-desktop-" + hashlib.sha256(who).hexdigest()[:16]
    return str(desk_dir() / "link.sock")


def family():
    return "AF_PIPE" if WIN else "AF_UNIX"


# ---------------------------------------------------------------- the link: JSON only, never pickle
def send(conn, obj):
    conn.send_bytes(json.dumps(obj, ensure_ascii=False).encode("utf-8"))


def recv(conn, timeout=None):
    if timeout is not None and not conn.poll(timeout):
        raise TimeoutError("no answer in %ss" % timeout)
    return json.loads(conn.recv_bytes(MAX_MSG).decode("utf-8"))


def _mac(key, nonce, side):
    return hmac.new(key, nonce + side, hashlib.sha256).hexdigest()


def _hex32(v):
    try:
        b = bytes.fromhex(str(v or ""))
    except ValueError:
        return b""
    return b if len(b) == 32 else b""


def handshake_server(conn, key, timeout=5, need_key=True):
    """Each side proves it knows the key, without sending it. Returns None when the other side proved it.

    need_key=False (Spider's Settings, Security checks: "The desktop note only talks to programs that know
    its secret key" switched off): a program that can't prove it is let in as well. Then this returns
    {"keyless": True, "first": its first message, if that was not a proof}."""
    mine = os.urandom(32)
    send(conn, {"t": "challenge", "nonce": mine.hex(), "app": "spider-desktop", "version": VERSION,
                "key": "needed" if need_key else "optional"})
    m = recv(conn, timeout)
    if m.get("t") == "proof" and hmac.compare_digest(str(m.get("mac", "")), _mac(key, mine, b"client")):
        theirs = _hex32(m.get("nonce"))
        if not theirs:
            raise PermissionError("bad challenge")
        send(conn, {"t": "proof", "mac": _mac(key, theirs, b"server")})
        return None
    if need_key:
        send(conn, {"t": "refused"})
        raise PermissionError("the other side does not know Spider's desktop key")
    send(conn, {"t": "welcome", "keyless": True, "app": "spider-desktop", "version": VERSION})
    return {"keyless": True, "first": None if m.get("t") == "proof" else m}


def handshake_client(conn, key, timeout=5, need_key=True):
    """need_key=False (the same setting): also accept a note that cannot prove it knows the key."""
    m = recv(conn, timeout)
    if m.get("t") != "challenge" or (need_key and m.get("app") != "spider-desktop"):
        raise PermissionError("that is not Spider Desktop")
    mine = os.urandom(32)
    send(conn, {"t": "proof", "mac": _mac(key, _hex32(m.get("nonce")), b"client"), "nonce": mine.hex()})
    a = recv(conn, timeout)
    if a.get("t") == "proof" and hmac.compare_digest(str(a.get("mac", "")), _mac(key, mine, b"server")):
        return m
    if need_key:
        raise PermissionError("Spider Desktop could not prove it knows the key")
    return dict(m, keyless=True)


def connect(timeout=5, need_key=True):
    """Open an authenticated link to the Spider Desktop that runs now (raises if none)."""
    conn = Client(address(), family())
    try:
        info = handshake_client(conn, secret(), timeout, need_key)
    except Exception:
        conn.close()
        raise
    return conn, info


# ---------------------------------------------------------------- the ledger (silk format)
def clean(text, limit=400):
    t = " ".join(str("" if text is None else text).replace("|", "/").split())
    if len(t) > limit:
        t = t[:limit - 3] + "..."
    return t or "-"


class Ledger:
    """Append-only, hash-chained: SILK|seq|time|actor|kind|summary|prev|hash."""
    KINDS = ("INTENT", "RESULT", "DECISION", "NOTE", "SYSTEM")

    def __init__(self, path):
        self.path = Path(path)
        self.lock = threading.Lock()
        self.seq, self.prev = 0, GENESIS
        try:
            with open(self.path, "rb") as f:
                f.seek(0, 2)
                f.seek(max(0, f.tell() - 8192))
                lines = [x for x in f.read().decode("utf-8", "replace").splitlines() if x.startswith("SILK|")]
            if lines:
                p = lines[-1].split("|")
                self.seq, self.prev = int(p[1]), p[7]
        except (OSError, ValueError, IndexError):
            pass

    def append(self, actor, kind, summary):
        assert kind in self.KINDS
        with self.lock:
            seq, ts, s = self.seq + 1, now(), clean(summary)
            h = hashlib.sha256("|".join([str(seq), ts, actor, kind, s, self.prev]).encode("utf-8")).hexdigest()
            with open(self.path, "a", encoding="utf-8", newline="\n") as f:
                f.write("SILK|%d|%s|%s|%s|%s|%s|%s\n" % (seq, ts, actor, kind, s, self.prev, h))
            self.seq, self.prev = seq, h
            return seq


def verify(text):
    prev, n = GENESIS, 0
    for i, line in enumerate(str(text or "").splitlines(), 1):
        if not line.strip():
            continue
        p = line.split("|")
        if len(p) != 8 or p[0] != "SILK" or not p[1].isdigit() or int(p[1]) != n + 1 or p[6] != prev:
            return {"ok": False, "at": i, "msg": "line %d is broken or out of order" % i}
        if hashlib.sha256("|".join(p[1:7]).encode("utf-8")).hexdigest() != p[7]:
            return {"ok": False, "at": i, "msg": "entry %s was edited" % p[1]}
        prev, n = p[7], n + 1
    return {"ok": True, "count": n, "msg": "OK: %d entries, chain intact" % n}


# ---------------------------------------------------------------- facts about this PC (checked, not assumed)
def where_words():
    """What the note says about where it is: checked on this PC, never assumed."""
    if not WIN:
        return "THIS %s DESKTOP" % (platform.system().upper() or "COMPUTER'S")
    maker = ""
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DESCRIPTION\System\BIOS") as k:
            maker = str(winreg.QueryValueEx(k, "SystemManufacturer")[0])
    except Exception:
        maker = ""
    hp = maker.upper().startswith("HP") or "HEWLETT" in maker.upper()
    return "YOUR HP WINDOWS DESKTOP" if hp else "YOUR WINDOWS DESKTOP"


def dpi_aware():
    if not WIN:
        return
    import ctypes
    try:
        ctypes.WinDLL("shcore").SetProcessDpiAwareness(1)
    except Exception:
        try:
            ctypes.WinDLL("user32").SetProcessDPIAware()
        except Exception:
            pass


# ---------------------------------------------------------------- the window
COL = {"bg": "#0b1020", "panel": "#121a33", "line": "#26335c", "text": "#f1f5ff", "muted": "#93a4c8",
       "blue": "#4dabf7", "gold": "#ffd43b", "red": "#e03131", "green": "#51cf66", "yellow": "#fcc419", "gray": "#868e96"}
STATES = {"listening": ("#51cf66", "listening: ready for your message"), "thinking": ("#4dabf7", "thinking"),
          "working": ("#ff922b", "working"), "waiting": ("#fcc419", "waiting for you"), "error": ("#ff6b6b", "something went wrong"),
          "stopped": ("#ff6b6b", "stopped"), "paused": ("#b197fc", "paused: Resume carries on")}


class App:
    def __init__(self, listener):
        import tkinter as tk
        self.tk = tk
        self.listener = listener
        self.key = secret()
        self.q = queue.Queue()
        self.links = {}               # n -> {"conn", "lock", "hello", "pinged"}
        self.n = 0
        self.mid = 0
        self.browser = None           # the latest status heartbeat from Spider in the browser
        self.browser_at = 0.0
        self.pending = {}             # message id -> when it went to the brain
        self.stop_at = 0.0
        self.greeted = False
        self.lines = []               # what the conversation shows, for the read-only state view
        self.error = ""
        self.hotkeys = None
        self.cfg = load_note_settings()   # Spider's Settings page: "Spider on your desktop" (kept for the next start)
        self.keys_note = None
        self.placed = False               # put in your corner yet? (after that only a new corner moves it)
        self.hotkey_tid = None            # Windows: the thread that holds the desktop keys
        self.ledger = Ledger(desk_dir() / "desktop_silk.txt")
        self.ledger.append("DESKTOP", "SYSTEM", "START Spider Desktop %s pid=%d python=%s on %s" % (
            VERSION, os.getpid(), sys.version.split()[0], platform.platform()))
        self.root = tk.Tk()
        self.root.title("Spider \u2192 Owner")
        self.build_note()
        self.build_bubble()
        self.render()
        threading.Thread(target=self.accept_loop, daemon=True).start()
        if WIN:
            threading.Thread(target=self.hotkey_loop, daemon=True).start()
        self.apply_config(self.cfg, record=False)
        self.root.after(120, self.pump)
        self.root.after(1000, self.tick)

    # ---- building
    def build_note(self):
        tk, r = self.tk, self.root
        r.configure(bg=COL["bg"])
        r.protocol("WM_DELETE_WINDOW", self.hide)
        r.attributes("-topmost", True)
        w, h = 470, 600
        sw, sh = r.winfo_screenwidth(), r.winfo_screenheight()
        h = min(h, sh - 80)
        r.geometry("%dx%d+%d+%d" % (w, h, max(0, sw - w - 110), max(0, sh - h - 70)))   # bottom right, left of the spider
        r.minsize(380, 420)
        f = ("Segoe UI", 10)
        top = tk.Frame(r, bg=COL["bg"])
        top.pack(fill="x", padx=12, pady=(10, 2))
        tk.Label(top, text="SPIDER \u2192 OWNER", fg=COL["gold"], bg=COL["bg"], font=("Segoe UI", 13, "bold")).pack(side="left")
        self.dot = tk.Canvas(top, width=14, height=14, bg=COL["bg"], highlightthickness=0)
        self.dot.pack(side="right", padx=(6, 0))
        self.state_lbl = tk.Label(top, text="", fg=COL["muted"], bg=COL["bg"], font=f)
        self.state_lbl.pack(side="right")
        self.who = tk.Label(r, text="You are talking to SPIDER DESKTOP on %s (this computer)." % platform.node(),
                            fg=COL["text"], bg=COL["bg"], font=f, anchor="w", justify="left")
        self.who.pack(fill="x", padx=12)
        grid = tk.Frame(r, bg=COL["panel"], highlightbackground=COL["line"], highlightthickness=1)
        grid.pack(fill="x", padx=12, pady=6)
        self.facts = {}
        for i, (k, name) in enumerate((("desktop", "Desktop connection"), ("browser", "Browser connection"),
                                       ("brain", "Spider's brain"), ("task", "Current task"))):
            tk.Label(grid, text=name, fg=COL["muted"], bg=COL["panel"], font=("Segoe UI", 9), anchor="w").grid(row=i, column=0, sticky="nw", padx=(8, 6), pady=1)
            v = tk.Label(grid, text="", fg=COL["text"], bg=COL["panel"], font=("Segoe UI", 9), anchor="w", justify="left", wraplength=300)
            v.grid(row=i, column=1, sticky="w", pady=1)
            self.facts[k] = v
        box = tk.Frame(r, bg=COL["bg"])           # packed last (below): it takes the room the controls leave
        self.text = tk.Text(box, wrap="word", bg=COL["panel"], fg=COL["text"], insertbackground=COL["text"], relief="flat",
                            font=("Segoe UI", 10), height=11, padx=8, pady=6, highlightthickness=1, highlightbackground=COL["line"])
        sb = tk.Scrollbar(box, command=self.text.yview)
        self.text.configure(yscrollcommand=sb.set, state="disabled")
        sb.pack(side="right", fill="y")
        self.text.pack(side="left", fill="both", expand=True)
        for tag, color, font in (("spider", COL["gold"], ("Segoe UI", 10, "bold")), ("owner", COL["blue"], ("Segoe UI", 10, "bold")),
                                 ("brain", "#da77f2", ("Segoe UI", 10, "bold")), ("browser", COL["green"], ("Segoe UI", 10, "bold")),
                                 ("sys", COL["muted"], ("Segoe UI", 9)), ("body", COL["text"], ("Segoe UI", 10)),
                                 ("hello", COL["gold"], ("Segoe UI", 11, "bold"))):
            self.text.tag_configure(tag, foreground=color, font=font)
        # A card from Spider in the browser (Allow / Skip / Stop, a question, a choice). Hidden when there is none.
        self.cardbox = tk.Frame(r, bg=COL["panel"], highlightthickness=2, highlightbackground=COL["yellow"])
        self.card = None
        self.card_btns = {}
        to = tk.Frame(r, bg=COL["bg"])

        self.to_frame = to
        tk.Label(to, text="Send to:", fg=COL["muted"], bg=COL["bg"], font=("Segoe UI", 9)).grid(row=0, column=0, sticky="nw", padx=(0, 4))
        self.to = tk.StringVar(value="desktop")
        self.radios = {}
        for i, (val, txt) in enumerate((("desktop", "Spider Desktop: answers here, on this PC (no AI)"),
                                        ("brain", "Spider's brain: your AI, through Spider in the browser"),
                                        ("task", "Spider, do it: a task (asks your OK at each step)"))):
            self.radios[val] = tk.Radiobutton(to, text=txt, value=val, variable=self.to, fg=COL["text"], bg=COL["bg"], selectcolor=COL["panel"],
                                              activebackground=COL["bg"], activeforeground=COL["text"], font=("Segoe UI", 9), anchor="w")
            self.radios[val].grid(row=i, column=1, sticky="w")
        row = tk.Frame(r, bg=COL["bg"])

        self.entry = tk.Entry(row, bg="#060b18", fg=COL["text"], insertbackground=COL["text"], relief="flat", font=f,
                              highlightthickness=1, highlightbackground=COL["line"], highlightcolor=COL["blue"])
        self.entry.pack(side="left", fill="x", expand=True, ipady=5)
        self.entry.bind("<Return>", lambda e: self.send_owner())
        self.send_btn = tk.Button(row, text="Send", command=self.send_owner, bg=COL["blue"], fg="#00111f", relief="flat",
                                  font=("Segoe UI", 10, "bold"), padx=12)
        self.send_btn.pack(side="left", padx=(6, 0))
        bottom = tk.Frame(r, bg=COL["bg"])

        self.stop_btn = tk.Button(bottom, text="\u25a0  STOP everything", command=lambda: self.stop("the STOP button"),
                                  bg=COL["red"], fg="white", activebackground="#c92a2a", relief="flat", font=("Segoe UI", 10, "bold"), padx=10)
        self.stop_btn.pack(side="left")
        self.pause_btn = tk.Button(bottom, text="\u23f8 Pause", command=self.pause_or_resume, bg=COL["panel"], fg=COL["text"],
                                   relief="flat", font=f, padx=10)
        self.pause_btn.pack(side="left", padx=(6, 0))
        tk.Button(bottom, text="Hide", command=self.hide, bg=COL["panel"], fg=COL["text"], relief="flat", font=f, padx=10).pack(side="left", padx=6)
        self.keys_lbl = tk.Label(bottom, text="", fg=COL["muted"], bg=COL["bg"], font=("Segoe UI", 8), justify="left")
        self.keys_lbl.pack(side="left", padx=4)
        r.bind("<Control-Alt-End>", lambda e: self.stop("Ctrl+Alt+End"))
        # The controls always keep their room at the bottom (STOP must never be pushed off the note);
        # the conversation, and a card when there is one, share what is left.
        bottom.pack(side="bottom", fill="x", padx=12, pady=(0, 10))
        row.pack(side="bottom", fill="x", padx=12, pady=6)
        to.pack(side="bottom", fill="x", padx=12, pady=(6, 0))
        box.pack(fill="both", expand=True, padx=12)

    def build_bubble(self):
        tk = self.tk
        b = self.bubble = tk.Toplevel(self.root)
        b.overrideredirect(True)
        b.attributes("-topmost", True)
        bg = "#010203" if WIN else COL["bg"]
        if WIN:
            try:
                b.attributes("-transparentcolor", bg)
            except Exception:
                pass
        sw, sh = self.root.winfo_screenwidth(), self.root.winfo_screenheight()
        b.geometry("72x72+%d+%d" % (sw - 92, sh - 170))        # bottom right, beside the note
        self.canvas = tk.Canvas(b, width=72, height=72, bg=bg, highlightthickness=0)
        self.canvas.pack()
        self.menu = tk.Menu(b, tearoff=0)
        self.menu.add_command(label="Open the note", command=self.show)
        self.menu.add_command(label="Hide the note", command=self.hide)
        self.menu.add_separator()
        self.menu.add_command(label="\u25a0 STOP everything", command=lambda: self.stop("the spider's menu"))
        self.menu.add_separator()
        self.menu.add_command(label="Quit Spider Desktop", command=self.quit)
        self._drag = None
        self.canvas.bind("<ButtonPress-1>", self._press)
        self.canvas.bind("<B1-Motion>", self._move)
        self.canvas.bind("<ButtonRelease-1>", self._release)
        self.canvas.bind("<Button-3>", lambda e: self.menu.tk_popup(e.x_root, e.y_root))

    def draw_spider(self, color):
        c = self.canvas
        c.delete("all")
        c.create_oval(4, 4, 68, 68, outline=color, width=3)
        for side in (-1, 1):                                  # eight legs
            for i, (dy, ky) in enumerate(((-9, -16), (-3, -6), (3, 6), (9, 16))):
                x0, y0 = 36 + side * 7, 40 + dy * 0.6
                kx = 36 + side * 19
                c.create_line(x0, y0, kx, y0 + ky * 0.55 - 4, 36 + side * 27, y0 + ky, fill="#d0d8ef", width=2, smooth=True)
        c.create_oval(26, 31, 46, 53, fill=color, outline="#0b1020", width=2)       # body
        c.create_oval(30, 20, 42, 32, fill=color, outline="#0b1020", width=2)       # head
        c.create_oval(33, 24, 35, 26, fill="white", outline="")
        c.create_oval(37, 24, 39, 26, fill="white", outline="")

    def _press(self, e):
        self._drag = (e.x_root, e.y_root, self.bubble.winfo_x(), self.bubble.winfo_y(), False)

    def _move(self, e):
        if not self._drag:
            return
        x0, y0, bx, by, _ = self._drag
        dx, dy = e.x_root - x0, e.y_root - y0
        if abs(dx) + abs(dy) > 3:
            self._drag = (x0, y0, bx, by, True)
            self.bubble.geometry("+%d+%d" % (bx + dx, by + dy))

    def _release(self, e):
        moved = self._drag and self._drag[4]
        self._drag = None
        if not moved:
            self.toggle()

    # ---- showing and hiding (never stops anything)
    # ---- your settings (the Settings page in Spider: "Spider on your desktop")
    def setting(self, key, default):
        v = self.cfg.get(key, default)
        return default if v is None else v

    def corner_spots(self, w, h):
        """Where the note (w x h) and the little spider go, for the corner you chose."""
        sw, sh = self.root.winfo_screenwidth(), self.root.winfo_screenheight()
        c = self.setting("noteCorner", "bottom-right")
        right, bottom = c.endswith("right"), c.startswith("bottom")
        nx = max(0, sw - w - 110) if right else 110
        ny = max(0, sh - h - 70) if bottom else 40
        bx = sw - 92 if right else 20
        by = sh - 170 if bottom else 60
        return nx, ny, bx, by

    def apply_config(self, cfg, record=True):
        """Corner, how solid, on top or not, the greeting and the desktop keys."""
        clean = {}
        for k, ok in (("noteCorner", lambda v: v in ("bottom-right", "bottom-left", "top-right", "top-left")),
                      ("noteOpacity", lambda v: isinstance(v, (int, float)) and 40 <= v <= 100),
                      ("noteOnTop", lambda v: isinstance(v, bool)), ("noteGreeting", lambda v: isinstance(v, bool)),
                      ("noteHotkeys", lambda v: isinstance(v, bool)),
                      ("noteNeedsKey", lambda v: isinstance(v, bool)), ("noteOwnerOnly", lambda v: isinstance(v, bool))):
            if k in (cfg or {}) and ok(cfg[k]):
                clean[k] = cfg[k]
        changed = {k: v for k, v in clean.items() if self.cfg.get(k) != v}
        corner = self.setting("noteCorner", "bottom-right")
        self.cfg.update(clean)
        r = self.root
        try:
            r.attributes("-topmost", bool(self.setting("noteOnTop", True)))
            r.attributes("-alpha", max(0.4, min(1.0, float(self.setting("noteOpacity", 100)) / 100.0)))
        except Exception:
            pass
        # Into the corner at the start and when you choose another corner, never otherwise:
        # Spider resends these settings whenever any setting changes, and a note or little
        # spider you dragged somewhere else must stay where you put it.
        if not self.placed or self.setting("noteCorner", "bottom-right") != corner:
            try:
                r.update_idletasks()
                w, h = max(r.winfo_width(), 380), max(r.winfo_height(), 420)
                nx, ny, bx, by = self.corner_spots(w, h)
                r.geometry("+%d+%d" % (nx, ny))
                self.bubble.geometry("+%d+%d" % (bx, by))
                self.placed = True
            except Exception:
                pass
        if not self.setting("noteHotkeys", True):
            self.keys_note = "Desktop keys are off (Spider's Settings)"
        else:
            self.keys_note = None
        if "noteHotkeys" in changed:
            self.keys_setting_changed()
        if record and changed:
            save_note_settings(self.cfg)
            self.ledger.append("DESKTOP", "SYSTEM", "SETTINGS %s" % ", ".join("%s=%s" % kv for kv in sorted(changed.items())))

    def show(self, greet=False):
        self.root.deiconify()
        self.root.lift()
        try:
            self.root.focus_force()
            self.entry.focus_set()
        except Exception:
            pass
        if greet and not self.greeted and self.setting("noteGreeting", True):
            self.greet()

    def hide(self):
        self.root.withdraw()
        self.ledger.append("DESKTOP", "SYSTEM", "NOTE hidden (Spider Desktop keeps running)")

    def toggle(self):
        if self.root.state() == "withdrawn":
            self.show(greet=True)
        else:
            self.hide()

    def greet(self):
        self.greeted = True
        lines = ["HELLO, OWNER. THIS IS SPIDER.", "I AM ADDRESSING YOU DIRECTLY THROUGH %s." % where_words(),
                 "TYPE A MESSAGE BELOW TO COMMUNICATE WITH ME."]
        self.add("hello", "", "\n".join(lines))
        self.ledger.append("DESKTOP", "NOTE", "NOTE TO OWNER :: " + " ".join(lines))

    # ---- the conversation
    def add(self, tag, head, body):
        t = self.text
        t.configure(state="normal")
        if head:
            t.insert("end", head + "\n", tag)
        t.insert("end", body + "\n\n", "hello" if tag == "hello" else ("sys" if tag == "sys" else "body"))
        t.configure(state="disabled")
        t.see("end")
        self.lines.append({"who": tag, "head": head, "text": body})
        del self.lines[:-80]

    def live_link(self):
        """The Spider helper link that last brought news from the browser."""
        best = None
        for n, l in self.links.items():
            if (l.get("hello") or {}).get("who") != "helper":
                continue                     # only the Spider helper carries messages to the browser
            if best is None or l.get("heard", 0) >= self.links[best].get("heard", 0):
                best = n
        return best

    def browser_ok(self):
        return bool(self.browser) and time.time() - self.browser_at < FRESH_S and self.live_link() is not None

    def owner_from_link(self, n, m):
        """A message or task "from you" sent by a program instead of typed in the box. Spider's Settings,
        Security checks: "Only the note's own box speaks for you" decides whether it is taken."""
        text = str(m.get("text") or "").strip()[:4000]
        to = m.get("to") if m.get("to") in ("desktop", "brain", "task") else "brain"
        if not text:
            return
        if self.setting("noteOwnerOnly", True) is not False:
            self.ledger.append("DESKTOP", "SYSTEM", "REFUSED a message as the owner from a program (only the note's box speaks for you)")
            self.add("sys", "", "A program tried to send a message as you. It was not sent: only this box speaks for you "
                                "(Spider's Settings, Security checks).")
            self.link_send(n, {"t": "not-taken", "why": "only the note's own box speaks for the owner (Spider's Settings, Security checks)"})
            return
        self.send_owner(text=text, to=to, via="a program connected to the note")

    def send_owner(self, text=None, to=None, via=None):
        if text is None:
            text = self.entry.get().strip()
            if not text:
                return
            self.entry.delete(0, "end")
            to = self.to.get()
        self.mid += 1
        mid = "d%d-%d" % (os.getpid() % 10000, self.mid)
        self.ledger.append("KEEPER", "NOTE", "MESSAGE %s to=%s %s :: %s" % (mid, to, "sent by " + via if via else "typed in the desktop note", text))
        self.add("owner", "You \u2192 %s%s" % ({"desktop": "Spider Desktop", "brain": "Spider's brain", "task": "Spider (a task)"}[to],
                                             " (sent by %s)" % via if via else ""), text)
        if to == "desktop":
            reply = LOCAL_REPLY
            if text.lower().strip(" ?!.") in ("status", "help"):
                reply += " " + self.status_words()
            self.ledger.append("DESKTOP", "RESULT", "REPLY %s local, no AI :: %s" % (mid, reply))
            self.add("spider", "Spider Desktop \u00b7 local reply (no AI was used)", reply)
            if self.forward({"t": "owner", "id": mid, "to": "desktop", "text": text}):
                self.add("sys", "", "Passing it to Spider in the browser, for its ledger...")
            else:
                self.add("sys", "", "Spider in the browser is not connected, so only this PC's desktop ledger has it.")
            return
        if not self.browser_ok():
            why = ("I can't reach Spider in the browser: it is not connected. Open the Spider panel in Edge or Chrome, "
                   "then send it again. Nothing was sent anywhere.")
            self.ledger.append("DESKTOP", "RESULT", "REPLY %s not sent: browser not connected" % mid)
            self.add("spider", "Spider Desktop \u00b7 local reply (no AI was used)", why)
            return
        if self.forward({"t": "owner", "id": mid, "to": to, "text": text}):
            self.pending[mid] = (time.time(), 3600 if to == "task" else 400)
            if to == "task":
                self.add("sys", "", "Sent to Spider in the browser as a task. Each step asks for your OK, here and in the panel; "
                                    "the result comes back here.")
            else:
                self.add("sys", "", "Sent to Spider in the browser. Its brain (%s) will answer here..." % (self.browser.get("brain") or "your AI"))
        self.render()

    # ---- Pause / Resume (Spider in the browser holds at its next safe point)
    def pause_or_resume(self):
        b = self.browser if self.browser_ok() else None
        if not b:
            self.add("spider", "Spider Desktop \u00b7 local reply (no AI was used)",
                     "Nothing to pause: Spider in the browser is not connected, and this window runs nothing by itself.")
            return
        want = "resume" if b.get("paused") else "pause"
        self.ledger.append("KEEPER", "DECISION", "%s pressed on the desktop" % want.upper())
        if self.forward({"t": want}):
            self.add("sys", "", "Pause sent: Spider in the browser stops at its next safe point. STOP still stops."
                     if want == "pause" else "Resume sent.")

    # ---- cards: the same Allow / Skip / Stop (or question) as in the Spider panel
    def show_card(self, m):
        tk = self.tk
        for w in self.cardbox.winfo_children():
            w.destroy()
        self.card = {"cid": m.get("cid"), "buttons": list(m.get("buttons") or []), "kind": m.get("kind"), "title": m.get("title") or ""}
        self.card_btns = {}
        risky = bool(m.get("risky"))
        self.cardbox.configure(highlightbackground=COL["red"] if risky else COL["yellow"])
        head = m.get("head") or ("Spider asks you" if m.get("kind") == "ask" else "Spider needs your OK")
        tk.Label(self.cardbox, text=head + ("  (a risky step: it always waits for your click)" if risky else ""),
                 fg=COL["red"] if risky else COL["yellow"], bg=COL["panel"], font=("Segoe UI", 9, "bold"), anchor="w").pack(fill="x", padx=8, pady=(6, 0))
        if m.get("title"):
            tk.Label(self.cardbox, text=m["title"], fg=COL["text"], bg=COL["panel"], font=("Segoe UI", 10, "bold"), anchor="w",
                     justify="left", wraplength=400).pack(fill="x", padx=8)
        if m.get("text"):
            tk.Label(self.cardbox, text=m["text"], fg=COL["muted"], bg=COL["panel"], font=("Segoe UI", 9), anchor="w",
                     justify="left", wraplength=400).pack(fill="x", padx=8)
        if m.get("code"):
            code = tk.Text(self.cardbox, height=5, bg="#060b18", fg="#c9f1ff", relief="flat", font=("Consolas", 9), wrap="word")
            code.insert("1.0", m["code"])
            code.configure(state="disabled")
            code.pack(fill="x", padx=8, pady=2)
        self.card_answer = None
        if m.get("input"):
            self.card_answer = tk.Entry(self.cardbox, bg="#060b18", fg=COL["text"], insertbackground=COL["text"], relief="flat",
                                        font=("Segoe UI", 10), highlightthickness=1, highlightbackground=COL["line"])
            self.card_answer.pack(fill="x", padx=8, pady=2, ipady=3)
        row = tk.Frame(self.cardbox, bg=COL["panel"])
        row.pack(fill="x", padx=8, pady=6)
        for label in self.card["buttons"]:
            stop = label.lower() == "stop"
            go = label.lower().startswith(("allow", "send", "run", "i'm", "yes"))
            b = tk.Button(row, text=label, relief="flat", font=("Segoe UI", 9, "bold"), padx=8,
                          bg=COL["red"] if stop else (COL["green"] if go else COL["line"]), fg="white" if stop else ("#04110a" if go else COL["text"]),
                          command=lambda lb=label: self.answer_card(lb))
            b.pack(side="left", padx=(0, 6))
            self.card_btns[label] = b
        self.cardbox.pack(side="bottom", fill="x", padx=12, pady=(6, 0), after=self.to_frame)   # just above "Send to"
        self.ledger.append("SPIDER", "NOTE", "CARD %s shown on the desktop :: %s" % (self.card["cid"], self.card["title"]))
        self.show(greet=False)                      # Spider needs you: the note comes forward

    def answer_card(self, label):
        if not self.card:
            return
        msg = {"t": "answer", "cid": self.card["cid"], "label": label}
        if self.card_answer is not None:
            msg["text"] = self.card_answer.get()
        self.ledger.append("KEEPER", "DECISION", "ANSWER %s \"%s\" pressed on the desktop" % (self.card["cid"], label))
        for b in self.card_btns.values():
            b.configure(state="disabled")
        if not self.forward(msg):
            self.add("spider", "Spider Desktop \u00b7 local reply (no AI was used)", "Spider in the browser is not connected, so that click went nowhere.")
            self.hide_card()

    def hide_card(self, cid=None):
        if self.card and (cid is None or cid == self.card.get("cid")):
            self.card = None
            self.card_btns = {}
            self.cardbox.pack_forget()

    def forward(self, obj):
        n = self.live_link()
        if n is None:
            return False
        return self.link_send(n, obj)

    def link_send(self, n, obj):
        l = self.links.get(n)
        if not l:
            return False
        try:
            with l["lock"]:
                send(l["conn"], obj)
            return True
        except Exception as e:
            self.q.put(("closed", n, str(e)))
            return False

    def stop(self, how):
        self.stop_at = time.time()
        sent = 0
        for n in list(self.links):
            sent += 1 if self.link_send(n, {"t": "stop", "how": how}) else 0
        self.ledger.append("KEEPER", "DECISION", "STOP pressed on the desktop (%s); sent to %d Spider link(s)" % (how, sent))
        self.add("spider", "Spider Desktop \u00b7 STOP", "STOP sent to Spider in the browser. Waiting for it to confirm..." if sent
                 else "Nothing to stop: Spider in the browser is not connected, and this window runs nothing by itself.")
        self.render()

    def quit(self):
        self.ledger.append("DESKTOP", "SYSTEM", "QUIT Spider Desktop closed by the owner")
        for n in list(self.links):
            self.link_send(n, {"t": "closed", "why": "you quit Spider Desktop"})
        try:
            self.listener.close()
        except Exception:
            pass
        self.root.destroy()

    # ---- what the status lines say: only what was really heard
    def status_words(self):
        f = self.fact_texts()
        return "Desktop connection: %s. Browser connection: %s. Current task: %s." % (f["desktop"], f["browser"], f["task"])

    def fact_texts(self):
        links = [l for l in self.links.values() if l.get("hello")]
        if links:
            h = links[-1]["hello"]
            desk = "Connected to the Spider helper %s (Spider's program on this PC)" % h.get("version", "?")
        else:
            desk = "Not connected (the Spider helper starts when the Spider panel opens)"
        b = self.browser if self.browser_ok() else None
        if b:
            ago = int(time.time() - self.browser_at)
            browser = "Connected: Spider %s panel, heard %ds ago" % (b.get("version", "?"), ago)
            brain = "%s (chosen in Spider's settings)" % (b.get("brain") or "none set")
            t = b.get("task")
            if b.get("waiting") or self.card:
                task = "Waiting for your OK (here or in the Spider panel): %s" % (b.get("waiting") or self.card.get("title", ""))
            elif t and b.get("paused"):
                task = "%s %s (paused: press Resume)" % (t.get("tid", ""), t.get("text", "")[:80])
            elif t:
                task = "%s %s (%s)" % (t.get("tid", ""), t.get("text", "")[:80], b.get("state") or "working")
            else:
                task = "None"
        else:
            browser = "Not connected (open the Spider panel in Edge or Chrome)"
            brain = "unknown while the browser is not connected"
            task = "unknown while the browser is not connected"
        return {"desktop": desk, "browser": browser, "brain": brain, "task": task}

    def current_state(self):
        if self.error:
            return "error"
        b = self.browser if self.browser_ok() else None
        if b and (b.get("waiting") or self.card):
            return "waiting"                      # Spider needs you: that comes first, even just after a STOP
        if time.time() - self.stop_at < 6:
            return "stopped"
        if b and b.get("paused"):
            return "paused"
        if self.pending:
            return "thinking"
        if b:
            if b.get("waiting"):
                return "waiting"
            if b.get("paused"):
                return "paused"
            s = b.get("state") or "idle"
            if s in ("thinking", "research"):
                return "thinking"
            if s in ("browser", "python", "desktop", "tools", "loop"):
                return "working"
            if s == "error":
                return "error"
        return "listening"

    def render(self):
        f = self.fact_texts()
        for k, v in f.items():
            self.facts[k].configure(text=v, fg=COL["green"] if v.startswith("Connected") else COL["text"])
        st = self.current_state()
        color, words = STATES[st]
        self.dot.delete("all")
        self.dot.create_oval(2, 2, 13, 13, fill=color, outline="")
        self.state_lbl.configure(text=words + ("" if self.browser_ok() else " (browser not connected)"))
        self.draw_spider(color)
        if self.keys_note or self.hotkeys is not None:
            self.keys_lbl.configure(text=self.keys_note or self.hotkeys)
        b = self.browser if self.browser_ok() else None
        self.pause_btn.configure(text="\u25b6 Resume" if b and b.get("paused") else "\u23f8 Pause",
                                 state="normal" if b and (b.get("busy") or b.get("paused")) else "disabled")
        if self.card and not self.browser_ok():
            self.hide_card()                        # a card from a browser that is gone can't be answered

    def _alpha(self):
        try:
            return round(float(self.root.attributes("-alpha")), 2)
        except Exception:
            return None

    def _topmost(self):
        try:
            return bool(int(self.root.attributes("-topmost")))
        except Exception:
            return None

    def snapshot(self):
        """Read-only: what the window shows now (for the helper's checks and tests)."""
        try:
            self.root.update_idletasks()            # positions as drawn now, not before the last change was laid out
        except Exception:
            pass
        return {"t": "state", "version": VERSION, "pid": os.getpid(), "note": self.root.state() != "withdrawn",
                "greeted": self.greeted, "state": self.current_state(), "facts": self.fact_texts(),
                "lines": self.lines[-30:], "ledger": str(self.ledger.path), "entries": self.ledger.seq,
                "links": len(self.links), "browser": self.browser_ok(), "hotkeys": self.keys_note or self.hotkeys, "to": self.to.get(),
                "cfg": dict(self.cfg), "alpha": self._alpha(), "topmost": self._topmost(),
                "card": dict(self.card) if self.card else None,
                "widgets": dict({k: self.geo(w) for k, w in (("entry", self.entry), ("send", self.send_btn), ("stop", self.stop_btn),
                                                              ("pause", self.pause_btn), ("to_desktop", self.radios["desktop"]),
                                                              ("to_brain", self.radios["brain"]), ("to_task", self.radios["task"]),
                                                              ("spider", self.canvas))},
                                **{"card:" + k: self.geo(w) for k, w in self.card_btns.items()})}

    @staticmethod
    def geo(w):
        try:
            return [w.winfo_rootx(), w.winfo_rooty(), w.winfo_width(), w.winfo_height()]
        except Exception:
            return None

    # ---- links from the helper (threads put things on the queue; the window thread does the rest)
    def accept_loop(self):
        while True:
            try:
                conn = self.listener.accept()
            except Exception:
                return                       # closed: Spider Desktop is quitting
            threading.Thread(target=self.read_loop, args=(conn,), daemon=True).start()

    def read_loop(self, conn):
        try:
            got = handshake_server(conn, self.key, need_key=self.setting("noteNeedsKey", True) is not False)
        except Exception as e:
            self.q.put(("refused", str(e)))
            try:
                conn.close()
            except Exception:
                pass
            return
        self.n += 1
        n = self.n
        self.q.put(("open", n, conn, bool(got)))
        if got and got.get("first"):
            self.q.put(("msg", n, got["first"]))
        while True:
            try:
                m = recv(conn)
            except Exception as e:
                self.q.put(("closed", n, str(e) or "the link closed"))
                return
            self.q.put(("msg", n, m))

    def pump(self):
        changed = False
        try:
            while True:
                item = self.q.get_nowait()
                changed = True
                kind = item[0]
                if kind == "open":
                    keyless = len(item) > 3 and bool(item[3])
                    self.links[item[1]] = {"conn": item[2], "lock": threading.Lock(), "hello": None, "heard": time.time(), "keyless": keyless}
                    if keyless:
                        self.ledger.append("DESKTOP", "SYSTEM", "LINK open WITHOUT the key (Spider's Settings, Security checks: the note's key check is off)")
                elif kind == "closed":
                    if self.links.pop(item[1], None) is not None:
                        self.ledger.append("DESKTOP", "SYSTEM", "LINK closed (%s)" % item[2])
                        if not self.links:
                            self.browser = None
                elif kind == "refused":
                    self.ledger.append("DESKTOP", "SYSTEM", "LINK refused: %s" % item[1])
                elif kind == "msg":
                    self.on_message(item[1], item[2])
                elif kind == "hotkeys":
                    self.hotkeys = item[1]
                elif kind == "hotkey":
                    if not self.setting("noteHotkeys", True):
                        pass                                   # Desktop keys are off (Spider's Settings)
                    elif item[1] == 1:
                        self.toggle()
                    elif item[1] == 2:
                        self.stop("Ctrl+Alt+End")
        except queue.Empty:
            pass
        if changed:
            self.render()
        self.root.after(120, self.pump)

    def tick(self):
        for mid, (at, limit) in list(self.pending.items()):
            if time.time() - at > limit:
                self.pending.pop(mid, None)
                self.add("sys", "", "No answer came back for %s." % mid)
        self.render()
        self.root.after(1000, self.tick)

    def on_message(self, n, m):
        l = self.links.get(n)
        if not l:
            return
        l["heard"] = time.time()
        t = m.get("t")
        if t == "hello":
            l["hello"] = m
            self.ledger.append("DESKTOP", "SYSTEM", "LINK open: Spider helper %s (%s)" % (m.get("version", "?"), m.get("origin", "")))
        elif t == "status":
            self.browser, self.browser_at = m.get("spider") or {}, time.time()
        elif t == "bye":                     # the helper is going (the Spider panel closed): both links end now
            self.links.pop(n, None)
            if self.live_link() is None:
                self.browser = None
            self.ledger.append("DESKTOP", "SYSTEM", "LINK closed: the Spider panel closed, so the helper stopped")
        elif t == "show":
            self.show(greet=bool(m.get("greet")))
        elif t == "hide":
            self.hide()
        elif t == "ping":
            self.link_send(n, {"t": "pong", "n": m.get("n"), "pid": os.getpid(), "version": VERSION})
        elif t == "state?":
            self.link_send(n, dict(self.snapshot(), n=m.get("n")))
        elif t == "ack":
            self.add("sys", "", "\u2713 Spider in the browser got your message %s and wrote it to its silk ledger (entry #%s)." % (m.get("id"), m.get("seq")))
            self.ledger.append("DESKTOP", "SYSTEM", "ACK %s browser silk #%s" % (m.get("id"), m.get("seq")))
        elif t == "reply":
            self.pending.pop(m.get("id"), None)
            who = m.get("from") or "browser"
            head = m.get("label") or ("Spider's brain" if who == "brain" else "Spider in the browser")
            body = m.get("text") or m.get("error") or "(no text)"
            self.add("brain" if who == "brain" else "browser", head, body)
            self.ledger.append("SPIDER", "RESULT", "REPLY %s from=%s %s :: %s" % (m.get("id"), who, m.get("ai", ""), body))
        elif t == "note":
            self.show(greet=False)
            self.add("browser", m.get("title") or "Spider in the browser", m.get("text") or "")
            self.ledger.append("SPIDER", "NOTE", "NOTE TO OWNER :: %s %s" % (m.get("title") or "", m.get("text") or ""))
        elif t == "card":
            self.show_card(m)
        elif t == "card-done":
            self.hide_card(m.get("cid"))
        elif t == "config":
            self.apply_config(m.get("settings") or {})
        elif t == "owner":
            self.owner_from_link(n, m)
        elif t == "stopped":
            busy = m.get("busy")
            self.add("browser", "Spider in the browser \u00b7 STOP", "Stopped. Spider in the browser confirms it is not working on anything." if not busy
                     else "STOP received; Spider in the browser is still finishing its current step.")
            self.ledger.append("SPIDER", "RESULT", "STOPPED confirmed by the browser busy=%s" % bool(busy))

    # ---- keys that work everywhere (Windows)
    def hotkey_loop(self):
        """Holds Ctrl+Alt+Home / Ctrl+Alt+End while "Desktop keys" is on (Spider's Settings) and
        lets go of them while it is off, so other programs (Remote Desktop uses Ctrl+Alt+End) get
        them back. Windows ties a hotkey to the thread that took it, so this thread does both."""
        import ctypes
        from ctypes import wintypes
        user32, kernel32 = ctypes.windll.user32, ctypes.windll.kernel32
        mods = 0x0001 | 0x0002 | 0x4000                    # Alt + Ctrl, no auto-repeat
        held = False

        def sync():
            nonlocal held
            want = bool(self.setting("noteHotkeys", True))
            if want and not held:
                ok_home = user32.RegisterHotKey(None, 1, mods, 0x24)    # Ctrl+Alt+Home: show / hide the note
                ok_end = user32.RegisterHotKey(None, 2, mods, 0x23)     # Ctrl+Alt+End: STOP everything
                held = True
                words = []
                words.append("Ctrl+Alt+Home: show/hide" if ok_home else "Ctrl+Alt+Home is taken by another program")
                words.append("Ctrl+Alt+End: STOP" if ok_end else "Ctrl+Alt+End is taken by another program: use the STOP button")
                self.q.put(("hotkeys", " \u00b7 ".join(words)))
            elif held and not want:
                user32.UnregisterHotKey(None, 1)
                user32.UnregisterHotKey(None, 2)
                held = False

        msg = wintypes.MSG()
        user32.PeekMessageW(ctypes.byref(msg), None, 0, 0, 0)     # gives this thread its message queue first
        self.hotkey_tid = kernel32.GetCurrentThreadId()          # from now on a changed setting wakes this thread
        sync()
        while user32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
            if msg.message == WM_HOTKEY:
                self.q.put(("hotkey", int(msg.wParam)))
            elif msg.message == WM_KEYS_SETTING:
                sync()

    def keys_setting_changed(self):
        """Wake the hotkey thread to take or let go of the desktop keys (Windows only)."""
        if WIN and self.hotkey_tid:
            try:
                import ctypes
                ctypes.windll.user32.PostThreadMessageW(self.hotkey_tid, WM_KEYS_SETTING, 0, 0)
            except Exception:
                pass


# ---------------------------------------------------------------- start
def bring_forward():
    """Another Spider Desktop runs already: show its note instead of opening a second one."""
    try:
        conn, _ = connect(timeout=3)
    except Exception:
        return False
    try:
        send(conn, {"t": "show", "greet": True})
        time.sleep(0.2)
    finally:
        conn.close()
    return True


def listen():
    addr = address()
    if not WIN and os.path.exists(addr):
        os.unlink(addr)                      # left over from a run that crashed (we checked none answers)
    return Listener(addr, family())


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if argv and argv[0] == "--verify":
        p = desk_dir() / "desktop_silk.txt"
        r = verify(p.read_text(encoding="utf-8") if p.exists() else "")
        print("%s (%s)" % (r["msg"], p))
        return 0 if r["ok"] else 1
    if bring_forward():
        return 0
    dpi_aware()
    try:
        import tkinter  # noqa: F401
    except ImportError:
        sys.stderr.write("This Python has no tkinter (Tcl/Tk). Re-run the Python installer, choose Modify, "
                         "and tick 'tcl/tk and IDLE'.\n")
        return 2
    listener = listen()
    app = App(listener)
    app.show(greet="--quiet" not in argv)
    app.root.mainloop()
    return 0


if __name__ == "__main__":
    sys.exit(main())
