# cdp.py -- Spider's browser hands, standard library only.
#
# Talks to Microsoft Edge or Google Chrome through the DevTools Protocol
# (the same channel the browser's own F12 tools use). No Selenium, no
# Playwright, no driver downloads, no pip. Edge ships with every Windows PC,
# so on the HP there is nothing to install at all.
#
# Low-resource choices: one browser, one tab per AI, tabs closed after use,
# no screenshots unless asked, polling at 1 s (not a busy loop).
#
# Profiles: Spider uses its OWN profile folder (spider_home/browser-profile)
# so the Keeper logs into ChatGPT/Gemini/Claude once there and his everyday
# browser is never touched. Recent Chrome refuses remote control of the
# default profile anyway. Any profile folder can be set in config.json, and
# Spider can attach to a browser that is already running with a debug port.

import base64
import json
import os
import shutil
import socket
import struct
import subprocess
import sys
import time
import urllib.parse
import urllib.request


class CDPError(Exception):
    pass


# ---------------------------------------------------------------- websocket
class WebSocket:
    """Minimal RFC 6455 client: text frames, masking, ping/pong, fragments."""

    def __init__(self, url, timeout=30):
        if not url.startswith("ws://"):
            raise CDPError("only ws:// supported (DevTools is local)")
        rest = url[5:]
        hostport, _, path = rest.partition("/")
        host, _, port = hostport.partition(":")
        self.sock = socket.create_connection((host, int(port or 80)), timeout=timeout)
        key = base64.b64encode(os.urandom(16)).decode()
        # No Origin header on purpose: DevTools accepts origin-less clients.
        req = ("GET /%s HTTP/1.1\r\nHost: %s\r\nUpgrade: websocket\r\n"
               "Connection: Upgrade\r\nSec-WebSocket-Key: %s\r\n"
               "Sec-WebSocket-Version: 13\r\n\r\n" % (path, hostport, key))
        self.sock.sendall(req.encode())
        head = b""
        while b"\r\n\r\n" not in head:
            chunk = self.sock.recv(1024)
            if not chunk:
                raise CDPError("websocket handshake: connection closed")
            head += chunk
        head, _, self.buf = head.partition(b"\r\n\r\n")
        if b" 101 " not in head.split(b"\r\n")[0]:
            raise CDPError("websocket handshake refused: %r" % head[:200])

    def _read(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise CDPError("websocket closed by browser")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def _send_frame(self, opcode, data):
        head = bytes([0x80 | opcode])
        n = len(data)
        if n < 126:
            head += bytes([0x80 | n])
        elif n < 65536:
            head += bytes([0x80 | 126]) + struct.pack("!H", n)
        else:
            head += bytes([0x80 | 127]) + struct.pack("!Q", n)
        mask = os.urandom(4)
        body = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
        self.sock.sendall(head + mask + body)

    def send(self, text):
        self._send_frame(0x1, text.encode("utf-8"))

    def recv(self):
        parts = []
        while True:
            b1, b2 = self._read(2)
            fin, opcode = b1 & 0x80, b1 & 0x0F
            n = b2 & 0x7F
            if n == 126:
                n = struct.unpack("!H", self._read(2))[0]
            elif n == 127:
                n = struct.unpack("!Q", self._read(8))[0]
            mask = self._read(4) if b2 & 0x80 else None
            data = self._read(n)
            if mask:
                data = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
            if opcode == 0x9:
                self._send_frame(0xA, data)
                continue
            if opcode == 0xA:
                continue
            if opcode == 0x8:
                raise CDPError("browser closed the connection")
            parts.append(data)
            if fin:
                return b"".join(parts).decode("utf-8", "replace")

    def settimeout(self, t):
        self.sock.settimeout(t)

    def close(self):
        try:
            self._send_frame(0x8, b"")
        except OSError:
            pass
        self.sock.close()


# ---------------------------------------------------------------- page
class Page:
    """One browser tab."""

    def __init__(self, browser, target):
        self.browser = browser
        self.id = target["id"]
        self.ws = WebSocket(target["webSocketDebuggerUrl"])
        self._id = 0

    def call(self, method, params=None, timeout=30):
        self._id += 1
        mid = self._id
        self.ws.settimeout(timeout)
        self.ws.send(json.dumps({"id": mid, "method": method, "params": params or {}}))
        end = time.time() + timeout
        while True:
            if time.time() > end:
                raise CDPError("%s timed out" % method)
            try:
                msg = json.loads(self.ws.recv())
            except socket.timeout:
                raise CDPError("%s timed out" % method)
            if msg.get("id") == mid:
                if "error" in msg:
                    raise CDPError("%s: %s" % (method, msg["error"].get("message")))
                return msg.get("result", {})
            # events are ignored: Spider polls instead of subscribing (cheaper)

    def js(self, expression, timeout=30):
        r = self.call("Runtime.evaluate", {"expression": expression, "returnByValue": True,
                                           "awaitPromise": True}, timeout=timeout)
        if r.get("exceptionDetails"):
            d = r["exceptionDetails"]
            raise CDPError("page script error: %s" % (
                d.get("exception", {}).get("description") or d.get("text")))
        return r.get("result", {}).get("value")

    def goto(self, url, wait=30):
        self.call("Page.navigate", {"url": url})
        end = time.time() + wait
        time.sleep(0.3)
        while time.time() < end:
            try:
                if self.js("document.readyState") == "complete":
                    return True
            except CDPError:
                pass
            time.sleep(0.4)
        return False

    def insert_text(self, text):
        self.call("Input.insertText", {"text": text})

    def key(self, key="Enter", code=None, vk=13, text="\r"):
        base = {"key": key, "code": code or key, "windowsVirtualKeyCode": vk,
                "nativeVirtualKeyCode": vk}
        self.call("Input.dispatchKeyEvent", dict(base, type="keyDown", text=text))
        self.call("Input.dispatchKeyEvent", dict(base, type="keyUp"))

    def bring_to_front(self):
        try:
            self.call("Page.bringToFront")
        except CDPError:
            pass

    def close(self):
        try:
            self.ws.close()
        finally:
            self.browser.close_tab(self.id)


# ---------------------------------------------------------------- browser
def find_browser(preferred=None):
    if preferred and os.path.exists(preferred):
        return preferred
    cands = []
    if sys.platform.startswith("win"):
        pf = [os.environ.get(k, "") for k in ("PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA")]
        for base in pf:
            cands += [os.path.join(base, "Microsoft", "Edge", "Application", "msedge.exe"),
                      os.path.join(base, "Google", "Chrome", "Application", "chrome.exe")]
    elif sys.platform == "darwin":
        cands += ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
                  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
    for name in ("microsoft-edge", "google-chrome", "google-chrome-stable",
                 "chromium", "chromium-browser"):
        p = shutil.which(name)
        if p:
            cands.append(p)
    for c in cands:
        if c and os.path.exists(c):
            return c
    return None


class Browser:
    def __init__(self, port=9222, host="127.0.0.1"):
        self.port, self.host = port, host
        self.proc = None

    def _http(self, path, method="GET"):
        req = urllib.request.Request("http://%s:%d%s" % (self.host, self.port, path),
                                     method=method)
        with urllib.request.urlopen(req, timeout=5) as r:
            body = r.read().decode("utf-8", "replace")
        try:
            return json.loads(body)
        except ValueError:
            return body

    def alive(self):
        try:
            self._http("/json/version")
            return True
        except OSError:
            return False

    def launch(self, exe=None, profile=None, headless=False, extra=()):
        """Attach if a browser is already listening, otherwise start one."""
        if self.alive():
            return self
        exe = find_browser(exe)
        if not exe:
            raise CDPError("no Edge or Chrome found; set browser_path in config.json")
        args = [exe, "--remote-debugging-port=%d" % self.port,
                "--no-first-run", "--no-default-browser-check",
                "--disable-background-networking", "--disable-sync",
                "--disable-features=Translate,MediaRouter",
                "--renderer-process-limit=4"]
        if profile:
            os.makedirs(profile, exist_ok=True)
            args.append("--user-data-dir=%s" % profile)
        if headless:
            args += ["--headless=new", "--disable-gpu"]
        args += list(extra)
        args.append("about:blank")
        kw = {"stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL}
        if sys.platform.startswith("win"):
            kw["creationflags"] = 0x00000008  # DETACHED_PROCESS
        self.proc = subprocess.Popen(args, **kw)
        for _ in range(60):
            if self.alive():
                return self
            time.sleep(0.25)
        raise CDPError("browser started but DevTools port %d never answered" % self.port)

    def new_tab(self, url="about:blank"):
        url = urllib.parse.quote(url, safe=":/?&=%#,;@+$!*'()[]~")
        try:
            t = self._http("/json/new?" + url, method="PUT")
        except OSError:
            t = self._http("/json/new?" + url)
        if not isinstance(t, dict) or "webSocketDebuggerUrl" not in t:
            raise CDPError("could not open a tab: %r" % (t,))
        return Page(self, t)

    def close_tab(self, tid):
        try:
            self._http("/json/close/" + tid)
        except OSError:
            pass

    def quit(self):
        if self.proc:
            self.proc.terminate()
            try:
                self.proc.wait(5)
            except subprocess.TimeoutExpired:
                self.proc.kill()
            self.proc = None
