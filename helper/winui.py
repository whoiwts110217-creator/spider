"""Windows desktop, the way Spider sees web pages.

  * a numbered list of a window's controls (Windows UI Automation: the same
    layer screen readers use), with names, values and positions
  * pressing a button or filling a box through that list, without the mouse
    when the app allows it (and with the real mouse / keyboard when not)
  * Windows' own text recognition (OCR) for apps that don't share their text
  * screenshots (PNG), for the AI to look at

Only Windows' own parts: ctypes for screenshots, and Windows PowerShell 5.1
(always present on Windows 10/11) for UI Automation and OCR. Nothing to
install. Password boxes are never read and never filled.
"""
import json
import os
import struct
import subprocess
import time
import uuid
import zlib

WIN = os.name == "nt"
NO_WINDOW = 0x08000000


# ---------------------------------------------------------------- PNG (portable)
def png_bytes(w, h, bgra):
    """32-bit BGRA rows (top-down) -> PNG file bytes (RGB, no alpha)."""
    stride = w * 4
    raw = bytearray()
    for row in range(h):
        line = bgra[row * stride:(row + 1) * stride]
        rgb = bytearray(w * 3)
        rgb[0::3] = line[2::4]
        rgb[1::3] = line[1::4]
        rgb[2::3] = line[0::4]
        raw += b"\x00" + rgb

    def chunk(kind, data):
        c = struct.pack(">I", len(data)) + kind + data
        return c + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b""))


def png_size(data):
    if data[:8] != b"\x89PNG\r\n\x1a\n" or data[12:16] != b"IHDR":
        raise ValueError("not a PNG file")
    return struct.unpack(">II", data[16:24])


# ---------------------------------------------------------------- PowerShell scripts
PS_BASE = r"""
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
function Num($v) { if ([double]::IsInfinity($v) -or [double]::IsNaN($v)) { return 0 }; return [int][math]::Round($v) }
"""
# Control positions must be real screen pixels (the helper clicks them), so this
# PowerShell is made DPI aware too. Text recognition doesn't need it (OCR = PS_BASE).
PS_HEAD = PS_BASE + r"""
try {
  Add-Type -Namespace SpiderW -Name Dpi -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
  [void][SpiderW.Dpi]::SetProcessDPIAware()
} catch {}
"""

UIA_LIST = PS_HEAD + r"""
$hwnd = $args[0]; $limit = [int]$args[1]
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$root = [System.Windows.Automation.AutomationElement]::FromHandle([IntPtr][int64]$hwnd)
$walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
$out = New-Object System.Collections.ArrayList
function Walk($el, $depth) {
  if ($out.Count -ge $limit -or $depth -gt 30) { return }
  $c = $null
  try { $c = $walker.GetFirstChild($el) } catch { return }
  while ($c -ne $null -and $out.Count -lt $limit) {
    try {
      $cur = $c.Current
      $r = $cur.BoundingRectangle
      $pats = @()
      foreach ($p in $c.GetSupportedPatterns()) { $pats += ($p.ProgrammaticName -replace 'Identifiers\.Pattern$', '' -replace 'Pattern$', '') }
      $item = [ordered]@{ type = ($cur.ControlType.ProgrammaticName -replace '^ControlType\.', ''); name = [string]$cur.Name;
        aid = [string]$cur.AutomationId; cls = [string]$cur.ClassName; enabled = [bool]$cur.IsEnabled; off = [bool]$cur.IsOffscreen;
        pw = [bool]$cur.IsPassword; x = (Num $r.X); y = (Num $r.Y); w = (Num $r.Width); h = (Num $r.Height);
        rid = (($c.GetRuntimeId()) -join '.'); patterns = $pats; value = '' }
      if ((-not $cur.IsPassword) -and ($pats -contains 'Value')) {
        try { $item.value = [string]$c.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value } catch {}
      }
      [void]$out.Add($item)
    } catch {}
    Walk $c ($depth + 1)
    try { $c = $walker.GetNextSibling($c) } catch { $c = $null }
  }
}
Walk $root 0
$title = ''
try { $title = [string]$root.Current.Name } catch {}
Write-Output ('SPIDERJSON' + (ConvertTo-Json -Compress -Depth 6 -InputObject @{ title = $title; controls = @($out) }))
"""

UIA_ACT = PS_HEAD + r"""
# One base64 JSON argument: names can be empty or hold quotes, which a command line can lose.
$a = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([string]$args[0])) | ConvertFrom-Json
$hwnd = [int64]$a.hwnd; $rid = [string]$a.rid; $name = [string]$a.name; $type = [string]$a.type; $do = [string]$a.do; $text = [string]$a.text
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$root = [System.Windows.Automation.AutomationElement]::FromHandle([IntPtr][int64]$hwnd)
$walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
$script:found = $null; $script:byName = $null; $script:seen = 0
function Find($el, $depth) {
  if ($script:found -ne $null -or $depth -gt 30 -or $script:seen -gt 4000) { return }
  $c = $null
  try { $c = $walker.GetFirstChild($el) } catch { return }
  while ($c -ne $null -and $script:found -eq $null) {
    $script:seen++
    try {
      if ((($c.GetRuntimeId()) -join '.') -eq $rid) { $script:found = $c; return }
      if ($script:byName -eq $null) {
        $cur = $c.Current
        if ($cur.Name -eq $name -and ($cur.ControlType.ProgrammaticName -replace '^ControlType\.', '') -eq $type) { $script:byName = $c }
      }
    } catch {}
    Find $c ($depth + 1)
    try { $c = $walker.GetNextSibling($c) } catch { $c = $null }
  }
}
Find $root 0
$el = $script:found
# A stale/missing runtime identity is not permission to click a similarly named control.
# The caller must enumerate the intended window again.
if ($el -eq $null) { Write-Output ('SPIDERJSON' + (ConvertTo-Json -Compress @{ ok = $false; why = 'that control is not there any more' })); exit 0 }
$cur = $el.Current
if (-not $cur.IsEnabled -or $cur.IsOffscreen) { Write-Output ('SPIDERJSON' + (ConvertTo-Json -Compress @{ ok = $false; why = 'control disabled or offscreen; refresh controls' })); exit 0 }
if ($cur.IsPassword) { Write-Output ('SPIDERJSON' + (ConvertTo-Json -Compress @{ ok = $false; why = 'password' })); exit 0 }
$r = $cur.BoundingRectangle
$res = @{ ok = $true; how = ''; x = (Num ($r.X + $r.Width / 2)); y = (Num ($r.Y + $r.Height / 2)); name = [string]$cur.Name }
function Pat($p) { try { return $el.GetCurrentPattern($p) } catch { return $null } }
if ($do -eq 'click') {
  $p = Pat ([System.Windows.Automation.InvokePattern]::Pattern)
  if ($p -ne $null) { $p.Invoke(); $res.how = 'pressed' }
  else {
    $p = Pat ([System.Windows.Automation.TogglePattern]::Pattern)
    if ($p -ne $null) { $p.Toggle(); $res.how = 'toggled' }
    else {
      $p = Pat ([System.Windows.Automation.SelectionItemPattern]::Pattern)
      if ($p -ne $null) { $p.Select(); $res.how = 'selected' }
      else {
        $p = Pat ([System.Windows.Automation.ExpandCollapsePattern]::Pattern)
        if ($p -ne $null) { $p.Expand(); $res.how = 'opened' } else { $res.how = 'mouse' }
      }
    }
  }
} elseif ($do -eq 'set') {
  $p = Pat ([System.Windows.Automation.ValuePattern]::Pattern)
  if ($p -ne $null -and -not $p.Current.IsReadOnly) { $p.SetValue($text); $res.how = 'filled'; $res.value = [string]$p.Current.Value }
  else { try { $el.SetFocus() } catch {}; $res.how = 'type' }
} else {
  try { $el.SetFocus(); $res.how = 'focused' } catch { $res.ok = $false; $res.why = 'it cannot take focus' }
}
Write-Output ('SPIDERJSON' + (ConvertTo-Json -Compress -InputObject $res))
"""

OCR = PS_BASE + r"""
$path = [string]$args[0]
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Foundation.IAsyncOperation`1, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.RandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [WindowsRuntimeSystemExtensions]
$aw = [WindowsRuntimeSystemExtensions].GetMember('GetAwaiter').Where({ $PSItem.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' }, 'First')[0]
function Await($task, $type) { $aw.MakeGenericMethod($type).Invoke($null, @($task)).GetResult() }
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if ($engine -eq $null) { Write-Output 'SPIDERJSON{"ok":false,"why":"Windows has no text-recognition language installed"}'; exit 0 }
$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$dec = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bmp = Await ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$res = Await ($engine.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
$lines = New-Object System.Collections.ArrayList
foreach ($l in $res.Lines) {
  $x1 = 1e9; $y1 = 1e9; $x2 = 0; $y2 = 0
  foreach ($w in $l.Words) { $b = $w.BoundingRect; if ($b.X -lt $x1) { $x1 = $b.X }; if ($b.Y -lt $y1) { $y1 = $b.Y }; if ($b.X + $b.Width -gt $x2) { $x2 = $b.X + $b.Width }; if ($b.Y + $b.Height -gt $y2) { $y2 = $b.Y + $b.Height } }
  [void]$lines.Add([ordered]@{ text = [string]$l.Text; x = (Num $x1); y = (Num $y1); w = (Num ($x2 - $x1)); h = (Num ($y2 - $y1)) })
}
try { $stream.Dispose() } catch {}
Write-Output ('SPIDERJSON' + (ConvertTo-Json -Compress -Depth 4 -InputObject @{ ok = $true; lines = @($lines) }))
"""

# A Windows Forms window for "Prove it on this PC": UI Automation and OCR are
# tested on it, and it writes down what it received.
TEST_FORM = r"""
$nonce = [string]$args[0]; $state = [string]$args[1]; $word = [string]$args[2]
try {
  Add-Type -Namespace SpiderW -Name Dpi -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
  [void][SpiderW.Dpi]::SetProcessDPIAware()
} catch {}
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
$f = New-Object System.Windows.Forms.Form
$f.Text = "Spider control test $nonce"; $f.Width = 560; $f.Height = 280; $f.TopMost = $true
$f.StartPosition = 'Manual'; $f.Left = 140; $f.Top = 140; $f.BackColor = [System.Drawing.Color]::White
$lbl = New-Object System.Windows.Forms.Label
$lbl.Text = $word; $lbl.Font = New-Object System.Drawing.Font('Segoe UI', 30, [System.Drawing.FontStyle]::Bold)
$lbl.AutoSize = $true; $lbl.Left = 20; $lbl.Top = 10; $lbl.ForeColor = [System.Drawing.Color]::Black
$tb = New-Object System.Windows.Forms.TextBox
$tb.Left = 20; $tb.Top = 90; $tb.Width = 320; $tb.AccessibleName = 'Spider test box'
$btn = New-Object System.Windows.Forms.Button
$btn.Text = 'Spider click target'; $btn.Left = 20; $btn.Top = 130; $btn.Width = 220; $btn.Height = 34
$note = New-Object System.Windows.Forms.Label
$note.Text = "Spider is testing this window. It closes by itself."; $note.AutoSize = $true; $note.Left = 20; $note.Top = 180
$st = @{ ready = $false; clicks = 0; text = '' }
function Save { [System.IO.File]::WriteAllText($state, ($st | ConvertTo-Json -Compress)) }
$btn.Add_Click({ $st.clicks = $st.clicks + 1; Save })
$tb.Add_TextChanged({ $st.text = $tb.Text; Save })
$f.Controls.AddRange(@($lbl, $tb, $btn, $note))
$t = New-Object System.Windows.Forms.Timer
$t.Interval = 120000; $t.Add_Tick({ $f.Close() }); $t.Start()
$f.Add_Shown({ $st.ready = $true; Save; $f.Activate() })
[void]$f.ShowDialog()
"""


class WinUI:
    def __init__(self, desk, ws):
        self.desk = desk           # spider_helper.Desktop (ctypes, DPI aware)
        self.ws = ws
        (ws / "shots").mkdir(parents=True, exist_ok=True)
        (ws / "tmp").mkdir(parents=True, exist_ok=True)
        self._gdi = None
        self._sweep_tmp()

    def _sweep_tmp(self, max_age_s=3600):
        cutoff = time.time() - max_age_s
        for f in (self.ws / "tmp").glob("spider-*.ps1"):
            try:
                if f.stat().st_mtime < cutoff:
                    f.unlink()
            except OSError:
                pass

    # ---- PowerShell
    def ps(self, script, *args, timeout=60):
        path = self.ws / "tmp" / ("spider-%s.ps1" % uuid.uuid4().hex[:8])
        path.write_text(script, encoding="utf-8-sig")       # BOM: Windows PowerShell 5.1 then reads UTF-8
        try:
            r = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
                                "-File", str(path)] + [str(a) for a in args],
                               capture_output=True, timeout=timeout, creationflags=NO_WINDOW)
        finally:
            try:
                path.unlink()
            except OSError:
                pass
        out = r.stdout.decode("utf-8", "replace")
        i = out.rfind("SPIDERJSON")
        if i < 0:
            err = r.stderr.decode("utf-8", "replace").strip().splitlines()
            raise RuntimeError("PowerShell did not answer: " + (" ".join(err[-3:]) if err else "exit %s" % r.returncode))
        return json.loads(out[i + len("SPIDERJSON"):].strip())

    # ---- screenshots (ctypes GDI, in the helper's DPI-aware process)
    def _setup_gdi(self):
        if self._gdi:
            return self._gdi
        import ctypes
        from ctypes import wintypes as W
        g = ctypes.WinDLL("gdi32")
        u = self.desk.u
        H = ctypes.c_void_p
        u.GetDC.argtypes, u.GetDC.restype = [H], H
        u.ReleaseDC.argtypes, u.ReleaseDC.restype = [H, H], ctypes.c_int
        u.GetSystemMetrics.argtypes, u.GetSystemMetrics.restype = [ctypes.c_int], ctypes.c_int
        g.CreateCompatibleDC.argtypes, g.CreateCompatibleDC.restype = [H], H
        g.CreateCompatibleBitmap.argtypes, g.CreateCompatibleBitmap.restype = [H, ctypes.c_int, ctypes.c_int], H
        g.SelectObject.argtypes, g.SelectObject.restype = [H, H], H
        g.BitBlt.argtypes = [H, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, H, ctypes.c_int, ctypes.c_int, W.DWORD]
        g.BitBlt.restype = W.BOOL
        g.DeleteObject.argtypes, g.DeleteObject.restype = [H], W.BOOL
        g.DeleteDC.argtypes, g.DeleteDC.restype = [H], W.BOOL

        class BIH(ctypes.Structure):
            _fields_ = [("biSize", W.DWORD), ("biWidth", W.LONG), ("biHeight", W.LONG), ("biPlanes", W.WORD),
                        ("biBitCount", W.WORD), ("biCompression", W.DWORD), ("biSizeImage", W.DWORD),
                        ("biXPelsPerMeter", W.LONG), ("biYPelsPerMeter", W.LONG), ("biClrUsed", W.DWORD), ("biClrImportant", W.DWORD)]
        g.GetDIBits.argtypes = [H, H, W.UINT, W.UINT, ctypes.c_void_p, ctypes.POINTER(BIH), W.UINT]
        g.GetDIBits.restype = ctypes.c_int
        self._gdi = (ctypes, g, u, BIH)
        return self._gdi

    def capture(self, rect=None):
        ctypes, g, u, BIH = self._setup_gdi()
        if rect is None:
            x, y, w, h = u.GetSystemMetrics(76), u.GetSystemMetrics(77), u.GetSystemMetrics(78), u.GetSystemMetrics(79)
        else:
            x, y, w, h = rect["x"], rect["y"], rect["w"], rect["h"]
        w, h = max(1, int(w)), max(1, int(h))
        hdc = u.GetDC(None)
        mem = g.CreateCompatibleDC(hdc)
        bmp = g.CreateCompatibleBitmap(hdc, w, h)
        old = g.SelectObject(mem, bmp)
        try:
            g.BitBlt(mem, 0, 0, w, h, hdc, int(x), int(y), 0x00CC0020 | 0x40000000)     # SRCCOPY | CAPTUREBLT
            bi = BIH(ctypes.sizeof(BIH), w, -h, 1, 32, 0, 0, 0, 0, 0, 0)
            buf = ctypes.create_string_buffer(w * h * 4)
            if not g.GetDIBits(mem, bmp, 0, h, buf, ctypes.byref(bi), 0):
                raise OSError("Windows would not hand over the screen picture")
            return w, h, buf.raw
        finally:
            g.SelectObject(mem, old)
            g.DeleteObject(bmp)
            g.DeleteDC(mem)
            u.ReleaseDC(None, hdc)

    def shot(self, hwnd=None, name=None):
        rect = None
        if hwnd:
            self.desk.focus(hwnd)
            time.sleep(0.25)
            rect = self.desk._rect(hwnd)
        w, h, bgra = self.capture(rect)
        data = png_bytes(w, h, bgra)
        path = self.ws / "shots" / (name or ("screen-%s.png" % time.strftime("%Y%m%d-%H%M%S")))
        path.write_bytes(data)
        return {"path": str(path), "w": w, "h": h, "bytes": len(data), "x": rect["x"] if rect else 0, "y": rect["y"] if rect else 0}

    # ---- UI Automation
    KEEP = {"Button", "Edit", "CheckBox", "RadioButton", "ComboBox", "ListItem", "MenuItem", "TabItem", "Hyperlink",
            "TreeItem", "Text", "Document", "Slider", "SplitButton", "Spinner", "DataItem", "MenuBar", "Menu", "List"}

    def controls(self, hwnd, limit=300):
        r = self.ps(UIA_LIST, int(hwnd), int(limit), timeout=90)
        items = []
        for c in r.get("controls") or []:
            if c.get("off") or c.get("w", 0) <= 0 or c.get("h", 0) <= 0 or c.get("type") not in self.KEEP:
                continue
            if c.get("type") == "Text" and not str(c.get("name") or "").strip():
                continue
            items.append(c)
        return r.get("title") or "", items[:150]

    def act(self, hwnd, item, do, text=""):
        import base64
        payload = {"hwnd": int(hwnd), "rid": item.get("rid") or "-", "name": item.get("name") or "",
                   "type": item.get("type") or "", "do": do, "text": str(text) if do == "set" else ""}
        arg = base64.b64encode(json.dumps(payload).encode("utf-8")).decode("ascii")
        return self.ps(UIA_ACT, arg, timeout=45)

    # ---- OCR
    def ocr(self, path):
        return self.ps(OCR, str(path), timeout=90)

    # ---- the self-test window
    def test_form(self, nonce, state, word):
        path = self.ws / "tmp" / ("spider-form-%s.ps1" % nonce)
        path.write_text(TEST_FORM, encoding="utf-8-sig")
        p = subprocess.Popen(["powershell.exe", "-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", str(path), nonce, str(state), word],
                             stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=NO_WINDOW)
        return p, path
