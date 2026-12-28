# Tests for the Spider helper on its own: the native-messaging channel, the
# Python workbench, requirements, the silk check, and the self-test pages.
#   python -m unittest tests.test_helper -v
import json
from pathlib import Path
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
HELPER = os.path.join(ROOT, "helper", "spider_helper.py")
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "helper"))

import spider_helper                                  # noqa: E402
from tests.oss_silk.silk import Silk as PySilk        # noqa: E402


class Channel:
    """Talks to the helper exactly the way Edge/Chrome does."""

    def __init__(self, ws, **extra):
        env = dict(os.environ, SPIDER_WORKSPACE=ws, **extra)
        self.p = subprocess.Popen([sys.executable, "-u", HELPER, "chrome-extension://abcdefghijklmnopabcdefghijklmnop/"],
                                  stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=env)
        self.n = 0
        self.got = {}
        self.cv = threading.Condition()
        self.t = threading.Thread(target=self._reader, daemon=True)
        self.t.start()

    def _reader(self):
        while True:
            raw = self.p.stdout.read(4)
            if len(raw) < 4:
                return
            n = struct.unpack("=I", raw)[0]
            msg = json.loads(self.p.stdout.read(n).decode("utf-8"))
            with self.cv:
                self.got[msg.get("id")] = msg
                self.cv.notify_all()

    def send(self, op, **args):
        self.n += 1
        data = json.dumps({"id": self.n, "op": op, "args": args}).encode("utf-8")
        self.p.stdin.write(struct.pack("=I", len(data)) + data)
        self.p.stdin.flush()
        return self.n

    def wait(self, mid, timeout=30):
        end = time.time() + timeout
        with self.cv:
            while mid not in self.got:
                left = end - time.time()
                if left <= 0:
                    raise AssertionError("no answer to message %d" % mid)
                self.cv.wait(left)
            return self.got.pop(mid)

    def call(self, op, wait_s=30, **args):
        return self.wait(self.send(op, **args), wait_s)

    def close(self):
        try:
            self.p.stdin.close()
        except Exception:
            pass
        try:
            self.p.wait(10)
        finally:
            self.t.join(2)
            try:
                self.p.stdout.close()
            except Exception:
                pass


class HelperTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ws = tempfile.mkdtemp()
        cls.ch = Channel(cls.ws)

    @classmethod
    def tearDownClass(cls):
        cls.ch.close()
        shutil.rmtree(cls.ws, ignore_errors=True)

    def test_01_hello(self):
        r = self.ch.call("hello")
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["version"], spider_helper.VERSION)
        self.assertEqual(r["workspace"], self.ws)
        self.assertEqual(r["python"], sys.version.split()[0])
        self.assertIn("desktop", r)

    def test_02_python_run_and_expect(self):
        r = self.ch.call("python.run", name="add", code="print('SUM=%d' % sum([3, 4, 5]))", expect="SUM=12")
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["exit_code"], 0)
        self.assertTrue(r["passed"])
        self.assertEqual(r["stdout"].strip(), "SUM=12")
        self.assertTrue(os.path.exists(os.path.join(self.ws, "runs", r["run"], "script.py")))
        bad = self.ch.call("python.run", name="add", code="print('SUM=13')", expect="SUM=12")
        self.assertFalse(bad["passed"], "the wrong answer must not pass")

    def test_03_errors_are_captured(self):
        r = self.ch.call("python.run", name="boom", code="raise ValueError('spider-selftest')")
        self.assertNotEqual(r["exit_code"], 0)
        self.assertIn("ValueError: spider-selftest", r["stderr"])
        self.assertIsNone(r["passed"])

    def test_04_files_made_in_the_run_folder(self):
        r = self.ch.call("python.run", name="writer", code="open('out.txt', 'w').write('hello spider')\nprint('wrote')")
        self.assertEqual([f["name"] for f in r["files"]], ["out.txt"])
        self.assertEqual(r["files"][0]["size"], len("hello spider"))

    def test_05_timeout_kills_it(self):
        t0 = time.time()
        r = self.ch.call("python.run", name="sleepy", code="import time\nprint('start', flush=True)\ntime.sleep(60)", timeout=2)
        self.assertTrue(r["timed_out"])
        self.assertLess(time.time() - t0, 15)
        self.assertIn("start", r["stdout"])

    def test_06_keep_and_reuse(self):
        r = self.ch.call("python.run", name="sum_to", code="import sys\nn = int(sys.argv[1]) if len(sys.argv) > 1 else 1000\n"
                         "print('TOTAL=%d' % sum(range(1, n + 1)))", expect="TOTAL=500500", keep=True, purpose="add 1..n")
        self.assertEqual(r["kept"], {"name": "sum_to", "version": 1, "verified": True})
        names = [s["name"] for s in self.ch.call("scripts.list")["scripts"]]
        self.assertIn("sum_to", names)
        again = self.ch.call("python.run", script="sum_to", expect="TOTAL=500500")
        self.assertTrue(again["passed"])
        self.assertEqual(again["from_script"], "sum_to")
        withargs = self.ch.call("python.run", script="sum_to", args=["10"], expect="TOTAL=55")
        self.assertTrue(withargs["passed"])
        rec = self.ch.call("scripts.get", name="sum_to")
        self.assertIn("TOTAL", rec["code"])
        self.assertEqual(rec["record"]["runs"], 2)
        self.assertEqual(rec["record"]["passes"], 2)
        # a failing run is never kept
        nope = self.ch.call("python.run", name="broken", code="raise SystemExit(3)", keep=True)
        self.assertIsNone(nope["kept"])

    def test_07_runs_list_and_detail(self):
        runs = self.ch.call("runs.list", limit=5)["runs"]
        self.assertTrue(runs)
        d = self.ch.call("runs.get", run=runs[0]["run"])
        self.assertIn("code", d)
        self.assertEqual(self.ch.call("runs.get", run="../etc")["ok"], False)

    def test_08_requirements(self):
        r = self.ch.call("requirements.check", python_modules=["json", "spider_no_such_module", "beautifulsoup4"],
                         commands=[os.path.basename(sys.executable), "spider-no-such-command"])
        self.assertTrue(r["python_modules"]["json"]["found"])
        self.assertFalse(r["python_modules"]["spider_no_such_module"]["found"])
        self.assertEqual(r["python_modules"]["beautifulsoup4"]["import"], "bs4")
        self.assertTrue(r["commands"][os.path.basename(sys.executable)])
        self.assertIsNone(r["commands"]["spider-no-such-command"])
        self.assertFalse(r["all_found"])

    def test_09_silk_matches_the_python_oss_silk(self):
        d = tempfile.mkdtemp()
        try:
            s = PySilk(os.path.join(d, "silk_ledger.txt"))
            for i in range(5):
                s.append("SPIDER", "NOTE", "entry %d with ünïcode" % i)
            with open(os.path.join(d, "silk_ledger.txt"), encoding="utf-8") as f:
                text = f.read()
        finally:
            shutil.rmtree(d, ignore_errors=True)
        r = self.ch.call("silk.verify", text=text)
        self.assertTrue(r["ok"] and r["intact"], r)
        self.assertEqual(r["count"], 5)
        bad = self.ch.call("silk.verify", text=text.replace("entry 2", "entry 9"))
        self.assertTrue(bad["ok"], "a broken chain is an answer, not a channel error")
        self.assertFalse(bad["intact"])
        self.assertEqual(bad["at"], 3)

    def test_10_selftest_pages(self):
        r = self.ch.call("fixtures.start")
        base = r["base"]
        page = urllib.request.urlopen(base + "/selftest", timeout=5).read().decode()
        self.assertIn("The secret test number is 4417", page)
        ad = json.loads(urllib.request.urlopen(base + "/adapters.json", timeout=5).read())
        self.assertEqual(ad["planner"]["url"], base + "/ai/planner")
        self.assertTrue(self.ch.call("fixtures.stop")["ok"])

    def test_11_ping_answers_while_python_runs(self):
        slow = self.ch.send("python.run", name="slow", code="import time\ntime.sleep(3)\nprint('done')")
        t0 = time.time()
        self.assertTrue(self.ch.call("ping")["pong"])
        self.assertLess(time.time() - t0, 2, "the helper must not freeze while a script runs")
        self.assertEqual(self.ch.wait(slow)["stdout"].strip(), "done")

    def test_12_stop_a_running_script(self):
        mid = self.ch.send("python.run", name="forever", code="import time\nwhile True: time.sleep(1)", timeout=60)
        time.sleep(1.0)
        runs = self.ch.call("runs.list", limit=1)
        rid = None
        for _ in range(20):
            rid = sorted(os.listdir(os.path.join(self.ws, "runs")))[-1]
            if self.ch.call("python.stop", run=rid)["stopped"]:
                break
            time.sleep(0.2)
        r = self.ch.wait(mid, 15)
        self.assertTrue(r["stopped"], (r, runs))

    def test_13_unknown_and_desktop_off_windows(self):
        r = self.ch.call("no.such.op")
        self.assertFalse(r["ok"])
        self.assertIn("does not know", r["error"])
        if os.name != "nt":
            w = self.ch.call("desktop.windows")
            self.assertFalse(w["ok"])
            self.assertIn("Windows", w["error"])

    def test_14_extension_id_from_path(self):
        # Known value: Chrome's ID for an unpacked extension is sha256(path) mapped to a-p.
        self.assertRegex(spider_helper.ext_id_for_path("/tmp/x"), r"^[a-p]{32}$")
        self.assertNotEqual(spider_helper.ext_id_for_path("/tmp/x"), spider_helper.ext_id_for_path("/tmp/y"))


    def test_15_pictures_and_png(self):
        import base64
        import winui
        data = winui.png_bytes(2, 1, bytes([0, 0, 255, 255, 255, 0, 0, 255]))
        self.assertEqual(winui.png_size(data), (2, 1))
        r = self.ch.call("image.save", name="look T-1#2", mime="image/png", b64=base64.b64encode(data).decode())
        self.assertTrue(r["path"].endswith("look_T-1_2.png"))
        with open(r["path"], "rb") as f:
            self.assertEqual(f.read(), data)

    def test_16_skills_are_folders_you_can_drop_in(self):
        r = self.ch.call("skills.write", key="csv compare", files={"SKILL.md": "---\nname: csv-compare\ndescription: d\n---\nbody", "run.py": "print(1)", "../evil.sh": "x"})
        self.assertTrue(r["ok"], r)
        folder = r["folder"]
        self.assertEqual(sorted(os.listdir(folder)), ["SKILL.md", "evil.txt", "run.py"])     # nothing escapes the folder
        dropped = os.path.join(self.ws, "skills", "my-own-skill")                               # a person drops a folder in
        os.makedirs(dropped)
        with open(os.path.join(dropped, "SKILL.md"), "w", encoding="utf-8") as f:
            f.write("---\nname: my-own-skill\ndescription: mine\n---\nDo the thing.")
        found = {x["key"]: x for x in self.ch.call("skills.scan")["skills"]}
        self.assertIn("csv_compare", found)
        self.assertIn("my-own-skill", found)
        self.assertIn("Do the thing.", found["my-own-skill"]["text"])
        gone = self.ch.call("skills.delete", key="my-own-skill")
        self.assertIn("_removed", gone["moved_to"])                 # moved aside, not destroyed
        self.assertNotIn("my-own-skill", {x["key"] for x in self.ch.call("skills.scan")["skills"]})

    def test_17_report_and_log(self):
        r = self.ch.call("report.save", name="spider-report-test", text="hello report")
        with open(r["path"], encoding="utf-8") as f:
            self.assertEqual(f.read(), "hello report")
        self.assertIsInstance(self.ch.call("log.tail", lines=5)["lines"], list)

    def test_19_token_cleanup_and_features(self):
        h = self.ch.call("hello")
        self.assertIn("shadow-dom", h["features"])
        self.assertIn("key-combos", h["features"])
        self.assertIn("silk-inspector", h["features"])
        r = self.ch.call("python.run", name="tok_check", code="print('OK')", token="tok-123", expect="OK")
        self.assertTrue(r["passed"])
        # After completion, stopping that token must cleanly return stopped=False (no stale token kept)
        self.assertFalse(self.ch.call("python.stop", token="tok-123")["stopped"])

    def test_18_new_desktop_parts_say_windows_only(self):
        # what a press or fill sends to PowerShell: one base64 JSON argument, so empty names,
        # quotes and accents survive the command line
        import base64
        import pathlib
        import winui
        w = winui.WinUI(None, pathlib.Path(self.ws))
        sent = []
        w.ps = lambda script, *args, timeout=60: sent.append(args) or {"ok": True}
        w.act(42, {"rid": "", "name": "", "type": "Edit"}, "set", 'say "hi" ünï')
        self.assertEqual(len(sent[0]), 1)
        self.assertEqual(json.loads(base64.b64decode(sent[0][0]).decode("utf-8")),
                         {"hwnd": 42, "rid": "-", "name": "", "type": "Edit", "do": "set", "text": 'say "hi" ünï'})
        if os.name != "nt":
            for op in ("desktop.controls", "desktop.shot", "desktop.ocr", "desktop.form.start"):
                r = self.ch.call(op, window="x")
                self.assertFalse(r["ok"])
                self.assertIn("Windows", r["error"])


    def test_20_python_limits_follow_spider_settings(self):
        # Settings, Python: a run may be longer than the old 30-minute cap, and the
        # output kept for the AI follows "Python output shown to the AI".
        r = self.ch.call("python.run", code="print('x' * 5000)\nprint('END')", timeout=5000, out_chars=600)
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["exit_code"], 0)
        self.assertLessEqual(len(r["stdout"]), 700)
        self.assertIn("END", r["stdout"])
        r = self.ch.call("python.run", code="print('x' * 5000)", timeout=30)
        self.assertGreaterEqual(len(r["stdout"]), 5000)          # the old default (8000) still applies when not given

    def test_21_the_note_decides_on_messages_as_you(self):
        r = self.ch.call("note.send", msg={"t": "config", "settings": {"noteCorner": "top-left"}})
        self.assertNotIn("does not take", r.get("error", ""))    # a config message is allowed through to the note
        # 4.1: a message "as you" goes through to the note, and the note decides (Security checks:
        # "Only the note's own box speaks for you"); no note is running here, so it is simply not connected
        r = self.ch.call("note.send", msg={"t": "owner", "text": "x"})
        self.assertNotIn("does not take", r.get("error", ""))
        r = self.ch.call("note.send", msg={"t": "something-else", "text": "x"})
        self.assertIn("does not take", r["error"])

    def test_22_other_extensions_for_the_helper_follow_the_setting(self):
        # Settings, Security checks: "Other extensions that may use the helper". Tested on a copy of the
        # helper's browser registration, so this PC's real one is not touched.
        tmp = Path(tempfile.mkdtemp())
        keep = (spider_helper.HERE, spider_helper.EXTRA_IDS_FILE, spider_helper.manifest_dirs)
        try:
            spider_helper.HERE = tmp
            spider_helper.EXTRA_IDS_FILE = tmp / "allowed_extra_ids.json"
            spider_helper.manifest_dirs = lambda dirs: []
            own, other, third = "a" * 32, "b" * 32, "c" * 32
            main = tmp / (spider_helper.HOST + ".json")
            copy = tmp / "copy" / (spider_helper.HOST + ".json")
            copy.parent.mkdir()
            for p in (main, copy):
                spider_helper.write_json(p, {"name": spider_helper.HOST, "path": "x", "type": "stdio",
                                             "allowed_origins": ["chrome-extension://%s/" % own]})
            spider_helper.write_json(spider_helper.EXTRA_IDS_FILE, {"copies": [str(copy)]})
            r = spider_helper.set_extra_ids([other, other.upper(), "not an id"], own)
            self.assertTrue(r["changed"])
            self.assertEqual(r["allowed"], [own, other])
            for p in (main, copy):
                self.assertEqual(json.loads(p.read_text())["allowed_origins"], ["chrome-extension://%s/" % own, "chrome-extension://%s/" % other])
            r = spider_helper.set_extra_ids([third], "")           # swap: the old extra one goes, Spider's own stays
            self.assertEqual(r["allowed"], [own, third])
            r = spider_helper.set_extra_ids([], "")
            self.assertEqual(r["allowed"], [own])
            self.assertEqual(json.loads(copy.read_text())["allowed_origins"], ["chrome-extension://%s/" % own])
            self.assertFalse(spider_helper.set_extra_ids([], "")["changed"])
        finally:
            spider_helper.HERE, spider_helper.EXTRA_IDS_FILE, spider_helper.manifest_dirs = keep
            shutil.rmtree(tmp, ignore_errors=True)
        self.assertTrue(hasattr(spider_helper.Host, "op_helper_allow"))
        self.assertIn("helper/allowed_extra_ids.json", spider_helper.MACHINE_FILES)

    def test_23_python_sizes_follow_spider_settings(self):
        code = "import sys, os\nprint(len(sys.argv) - 1)\nfor i in range(8):\n    open('f%d.txt' % i, 'w').write('x')"
        r = self.ch.call("python.run", code=code, args=[str(i) for i in range(30)], max_args=25, max_files=3, timeout=30)
        self.assertTrue(r["ok"], r)
        self.assertIn("25", r["stdout"])
        self.assertEqual(len(r["files"]), 3)
        r = self.ch.call("python.run", code=code, args=[str(i) for i in range(30)], timeout=30)
        self.assertIn("20", r["stdout"])                          # as shipped: 20 arguments
        self.assertEqual(len(r["files"]), 8)

    def test_24_stop_gives_the_mouse_and_keyboard_back_at_once(self):
        # 3.4.0: STOP in Spider sends desktop.release. It answers on any PC (nothing to give back off Windows)...
        r = self.ch.call("desktop.release")
        self.assertTrue(r["ok"], r)
        self.assertTrue(r["released"])
        if os.name != "nt":                                       # ...and the steps that take them still say Windows only
            for op in ("desktop.type", "desktop.key", "desktop.focus"):
                r = self.ch.call(op, window="x", text="hi", key="enter")
                self.assertFalse(r["ok"])
                self.assertIn("Windows", r["error"])
        # typing asked for before the STOP stops between its chunks of 20 characters; nothing more is typed
        d = object.__new__(spider_helper.Desktop)
        sent = []
        d._key = lambda *a, **k: 0
        d.u = type("U", (), {"VkKeyScanW": staticmethod(lambda ch: 0x41)})()
        d._send = lambda items: sent.append(len(items))
        with self.assertRaises(RuntimeError) as e:
            d.type_text("a" * 100, halted=lambda: len(sent) >= 2)
        self.assertEqual(len(sent), 2, "two chunks typed, then nothing")
        self.assertIn("typing stopped after 40 of 100 characters", str(e.exception))
        sent.clear()
        self.assertEqual(d.type_text("b" * 45, halted=lambda: False), 45)
        self.assertEqual(len(sent), 3, "without STOP every chunk is typed")
        # requests are told apart by when they arrived: a STOP stops what came before it, never what comes after
        host = object.__new__(spider_helper.Host)
        host.input_halt = 0
        me = threading.current_thread()
        old = getattr(me, "spider_seq", None)
        try:
            me.spider_seq = 5
            host.op_desktop_release({})
            self.assertEqual(host.input_halt, 5)
            me.spider_seq = 4                                     # asked before the STOP
            with self.assertRaises(RuntimeError) as e:
                host._not_halted("pressing Enter")
            self.assertIn("STOP: pressing Enter was not done", str(e.exception))
            self.assertTrue(host._halted(4)())
            me.spider_seq = 6                                     # asked after it: it runs
            host._not_halted("pressing Enter")
            self.assertFalse(host._halted(6)())
            me.spider_seq = 3
            host.op_desktop_release({})
            self.assertEqual(host.input_halt, 5, "an older STOP never undoes a newer one")
            self.assertFalse(host._halted(0)(), "a request with no arrival number is never stopped by mistake")
        finally:
            if old is None:
                del me.spider_seq
            else:
                me.spider_seq = old


class ClickerLimitTests(unittest.TestCase):
    """The Auto Clicker limits come from Spider's Settings (no Clicker needed: the HTTP side is stubbed)."""

    def make(self):
        import clicker_bridge

        class Stub(clicker_bridge.ClickerBridge):
            def __init__(self):
                self.sent = []
            def config(self):
                return {"Steps": []}
            def command(self, command, config=None, hwnd=0, title=""):
                self.sent.append((command, config, hwnd, title))
                return {"ok": True, "runId": 1}
        return Stub()

    def rows(self, n, delay=100):
        return [{"Action": "Key press", "Key": "W", "Hold": 100, "Delay": delay} for _ in range(n)]

    def test_rows_and_timing_follow_the_settings(self):
        c = self.make()
        with self.assertRaises(ValueError) as e:
            c.preset(self.rows(45), "game")                          # 3.x limit: 40 rows
        self.assertIn("Settings", str(e.exception))
        cfg = c.preset(self.rows(45), "game", max_rows=50, max_secs=90)
        self.assertEqual(len(cfg["Steps"]), 45)
        self.assertEqual(cfg["Duration"], 90)
        with self.assertRaises(ValueError):
            c.preset(self.rows(2, delay=9000), "game")               # longer than 5 s by default
        cfg = c.preset(self.rows(2, delay=9000), "game", max_timing_ms=10000)
        self.assertEqual(cfg["Steps"][0]["Delay"], 9000.0)
        self.assertTrue(cfg["DryRun"])                               # never live unless asked
        self.assertEqual(c.sent[-1][0], "validate")

    def test_any_key_follows_the_setting(self):
        c = self.make()
        enter = [{"Action": "Key press", "Key": "Enter", "Hold": 50, "Delay": 100}]
        with self.assertRaises(ValueError) as e:
            c.preset(enter, "game")                                  # as shipped: game keys only
        self.assertIn("Let presets use any key", str(e.exception))
        cfg = c.preset(enter, "game", any_key=True)                  # Settings, Auto Clicker: any key
        self.assertEqual(cfg["Steps"][0]["Key"], "Enter")
        with self.assertRaises(ValueError):
            c.preset([{"Action": "Key press", "Key": "Enter; rm -rf /", "Delay": 1}], "game", any_key=True)

    def test_a_live_run_always_gives_the_clicker_its_window(self):
        """The paired Auto Clicker (v1.5.25) refuses a live spider_once without the exact window
        ("Target window not in front"). With "Stop if the target window changes" off, a live run
        must still work, and the result must say the Clicker keeps watching the window."""
        import types
        c = self.make()

        def command(command, config=None, hwnd=0, title=""):
            c.sent.append((command, config, hwnd, title))
            if command == "spider_once" and not config["DryRun"] and (not hwnd or not title):
                raise RuntimeError("Clicker rejected the command. Check its local status.")   # what the Clicker does
            return {"ok": True, "runId": 7}
        c.command = command
        c.status = lambda: {"runId": 7, "running": False, "completed": True, "executedSteps": 2, "error": ""}
        ws = tempfile.mkdtemp()
        try:
            host = spider_helper.Host.__new__(spider_helper.Host)
            host.ws = spider_helper.Path(ws)
            win = {"hwnd": 4242, "title": "Game", "program": "game.exe"}
            desk = types.SimpleNamespace(focus=lambda hwnd: True)
            host._clicker = lambda: c
            host._clicker_target = lambda title: (desk, win, "game")
            host._clicker_preset_path("p1").write_text(json.dumps({"window": "Game", "process": "game", "steps": self.rows(2)}))
            r = host.op_clicker_run({"name": "p1", "live": True, "watch_window": False})
            self.assertEqual(c.sent[-1][2:], (4242, "Game"))         # the window went to the Clicker
            self.assertTrue(r["completed"])
            self.assertTrue(r["windowWatched"])
            self.assertIn("cannot switch that off", r["note"])
            r = host.op_clicker_run({"name": "p1", "live": False, "watch_window": False})
            self.assertEqual(c.sent[-1][2:], (0, ""))                # a practice run follows the setting
            self.assertFalse(r["windowWatched"])
            self.assertNotIn("note", r)
            host.op_clicker_run({"name": "p1", "live": True})
            self.assertEqual(c.sent[-1][2:], (4242, "Game"))
        finally:
            shutil.rmtree(ws, ignore_errors=True)


class WhoAmIReadBackTests(unittest.TestCase):
    """6.6.1: Who am I reads back where the browser loaded Spider from, and the Auto Clicker's pairing (never its token)."""

    def host(self):
        h = spider_helper.Host.__new__(spider_helper.Host)
        h.ws = spider_helper.Path(tempfile.mkdtemp())
        return h

    def test_the_profile_and_folder_come_from_the_browsers_own_files_and_nothing_else(self):
        me, other, stranger = "a" * 32, "b" * 32, "c" * 32
        root = spider_helper.Path(tempfile.mkdtemp())
        try:
            udd = root / "User Data"
            spider, old, notes = root / "Spider2" / "extension", root / "Spider-old" / "extension", root / "Notes"
            for folder, name, ver in ((spider, "Spider", "6.6.1"), (old, "Spider", "6.5.5"), (notes, "Notes helper", "1.0")):
                folder.mkdir(parents=True)
                (folder / "manifest.json").write_text(json.dumps({"name": name, "version": ver}))
            (udd / "Default").mkdir(parents=True)
            (udd / "Profile 1").mkdir(parents=True)
            (udd / "Default" / "Secure Preferences").write_text(json.dumps({"extensions": {"settings": {
                me: {"path": str(spider), "location": 4, "disable_reasons": []},
                other: {"path": str(old), "location": 4, "disable_reasons": [1]},
                stranger: {"path": str(notes), "location": 4}}}}))
            (udd / "Default" / "Preferences").write_text(json.dumps({"profile": {"name": "Someone's name"}, "extensions": {"settings": {}}}))
            (udd / "Profile 1" / "Preferences").write_text("not json")
            h = self.host()
            h.caller_id = lambda: me
            h.user_data_dirs = lambda: [("usual", udd)]
            r = h.op_browser_profile({})
            self.assertEqual(r["me"], me)
            self.assertEqual([(f["id"], f["profile"], f["path"], f["loaded"], f["off"], f["version"], f["me"]) for f in r["found"]],
                             [(me, "Default", str(spider), "loaded unpacked", False, "6.6.1", True)])
            self.assertEqual([(o["id"], o["path"], o["off"], o["version"]) for o in r["others"]], [(other, str(old), True, "6.5.5")],
                             "another Spider in the same profile is found (switched off there); an extension not named Spider is not listed")
            self.assertNotIn("Someone's name", json.dumps(r), "a profile's display name never leaves the browser's files")
            self.assertEqual(r["looked"], [{"data": str(udd), "how": "usual"}])
            # a copy asked about by its ID is found as well, and a store install is resolved inside the profile
            (udd / "Profile 1" / "Preferences").write_text(json.dumps({"extensions": {"settings": {other: {"path": other + "/6.5.5_0", "location": 1}}}}))
            r = h.op_browser_profile({"ids": [other, "../../etc", 5]})
            store = [f for f in r["found"] if f["profile"] == "Profile 1"]
            self.assertEqual([(f["id"], f["loaded"], f["path"].endswith(spider_helper.os.path.join("Profile 1", "Extensions", other, "6.5.5_0")), f["me"]) for f in store],
                             [(other, "installed from a store", True, False)])
        finally:
            shutil.rmtree(root, ignore_errors=True)

    def test_the_clicker_pairing_is_read_back_without_its_token(self):
        import clicker_bridge
        import http.server
        import threading
        h = self.host()
        tmp = spider_helper.Path(tempfile.mkdtemp())
        try:
            pair = tmp / "spider-session.json"
            h._clicker = lambda: clicker_bridge.ClickerBridge(session=pair)
            r = h.op_clicker_pairing({})
            self.assertEqual((r["present"], r["file"]), (False, str(pair)))
            pair.write_text(json.dumps({"origin": "http://example.com:18765", "token": "f" * 64}))
            r = h.op_clicker_pairing({})
            self.assertEqual((r["present"], r["valid"]), (True, False))
            self.assertIn("not a valid local Clicker pairing", r["why"])
            # a Clicker answering on its port (a stand-in); the token goes to it and nowhere else
            token = "0123456789abcdef" * 4
            seen = []

            class Fake(http.server.BaseHTTPRequestHandler):
                def do_GET(self):
                    seen.append(self.headers.get("X-Clicker-Token"))
                    body = json.dumps({"ok": True, "running": False, "paused": False, "runId": 3, "error": ""}).encode()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(body)

                def log_message(self, *a):
                    pass
            srv = None
            for port in range(18765, 18776):
                try:
                    srv = http.server.HTTPServer(("127.0.0.1", port), Fake)
                    break
                except OSError:
                    continue
            if srv is None:
                self.skipTest("no free Clicker port here")
            threading.Thread(target=srv.serve_forever, daemon=True).start()
            try:
                pair.write_text(json.dumps({"origin": "http://127.0.0.1:%d" % port, "token": token}))
                r = h.op_clicker_pairing({})
                self.assertEqual((r["valid"], r["answering"], r["origin"], r["state"]["running"]), (True, True, "http://127.0.0.1:%d" % port, False))
                self.assertEqual(seen, [token])
                self.assertNotIn(token, json.dumps(r), "the token is never read back")
                self.assertRegex(r["since"], r"^\d{4}-\d\d-\d\dT")
            finally:
                srv.shutdown()
                srv.server_close()
            r = h.op_clicker_pairing({})                             # paired, but the Clicker is not running
            self.assertEqual((r["valid"], r["answering"]), (True, False))
            self.assertIn("failed or timed out", r["why"])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
            shutil.rmtree(h.ws, ignore_errors=True)


class UpdateTests(unittest.TestCase):
    """A newer Spider zip in Downloads installs over the folder, with a backup."""

    def make_zip(self, path, version, files):
        import zipfile
        with zipfile.ZipFile(path, "w") as z:
            z.writestr("Spider2/extension/manifest.json", json.dumps({"name": "Spider", "version": version, "side_panel": {}}))
            for name, text in files.items():
                z.writestr("Spider2/" + name, text)

    def test_late_write_error_restores_originals_and_removes_new_files(self):
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            manifest = root / 'extension' / 'manifest.json'
            manifest.parent.mkdir()
            manifest.write_text('{"version":"6.3.0"}')
            old = root / 'extension' / 'panel.js'
            old.write_text('original')
            archive = root / 'candidate.zip'
            self.make_zip(archive, '6.3.1', {'extension/panel.js': 'new', 'extra.txt': 'new'})
            replace = os.replace
            def locked(src, dest):
                if dest == manifest:
                    self.assertEqual(old.read_text(), 'new')
                    self.assertTrue((root / 'extra.txt').exists())
                    raise PermissionError('simulated locked manifest')
                replace(src, dest)
            with patch.object(spider_helper, 'install_root', return_value=root), patch.object(os, 'replace', locked):
                with self.assertRaisesRegex(PermissionError, 'locked manifest'):
                    spider_helper.apply_update(archive, backups=0)
            self.assertEqual(old.read_text(), 'original')
            self.assertFalse((root / 'extra.txt').exists())
            self.assertEqual(json.loads(manifest.read_text())['version'], '6.3.0')
            self.assertFalse(list(root.glob('.spider-update-*')))

    def test_update_from_downloads(self):
        tmp = tempfile.mkdtemp()
        try:
            root, dl, ws = (os.path.join(tmp, x) for x in ("Spider2", "Downloads", "ws"))
            os.makedirs(os.path.join(root, "extension"))
            os.makedirs(os.path.join(root, "helper"))
            os.makedirs(dl)
            with open(os.path.join(root, "extension", "manifest.json"), "w") as f:
                json.dump({"name": "Spider", "version": "2.3.0", "side_panel": {}}, f)
            with open(os.path.join(root, "extension", "panel.js"), "w") as f:
                f.write("old")
            with open(os.path.join(root, "helper", "com.cavemanfocus.spider.json"), "w") as f:
                f.write("{}")                                          # made on this PC: must survive
            with open(os.path.join(root, "helper", "spider_helper.bat"), "w") as f:
                f.write("this PC's launcher")                            # made on this PC: must survive too
            self.make_zip(os.path.join(dl, "Spider2.4.zip"), "2.4.0", {"extension/panel.js": "new", "helper/spider_helper.py": "# new",
                                                                       "helper/com.cavemanfocus.spider.json": "{\"path\": \"someone else's\"}",
                                                                       "helper/spider_helper.bat": "someone else's launcher"})
            self.make_zip(os.path.join(dl, "Spider2.2.zip"), "2.2.0", {"extension/panel.js": "older"})
            with open(os.path.join(dl, "Spider-evil.zip"), "wb") as f:
                import zipfile
                with zipfile.ZipFile(f, "w") as z:
                    z.writestr("Spider2/extension/manifest.json", json.dumps({"name": "Spider", "version": "9.0.0"}))
                    z.writestr("Spider2/../../outside.txt", "x")
            ch = Channel(ws, SPIDER_DOWNLOADS=dl, SPIDER_UPDATE_ROOT=root)
            try:
                r = ch.call("update.find")
                self.assertEqual(r["current"], "2.3.0")
                newer = [z for z in r["zips"] if z["newer"]]
                self.assertEqual([z["version"] for z in newer], ["9.0.0", "2.4.0"])
                bad = ch.call("update.apply", path=os.path.join(dl, "Spider-evil.zip"))
                self.assertFalse(bad["ok"])
                self.assertIn("outside the Spider folder", bad["error"])
                self.assertFalse(os.path.exists(os.path.join(tmp, "outside.txt")))
                ok = ch.call("update.apply", path=os.path.join(dl, "Spider2.4.zip"))
                self.assertTrue(ok["ok"], ok)
                self.assertEqual((ok["from"], ok["to"]), ("2.3.0", "2.4.0"))
                with open(os.path.join(root, "extension", "panel.js")) as f:
                    self.assertEqual(f.read(), "new")
                with open(os.path.join(ok["backup"], "extension", "panel.js")) as f:
                    self.assertEqual(f.read(), "old")
                with open(os.path.join(root, "helper", "com.cavemanfocus.spider.json")) as f:
                    self.assertEqual(f.read(), "{}")                       # an update never overwrites this PC's helper setup
                with open(os.path.join(root, "helper", "spider_helper.bat")) as f:
                    self.assertEqual(f.read(), "this PC's launcher")
                with open(os.path.join(root, "helper", "spider_helper.py")) as f:
                    self.assertEqual(f.read(), "# new")
                self.assertEqual(ch.call("update.find")["current"], "2.4.0")
                # 4.1, Settings: updates may write outside Spider's folders, replace this PC's setup, keep no backup
                import zipfile
                with zipfile.ZipFile(os.path.join(dl, "Spider-wide.zip"), "w") as z:
                    z.writestr("Spider2/extension/manifest.json", json.dumps({"name": "Spider", "version": "2.5.0", "side_panel": {}}))
                    z.writestr("Spider2/../outside.txt", "allowed now")
                    z.writestr("Spider2/docs/notes.txt", "a folder Spider does not ship")
                    z.writestr("Spider2/helper/spider_helper.bat", "the new launcher")
                n_backups = len(os.listdir(os.path.join(root, "backup")))
                w = ch.call("update.apply", path=os.path.join(dl, "Spider-wide.zip"), inside_only=False, keep_setup=False, backups=0)
                self.assertTrue(w["ok"], w)
                self.assertEqual(w["backup"], "")
                self.assertEqual(len(os.listdir(os.path.join(root, "backup"))), n_backups)     # no new backup, none removed
                with open(os.path.join(tmp, "outside.txt")) as f:
                    self.assertEqual(f.read(), "allowed now")
                with open(os.path.join(root, "docs", "notes.txt")) as f:
                    self.assertEqual(f.read(), "a folder Spider does not ship")
                with open(os.path.join(root, "helper", "spider_helper.bat")) as f:
                    self.assertEqual(f.read(), "the new launcher")
            finally:
                ch.close()
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


class DesktopLinkTests(unittest.TestCase):
    """Spider Desktop's link and ledger, without a window (any Python, any OS)."""

    def setUp(self):
        self.ws = tempfile.mkdtemp()
        self.old = os.environ.get("SPIDER_WORKSPACE")
        os.environ["SPIDER_WORKSPACE"] = self.ws
        import spider_desktop
        self.sd = spider_desktop

    def tearDown(self):
        if self.old is None:
            os.environ.pop("SPIDER_WORKSPACE", None)
        else:
            os.environ["SPIDER_WORKSPACE"] = self.old
        shutil.rmtree(self.ws, ignore_errors=True)

    def test_ledger_is_silk_and_the_helper_checks_it(self):
        sd = self.sd
        led = sd.Ledger(sd.desk_dir() / "desktop_silk.txt")
        led.append("KEEPER", "NOTE", "MESSAGE d1 to=desktop :: a | pipe and\na new line")
        led.append("DESKTOP", "RESULT", "REPLY d1 local, no AI :: " + sd.LOCAL_REPLY)
        again = sd.Ledger(led.path)                    # a restart carries on the same chain
        again.append("DESKTOP", "SYSTEM", "START again")
        text = led.path.read_text(encoding="utf-8")
        self.assertEqual(spider_helper.verify_silk(text)["count"], 3)
        self.assertTrue(sd.verify(text)["ok"])
        self.assertIn("a / pipe and a new line", text)
        bad = text.replace("local, no AI", "local, with AI")
        self.assertFalse(spider_helper.verify_silk(bad)["ok"])
        self.assertFalse(sd.verify(bad)["ok"])

    def test_link_needs_the_key_and_carries_json_only(self):
        sd = self.sd
        listener = sd.Listener(sd.address(), sd.family())
        got = {}

        def serve():
            for _ in range(3):
                conn = listener.accept()
                try:
                    sd.handshake_server(conn, sd.secret())
                    got["msg"] = sd.recv(conn, 5)
                    sd.send(conn, {"t": "pong"})
                    try:
                        got["pickle"] = sd.recv(conn, 5)
                    except Exception as e:
                        got["pickle_error"] = type(e).__name__
                except PermissionError as e:
                    got["refused"] = str(e)
                conn.close()
        th = threading.Thread(target=serve, daemon=True)
        th.start()
        conn, info = sd.connect()                          # 1. knows the key
        self.assertEqual(info["app"], "spider-desktop")
        sd.send(conn, {"t": "ping"})
        self.assertEqual(sd.recv(conn, 5)["t"], "pong")
        import pickle
        conn.send_bytes(pickle.dumps({"t": "owner"}))     # a pickle is never unpickled: it is not JSON
        conn.close()
        from multiprocessing.connection import Client      # 2. does not know the key
        bad = Client(sd.address(), sd.family())
        sd.recv(bad, 5)
        sd.send(bad, {"t": "proof", "mac": "0" * 64, "nonce": "00" * 32})
        self.assertEqual(sd.recv(bad, 5), {"t": "refused"})
        bad.close()
        th.join(5)
        listener.close()
        self.assertEqual(got["msg"], {"t": "ping"})
        self.assertEqual(got.get("pickle_error"), "UnicodeDecodeError")
        self.assertIn("does not know", got["refused"])
        key = (sd.desk_dir() / "desktop.key").read_text().strip()
        self.assertEqual(len(key), 64)
        if os.name != "nt":
            self.assertEqual(os.stat(sd.desk_dir() / "desktop.key").st_mode & 0o777, 0o600)

    def test_switching_off_the_key_lets_any_program_in(self):
        # Settings, Security checks: "The desktop note only talks to programs that know its secret key".
        sd = self.sd
        listener = sd.Listener(sd.address(), sd.family())
        got = {}

        def serve():
            conn = listener.accept()
            got["r"] = sd.handshake_server(conn, sd.secret(), need_key=False)
            got["next"] = sd.recv(conn, 5)
            conn.close()
            conn = listener.accept()                      # Spider itself still proves the key
            got["r2"] = sd.handshake_server(conn, sd.secret(), need_key=False)
            conn.close()
            conn = listener.accept()                      # a note that can't prove the key, to a client that allows it
            got["r3"] = sd.handshake_server(conn, b"x" * 64, need_key=False)
            conn.close()
        th = threading.Thread(target=serve, daemon=True)
        th.start()
        from multiprocessing.connection import Client
        c = Client(sd.address(), sd.family())
        self.assertEqual(sd.recv(c, 5)["key"], "optional")
        sd.send(c, {"t": "owner", "to": "task", "text": "from a program"})     # no proof at all
        self.assertEqual(sd.recv(c, 5)["t"], "welcome")
        sd.send(c, {"t": "ping"})
        c.close()
        conn, info = sd.connect()
        self.assertNotIn("keyless", info)
        conn.close()
        conn, info = sd.connect(need_key=False)
        self.assertTrue(info["keyless"])
        conn.close()
        th.join(5)
        listener.close()
        self.assertEqual(got["r"]["first"]["text"], "from a program")
        self.assertEqual(got["next"], {"t": "ping"})
        self.assertIsNone(got["r2"])

    def test_messages_as_you_from_a_program_follow_the_setting(self):
        # Settings, Security checks: "Only the note's own box speaks for you" (no window needed).
        sd = self.sd
        calls = []

        class Fake:
            cfg = {}
            def setting(self, k, d):
                return self.cfg.get(k, d)
            def __getattr__(self, name):
                return lambda *a, **k: calls.append((name, a, k))
        f = Fake()
        f.ledger = type("L", (), {"append": lambda self, *a: calls.append(("ledger",) + a)})()
        sd.App.owner_from_link(f, 1, {"t": "owner", "to": "task", "text": "do the thing"})
        self.assertIn("link_send", [c[0] for c in calls])
        self.assertNotIn("send_owner", [c[0] for c in calls])
        self.assertTrue(any("REFUSED" in str(c) for c in calls))
        calls.clear()
        f.cfg = {"noteOwnerOnly": False}
        sd.App.owner_from_link(f, 1, {"t": "owner", "to": "task", "text": "do the thing"})
        sent = [c for c in calls if c[0] == "send_owner"]
        self.assertEqual(len(sent), 1)
        self.assertEqual(sent[0][2]["text"], "do the thing")
        self.assertEqual(sent[0][2]["to"], "task")

    def test_note_settings_are_kept_for_the_next_start(self):
        sd = self.sd
        self.assertEqual(sd.load_note_settings(), {})
        sd.save_note_settings({"noteCorner": "top-left", "noteOpacity": 80, "noteHotkeys": False})
        self.assertEqual(sd.load_note_settings()["noteCorner"], "top-left")
        (sd.desk_dir() / "note_settings.json").write_text("not json", encoding="utf-8")
        self.assertEqual(sd.load_note_settings(), {})                # a damaged file is ignored, never fatal

    def _fake_app(self, cfg):
        """An App with stand-ins for the window (no tkinter or screen needed): records moves."""
        import queue
        import types
        sd = self.sd
        moves = []

        class Win:
            def __init__(self, name):
                self.name = name

            def geometry(self, spot):
                moves.append((self.name, spot))

            def __getattr__(self, attr):                    # attributes(), update_idletasks(), winfo_*()
                return lambda *a, **k: 0
        app = types.SimpleNamespace(cfg=dict(cfg), q=queue.Queue(), root=Win("note"), bubble=Win("spider"),
                                    keys_note=None, placed=False, hotkey_tid=None, ledger=sd.Ledger(sd.desk_dir() / "t_silk.txt"))
        for name in ("setting", "corner_spots", "apply_config", "keys_setting_changed", "hotkey_loop"):
            setattr(app, name, getattr(sd.App, name).__get__(app))
        return app, moves

    def test_a_settings_change_never_moves_a_note_you_placed(self):
        app, moves = self._fake_app({})
        app.apply_config({}, record=False)                                   # the start: into your corner
        self.assertEqual([m[0] for m in moves], ["note", "spider"])
        base = {"noteCorner": "bottom-right", "noteOpacity": 100, "noteOnTop": True, "noteGreeting": True, "noteHotkeys": True}
        moves.clear()
        app.apply_config(base)                                               # Spider resends them (any setting changed)
        app.apply_config(dict(base, noteOpacity=80))
        self.assertEqual(moves, [])                                          # stays where you dragged it
        app.apply_config(dict(base, noteCorner="top-left"))                  # you chose another corner: it goes there
        self.assertEqual([m[0] for m in moves], ["note", "spider"])

    def test_desktop_keys_off_gives_the_keys_back(self):
        """Windows only for real; here with a stand-in for user32. Off must let go of Ctrl+Alt+Home
        and Ctrl+Alt+End (other programs get them back), on takes them again."""
        import ctypes
        import types
        from unittest import mock
        sd = self.sd
        app, _ = self._fake_app({"noteHotkeys": True})
        calls, posted = [], []

        def turn(on):
            def f():
                app.cfg["noteHotkeys"] = on
            return f
        inbox = [(turn(False), sd.WM_KEYS_SETTING, 0), (turn(True), sd.WM_KEYS_SETTING, 0), (lambda: None, sd.WM_HOTKEY, 2)]

        class User32:
            def RegisterHotKey(self, hwnd, i, mods, vk):
                calls.append(("take", i))
                return 1

            def UnregisterHotKey(self, hwnd, i):
                calls.append(("let go", i))
                return 1

            def PeekMessageW(self, *a):
                return 0

            def GetMessageW(self, ref, *a):
                if not inbox:
                    return 0
                before, kind, wparam = inbox.pop(0)
                before()
                ref._obj.message, ref._obj.wParam = kind, wparam
                return 1

            def PostThreadMessageW(self, tid, kind, w, l):
                posted.append((tid, kind))
                return 1
        fake = types.SimpleNamespace(user32=User32(), kernel32=types.SimpleNamespace(GetCurrentThreadId=lambda: 4242))
        with mock.patch.object(ctypes, "windll", fake, create=True), mock.patch.object(sd, "WIN", True):
            app.hotkey_loop()
            self.assertEqual(calls, [("take", 1), ("take", 2), ("let go", 1), ("let go", 2), ("take", 1), ("take", 2)])
            self.assertEqual(app.hotkey_tid, 4242)
            got = []
            while not app.q.empty():
                got.append(app.q.get())
            self.assertEqual([g[0] for g in got], ["hotkeys", "hotkeys", "hotkey"])
            self.assertEqual(got[-1], ("hotkey", 2))
            app.apply_config({"noteHotkeys": False})                         # the setting changes: the key thread is woken
            app.apply_config({"noteHotkeys": False, "noteOpacity": 90})      # other settings: it is not
            self.assertEqual(posted, [(4242, sd.WM_KEYS_SETTING)])
            self.assertIn("keys are off", app.keys_note)

    def test_who_am_i_keeps_each_spider_that_calls_and_checks_its_own_files(self):
        """6.6: each Spider's hello is kept with its version (callers.list), and files.check fingerprints the
        helper's own files exactly as tools/make_files.py does (Who am I compares them with FILES.json)."""
        ws = tempfile.mkdtemp()
        try:
            a = Channel(ws)
            try:
                h = a.call("hello", spider="6.6")
                self.assertTrue(h["ok"])
                self.assertEqual(h["caller"], "abcdefghijklmnopabcdefghijklmnop")
                self.assertIn("whoami", h["features"])
                a.call("hello", spider="6.6")
                c = a.call("callers.list")
                self.assertEqual(c["me"], "abcdefghijklmnopabcdefghijklmnop")
                self.assertEqual([(x["id"], x["version"], x["n"]) for x in c["callers"]], [("abcdefghijklmnopabcdefghijklmnop", "6.6", 2)])
                self.assertLessEqual(c["callers"][0]["first"], c["callers"][0]["last"])
                a.call("hello", spider="6.6<script>")               # only a version's letters are kept
                self.assertEqual(a.call("callers.list")["callers"][0]["version"], "6.6script")
                f = a.call("files.check")
                with open(os.path.join(ROOT, "extension", "FILES.json"), encoding="utf-8") as fh:
                    listed = json.load(fh)
                self.assertEqual(f["files"], listed["helperFiles"], "run python tools/make_files.py after the last edit")
                self.assertEqual(f["version"], listed["helper"])
                self.assertEqual(os.path.normcase(f["dir"]), os.path.normcase(os.path.join(ROOT, "helper")))
            finally:
                a.close()
            with open(os.path.join(ws, "callers.json"), encoding="utf-8") as fh:
                self.assertEqual(list(json.load(fh)), ["abcdefghijklmnopabcdefghijklmnop"])
        finally:
            shutil.rmtree(ws, ignore_errors=True)

    def test_note_ops_say_plainly_what_is_missing(self):
        ch = Channel(self.ws)
        try:
            r = ch.call("note.send", msg={"t": "not-a-note-message", "text": "x"})
            self.assertFalse(r["ok"])                       # only messages the note knows go through
            self.assertIn("does not take", r["error"])
            import importlib.util
            if importlib.util.find_spec("tkinter") is None:
                r = ch.call("note.open", wait_s=40)
                self.assertFalse(r["ok"])
                self.assertIn("no tkinter", r["error"])
            self.assertTrue(ch.call("hello")["desknote"] in (True, False))
        finally:
            ch.close()


if __name__ == "__main__":
    unittest.main()
