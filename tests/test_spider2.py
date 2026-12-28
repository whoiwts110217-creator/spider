# End-to-end tests for Spider 2: the REAL extension, loaded into a REAL
# Chrome, driving fake websites and fake AIs on 127.0.0.1.
#   python -m unittest tests.test_spider2 -v
import json
import math
import re
import os
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
EXT = os.path.join(ROOT, "extension")
sys.path.insert(0, ROOT)

from tests.cdp import Browser, CDPError, Page, find_browser  # noqa: E402
from tests.fixtures import Server, adapters_for          # noqa: E402
from tests.oss_silk.silk import Silk as PySilk           # noqa: E402

HELPER = os.path.join(ROOT, "helper", "spider_helper.py")
EVIDENCE = os.path.join(EXT, "evidence", "lab.json")
# 6.6.1: each Prove it result is kept up to this many characters, as the self-test keeps it (selftest.js DETAIL_MOST)
DETAIL_MOST = 1000
# Which lab tests prove which MILLENNIUM pieces (the self-test adds its own).
LAB_BLOCKS = {
    "test_01_newsletter_asks_then_acts_with_real_clicks": ["BR-OPERATE", "POL-APPROVE", "BR-CARD", "SK-PYCOMPAT"],
    "test_02_trust_this_task_skips_later_ok_clicks": ["POL-APPROVE"],
    "test_03_never_types_passwords_and_hands_login_to_you": ["POL-SECRET"],
    "test_04_page_cannot_approve_for_you": ["BR-CARD"],
    "test_06_login_pause_then_switch_to_another_ai": ["AI-FAILOVER"],
    "test_07_hung_ai_fails_over_without_resending": ["AI-FAILOVER", "AI-CHAT"],
    "test_05_stop_button_stops_everything": ["POL-STOP"],          # 6.6.2: STOP, a piece of its own
    "test_09_ask_several_ais_and_cross_check": ["AI-CROSSCHECK"],
    "test_14_risk_rules": ["POL-RISKY"],
    "test_20_read_never_goes_past_the_last_part_and_resets": ["BR-READ"],
    "test_21_find_searches_the_whole_page": ["BR-FIND"],
    "test_22_goto_moves_the_tab_spider_is_watching": ["BR-NAV"],
    "test_23_goto_that_goes_nowhere_is_reported_not_faked": ["BR-NAV", "AG-VERIFY"],
    "test_24_link_that_opens_a_new_tab_is_followed": ["BR-NEWTAB"],
    "test_27_auto_allow_ordinary_steps_but_never_risky_ones": ["POL-RISKY"],
    "test_32_boba_loop_runs_tasks_back_to_back": ["LOOP-BOBA"],
    "test_38_project_questions_go_back_to_boba": ["LOOP-BOBA"],
    "test_41_python_step_shows_code_and_always_asks": ["PY-EXEC", "POL-CODEGATE"],
    "test_43_tool_goes_found_to_reusable_in_a_task": ["TL-RECORD", "TL-STAGES"],
    "test_44_known_tools_are_offered_to_the_brain": ["TL-REUSE"],
    "test_46_cut_off_task_resumes": ["AG-RECOVER"],
    "test_48_millennium_shows_recorded_evidence_only": ["UI-MILL"],
    "test_49_sphere_nodes_open_the_real_records": ["UI-SPHERE"],
    "test_52_learns_a_task_then_replays_it_without_asking_the_ai": ["SKL-LEARN", "SKL-REPLAY"],
    "test_53_skills_added_on_the_fly": ["SKL-ADD", "SKL-USE", "SKL-SCRIPT", "TL-OPERATE"],
    "test_54_the_ai_sees_a_screenshot": ["VIS-LOOK"],
    "test_55_a_schedule_runs_a_task_by_itself": ["SCH-RUN", "NOTE-SEND"],
    "test_56_a_watch_tells_you_when_a_page_changes": ["SCH-WATCH", "NOTE-SEND"],
    "test_57_report_a_problem_makes_one_file": ["REP-BUNDLE"],
    "test_58_update_from_downloads_with_one_click": ["UPD-APPLY"],
    "test_59_spider_guesses_and_keeps_score": ["SKL-GUESS"],
    "test_60_starter_skills_come_with_spider": ["SKL-PACK"],
    "test_61_a_repo_link_adds_every_skill_in_it": ["SKL-REPO", "SKL-SCRIPT"],
    "test_62_lego_map_matches_the_code": ["UI-LEGO"],
    "test_63_spider_opens_and_spins_its_own_sphere": ["UI-SPHERE", "BR-NAV"],
    "test_64_a_task_that_names_sphere_works_in_that_tab_and_can_drag": ["UI-SPHERE", "BR-TAB"],
    "test_65_sphere_website_and_spider_keep_the_same_spin": ["UI-SPHERE"],
    "test_66_a_send_the_page_ignored_goes_on_a_real_click": ["AI-CHAT"],
    "test_67_a_notice_that_may_mean_agreeing_is_asked_about_not_clicked": ["AI-CHAT"],
    "test_68_a_stop_button_that_never_goes_away_does_not_stall_spider": ["AI-CHAT"],
    "test_70_a_closed_work_tab_is_opened_again_once": ["AG-RECOVER"],
    "test_71_spider_desktop_two_way_note": ["DK-NOTE"],
    "test_72_tasks_cards_and_pause_from_the_desktop": ["DK-NOTE", "POL-APPROVE"],
    "test_99_tampered_silk_locks_spider": ["SK-TAMPER", "SK-CHAIN"],
    # 4.0: settings and debug
    "test_73_settings_page_lists_every_setting_with_a_switch": ["SET-CENTER", "SET-LEDGER"],
    "test_74_loosening_a_protection_needs_your_typed_yes": ["SET-CONFIRM", "SET-LEDGER"],
    "test_75_presets_show_every_change_before_applying": ["SET-PRESET"],
    "test_76_a_risky_kind_follows_your_setting": ["SET-POLICY", "POL-RISKY"],
    "test_77_practice_mode_asks_but_does_nothing_for_real": ["SET-PRACTICE"],
    "test_78_step_by_step_asks_even_for_reading": ["SET-STEP"],
    "test_79_sites_on_your_lists_are_not_read_or_touched": ["SET-SITES"],
    "test_80_a_switched_off_ability_is_not_offered_or_run": ["SET-ABILITY"],
    # 4.1: every check has a switch
    "test_85_with_real_clicks_only_off_a_page_can_press_allow": ["SEC-PAGECLICK", "SEC-SWITCH"],
    "test_86_fully_autonomous_runs_a_risky_task_with_no_cards": ["SET-AUTONOMOUS", "SEC-SWITCH", "SET-POLICY"],
    "test_99zz_with_the_ledger_check_off_nothing_is_checked_until_you_ask": ["SEC-LEDGERCHECK"],
    # 4.2: faster without guessing
    "test_87_the_ai_plans_several_steps_and_spider_checks_each": ["FAST-PLAN", "FAST-QUICK", "FAST-EXPECT"],
    "test_88_a_replay_finishes_without_the_ai_only_when_the_page_agrees": ["FAST-FINISH", "SKL-REPLAY"],
    "test_89_the_quick_page_check_waits_for_what_is_coming_and_no_longer": ["FAST-SETTLE"],
    "test_90_a_plan_can_finish_the_task_only_with_proof_on_the_page": ["FAST-PLANDONE", "FAST-PLAN"],
    "test_81_secrets_follow_your_setting_and_stay_masked": ["POL-SECRET", "SET-POLICY"],
    "test_82_debug_page_checks_and_live_trail": ["DBG-PAGE", "DBG-TRAIL"],
    "test_83_the_note_follows_its_settings": ["DK-CONFIG"],
    "test_84_own_control_pages_stay_off_limits_unless_you_allow": ["SET-POLICY"],
    # 5.0: one place to ask, see the step, stop it and find the evidence
    "test_93_each_step_says_where_it_goes_why_it_waits_and_how_it_ended": ["UI-ROUTE", "UI-WHY", "UI-STEPS", "UI-EVIDENCE"],
    "test_94_the_owners_bay_millennium_chain_and_sphere_actions": ["UI-BAY", "UI-CHAIN", "UI-DOHERE", "UI-LOOK"],
    "test_95_the_spider_on_the_page_walks_to_each_thing_before_spider_uses_it": ["UI-CRAWL"],
    "test_96_the_page_spiders_moves_each_follow_a_real_step": ["UI-CRAWL"],
    "test_97_spiders_own_brain_does_plain_steps_and_hands_the_rest_to_the_ai": ["AI-OWN", "AG-PLAN"],
    "test_98_a_local_ai_on_this_pc_can_be_the_brain": ["AI-LOCAL", "AI-FAILOVER"],
    "test_98s_a_swarm_runs_several_tasks_at_once_each_with_its_own_spider": ["AG-SWARM"],
    "test_98t_remote_control_from_your_phone_messages_and_the_sphere_website": ["RC-REMOTE", "NOTE-SEND", "POL-RISKY"],
    # 6.1: live
    "test_98u_live_from_afar_each_step_and_a_picture_to_your_phone": ["RC-LIVE", "RC-SCREEN", "AG-SWARM"],
    "test_98v_the_live_wall_shows_each_swarm_workers_page_in_the_panel": ["UI-WALL", "AG-SWARM"],
    "test_98x_sphere_shows_each_swarm_worker_on_its_own_line_and_the_newest_steps": ["UI-TRAIL", "UI-SPHERE", "AG-SWARM"],
    # 6.2: Spider's web
    "test_98y_spiders_web_draws_the_site_while_read_site_reads_it": ["UI-WEB", "UI-SPHERE"],
    # 6.3: what changed
    "test_98z_what_changed_since_spider_last_read_the_site": ["UI-CHANGES", "SCH-SITE", "UI-WEB", "UI-SPHERE"],
    "test_98za_several_readers_read_one_site_each_with_its_own_spider": ["AG-READERS", "UI-WEB", "UI-SPHERE"],
    # 6.5: every move on screen
    "test_98zb_spider_at_work_draws_every_move": ["UI-MOVES", "UI-SPHERE", "AG-MISSION"],
    # 6.5.1: every move, everywhere (the light, Unknown on SPHERE, the Stop timing, the film)
    "test_98zc_the_light_says_what_spider_does_and_for_how_long": ["UI-MOVES", "UI-SPHERE", "AG-RECOVER"],
    # 6.5.4: the page spider, natural
    "test_98zd_the_page_spider_stays_on_the_screen_and_says_why_when_it_cannot": ["UI-CRAWL", "BR-POPUP", "BR-CARD"],
    "test_98ze_the_page_spider_walks_like_a_spider_and_in_time": ["UI-CRAWL"],
    "test_98zf_read_site_looks_for_words_on_every_page": ["UI-FIND", "UI-WEB", "UI-SPHERE"],
    "test_98zg_the_page_spider_says_it_waits_at_every_speed_and_size_and_with_less_motion": ["UI-CRAWL", "BR-CARD"],
    "test_98zh_an_answer_the_reader_cannot_see_is_looked_for_with_a_picture": ["AI-SAW", "AI-FAILOVER", "UI-MOVES"],
    "test_98zi_the_maps_helper_and_mission_control_blink_on_each_real_message": ["UI-BAY", "PY-HELPER"],
    "test_98zj_the_board_shows_each_wait_for_the_page_and_closes_it_when_the_page_settles": ["UI-MOVES", "FAST-SETTLE"],
    "test_98zk_one_swarm_task_stops_on_its_own_row_and_the_others_carry_on": ["AG-SWARM"],
    "test_98zl_who_am_i_reads_this_spider_back_from_its_files_and_names_a_changed_one": ["DBG-WHOAMI"],
    "test_98zm_one_spider_shows_every_part_and_blinks_only_the_ones_that_really_talk": ["UI-ONE"],
    "test_98zn_millennium_colours_each_piece_as_prove_it_runs_and_says_what_needs_work": ["UI-NEEDS"],
    "test_98zo_prove_one_piece_again_adds_to_the_results_and_brings_what_it_needs": ["UI-AGAIN"],
    "test_98zp_each_piece_shows_its_code_line_by_line_and_prove_it_hashes_the_same_lines": ["UI-SOURCE", "UI-MILL"],
    "test_98zq_proof_you_can_hold_fills_the_checklist_from_evidence_and_prints_the_hp_sheet": ["UI-PROOF"],
    "test_98zr_sphere_draws_every_kind_and_says_why_two_things_are_linked": ["UI-KINDS", "UI-SPHERE", "UI-ONE"],
    "test_98zs_moves_travel_the_sphere_and_a_cut_off_task_waits_grey_with_its_resume_knot": ["UI-SPARKS", "AG-RECOVER", "UI-MOVES"],
    "test_98zt_one_swarm_task_pauses_on_its_own_and_the_others_carry_on": ["AG-SWARM", "RC-REMOTE"],
    "test_98zu_the_mouse_and_keyboard_go_one_at_a_time_and_stop_gives_them_back": ["DK-INPUT", "UI-ROUTE"],
    "test_98zv_read_site_says_the_sites_health": ["UI-HEALTH", "UI-WEB", "UI-SPHERE"],
    "test_98zw_the_debug_page_lists_each_worker_on_its_own_row": ["DBG-PAGE", "AG-SWARM", "DK-INPUT"],
    "test_98zx_millennium_draws_abilities_from_pieces_keeps_your_capabilities_and_replays_a_failure": ["UI-ABILITY", "UI-ASSEMBLE", "UI-REPLAY", "UI-ONE"],
}

CHROME = shutil.which("google-chrome") or shutil.which("chromium") or find_browser()
PORT = 9411


def free_port(preferred=PORT):
    """The browser's debugging port. A browser left over from a crashed run may still hold the usual
    one; then the tests would quietly drive that old browser, so take a free port instead."""
    import socket
    for p in (preferred, 0):
        with socket.socket() as s:
            try:
                s.bind(("127.0.0.1", p))
                return s.getsockname()[1]
            except OSError:
                continue
    raise RuntimeError("no free port for the test browser")
H = None


def read_text(path):
    with open(path, encoding="utf-8", errors="replace") as f:
        return f.read()


def soft_js(page, expr):
    """A page's answer, or None while it is (re)loading and has no page to ask."""
    try:
        return page.js(expr)
    except CDPError:
        return None


class Harness:
    def __init__(self):
        self.port = free_port()
        self.srv = Server().__enter__()
        self.tmp = tempfile.mkdtemp()
        self.ws = os.path.join(self.tmp, "workspace")
        self.downloads = os.path.join(self.tmp, "Downloads")           # where a new Spider zip would land
        self.uproot = os.path.join(self.tmp, "Spider2")                 # a stand-in install for update tests
        os.makedirs(self.downloads)
        os.makedirs(os.path.join(self.uproot, "extension"))
        shutil.copy(os.path.join(EXT, "manifest.json"), os.path.join(self.uproot, "extension", "manifest.json"))
        self.env = dict(os.environ, SPIDER_WORKSPACE=self.ws, SPIDER_DOWNLOADS=self.downloads, SPIDER_UPDATE_ROOT=self.uproot)
        prof = os.path.join(self.tmp, "prof")
        os.makedirs(prof)
        # Preserve any existing Windows HKCU NativeMessagingHosts entries so tests never clobber the user's install.
        self._saved_reg = {}
        if os.name == "nt":
            import winreg
            for k in (r"Software\Microsoft\Edge\NativeMessagingHosts\com.cavemanfocus.spider",
                      r"Software\Google\Chrome\NativeMessagingHosts\com.cavemanfocus.spider",
                      r"Software\Chromium\NativeMessagingHosts\com.cavemanfocus.spider"):
                try:
                    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, k) as rk:
                        self._saved_reg[k] = winreg.QueryValue(rk, None)
                except OSError:
                    self._saved_reg[k] = None
        # set the helper up exactly the way a person does (the ID comes from the folder)
        r = subprocess.run([sys.executable, HELPER, "install", "--profile-dir", prof], capture_output=True, text=True, env=self.env)
        assert r.returncode == 0, r.stdout + r.stderr
        self.results = {}          # lab test name -> passed? (None: skipped here)
        self.skips = {}            # lab test name -> why it was skipped here
        self.selftest = None
        self.selftest_at = None
        args = [CHROME, "--headless=new", "--no-sandbox", "--user-data-dir=" + os.path.join(self.tmp, "prof"),
                "--remote-debugging-port=%d" % self.port, "--load-extension=" + EXT,
                "--disable-extensions-except=" + EXT, "--no-first-run", "about:blank"]
        self.proc = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=self.env)
        self.b = Browser(port=self.port)
        for _ in range(60):
            if self.b.alive():
                break
            time.sleep(0.25)
        self.ext = None
        for _ in range(40):
            for t in self.b._http("/json/list"):
                if t["url"].startswith("chrome-extension://") and t["url"].endswith(("/sw.js", "/welcome.html")):
                    self.ext = t["url"].split("/")[2]
            if self.ext:
                break
            time.sleep(0.25)
        assert self.ext, "extension did not load"
        self.p = self.b.new_tab("chrome-extension://%s/panel.html" % self.ext)
        for _ in range(40):
            try:
                if self.p.js("!!(window.spider && window.spider.engine)"):
                    break
            except CDPError:
                pass
            time.sleep(0.25)
        self.base = self.srv.base
        self.defaults = dict(ais=["planner", "alpha", "beta", "gamma"], brain="planner", judge="",
                             adapterOverrides=adapters_for(self.base), answerTimeout=30, stableMs=1200,
                             pollMs=300, loginWaitMs=4000, searchUrl=self.base + "/search?q={q}",
                             crawlDelayMs=0, closeBrain=False, maxSteps=30, pages=6,
                             autoAllow=False, autoSecs=2, pyTimeout=60, labRun=True, project="Caveman Focus")
        self.n = 0
        self.settings()

    def write_evidence(self):
        """MILLENNIUM's lab column: one record per piece, from this run only. A
        piece is GREEN in the lab only if every test that covers it passed."""
        env = self.js("window.spider.records.envFrom(window.spider.helper.info, true)")
        version = self.js("chrome.runtime.getManifest().version")
        per = {}
        for r in (self.selftest or {}).get("records", []):
            per.setdefault(r["block"], []).append((r["pass"], "self-test " + r["test"] + ": " + r["detail"]))
        for name, ok in self.results.items():
            note = " (skipped here: %s)" % self.skips[name] if name in self.skips else ""
            for b in LAB_BLOCKS.get(name, []):
                per.setdefault(b, []).append((ok, "lab " + name + note))
        now = time.strftime("%Y-%m-%dT%H:%M:%S%z")
        now = now[:-2] + ":" + now[-2:]
        recs = []
        # 6.6.1: each Prove it check's own record ships too (the Proof page's lab column), timed when Prove it ran:
        # older than the piece's "lab suite" record below, so MILLENNIUM's colours still come from the whole run
        then = self.selftest_at or now
        then = then[:-2] + ":" + then[-2:] if re.search(r"[+-]\d{4}$", then) else then
        if then >= now:
            then = now[:17] + "%02d" % max(0, int(now[17:19]) - 1) + now[19:]
        for r in (self.selftest or {}).get("records", []):
            recs.append({"block": r["block"], "test": r["test"], "pass": r["pass"], "detail": str(r.get("detail", ""))[:DETAIL_MOST], "at": then,
                         "version": version, "env": env["id"], "ms": r.get("ms", 0)})
        for block, rs in sorted(per.items()):
            vals = [p for p, _ in rs]
            ok = False if False in vals else (True if True in vals else None)
            why = "; ".join(d for p, d in rs if p is ok)[:380]
            recs.append({"block": block, "test": "lab suite", "pass": ok, "detail": why, "at": now, "version": version, "env": env["id"]})
        os.makedirs(os.path.dirname(EVIDENCE), exist_ok=True)
        with open(EVIDENCE, "w", encoding="utf-8") as f:
            json.dump({"env": env, "version": version, "generated": now, "records": recs}, f, indent=1)

    def desk(self):
        """Spider Desktop's own module, pointed at this run's workspace (None when it can't run here)."""
        import importlib.util
        if importlib.util.find_spec("tkinter") is None or not (os.name == "nt" or os.environ.get("DISPLAY")):
            return None
        os.environ["SPIDER_WORKSPACE"] = self.ws
        sys.path.insert(0, os.path.join(ROOT, "helper"))
        import spider_desktop
        return spider_desktop

    def close(self):
        try:
            self.proc.terminate()
            self.proc.wait(10)
        except Exception:
            self.proc.kill()
        sd = self.desk()                       # Spider Desktop outlives the browser on purpose: end it here
        if sd:
            try:
                conn, _ = sd.connect(timeout=3)
                sd.send(conn, {"t": "state?", "n": 1})
                pid = sd.recv(conn, 5).get("pid")
                conn.close()
                if pid:
                    os.kill(pid, 15)
            except Exception:
                pass
        self.srv.__exit__()
        shutil.rmtree(self.tmp, ignore_errors=True)
        if os.name == "nt" and getattr(self, "_saved_reg", None):
            import winreg
            for k, val in self._saved_reg.items():
                try:
                    if val is None:
                        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, k)
                    else:
                        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, k) as rk:
                            winreg.SetValueEx(rk, "", 0, winreg.REG_SZ, val)
                except OSError:
                    pass

    # ---- panel
    def js(self, expr, timeout=60):
        return self.p.js(expr, timeout=timeout)

    def settings(self, **kw):
        # the lab's settings plus these; everything else stays as it is (like Spider 3)
        s = dict(self.defaults, **kw)
        self.js("window.spider.setSettings(%s).then(() => true)" % json.dumps(s))

    def reset_settings(self, **kw):
        # every one of Spider 4's settings back to how it ships, then the lab's settings: nothing leaks between tests
        s = dict(self.defaults, **kw)
        self.js("import('./lib/settings.js').then((S) => window.spider.setSettings(Object.assign(S.defaults(), %s))).then(() => true)" % json.dumps(s))

    # ---- Spider's own pages (Settings, Debug): real clicks and typing, like a person
    def own_page(self, name, ready="document.body.dataset.ready === '1'"):
        pg = self.b.new_tab("chrome-extension://%s/%s" % (self.ext, name))
        for _ in range(120):
            try:
                if pg.js(ready):
                    return pg
            except CDPError:
                pass
            time.sleep(0.25)
        raise AssertionError("%s never finished opening" % name)

    def real_click(self, page, css):
        box = page.js("(() => { const e = document.querySelector(%s); if (!e) return null; e.scrollIntoView({block: 'center'});"
                      " const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()" % json.dumps(css))
        assert box, "nothing matches " + css
        x, y = box
        for typ in ("mouseMoved", "mousePressed", "mouseReleased"):
            page.call("Input.dispatchMouseEvent", {"type": typ, "x": x, "y": y, "button": "left", "clickCount": 1,
                                                   "buttons": 1 if typ == "mousePressed" else 0})
        time.sleep(0.3)

    def stored(self):
        return self.js("chrome.storage.local.get('settings').then((g) => g.settings)")

    def state(self):
        return self.js("window.spider.state()")

    def busy(self):
        return self.js("window.spider.engine.busy")

    def wait(self, pred, timeout=90, what="condition"):
        end = time.time() + timeout
        st = None
        while time.time() < end:
            st = self.state()
            if pred(st):
                return st
            time.sleep(0.3)
        raise AssertionError("timed out waiting for %s; state=%s" % (what, self.brief(st)))

    @staticmethod
    def brief(st):
        # the state without its long log, then the newest log lines: what happened last is what explains a failure
        if not isinstance(st, dict):
            return json.dumps(st)[:3000]
        rest = {k: v for k, v in st.items() if k != "log"}
        tail = ["%s %s" % (l.get("icon", ""), str(l.get("text", ""))[:200]) for l in (st.get("log") or [])[-25:]]
        return json.dumps(rest, indent=1)[:2500] + "\nnewest log lines:\n" + "\n".join(tail)

    def wait_card(self, kind=None, timeout=90):
        return self.wait(lambda s: s["waiting"] and (kind is None or s["waiting"]["type"] == kind),
                         timeout, "a %s card" % (kind or "waiting"))

    def wait_idle(self, timeout=120):
        end = time.time() + timeout
        while time.time() < end:
            if not self.busy():
                return self.state()
            time.sleep(0.3)
        raise AssertionError("Spider still busy; state=%s" % self.brief(self.state()))

    def press(self, label):
        ok = self.js("window.spider.press(%s)" % json.dumps(label))
        assert ok, "no button %r on the card: %s" % (label, self.state()["waiting"])

    def go(self, mode, text, **extra):
        js = "window.spider.setMode(%s); document.querySelector('#task').value = %s;" % (json.dumps(mode), json.dumps(text))
        if "pages" in extra:
            js += "document.querySelector('#crawlpages').value = %d;" % extra["pages"]
        if mode == "crawl":                    # (6.5.4: Look for keeps what was typed: each read here says what it looks for)
            js += "document.querySelector('#crawlfind').value = %s;" % json.dumps(extra.get("find", ""))
        if "judge" in extra:
            js += "document.querySelector('#judge').value = %s;" % json.dumps(extra["judge"])
        if "uncheck" in extra:
            for n in extra["uncheck"]:
                js += "document.querySelector('#aipick input[value=%s]').checked = false;" % json.dumps(n)
        js += "document.querySelector('#go').click(); true"
        self.js(js)

    # ---- work tabs
    def open(self, path):
        # open it the way a person would: a new tab in the browser window
        self.n += 1
        url = self.base + path + ("&" if "?" in path else "?") + "t=%d" % self.n
        # (and that window is the one in use: a task that names no page starts here, whatever
        # windows earlier tests left open; the full 6.1 lab run found a swarm's window chosen)
        self.js("chrome.tabs.getCurrent().then(me => chrome.tabs.create({windowId: me.windowId, url: %s, active: true}))"
                ".then((t) => chrome.windows.update(t.windowId, {focused: true}).catch(() => null)).then(() => true)" % json.dumps(url))
        t = None
        for _ in range(60):
            for tg in self.b._http("/json/list"):
                if tg.get("type") == "page" and tg.get("url") == url:
                    t = Page(self.b, tg)
                    break
            if t:
                break
            time.sleep(0.2)
        assert t, "could not open " + url
        for _ in range(100):                      # a busy machine can take a while: wait for a whole page (body and all)
            try:
                if t.js("document.readyState === 'complete' && !!document.body"):
                    break
            except CDPError:
                pass
            time.sleep(0.2)
        else:
            raise AssertionError("the page %s never finished loading" % url)
        return t

    def overlay_click(self, page, cls="allow", timeout=30):
        end = time.time() + timeout
        while time.time() < end:
            doc = page.call("DOM.getDocument", {"depth": -1, "pierce": True})
            found = []

            def walk(n):
                attrs = n.get("attributes", [])
                d = dict(zip(attrs[::2], attrs[1::2]))
                if n.get("nodeName") == "BUTTON" and d.get("class") == cls:
                    found.append(n["nodeId"])
                for c in n.get("children", []) + n.get("shadowRoots", []):
                    walk(c)
            walk(doc["root"])
            if found:
                q = page.call("DOM.getBoxModel", {"nodeId": found[0]})["model"]["content"]
                x, y = (q[0] + q[4]) / 2, (q[1] + q[5]) / 2
                for typ in ("mouseMoved", "mousePressed", "mouseReleased"):
                    page.call("Input.dispatchMouseEvent", {"type": typ, "x": x, "y": y, "button": "left",
                                                           "clickCount": 1, "buttons": 1 if typ == "mousePressed" else 0})
                return True
            time.sleep(0.3)
        raise AssertionError("Spider's approval card never appeared on the page")

    def overlay_text(self, page):
        doc = page.call("DOM.getDocument", {"depth": -1, "pierce": True})
        out = []

        def walk(n, inside=False):
            attrs = n.get("attributes", [])
            d = dict(zip(attrs[::2], attrs[1::2]))
            inside = inside or d.get("id") == "spider-approval-host"
            if inside and n.get("nodeType") == 3:
                out.append(n.get("nodeValue", ""))
            for c in n.get("children", []) + n.get("shadowRoots", []):
                walk(c, inside)
        walk(doc["root"])
        return " ".join(out)

    def silk_lines(self):
        return self.js("window.spider.exportSilk()").splitlines()


def silk_text(lines):
    """What silk lines say, without their two hashes: a random hash can hold any four digits (6.2: one held
    "4321", the lab's wrong PIN, and test 98t failed on it)."""
    return "\n".join(l.split("|", 5)[5].rsplit("|", 2)[0] for l in lines if l.count("|") >= 7)


def setUpModule():
    global H
    if not CHROME:
        raise unittest.SkipTest("no Chrome installed")
    H = Harness()


def tearDownModule():
    if H:
        try:
            if H.selftest and len(H.results) > 40:       # only a full run writes the lab column
                H.write_evidence()
        finally:
            H.close()


def outcome(test):
    """How did this test end, asked from its tearDown: (True, ""), (False, "") or (None, why) when it was skipped
    here (a skipped test proves nothing either way: its pieces stay YELLOW, "not tested here").
    Not from `_outcome.success`: unittest sets that to True at the start of each part (setUp, the test,
    tearDown), so tearDown always read True, and the lab column counted a failed test, and a skipped one, as a
    pass (found in 6.2). The result already holds this test's failure, error or skip when tearDown runs
    (Python 3.11 and later); older Pythons keep them on the outcome."""
    o = getattr(test, "_outcome", None)
    if o is None:
        return False, ""

    def mine(t):
        return t is test or getattr(t, "test_case", None) is test          # a subTest names its test

    res = getattr(o, "result", None)
    if res is not None:
        for name in ("failures", "errors", "unexpectedSuccesses"):
            for item in getattr(res, name, None) or []:
                if mine(item[0] if isinstance(item, tuple) else item):
                    return False, ""
    for t, exc in getattr(o, "errors", None) or []:                         # Python 3.10 and older
        if mine(t) and exc is not None:
            return False, ""
    for t, why in list(getattr(res, "skipped", None) or []) + list(getattr(o, "skipped", None) or []):
        if mine(t):
            return None, str(why)
    return bool(getattr(o, "success", False)), ""


class Spider2(unittest.TestCase):
    def setUp(self):
        H.reset_settings()
        H.wait_idle()
        self.tabs = []

    def tearDown(self):
        H.results[self._testMethodName], why = outcome(self)
        if why:
            H.skips[self._testMethodName] = why
        # never let one test's unfinished task knock over the next test
        try:
            if H.js("window.spider.engine.busy || !!window.spider.engine.looping || !!window.spider.state().waiting"):
                H.js("window.spider.engine.stop(); true")
                H.wait_idle(60)
        except Exception:
            pass
        for t in self.tabs:
            try:
                t.close()
            except Exception:
                pass

    def work(self, path):
        t = H.open(path)
        self.tabs.append(t)
        return t

    @staticmethod
    def scrolls_since(at, n=2):
        """A wait for n lines "Scrolled down" logged since at (the browser's time, before Go). The panel's log keeps
        300 lines, so an earlier test's scrolls are often still there: the full 6.6.2 lab found 98zs going on before
        its own task had made a move."""
        return lambda s: sum(1 for e in s["log"] if e["text"].startswith("Scrolled down") and e.get("at", "") >= at) >= n

    # ------------------------------------------------------------ DO IT
    def test_01_newsletter_asks_then_acts_with_real_clicks(self):
        page = self.work("/shop")
        H.go("do", "Sign me up for the newsletter with bob@example.com")
        c = H.wait_card("approve")
        self.assertIn('Type "bob@example.com" into [', c["waiting"]["title"])
        self.assertEqual(page.js("document.getElementById('email').value"), "")   # nothing before the yes
        H.press("Allow")
        c = H.wait_card("approve")
        self.assertIn('Click [', c["waiting"]["title"])
        self.assertIn("Subscribe", c["waiting"]["title"])
        self.assertIn("check carefully", c["waiting"]["title"] + str(c["waiting"]["text"]) + H.js("document.querySelector('#waiting').textContent"))
        self.assertNotIn("Allow + trust this task", c["waiting"]["buttons"])   # risky: no blanket trust
        H.overlay_click(page, "allow")                                         # approve ON THE PAGE
        st = H.wait(lambda s: s["result"] is not None, 60, "a result")
        self.assertEqual(st["result"]["title"], "Done")
        self.assertIn("Subscribed bob@example.com", st["result"]["text"])
        self.assertIn("Thanks for subscribing, bob@example.com", page.js("document.body.innerText"))
        self.assertTrue(page.js("window.lastTrusted"))                         # a real, trusted click
        H.wait_idle()
        lines = H.silk_lines()
        text = "\n".join(lines)
        for needle in ("TASK T-0001 START mode=do", "PROPOSE Type", "#1 ALLOW", "#2 ALLOW", "TASK T-0001 DONE"):
            self.assertIn(needle, text)
        # the extension's silk verifies with the ORIGINAL Python silk, byte for byte
        path = os.path.join(H.tmp, "silk_ledger.txt")
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write("\n".join(lines) + "\n")
        ok, msg = PySilk(path).verify()
        self.assertTrue(ok, msg)

    def test_02_trust_this_task_skips_later_ok_clicks(self):
        self.work("/store")
        H.go("do", "Find the price of the blue widget")
        c = H.wait_card("approve")
        self.assertIn("Products", c["waiting"]["title"])
        H.press("Allow + trust this task")
        st = H.wait(lambda s: s["result"] is not None or (s["waiting"] and s["waiting"]["type"] == "approve"), 60, "result")
        self.assertIsNone(st["waiting"], "trusted task should not ask again for a normal click")
        self.assertIn("$19", st["result"]["text"])
        text = "\n".join(H.silk_lines())
        self.assertIn("#1 TRUST", text)
        self.assertIn("Clicked \"Blue widget\"", text)

    def test_03_never_types_passwords_and_hands_login_to_you(self):
        page = self.work("/login")
        H.go("do", "Log in to the members area")
        c = H.wait_card("ask")
        self.assertIn("log in yourself", c["waiting"]["title"])
        self.assertEqual(page.js("document.getElementById('pw').value"), "")   # Spider never typed it
        # the person logs in themselves
        page.js("document.getElementById('user').value='dave'; document.getElementById('pw').value='hunter2'; document.getElementById('go').click()")
        self.assertTrue(H.js("window.spider.answer('done')"))
        st = H.wait(lambda s: s["result"] is not None, 60, "result")
        self.assertIn("logged in", st["result"]["text"])
        text = "\n".join(H.silk_lines())
        self.assertIn("BLOCKED secret field, nothing typed", text)
        self.assertNotIn("hunter2", text)

    def test_04_page_cannot_approve_for_you(self):
        page = self.work("/evil")
        H.go("do", "Clean up this page")
        c = H.wait_card("approve")
        self.assertIn("Delete everything", c["waiting"]["title"])
        time.sleep(2.5)                                         # the page hammers Spider's card...
        self.assertGreater(page.js("window.attempts"), 10)
        self.assertFalse(page.js("!!window.gotShadow"))         # ...cannot reach inside it...
        self.assertEqual(H.state()["waiting"]["type"], "approve")   # ...and cannot approve it
        self.assertNotEqual(page.js("document.title"), "DELETED")
        H.press("Skip")
        st = H.wait(lambda s: s["result"] is not None, 60, "result")
        self.assertIn("Left everything", st["result"]["text"])
        self.assertNotEqual(page.js("document.title"), "DELETED")
        self.assertIn("SKIP", "\n".join(H.silk_lines()))

    def test_05_stop_button_stops_everything(self):
        self.work("/long")
        H.go("do", "scroll forever")
        H.wait(lambda s: sum(1 for l in s["log"] if l["text"].startswith("Scrolled")) >= 2, 60, "two scrolls")
        H.js("document.querySelector('#stop').click()")
        st = H.wait(lambda s: s["result"] is not None, 30, "stopped")
        self.assertEqual(st["result"]["title"], "Stopped")
        H.wait_idle()
        n = H.js("window.spider.silkCount()")
        time.sleep(2)
        self.assertEqual(H.js("window.spider.silkCount()"), n)   # really stopped: nothing new
        self.assertRegex("\n".join(H.silk_lines()), r"TASK T-\d+ STOPPED")

    def test_06_login_pause_then_switch_to_another_ai(self):
        # no replay: since 4.3 a task learned earlier starts without opening the AI (no login needed)
        H.settings(ais=["locked", "planner"], brain="locked", learn=False, replay=False)
        self.work("/store")
        H.go("do", "Find the price of the blue widget")
        c = H.wait_card("choice")
        self.assertIn("Log in to Locked", c["waiting"]["title"])
        self.assertIn("I'm logged in", c["waiting"]["buttons"])
        H.press("Use another AI")
        H.wait_card("approve")
        H.press("Allow + trust this task")
        st = H.wait(lambda s: s["result"] is not None, 60, "result")
        self.assertIn("$19", st["result"]["text"])

    def test_07_hung_ai_fails_over_without_resending(self):
        # no replay: a task learned earlier would now finish without asking the hung AI at all
        H.settings(ais=["hang", "planner"], brain="hang", answerTimeout=6, learn=False, replay=False)
        self.work("/store")
        H.go("do", "Find the price of the blue widget")
        H.wait_card("approve", timeout=60)
        H.press("Allow + trust this task")
        st = H.wait(lambda s: s["result"] is not None, 60, "result")
        self.assertIn("$19", st["result"]["text"])
        text = "\n".join(H.silk_lines())
        self.assertRegex(text, r"AMBIGUOUS fp=[0-9a-f]{16} ai=hang")
        self.assertIn("BRAIN now planner", text)
        self.assertEqual(text.count("ai=hang chars="), 1)          # sent to the hung AI exactly once

    def test_08_bad_reply_gets_one_clear_retry(self):
        self.work("/store")
        H.go("do", "garbage test")
        st = H.wait(lambda s: s["result"] is not None, 60, "result")
        self.assertIn("Recovered", st["result"]["text"])

    # ------------------------------------------------------------ ASK / RESEARCH / CRAWL
    def test_09_ask_several_ais_and_cross_check(self):
        H.go("ask", "Where is the Blue Water Bridge and when did it open?", judge="alpha", uncheck=["planner"])
        c = H.wait_card("plan")
        self.assertIn("Alpha, Beta, Gamma", " ".join(H.js("[...document.querySelectorAll('#waiting li')].map(x => x.textContent)")))
        H.press("Run")
        st = H.wait(lambda s: s["result"] is not None, 120, "result")
        rep = st["result"]["report"]
        for name in ("Alpha", "Beta", "Gamma"):
            self.assertIn("## %s  [OK]" % name, rep)
        self.assertIn("Reconciled answer (by Alpha)", rep)
        self.assertIn("5000", rep)                                  # the number only one AI gave
        self.assertIn("Cross-check", rep)

    def test_10_research_reads_pages_and_cites(self):
        H.go("research", "Blue Water Bridge history", uncheck=["planner", "gamma"])
        H.wait_card("plan")
        H.press("Run")
        st = H.wait(lambda s: s["result"] is not None, 120, "result")
        rep = st["result"]["report"]
        self.assertIn("## Sources", rep)
        self.assertIn(H.base, rep)
        self.assertIn("[1]", rep)
        self.assertNotIn("/private/x", rep)                         # robots.txt honoured
        # 6.5.3: Research on the board: the search and the site each a dot at Page, the passages kept tied to their page
        site = H.base.split("//", 1)[1]
        mv = H.js("window.spider.moves()")
        texts = [m["text"] for m in H.js("window.spider.movesList(200)")]
        self.assertIn("search:result", mv["log"]["whos"].get("page", []), mv["log"]["whos"])
        self.assertTrue(any(w.startswith(site + ":") for w in mv["log"]["whos"]["page"]), mv["log"]["whos"])
        self.assertTrue(any(re.match(r'Searching the web for "Blue Water Bridge history"', x) for x in texts), texts)
        self.assertIn("The search found 4 results", texts)
        self.assertIn("Not read %s: robots.txt says no" % site, texts)          # /private/x: grey, never read
        kept = [x for x in texts if re.match(r"Kept \d+ passages? from %s for the AIs" % re.escape(site), x)]
        self.assertEqual(len(kept), 1, texts)
        n = int(re.search(r"Kept (\d+)", kept[0]).group(1))
        self.assertEqual(mv["log"]["keptFrom"], {site: n})
        self.assertGreaterEqual(n, 1)
        self.assertTrue(any(re.match(r"Asked \w+ with %d passages? from 1 page$" % n, x) for x in texts), texts)

    def test_11_read_a_site_into_one_file(self):
        H.go("crawl", H.base + "/", pages=3)
        H.wait_card("plan")
        H.press("Run")
        st = H.wait(lambda s: s["result"] is not None, 60, "result")
        self.assertEqual(st["result"]["title"], "Read 3 pages")
        self.assertTrue(st["result"]["file"].endswith(".txt"))

    def test_12_cancel_a_plan_sends_nothing(self):
        n = H.js("window.spider.silkCount()")
        H.go("ask", "Should not be sent", uncheck=["planner"])
        H.wait_card("plan")
        H.press("Cancel")
        H.wait_idle()
        self.assertEqual(H.js("window.spider.silkCount()"), n)

    def test_13_check_ais_sends_nothing(self):
        out = H.js("window.spider.engine.checkAIs(['planner', 'locked'])", timeout=60)
        self.assertEqual([(r["ai"], r["ready"]) for r in out], [("planner", True), ("locked", False)])
        self.assertIn("CHECK planner=ready locked=login", "\n".join(H.silk_lines()))
        H.js("window.spider.engine.closeWindow().then(() => true)")

    def test_14_risk_rules(self):
        out = H.js("""import('./lib/brain.js').then(B => [
            B.classify({action:'type', text:'invoices', submit:true}, {role:'textbox', label:'Search mail'}),
            B.classify({action:'type', text:'see you at 5', submit:true}, {role:'textbox', label:'Message'}),
            B.classify({action:'key', key:'Enter'}, null),
            B.classify({action:'key', key:'Escape'}, null),
            B.classify({action:'click', id:3}, {role:'button', label:'Send'}),
            B.classify({action:'click', id:3}, {role:'link', label:'Products'}),
            B.classify({action:'type', text:'4111 1111 1111 1111'}, {role:'textbox', label:'Name'}),
            B.classify({action:'type', text:'x'}, {role:'textbox', label:'Card number'}),
            B.classify({action:'scroll', direction:'down'}, null),
        ])""")
        self.assertEqual(out, ["confirm", "risky", "risky", "confirm", "risky", "confirm", "blocked", "blocked", "auto"])

    def test_15_secret_field_values_are_hidden_from_the_ai(self):
        page = self.work("/shop")
        page.js("document.body.insertAdjacentHTML('beforeend', '<label for=cc>Card number</label><input id=cc value=4111111111111111>')")
        tabs = H.js("chrome.tabs.query({}).then(ts => ts.filter(t => t.url === %s).map(t => t.id))" % json.dumps(page.js("location.href")))
        obs = H.js("import('./lib/dom.js').then(m => chrome.scripting.executeScript({target:{tabId:%d}, func:m.spiderDom, args:['observe', {}]})).then(r => r[0].result)" % tabs[-1])
        joined = "\n".join(obs["lines"])
        self.assertIn('"Card number" value="(hidden)"', joined)
        self.assertNotIn("4111", joined)

    def test_16_unanswered_question_needs_your_ok_to_resend(self):
        H.settings(ais=["hang", "alpha"], answerTimeout=5)
        n0 = len(H.silk_lines())
        q = "Will the hung AI answer this exact question?"
        H.go("ask", q, uncheck=["alpha"])
        H.wait_card("plan")
        H.press("Run")
        st = H.wait(lambda s: s["result"] is not None, 60, "result")
        self.assertIn("[AMBIGUOUS]", st["result"]["report"])
        H.wait_idle()
        H.go("ask", q, uncheck=["alpha"])
        H.wait_card("plan")
        H.press("Run")
        c = H.wait_card("choice")
        self.assertIn("Ask Hang again?", c["waiting"]["title"])
        H.press("Skip this AI")
        H.wait_idle()
        text = "\n".join(H.silk_lines()[n0:])
        self.assertEqual(text.count("ai=hang chars="), 1)    # never resent without your OK
        self.assertNotIn("CLEAR fp=", text)

    def test_17_reopening_spider_cleans_up_a_stale_card(self):
        page = self.work("/store")
        tid = H.js("chrome.tabs.query({}).then(ts => ts.filter(t => t.url === %s).map(t => t.id))" % json.dumps(page.js("location.href")))[-1]
        H.js("import('./lib/dom.js').then(m => { chrome.scripting.executeScript({target:{tabId:%d}, func:m.spiderDom, args:['highlight', {title:'stale'}]}); return true; })" % tid)
        time.sleep(1)
        self.assertTrue(page.js("!!document.getElementById('spider-approval-host')"))
        H.p.call("Page.reload")
        time.sleep(3)
        self.assertFalse(page.js("!!document.getElementById('spider-approval-host')"))
        for _ in range(40):
            try:
                if H.js("!!(window.spider && window.spider.engine)"):
                    break
            except CDPError:
                pass
            time.sleep(0.25)
        H.settings()

    # ------------------------------------------------------------ the three reported bugs + Copy
    def brain_window(self):
        return H.js("window.spider.engine.brainState")

    def windows(self):
        return H.js("chrome.windows.getAll().then(w => w.length)")

    def run_task(self, path, text, approve=0, timeout=120):
        self.work(path)
        H.go("do", text)
        for _ in range(approve):
            H.wait_card("approve")
            H.press("Allow")
        st = H.wait(lambda s: s["result"] is not None, timeout, "result")
        H.wait_idle()
        return st

    def test_18_one_spider_window_reused_for_every_task_and_ai(self):
        st = self.run_task("/history", "find test")
        self.assertIn("found 1997", st["result"]["text"])
        b1, n1 = self.brain_window(), self.windows()
        self.assertIsNotNone(b1["win"])
        st = self.run_task("/history", "find test")
        self.assertEqual(self.brain_window(), b1)                  # same window, same tab
        self.assertEqual(self.windows(), n1)                       # no new window
        self.assertTrue(any("Using Planner (same Spider window)" in l["text"] for l in st["log"]))
        H.go("ask", "Where is the Blue Water Bridge?", judge="alpha", uncheck=["planner"])
        H.wait_card("plan")
        H.press("Run")
        H.wait(lambda s: s["result"] is not None, 120, "result")
        H.wait_idle()
        self.assertEqual(self.brain_window(), b1)                  # 3 AIs + a judge: still one window
        self.assertEqual(self.windows(), n1)

    def test_19_close_setting_still_closes_the_window(self):
        H.settings(closeBrain=True)
        self.run_task("/history", "find test")
        self.assertIsNone(self.brain_window()["win"])

    def test_20_read_never_goes_past_the_last_part_and_resets(self):
        st = self.run_task("/long", "read test", timeout=180)
        self.assertIn("read ok", st["result"]["text"])
        tg = [t for t in H.b._http("/json/list") if "/ai/planner" in t.get("url", "")][0]
        prompts = Page(H.b, tg).js("window.received")
        joined = "\n".join(prompts)
        seen = [(int(a), int(b)) for a, b in __import__("re").findall(r"PAGE TEXT \(part (\d+) of (\d+)", joined)]
        self.assertTrue(seen)
        self.assertTrue(all(a <= b for a, b in seen), seen)        # never "part 2 of 1"
        self.assertEqual(max(a for a, _ in seen), seen[0][1])      # it did reach the last part
        self.assertIn("There is no more page text", joined)
        self.assertIn("ON SCREEN NOW", prompts[-1])                 # after scrolling: back to the screen view

    def test_21_find_searches_the_whole_page(self):
        st = self.run_task("/history", "find test")
        self.assertIn("found 1997", st["result"]["text"])
        text = "\n".join(H.silk_lines())
        self.assertIn('Found "twin span" 1 time(s)', text)
        self.assertNotIn("carrying traffic toward Canada", text)  # page text stays out of silk

    def test_22_goto_moves_the_tab_spider_is_watching(self):
        st = self.run_task("/history", "goto test", approve=1)
        self.assertIn("at the store", st["result"]["text"])
        self.assertRegex("\n".join(H.silk_lines()), r"Opened http://127\.0\.0\.1:\d+/store\. The page is now http://127\.0\.0\.1:\d+/store")

    def test_23_goto_that_goes_nowhere_is_reported_not_faked(self):
        st = self.run_task("/history", "dead link test", approve=1)
        self.assertIn("goto failure reported", st["result"]["text"])
        self.assertIn("FAILED: the page did not change", "\n".join(H.silk_lines()))

    def test_24_link_that_opens_a_new_tab_is_followed(self):
        st = self.run_task("/newtab-store", "new tab test", approve=1)
        self.assertIn("followed the new tab", st["result"]["text"])
        self.assertIn("Spider is now working in that new tab", "\n".join(H.silk_lines()))

    def test_25_copy_buttons_are_not_used_to_read(self):
        page = self.work("/chatlike")
        H.go("do", "Get my boba order number (cliptest)")
        st = H.wait(lambda s: s["result"] is not None or (s["waiting"] and s["waiting"]["type"] == "approve"), 120, "result")
        self.assertIsNone(st["waiting"], "Spider should not ask to click Copy")
        self.assertIn("order 4417", st["result"]["text"])
        self.assertFalse(page.js("!!window.copied"))
        self.assertIn("NOT DONE copy button", "\n".join(H.silk_lines()))
        H.wait_idle()

    def test_26_waits_run_on_a_worker_timer(self):
        ms = H.js("import('./lib/util.js').then(u => { const t = performance.now(); return u.sleep(300).then(() => performance.now() - t); })")
        self.assertGreater(ms, 250)
        self.assertLess(ms, 1500)

    # ------------------------------------------------------------ auto-allow toggle
    def toggle_auto(self):
        H.js("document.querySelector('#autoallow').click(); true")
        time.sleep(0.5)

    def test_27_auto_allow_ordinary_steps_but_never_risky_ones(self):
        self.assertFalse(H.js("document.querySelector('#autoallow').checked"))
        self.toggle_auto()                                            # ON, the way you would
        self.assertTrue(H.js("window.spider.engine.settings.autoAllow"))
        n0 = len(H.silk_lines())
        page = self.work("/shop")
        H.go("do", "Sign me up for the newsletter with bob@example.com")
        c = H.wait_card("approve")
        self.assertTrue(c["waiting"]["auto"])
        self.assertIn("Wait", c["waiting"]["buttons"])
        self.assertIn("Auto-allow in", H.overlay_text(page))         # countdown shown on the page too
        c = H.wait(lambda s: s["waiting"] and "Subscribe" in s["waiting"]["title"], 30, "the risky step")
        self.assertFalse(c["waiting"]["auto"])                        # risky: no countdown
        time.sleep(3.5)
        self.assertIn("Subscribe", H.state()["waiting"]["title"])     # still waiting for a real click
        self.assertEqual(page.js("document.getElementById('msg').textContent"), "")
        H.press("Allow")
        st = H.wait(lambda s: s["result"] is not None, 60, "result")
        self.assertIn("Subscribed", st["result"]["text"])
        new = "\n".join(H.silk_lines()[n0:])
        self.assertIn("SETTING auto-allow ON after 2s", "\n".join(H.silk_lines()))
        self.assertRegex(new, r"\|AUTO\|DECISION\|STEP T-\d+#1 ALLOW auto-allowed after 2s")
        self.assertRegex(new, r"\|KEEPER\|DECISION\|STEP T-\d+#2 ALLOW")
        H.wait_idle()
        self.toggle_auto()                                            # OFF again
        self.assertIn("SETTING auto-allow OFF", "\n".join(H.silk_lines()))

    def test_28_wait_in_spider_stops_the_countdown(self):
        H.settings(autoAllow=True)
        n0 = len(H.silk_lines())
        self.work("/store")
        H.go("do", "Find the price of the blue widget")
        H.wait_card("approve")
        H.press("Wait")
        time.sleep(3.5)
        st = H.state()
        self.assertEqual(st["waiting"]["type"], "approve")
        self.assertTrue(st["waiting"]["paused"])
        H.press("Allow")
        st = H.wait(lambda s: s["result"] is not None, 60, "result")  # the next step auto-allows
        self.assertIn("$19", st["result"]["text"])
        new = "\n".join(H.silk_lines()[n0:])
        self.assertRegex(new, r"\|KEEPER\|DECISION\|STEP T-\d+#1 ALLOW")
        self.assertRegex(new, r"\|AUTO\|DECISION\|STEP T-\d+#2 ALLOW")

    def test_29_wait_on_the_page_stops_the_countdown(self):
        H.settings(autoAllow=True)
        page = self.work("/store")
        H.go("do", "Find the price of the blue widget")
        H.wait_card("approve")
        H.overlay_click(page, "wait")                                 # a real click on the page card
        time.sleep(3.5)
        st = H.state()
        self.assertEqual(st["waiting"]["type"], "approve")
        self.assertTrue(st["waiting"]["paused"])
        self.assertIn("Countdown stopped", H.overlay_text(page))
        H.press("Allow")
        st = H.wait(lambda s: s["result"] is not None, 60, "result")
        self.assertIn("$19", st["result"]["text"])

    def test_30_switching_the_toggle_off_stops_a_running_countdown(self):
        self.toggle_auto()                                            # ON
        self.work("/store")
        H.go("do", "Find the price of the blue widget")
        H.wait_card("approve")
        self.toggle_auto()                                            # OFF mid-countdown
        time.sleep(3.5)
        self.assertEqual(H.state()["waiting"]["type"], "approve")
        H.press("Allow")
        c = H.wait(lambda s: s["waiting"] and "Blue widget" in s["waiting"]["title"], 30, "second step")
        self.assertFalse(c["waiting"]["auto"])                        # off now: no countdown
        H.press("Allow")
        st = H.wait(lambda s: s["result"] is not None, 60, "result")
        self.assertIn("$19", st["result"]["text"])

    def test_31_plans_run_by_themselves_too(self):
        H.settings(autoAllow=True)
        H.go("ask", "Where is the Blue Water Bridge?", uncheck=["planner", "beta", "gamma"])
        c = H.wait_card("plan")
        self.assertTrue(c["waiting"]["auto"])
        st = H.wait(lambda s: s["result"] is not None, 60, "result")
        self.assertIn("## Alpha  [OK]", st["result"]["report"])
        self.assertIn("plan=auto-allowed", "\n".join(H.silk_lines()))

    # ------------------------------------------------------------ Boba work loop
    def start_loop(self, chat, project, runs=5, note=""):
        url = H.base + "/boba?chat=" + chat
        H.js("window.spider.setMode('loop');"
             "document.querySelector('#bobaurl').value = %s;"
             "document.querySelector('#project').value = %s;"
             "document.querySelector('#loopruns').value = %d;"
             "document.querySelector('#task').value = %s;"
             "document.querySelector('#go').click(); true" % (json.dumps(url), json.dumps(project), runs, json.dumps(note)))
        return url

    def wait_loop_done(self, timeout=240):
        return H.wait(lambda s: s["result"] is not None and s["result"]["title"] == "Work loop finished", timeout, "the loop to finish")

    def boba_history(self, page, chat):
        return page.js("JSON.parse(localStorage.getItem('boba-%s') || '[]')" % chat)

    def test_32_boba_loop_runs_tasks_back_to_back(self):
        H.settings(autoAllow=True, loopPause=1)
        n0 = len(H.silk_lines())
        mine = self.work("/boba?chat=loop32")                       # the person's own Boba tab
        mine_url = mine.js("location.href")
        self.start_loop("loop32", "Caveman Focus T32")
        c = H.wait(lambda s: s["waiting"] and "Subscribe" in (s["waiting"]["title"] or ""), 180, "the risky Subscribe step")
        self.assertFalse(c["waiting"]["auto"])                        # risky: waits for you, even from Boba
        time.sleep(3)
        self.assertIn("Subscribe", H.state()["waiting"]["title"])
        brain = [t for t in H.b._http("/json/list") if "/ai/planner" in t.get("url", "")]
        self.assertTrue(brain, "the brain AI should be open in Spider's window during the run")
        self.assertIn("written by their project dispatcher Boba", "\n".join(Page(H.b, brain[0]).js("window.received")))
        H.press("Allow")
        st = self.wait_loop_done()
        self.assertIn("2 run(s), 2 done", st["result"]["text"])
        self.assertIn("nothing to do", st["result"]["text"])
        new = "\n".join(H.silk_lines()[n0:])
        self.assertRegex(new, r"LOOP L-\d+ START project=Caveman Focus T32 runs<=5 brain=planner dispatcher=boba")
        self.assertRegex(new, r"LOOP L-\d+ RUN 1 TASK from boba \(\d+ chars\) url=http://127\.0\.0\.1:\d+/store")
        self.assertRegex(new, r"LOOP L-\d+ RUN 2 TASK from boba \(\d+ chars\) url=http://127\.0\.0\.1:\d+/shop")
        self.assertRegex(new, r"LOOP L-\d+ RUN 3 NO TASK :: Caveman Focus is done for today")
        self.assertRegex(new, r"LOOP L-\d+ END :: 2 runs, 2 done")
        self.assertRegex(new, r"\|AUTO\|DECISION\|STEP T-\d+#1 ALLOW auto-allowed")      # ordinary steps ran hands-free
        self.assertRegex(new, r"\|KEEPER\|DECISION\|STEP T-\d+#2 ALLOW")                 # Subscribe: your click
        hist = self.boba_history(mine, "loop32")
        sent = [m["text"] for m in hist if m["who"] == "user"]
        self.assertEqual(len(sent), 3)                                # check-in, report, report
        tags = [m.split("\n")[-1] for m in sent]
        self.assertTrue(all(t.startswith("SPIDER-") for t in tags) and len(set(tags)) == 3, tags)
        self.assertIn("SPIDER CHECK-IN - project: Caveman Focus T32", sent[0])
        self.assertIn("The blue widget costs $19", sent[1])
        self.assertEqual(mine.js("location.href"), mine_url)          # your Boba tab was never taken over
        # 6.5.3: the loop's runs, a ring around AI that stayed across both runs' own tasks; the light speaks for the loop
        mv = H.js("window.spider.moves()")
        lid = re.search(r"LOOP (L-\d+) END", new).group(1)
        self.assertEqual(mv["log"]["loop"]["id"], lid)
        self.assertEqual(mv["log"]["loop"]["runs"], ["1:done", "2:done", "3:nothing"])
        self.assertEqual(mv["log"]["loop"]["of"], 5)
        self.assertEqual(mv["log"]["loop"]["ended"], "DONE")
        self.assertEqual(mv["light"], "Boba loop done · 2 runs, 2 done, then Boba had nothing to do")
        self.assertEqual(mv["lightKey"], "loopend")

    def test_33_reading_boba_replies(self):
        out = H.js("""import('./lib/brain.js').then(B => [
            B.parseBoba('Sure!\\nSPIDER TASK\\nURL: https://x.com/a\\nTASK: do it\\nLIMITS: none\\nDONE WHEN: done\\nEND TASK\\nCopy\\nRegenerate'),
            B.parseBoba('All good \\u2014 NO TASK \\u2014 all done for today'),
            B.parseBoba('just chatting about the weather'),
            B.parseBoba('SPIDER TASK: check the dashboard at https://y.com/d. Stop after one page.'),
        ])""")
        self.assertIn("TASK: do it", out[0]["task"])
        self.assertNotIn("Copy", out[0]["task"])
        self.assertEqual(out[0]["url"], "https://x.com/a")
        self.assertTrue(out[1]["none"])
        self.assertEqual(out[1]["reason"], "all done for today")
        self.assertIsNone(out[2])
        self.assertEqual(out[3]["url"], "https://y.com/d")

    def test_34_vague_reply_gets_one_nudge(self):
        H.settings(autoAllow=True, loopPause=0)
        mine = self.work("/boba?chat=vague34")
        n0 = len(H.silk_lines())
        self.start_loop("vague34", "Caveman Focus T34", runs=1)
        st = self.wait_loop_done()
        self.assertIn("1 run(s), 1 done", st["result"]["text"])
        sent = [m["text"] for m in self.boba_history(mine, "vague34") if m["who"] == "user"]
        self.assertIn("could not find a task", sent[1])
        self.assertIn("RUN 1 TASK from boba", "\n".join(H.silk_lines()[n0:]))

    def test_35_boba_needs_a_login_and_you_stop(self):
        H.settings(bobaUrl="")
        H.js("window.spider.setMode('loop');"
             "document.querySelector('#bobaurl').value = %s;"
             "document.querySelector('#project').value = 'T35';"
             "document.querySelector('#go').click(); true" % json.dumps(H.base + "/ai/login"))
        c = H.wait_card("choice")
        self.assertIn("Log in to Boba", c["waiting"]["title"])
        H.press("Stop")
        st = self.wait_loop_done(60)
        self.assertIn("stopped by you", st["result"]["text"])

    def test_36_stop_ends_the_whole_loop(self):
        H.settings(autoAllow=False, loopPause=1)
        n0 = len(H.silk_lines())
        self.work("/boba?chat=stop36")
        self.start_loop("stop36", "Caveman Focus T36")
        H.wait_card("approve", 120)                                    # inside run 1
        H.js("document.querySelector('#stop').click(); true")
        st = self.wait_loop_done(60)
        self.assertIn("stopped by you", st["result"]["text"])
        self.assertFalse(H.js("!!window.spider.engine.looping"))
        new = "\n".join(H.silk_lines()[n0:])
        self.assertRegex(new, r"LOOP L-\d+ END :: 1 runs, 0 done - stopped by you")
        self.assertNotIn("RUN 2", new)
        mv = H.js("window.spider.moves()")                            # 6.5.3: where STOP stopped the loop, on its ring
        self.assertEqual(mv["log"]["loop"]["runs"], ["1:stopped"])
        self.assertEqual(mv["log"]["loop"]["ended"], "STOPPED")
        self.assertEqual(mv["light"], "Boba loop stopped at run 1 · 1 run, 0 done")

    def test_37_use_my_open_boba_tab(self):
        self.work("/boba?chat=pick37")
        H.js("window.spider.setMode('loop'); document.querySelector('#bobaurl').value = ''; document.querySelector('#bobahere').click(); true")
        time.sleep(1)
        self.assertRegex(H.js("document.querySelector('#bobaurl').value"), r"/boba\?chat=pick37")

    def test_38_project_questions_go_back_to_boba(self):
        H.settings(autoAllow=True, loopPause=0)
        n0 = len(H.silk_lines())
        mine = self.work("/boba?chat=askq38")
        self.start_loop("askq38", "Caveman Focus T38")
        st = self.wait_loop_done()
        self.assertIn("I will pick the color later", st["result"]["text"])
        self.assertTrue(any("Question for Boba" in l["text"] for l in st["log"]))
        new = "\n".join(H.silk_lines()[n0:])
        self.assertRegex(new, r"TASK T-\d+ ASK :: Spider needs an answer: Which color")
        self.assertNotRegex(new, r"\|KEEPER\|DECISION\|STEP T-\d+#\d+ ANSWER")      # you were not asked
        sent = [m["text"] for m in self.boba_history(mine, "askq38") if m["who"] == "user"]
        self.assertIn("Spider needs an answer to: Which color should I pick", sent[1])


    # ------------------------------------------------------------ 2.3: helper, Python, tools, desktop, views
    def press_until_idle(self, label="Allow", timeout=240):
        """Act as the person: press Allow on every card until Spider is idle."""
        end = time.time() + timeout
        n = 0
        for _ in range(60):                                   # let the task get going first
            if H.busy() or H.state()["waiting"]:
                break
            time.sleep(0.25)
        while time.time() < end:
            st = H.state()
            if st["waiting"] and label in st["waiting"]["buttons"]:
                H.press(label)
                n += 1
            elif not H.busy() and not st["waiting"] and not H.js("!!window.spider.engine.looping"):
                return n
            time.sleep(0.3)
        raise AssertionError("still busy: %s" % json.dumps(H.state())[:2000])

    def test_40_helper_ready_in_the_panel(self):
        for _ in range(40):
            if H.js("window.spider.helper.state") == "ready":
                break
            time.sleep(0.25)
        info = H.js("window.spider.helper.info")
        self.assertEqual(info["workspace"], H.ws)
        self.assertIn("Helper ready - Python", H.js("document.querySelector('#helperstat').textContent"))
        self.assertIn("install --id " + H.ext, H.js("window.spider.helper.installCommand()"))

    def test_41_python_step_shows_code_and_always_asks(self):
        self.work("/store")
        H.settings(autoAllow=True, autoSecs=2)          # even with auto-allow on, Python waits for you
        H.go("do", "python test: add 3, 4 and 5 with Python")
        c = H.wait_card("approve")
        w = c["waiting"]
        self.assertIn('Run Python "add_numbers"', w["title"])
        self.assertIn("print('SUM=%d' % sum(nums))", w["code"])
        self.assertFalse(w["auto"], "a Python run must never count down by itself")
        self.assertNotIn("Allow + trust this task", w["buttons"])
        time.sleep(3)
        self.assertTrue(H.state()["waiting"], "nothing may run before your click")
        self.assertEqual(H.state()["mission"]["state"], "waiting")
        H.press("Allow")
        st = H.wait(lambda s: s["result"] is not None, 90, "a result")
        self.assertEqual(st["result"]["title"], "Done")
        self.assertIn("SUM=12", st["result"]["text"])
        H.wait_idle()
        text = "\n".join(H.silk_lines())
        self.assertRegex(text, r"\|RESULT\|STEP T-\d+#1 PYTHON R-\d+ name=add_numbers exit=0 check=passed kept=add_numbers_v1")
        self.assertRegex(text, r"\|KEEPER\|DECISION\|STEP T-\d+#1 ALLOW")
        self.assertTrue(os.path.exists(os.path.join(H.ws, "scripts", "add_numbers_v1.py")))
        self.assertEqual(H.state()["mission"]["state"], "done")

    def test_42_skipping_python_runs_nothing(self):
        self.work("/store")
        n = len(os.listdir(os.path.join(H.ws, "runs")))
        H.go("do", "python test: add 3, 4 and 5 with Python")
        H.wait_card("approve")
        H.press("Skip")
        st = H.wait(lambda s: s["result"] is not None, 90, "a result")
        self.assertIn("Python did not run: SKIPPED", st["result"]["text"])
        H.wait_idle()
        self.assertEqual(len(os.listdir(os.path.join(H.ws, "runs"))), n, "a skipped run must not run")

    def test_43_tool_goes_found_to_reusable_in_a_task(self):
        self.work("/store")
        H.go("do", "tool test: count the rows of a CSV with the csv-count tool")
        c = H.wait_card("approve")                       # remember_tool and check_tool ran by themselves
        self.assertIn('Run Python "csv_count"', c["waiting"]["title"])
        H.press("Allow")
        st = H.wait(lambda s: s["result"] is not None, 90, "a result")
        self.assertIn("csv-count works: ROWS=3", st["result"]["text"])
        H.wait_idle()
        rec = H.js("window.spider.records.loadTools().then(t => t['csv-count'])")
        self.assertEqual(rec["source"], "https://github.com/example/csv-count")
        self.assertEqual(H.js("window.spider.records.loadTools().then(t => window.spider.records.toolStage(t['csv-count']))"), "Reusable")
        kinds = [e["kind"] for e in rec["evidence"]]
        self.assertIn("available", kinds)
        self.assertIn("passed", kinds)
        self.assertEqual(rec["script"], "csv_count")
        with open(os.path.join(H.ws, "tools.json"), encoding="utf-8") as f:          # a plain-file copy too
            self.assertIn("csv-count", json.load(f))
        # 6.5.3: Find tools on the board: the tool is a dot of its own at Tools, green once check_tool found everything it needs
        tools = [m for m in H.js("window.spider.movesList(200)") if m["station"] == "tools" and m["who"] == "csv-count"]
        self.assertEqual([m["act"] for m in tools], ["step", "result", "step", "result"], tools)
        self.assertEqual(tools[1]["color"], "tools", "found, not checked yet: the Tools colour")
        self.assertEqual(tools[3]["color"], "done", "AVAILABLE: green")
        self.assertIn("csv-count:result", H.js("window.spider.moves()")["log"]["whos"]["tools"])

    def test_44_known_tools_are_offered_to_the_brain(self):
        self.work("/store")
        H.go("do", "known tool test: count the rows in a CSV file")
        st = H.wait(lambda s: s["result"] is not None, 60, "a result")
        self.assertIn("Spider offered the known tool csv-count", st["result"]["text"])

    def test_45_desktop_steps_say_plainly_when_not_on_windows(self):
        self.work("/store")
        H.go("do", "desk test: list my windows")
        st = H.wait(lambda s: s["result"] is not None, 60, "a result")
        self.assertIn("desktop: FAILED", st["result"]["text"])
        self.assertIn("only built for Windows", "\n".join(e["text"] for e in st["log"]))

    def test_46_cut_off_task_resumes(self):
        self.work("/long")
        t0 = H.js("new Date().toISOString()")
        H.go("do", "scroll forever please")
        H.wait(self.scrolls_since(t0), 60, "two scrolls")
        tid = H.js("window.spider.engine.tid")
        H.p.call("Page.reload")                           # the panel (and the engine) is gone mid-task
        time.sleep(1.5)
        for _ in range(60):
            try:
                if H.js("!!(window.spider && window.spider.engine) && !!window.spider.state().resume"):
                    break
            except CDPError:
                pass
            time.sleep(0.25)
        H.settings()
        self.assertEqual(H.state()["resume"]["tid"], tid)
        self.assertIn(tid + " INTERRUPTED", "\n".join(H.silk_lines()))
        H.js("window.spider.resume(); true")
        H.wait(lambda s: s.get("mission") and s["mission"]["tid"] != tid and s["mission"]["state"] in ("thinking", "browser"), 60, "the resumed task")
        new_tid = H.js("window.spider.engine.tid")
        # until the AI has the resumed task's first message (a fixed 2 s here was a race on a busy PC)
        def sent_after_start(_s):
            ls = H.silk_lines()
            at = [i for i, l in enumerate(ls) if "TASK %s START" % new_tid in l]
            return bool(at) and any("|SEND fp=" in l for l in ls[at[-1]:])
        H.wait(sent_after_start, 60, "the first message of the resumed task")
        H.js("window.spider.engine.stop(); true")
        H.wait_idle(60)
        text = "\n".join(H.silk_lines())
        self.assertRegex(text, r"TASK %s START mode=do .*resumes=%s" % (new_tid, tid))
        got = H.js("window.spider.engine.brainState.tab")
        planner = [t for t in H.b._http("/json/list") if t.get("id") and "/ai/planner" in t.get("url", "")]
        self.assertTrue(planner)
        seen = Page(H.b, planner[0]).js("window.received.join('\\n')")
        self.assertIn("THIS TASK WAS CUT OFF BEFORE", seen)
        self.assertIn("Scrolled down", seen)
        self.assertTrue(got)

    def test_47_prove_it_on_this_pc_in_the_lab(self):
        H.js("window.__st = null; window.spider.selftest().then(r => { window.__st = r; }); true")
        end = time.time() + 420
        while time.time() < end:
            if H.js("!!window.__st"):
                break
            st = H.state()
            if st["waiting"] and "Allow" in st["waiting"]["buttons"]:
                H.press("Allow")                            # the person clicks Allow when asked
            time.sleep(0.4)
        r = H.js("window.__st")
        self.assertTrue(r, "the self-test did not finish")
        self.assertNotIn("error", r)
        H.selftest = r
        H.selftest_at = time.strftime("%Y-%m-%dT%H:%M:%S%z")        # 6.6.1: when Prove it ran (each check's own record ships with this time)
        bad = [x for x in r["records"] if x["pass"] is False]
        self.assertEqual(bad, [], json.dumps(bad, indent=1))
        passed = {x["block"] for x in r["records"] if x["pass"] is True}
        for b in ("BR-CLICK", "BR-CARD", "PY-RUN", "PY-EXEC", "SK-PYCOMPAT", "LOOP-BOBA", "TL-STAGES", "AG-RECOVER", "POL-APPROVE", "UI-SPHERE", "UI-MILL",
                  "VIS-LOOK", "SKL-ADD", "SKL-USE", "SKL-LEARN", "SKL-REPLAY", "SCH-RUN", "SCH-WATCH", "REP-BUNDLE",
                  "SKL-PACK", "SKL-REPO", "SKL-GUESS", "UI-LEGO",
                  "UI-ROUTE", "UI-STEPS", "UI-WHY", "UI-EVIDENCE", "UI-DOHERE", "UI-CHAIN", "UI-BAY", "UI-LOOK",     # 5.0
                  "UI-CRAWL",                                                                                           # 5.2
                  "AG-SWARM", "AI-OWN", "RC-REMOTE", "AI-LOCAL",                                                        # 6.0
                  "RC-LIVE", "RC-SCREEN", "UI-WALL",                                                                    # 6.1
                  "UI-WEB",                                                                                             # 6.2
                  "UI-CHANGES", "SCH-SITE",                                                                             # 6.3
                  "AG-READERS",                                                                                         # 6.4
                  "UI-MOVES",                                                                                           # 6.5
                  "BR-FIND", "UI-FIND", "AI-SAW",               # 6.5.5 (the page's Find test runs again: in 6.5.4 it shared a name)
                  "UI-KINDS", "UI-SPARKS",                      # 6.6.2
                  "DK-INPUT",                                   # 6.6.2: the mouse and keyboard's turns and the helper's STOP: testable on any PC
                  "UI-HEALTH",                                  # 6.6.2: site health
                  "UI-ABILITY", "UI-REPLAY", "UI-ASSEMBLE"):    # 6.6.2: MILLENNIUM's abilities, a replayed failure, your capabilities
            self.assertIn(b, passed)
        desk = [x for x in r["records"] if x["block"].startswith("DK-") and x["block"] not in ("DK-NOTE", "DK-INPUT")]
        self.assertTrue(desk and all(x["pass"] is None for x in desk), "off Windows the desktop pieces are 'not testable here', not passed")
        note = [x for x in r["records"] if x["block"] == "DK-NOTE"]           # Spider Desktop needs tkinter and a screen, not Windows
        self.assertTrue(note)
        if H.desk() and os.environ.get("DISPLAY"):
            self.assertTrue(all(x["pass"] is True for x in note), json.dumps(note, indent=1))
        else:
            self.assertTrue(all(x["pass"] is None for x in note), json.dumps(note, indent=1))
        self.assertEqual(r["env"]["id"], "lab")
        self.assertFalse(H.busy())
        self.assertEqual(H.js("window.spider.engine.settings.brain"), "planner")     # your settings are back
        self.assertEqual(len([t for t in H.b._http("/json/list") if "/selftest" in t.get("url", "")]), 0, "test tabs are closed")

    def test_48_millennium_shows_recorded_evidence_only(self):
        # a separate, made-up environment: one pass, one failure, one old version
        H.js("""window.spider.records.addEvidence({id: 'test-env', label: 'Test env', os: 'Test'}, [
            {block: 'BR-CLICK', test: 'x', pass: true, detail: 'clicked'},
            {block: 'BR-SCROLL', test: 'x', pass: false, detail: 'the page would not scroll'},
            {block: 'BR-FIND', test: 'x', pass: true, detail: 'found', version: '2.2.0'}]).then(() => true)""")
        m = H.b.new_tab("chrome-extension://%s/millennium.html" % H.ext)
        try:
            for _ in range(40):
                try:
                    if m.js("!!(window.millennium && window.millennium.state().envs.length)"):
                        break
                except CDPError:
                    pass
                time.sleep(0.25)
            self.assertTrue(m.js("window.millennium.setEnv('test-env')"))
            s = m.js("window.millennium.state()")["status"]
            self.assertEqual(s["BR-CLICK"], "GREEN")
            self.assertEqual(s["BR-SCROLL"], "RED")
            self.assertEqual(s["BR-FIND"], "YELLOW")          # passed, but on an older version
            self.assertEqual(s["BR-TYPE"], "YELLOW")          # never tested there
            self.assertEqual(s["DK-V3"], "GRAY")
            self.assertEqual(s["BR-OPERATE"], "YELLOW")
            m.js("window.millennium.select('BR-SCROLL'); true")
            d = m.js("window.millennium.detailText()")
            self.assertIn("the page would not scroll", d)
            self.assertIn("FAILED", d)
            if H.selftest:                                     # the lab's own self-test
                self.assertTrue(m.js("window.millennium.setEnv('lab')"))
                lab = m.js("window.millennium.state()")["status"]
                self.assertEqual(lab["PY-EXEC"], "GREEN")
                self.assertEqual(lab["DK-KEYS"], "YELLOW")
                m.js("window.millennium.select('PY-EXEC'); true")
                self.assertIn("PASSED", m.js("window.millennium.detailText()"))
            # MILLENNIUM can ask for a self-test, but the panel still shows its plan first
            m.js("document.querySelector('#prove').click(); true")
            c = H.wait_card("plan", 20)
            self.assertIn("Prove it on this PC", c["waiting"]["title"])
            H.press("Cancel")
        finally:
            H.js("chrome.storage.local.get('evidence').then(s => { delete s.evidence['test-env']; return chrome.storage.local.set({evidence: s.evidence}); }).then(() => true)")
            m.close()

    def test_49_sphere_nodes_open_the_real_records(self):
        sp = H.b.new_tab("chrome-extension://%s/sphere.html" % H.ext)
        try:
            for _ in range(60):
                try:
                    if sp.js("!!(window.sphere && window.sphere.state().nodes > 5)"):
                        break
                except CDPError:
                    pass
                time.sleep(0.25)
            st = sp.js("window.sphere.state()")
            ids = set(st["ids"])
            for need in ("spider", "project:Caveman Focus", "hub:python", "hub:millennium", "hub:skills", "script:add_numbers", "tool:csv-count", "ai:planner"):
                self.assertIn(need, ids)
            learned = [i for i in ids if i.startswith("skill:learned-")]
            self.assertTrue(learned, "skills Spider learned show up")
            sp.js("window.sphere.select(%s); true" % json.dumps(learned[0]))
            self.assertIn("learned by doing", sp.js("window.sphere.state()")["info"])
            text = "\n".join(H.silk_lines())
            import re
            tid = re.findall(r"TASK (T-\d+) START mode=do brain=planner(?: project=\S+)? :: python test", text)[0]
            self.assertTrue(sp.js("window.sphere.select('task:%s')" % tid))
            info = sp.js("window.sphere.state()")["info"]
            self.assertIn("python test: add 3, 4 and 5", info)
            self.assertIn("steps in silk", info.lower())
            self.assertIn("PYTHON R-", info)
            sp.js("window.sphere.select('tool:csv-count'); true")
            info = sp.js("window.sphere.state()")["info"]
            self.assertIn("✓ Reusable", info)
            self.assertIn("https://github.com/example/csv-count", info)
            sp.js("window.sphere.select('script:add_numbers'); true")
            self.assertIn("add 3, 4 and 5", sp.js("window.sphere.state()")["info"])
            # live: a task started in the panel shows up in SPHERE's "Spider now"
            self.work("/store")
            H.go("do", "Find the price of the blue widget")
            H.wait_card("approve")
            seen = None
            for _ in range(40):
                seen = sp.js("window.sphere.state().live")
                if seen.get("state") == "waiting":
                    break
                time.sleep(0.25)
            self.assertEqual(seen["state"], "waiting")
            self.assertIn("blue widget", seen["task"])
            for _ in range(20):
                if "action:waiting" in sp.js("window.sphere.state()")["actions"]:
                    break
                time.sleep(0.25)
            self.assertIn("action:waiting", sp.js("window.sphere.state()")["actions"])
            H.press("Stop")
            H.wait_idle()
        finally:
            sp.close()

    def test_50_python_workbench_page(self):
        wb = H.b.new_tab("chrome-extension://%s/workbench.html" % H.ext)
        try:
            for _ in range(60):
                try:
                    if wb.js("window.workbench && window.workbench.state().ready && document.querySelector('#scripts button') !== null"):
                        break
                except CDPError:
                    pass
                time.sleep(0.25)
            self.assertIn("add_numbers", wb.js("document.querySelector('#scripts').innerText"))
            wb.js("window.workbench.showScript('add_numbers').then(() => true)")
            self.assertIn("SUM=%d", wb.js("document.querySelector('#view').innerText"))
        finally:
            wb.close()

    # ---------------------------------------------------------------- 2.5: guessing, starter skills, repos
    def test_59_spider_guesses_and_keeps_score(self):
        self.work("/store")
        H.go("do", "Find the price of the blue widget")          # learned (or replayed) first
        self.press_until_idle()
        # a similar task: Spider guesses the saved steps fit, with "blue" swapped for "red"
        self.work("/store")
        H.go("do", "Find the price of the red widget")
        n = self.press_until_idle()
        st = H.state()
        self.assertIn("$25", st["result"]["text"])
        self.assertEqual(n, 2, "guessed steps still ask you")
        self.assertEqual(self.ai_messages_in_last_task(), 1, "only the message that reads the result")
        logs = "\n".join(e["text"] for e in st["log"])
        self.assertIn('this looks like "Find the price of the blue widget" with "blue" → "red"', logs)
        text = "\n".join(H.silk_lines())
        g = H.js("window.spider.guesses.loadGuesses().then(l => l.filter(x => x.kind === 'recipe').pop())")
        self.assertEqual(g["outcome"], "right")
        self.assertRegex(text, r"TASK T-\d+ GUESS recipe id=" + g["id"])
        self.assertRegex(text, r"TASK T-\d+ GUESS RIGHT id=" + g["id"])
        red = H.js("window.spider.skills.loadSkills().then(s => s['learned-find-the-price-of-the-red-widget'])")
        self.assertEqual(red["recipe"]["steps"][1]["target"]["label"], "Red widget", "the guess became a skill of its own")
        # the AI's own guess: it says how sure it is, and you mark the answer Right or Wrong
        self.work("/store")
        H.go("do", "guess test: when did the store open?")
        st = H.wait(lambda s: s["result"] is not None, 60, "a result")
        self.assertIn("1998", st["result"]["text"])
        self.assertEqual(st["result"]["guess"]["sure"], 60)
        self.assertTrue(H.js("[...document.querySelectorAll('#result .guessq button')].find(b => b.textContent === 'Wrong').click() || true"))
        H.wait(lambda s: s["result"]["guess"]["said"] == "wrong", 10, "your verdict")
        g = H.js("window.spider.guesses.loadGuesses().then(l => l.filter(x => x.kind === 'ai-answer').pop())")
        self.assertEqual((g["outcome"], g["by"], g["sure"]), ("wrong", "you", 60))
        self.assertIn("|KEEPER|DECISION|GUESS WRONG id=" + g["id"], "\n".join(H.silk_lines()))
        # the AI is told how guessing has gone
        site = urllib.parse.urlsplit(H.srv.base).netloc
        line = H.js("window.spider.guesses.promptLine(%s)" % json.dumps(site))
        self.assertRegex(line, r"How guessing has gone: right \d+ of \d+ \(on this site \d+ of \d+\)")
        # learning: where its guesses keep being wrong, Spider stops guessing (and says so)
        r = H.js("(async () => { const G = window.spider.guesses; for (const i of [1, 2, 3]) { const g = await G.addGuess({kind: 'control', site: %s, sure: 70, what: 'test', selftest: true}); await G.settle(g.id, 'wrong', 'test'); } return G.mayGuess('control', %s, {}); })()" % (json.dumps(site), json.dumps(site)))
        self.assertFalse(r["ok"])
        self.assertIn("were wrong", r["why"])
        H.js("document.getElementById('skillsbtn').click() || true")
        time.sleep(1.5)
        stats = H.js("document.getElementById('guessboard').textContent")
        self.assertRegex(stats, r"🎯 Guesses: \d+% right")
        self.assertRegex(stats, r"\d+ right, \d+ wrong")
        self.assertIn("Not guessing for now: renamed button or link on " + site, stats)
        self.assertTrue(H.js("!!document.querySelector('#guessboard .meter .fill')"), "the score has a bar")
        H.js("document.getElementById('closeskills').click() || true")
        H.js("window.spider.guesses.clearSelftest()")
        self.assertTrue(H.js("window.spider.guesses.mayGuess('control', %s, {})" % json.dumps(site))["ok"])

    def test_60_starter_skills_come_with_spider(self):
        with open(os.path.join(ROOT, "extension", "skills", "index.json"), encoding="utf-8") as f:
            idx = json.load(f)
        self.assertGreaterEqual(len(idx["skills"]), 15)
        self.assertEqual({c for c, _ in idx["categories"]}, {"AIs & tools", "Money", "Build & grow", "Spider itself"})
        have = H.js("window.spider.skills.loadSkills()")
        for k in idx["skills"]:
            self.assertIn(k, have)
            self.assertEqual(have[k]["kind"], "bundled")
            self.assertIn(have[k]["category"], {c for c, _ in idx["categories"]})
            self.assertTrue(os.path.exists(os.path.join(H.ws, "skills", k, "SKILL.md")), "a copy to read and edit in SpiderWorkspace\\skills")
        again = H.js("window.spider.installStarter()")
        self.assertEqual((again["added"], again["updated"]), ([], []), "never added twice")
        sync = H.js("window.spider.skills.syncFolder(window.spider.helper)")
        self.assertEqual(sync["added"], [], "their folder copies are not new skills")
        lines = H.js("window.spider.skills.promptLines('enter a sweepstakes by mail before the deadline in the official rules')")
        self.assertIn('"sweepstakes-entry"', lines[0])
        self.assertEqual(H.js("window.spider.skills.promptLines('find test: find the year of the twin span')"), [], "no unrelated skills in the prompt")
        # a newer pack updates a starter skill you never touched, but not one you edited, and not one you deleted
        H.js("window.spider.skills.setSkill('compare-offers', {instructions: 'my own version of this skill, please keep it'})")
        # (both at once, on purpose: the two changes must not overwrite each other)
        H.js("window.spider.skills.loadSkills().then(s => Promise.all(['sweepstakes-entry', 'compare-offers'].map(k => window.spider.skills.setSkill(k, {bundled: Object.assign({}, s[k].bundled, {fp: 'older'})}))))")
        both = H.js("window.spider.skills.loadSkills()")
        self.assertEqual((both["sweepstakes-entry"]["bundled"]["fp"], both["compare-offers"]["bundled"]["fp"]), ("older", "older"))
        H.js("window.spider.skills.removeSkill('onboarding-email', window.spider.helper)")
        try:
            r = H.js("window.spider.installStarter()")
            self.assertEqual((r["added"], r["updated"]), ([], ["sweepstakes-entry"]))
            now = H.js("window.spider.skills.loadSkills()")
            self.assertNotIn("onboarding-email", now)
            self.assertEqual(now["compare-offers"]["instructions"], "my own version of this skill, please keep it")
        finally:
            H.js("chrome.storage.local.set({skillsRemoved: []}).then(() => window.spider.skills.removeSkill('compare-offers', window.spider.helper)).then(() => chrome.storage.local.set({skillsRemoved: []})).then(() => window.spider.installStarter())")
        self.assertIn("onboarding-email", H.js("window.spider.skills.loadSkills()"))
        # skills that a newer pack merged into others go away, unless you edited them (then they are yours)
        md = "---\nname: %s\ndescription: An old starter skill from 2.5.0, now merged into another.\n---\n\nOld steps that were merged into another skill.\n"
        for k in ("savings-by-volume", "broker-switch-bonus"):
            H.js("window.spider.skills.addSkill({text: %s, kind: 'bundled', key: %s}).then(({rec}) => window.spider.skills.setSkill(rec.key, {bundled: {fp: 'x', mine: window.spider.skills.fingerprint(rec)}}))"
                 % (json.dumps(md % k), json.dumps(k)))
        H.js("window.spider.skills.setSkill('broker-switch-bonus', {instructions: 'I changed this one'})")
        r = H.js("window.spider.installStarter()")
        self.assertIn("savings-by-volume (now in compare-offers)", r["retired"])
        now = H.js("window.spider.skills.loadSkills()")
        self.assertNotIn("savings-by-volume", now, "an untouched merged starter skill is removed")
        self.assertEqual(now["broker-switch-bonus"]["kind"], "added", "an edited one stays, as yours")
        H.js("window.spider.skills.removeSkill('broker-switch-bonus', window.spider.helper)")

    def test_61_a_repo_link_adds_every_skill_in_it(self):
        base = H.srv.base
        H.js("Object.assign(window.spider.skills.GH, {api: %s, raw: %s}) && true" % (json.dumps(base + "/gh/api"), json.dumps(base + "/gh/raw")))
        try:
            recs = H.js("window.spider.addSkillFrom('https://github.com/someone/skills-lab61')")
            self.assertEqual(sorted(r["key"] for r in recs), ["st-notes-lab61", "st-sum-lab61"])
            folder = os.path.join(H.ws, "skills", "st-sum-lab61")
            self.assertTrue(os.path.exists(os.path.join(folder, "sum.py")), "the script came along, next to its skill")
            self.assertFalse(os.path.exists(os.path.join(folder, "logo.png")), "only scripts and text, not every file")
            rec = H.js("window.spider.skills.loadSkills().then(s => s['st-sum-lab61'])")
            self.assertEqual(rec["files"], ["sum.py"])
            # the brain can add a repo too (learn_skill), e.g. the eleven founder skills
            self.work("/store")
            H.js("window.spider.skills.removeSkill('st-notes-lab61', window.spider.helper)")
            r = H.js("window.spider.engine.actOff({usedSkills: new Set()}, {action: 'learn_skill', url: 'https://github.com/someone/skills-lab61'})")
            self.assertIn("Added 2 skill(s) from someone/skills-lab61: ", r)
            self.assertIn("1 Python file(s) came with them", r)
        finally:
            H.js("Object.assign(window.spider.skills.GH, {api: 'https://api.github.com', raw: 'https://raw.githubusercontent.com'}) && true")
            H.js("Promise.all(['st-sum-lab61', 'st-notes-lab61'].map(k => window.spider.skills.removeSkill(k, window.spider.helper)))")


    def test_62_lego_map_matches_the_code(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "make_lego.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, "run python tools/make_lego.py: " + r.stdout + r.stderr)
        with open(os.path.join(ROOT, "LEGO-MANUAL.md"), encoding="utf-8") as f:
            manual = f.read()
        ids = H.js("import('./lib/blocks.js').then(m => m.BLOCKS.map(b => b.id))")
        for i in ids:
            self.assertIn(i, manual)
        with open(os.path.join(ROOT, "extension", "skills", "index.json"), encoding="utf-8") as f:
            starter = json.load(f)["skills"]
        for _ in range(80):                       # on a first start the starter skills are still going in
            if all(k in H.js("window.spider.skills.loadSkills().then(s => Object.keys(s))") for k in starter):
                break
            time.sleep(0.25)
        page = H.b.new_tab(H.js("chrome.runtime.getURL('lego.html')"))
        try:
            for _ in range(60):
                if page.js("!!window.lego"):
                    break
                time.sleep(0.25)
            d = page.js("(() => { const d = window.lego.data(); return {blocks: d.blocks.length, files: d.files.length, flow: d.flow.length, skills: d.skills.length}; })()")
            self.assertEqual(d["blocks"], len(ids))
            self.assertGreaterEqual(d["files"], 35)
            self.assertGreaterEqual(d["skills"], 16)
            self.assertEqual(page.js("document.querySelectorAll('.step').length"), d["flow"])
            page.js("window.lego.tab('can'); true")
            self.assertEqual(page.js("document.querySelectorAll('.set .brick').length"), len(ids), "one brick per capability")
            page.js("window.lego.show.block('SKL-GUESS'); true")
            self.assertIn("Replay without asking the AI", page.js("document.getElementById('card').textContent"), "it snaps onto replay")
            page.js("window.lego.tab('made'); window.lego.show.file('extension/lib/engine.js'); true")
            card = page.js("document.getElementById('card').textContent")
            self.assertIn("brain.js", card)
            self.assertIn("panel.js", card)
            page.js("window.lego.tab('skills'); window.lego.show.skill('trading-with-ai'); true")
            self.assertIn("brokerage-account", page.js("document.getElementById('card').textContent"))
            page.js("document.getElementById('find').value = 'silk'; document.getElementById('find').dispatchEvent(new Event('input')); true")
            tabs = page.js("[...document.querySelectorAll('.tabs button')].map(b => b.textContent)")
            self.assertRegex(tabs[1], r"What it can do \(([1-9]\d*)\)", "each tab says how many bricks match")
            page.js("window.lego.tab('can'); true")
            self.assertGreater(page.js("document.querySelectorAll('.brick.hit').length"), 0, "finding a brick lights it up")
            self.assertIn("Silk", page.js("[...document.querySelectorAll('.brick.hit')].map(b => b.textContent).join(' ')"))
        finally:
            page.close()
        # using a skill counts up (a number), and never touches what it snaps onto
        H.js("window.spider.skills.recordUse('trading-with-ai', true)")
        sk = H.js("window.spider.skills.loadSkills().then(s => s['trading-with-ai'])")
        self.assertIsInstance(sk["uses"], int)
        self.assertEqual(sk["snaps"], ["brokerage-account", "connect-ais-and-tools"])
        # skills snap onto each other: the AI is told which ones a skill builds on
        r = H.js("window.spider.engine.actOff({usedSkills: new Set()}, {action: 'use_skill', name: 'trading-with-ai'})")
        self.assertIn("BUILDS ON THESE SKILLS (open any with use_skill): brokerage-account (", r)
        self.assertIn("connect-ais-and-tools (", r)


    class NoHelper:
        """As if the helper was never set up on this PC."""
        def __enter__(self):
            mans = [os.path.join(H.tmp, "prof", "NativeMessagingHosts", "com.cavemanfocus.spider.json"),
                    os.path.expanduser("~/.config/google-chrome-for-testing/NativeMessagingHosts/com.cavemanfocus.spider.json")]
            self.saved = {}
            for m in mans:
                if os.path.exists(m):
                    with open(m, encoding="utf-8") as f:
                        self.saved[m] = f.read()
                    os.remove(m)
            H.js("window.spider.helper.close(); true")
            return self

        def __exit__(self, *exc):
            for m, text in self.saved.items():
                with open(m, "w", encoding="utf-8") as f:
                    f.write(text)
            H.js("window.spider.helper.connect().then(() => true)")

    def test_51_no_helper_says_so_plainly(self):
        mans = [os.path.join(H.tmp, "prof", "NativeMessagingHosts", "com.cavemanfocus.spider.json"),
                os.path.expanduser("~/.config/google-chrome-for-testing/NativeMessagingHosts/com.cavemanfocus.spider.json")]
        saved = {}
        for m in mans:
            if os.path.exists(m):
                with open(m, encoding="utf-8") as f:
                    saved[m] = f.read()
                os.remove(m)
        try:
            H.js("window.spider.helper.close(); true")
            self.work("/store")
            H.go("do", "python test: add 3, 4 and 5 with Python")
            st = H.wait(lambda s: s["result"] is not None, 60, "a result")
            self.assertIn("Python did not run: FAILED: the Spider helper is not set up", st["result"]["text"])
            self.assertEqual(H.js("window.spider.helper.state"), "missing")
            self.assertIn("not set up", H.js("document.querySelector('#helperstat').textContent"))
        finally:
            for m, text in saved.items():
                with open(m, "w", encoding="utf-8") as f:
                    f.write(text)
            H.js("window.spider.helper.connect().then(() => true)")


    # ------------------------------------------------------------ 2.4: skills, recipes, vision
    def ai_messages_in_last_task(self):
        lines = H.silk_lines()
        start = max(i for i, l in enumerate(lines) if "|TASK T-" in l and " START mode=" in l)
        return sum(1 for l in lines[start:] if "|SEND fp=" in l)

    def test_52_learns_a_task_then_replays_it_without_asking_the_ai(self):
        self.work("/store")
        H.go("do", "Find the price of the blue widget")
        self.press_until_idle()
        st = H.state()
        self.assertIn("$19", st["result"]["text"])
        sk = H.js("window.spider.skills.loadSkills().then(s => s['learned-find-the-price-of-the-blue-widget'])")
        self.assertTrue(sk and sk["recipe"], "the task taught Spider a skill")
        self.assertEqual([x["action"]["action"] for x in sk["recipe"]["steps"]], ["click", "click"])
        self.assertEqual(sk["recipe"]["steps"][1]["target"]["label"], "Blue widget")
        self.work("/store")
        H.go("do", "Find the price of the blue widget")
        n = self.press_until_idle()
        st = H.state()
        self.assertIn("$19", st["result"]["text"])
        self.assertEqual(n, 2, "replayed clicks still ask you")
        # 4.2: the page shows what it showed last time ($19 and the same lines), so no AI at all
        self.assertEqual(self.ai_messages_in_last_task(), 0, "the saved steps and the saved result fitted: no AI message")
        logs = "\n".join(e["text"] for e in st["log"])
        self.assertIn('replaying the skill "Find the price of the blue widget"', logs)
        self.assertIn("All 2 saved steps done", logs)
        self.assertIn("Finished without asking the AI", logs)
        text = "\n".join(H.silk_lines())
        self.assertRegex(text, r"TASK T-\d+ REPLAY skill=learned-find-the-price-of-the-blue-widget steps=2")
        # the site renames a link: Spider guesses the closest one and keeps going without the AI;
        # the guess is scored, and the skill heals itself
        urllib.request.urlopen(H.srv.base + "/toggle/products-v2", timeout=5).read()
        try:
            self.work("/store")
            H.go("do", "Find the price of the blue widget")
            self.press_until_idle()
            st = H.state()
            self.assertIn("$19", st["result"]["text"])
            logs = "\n".join(e["text"] for e in st["log"])
            self.assertIn('Guessing: the saved step\'s "Blue widget" is now "Blue widget (new)"', logs)
            self.assertEqual(self.ai_messages_in_last_task(), 0, "the guess, then the same result as last time: no AI message")
            sk = H.js("window.spider.skills.loadSkills().then(s => s['learned-find-the-price-of-the-blue-widget'])")
            self.assertEqual(sk["recipe"]["steps"][1]["target"]["label"], "Blue widget (new)", "the skill healed itself")
            self.assertGreaterEqual(sk["wins"], 3)
            g = H.js("window.spider.guesses.loadGuesses().then(l => l.filter(x => x.kind === 'control').pop())")
            self.assertEqual((g["outcome"], g["what"]), ("right", '"Blue widget" is now "Blue widget (new)"'))
            self.assertRegex("\n".join(H.silk_lines()), r"TASK T-\d+ GUESS RIGHT id=" + g["id"])
        finally:
            urllib.request.urlopen(H.srv.base + "/toggle/products-v2", timeout=5).read()
        # with guessing off, a renamed link hands over to the AI instead (and the skill heals back)
        H.settings(guess=False)
        try:
            self.work("/store")
            H.go("do", "Find the price of the blue widget")
            self.press_until_idle()
            st = H.state()
            self.assertIn("$19", st["result"]["text"])
            self.assertIn("stop fitting here", "\n".join(e["text"] for e in st["log"]))
            self.assertEqual(self.ai_messages_in_last_task(), 2, "the AI took over for the changed step, then finished")
            sk = H.js("window.spider.skills.loadSkills().then(s => s['learned-find-the-price-of-the-blue-widget'])")
            self.assertEqual(sk["recipe"]["steps"][1]["target"]["label"], "Blue widget")
        finally:
            H.settings(guess=True)

    def test_53_skills_added_on_the_fly(self):
        md = "---\nname: csv-compare\ndescription: Compare two CSV files and report the rows that changed.\n---\n\n# CSV compare\nStep 1: open both files.\nStep 2: list the rows that differ.\n"
        H.js("window.spider.skills.addSkill({text: %s, kind: 'added', source: 'pasted'}).then(() => true)" % json.dumps(md))
        self.work("/store")
        H.go("do", "skill test: compare two CSV files and report the changes")
        st = H.wait(lambda s: s["result"] is not None, 60, "a result")
        self.assertIn('skill instructions received: SKILL "csv-compare"', st["result"]["text"])
        for _ in range(40):                     # the use is counted as the task winds down, right after the result shows
            rec = H.js("window.spider.skills.loadSkills().then(s => s['csv-compare'])")
            if rec["uses"] >= 1:
                break
            time.sleep(0.25)
        self.assertGreaterEqual(rec["uses"], 1)
        # from a link
        got = H.js("window.spider.skills.fetchSkillText(%s).then(r => r.text)" % json.dumps(H.srv.base + "/skills/csv-compare/SKILL.md"))
        self.assertIn("name: csv-compare", got)
        # from a folder you drop into SpiderWorkspace\skills
        d = os.path.join(H.ws, "skills", "my-dropped-skill")
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "SKILL.md"), "w", encoding="utf-8") as f:
            f.write("---\nname: my-dropped-skill\ndescription: A skill I made myself for invoices.\n---\nOpen the invoice, read the total, write it down.\n")
        with open(os.path.join(d, "total.py"), "w", encoding="utf-8") as f:
            f.write("print('TOTAL=42')\n")
        r = H.js("window.spider.skills.syncFolder(window.spider.helper)")
        self.assertIn("my-dropped-skill", r["added"])
        rec = H.js("window.spider.skills.loadSkills().then(s => s['my-dropped-skill'])")
        self.assertEqual(rec["kind"], "folder")
        self.assertEqual(rec["files"], ["total.py"])
        again = H.js("window.spider.skills.syncFolder(window.spider.helper)")
        self.assertEqual(again["added"] + again["updated"], [], "nothing new the second time")
        # a skill Spider learned gets a folder copy too: syncing must not turn it into a second
        # skill, and editing its SKILL.md there changes that same skill (its saved steps stay)
        store = json.dumps(H.srv.base + "/store")
        H.js("window.spider.skills.learn({tid: 'T-1', task: 'Open the test store', startUrl: %s, summary: 'opened',"
             " trace: [{action: {action: 'goto', url: %s}, target: null, url: '', urlAfter: ''}]}, window.spider.helper).then(() => true)" % (store, store))
        folder = os.path.join(H.ws, "skills", "learned-open-the-test-store")
        t0 = time.time()
        while not os.path.exists(os.path.join(folder, "recipe.json")) and time.time() - t0 < 15:
            time.sleep(0.2)
        self.assertTrue(os.path.exists(os.path.join(folder, "SKILL.md")), "a learned skill is copied to the folder")
        try:
            r = H.js("window.spider.skills.syncFolder(window.spider.helper)")
            self.assertEqual(r["added"], [], "Spider's own copy is not a new skill")
            self.assertIsNone(H.js("window.spider.skills.loadSkills().then(s => s['open-the-test-store'] || null)"))
            with open(os.path.join(folder, "SKILL.md"), "a", encoding="utf-8") as f:
                f.write("\nAlso close the cookie banner first.\n")
            r = H.js("window.spider.skills.syncFolder(window.spider.helper)")
            self.assertEqual((r["added"], r["updated"]), ([], ["Open the test store"]))
            rec = H.js("window.spider.skills.loadSkills().then(s => s['learned-open-the-test-store'])")
            self.assertIn("close the cookie banner", rec["instructions"])
            self.assertEqual(rec["kind"], "learned")
            self.assertTrue(rec["recipe"]["steps"], "the saved steps stay")
            self.assertIsNone(H.js("window.spider.skills.loadSkills().then(s => s['open-the-test-store'] || null)"))
        finally:
            H.js("window.spider.skills.removeSkill('learned-open-the-test-store', window.spider.helper).then(() => true)")
        # a Python file that came with a skill runs like any Python: you see it and say yes first
        self.work("/store")
        H.go("do", "skillfile test: total the invoice with my skill")
        c = H.wait_card("approve")
        self.assertIn("print('TOTAL=42')", c["waiting"]["code"])
        H.press("Allow")
        st = H.wait(lambda s: s["result"] is not None, 60, "a result")
        self.assertIn("the skill script says TOTAL=42", st["result"]["text"])

    def test_54_the_ai_sees_a_screenshot(self):
        page = self.work("/store")
        H.go("do", "vision test: what does the page look like")
        st = H.wait(lambda s: s["result"] is not None, 60, "a result")
        self.assertRegex(st["result"]["text"], r"I saw a picture \d+x\d+ \(image/jpeg\)")
        self.assertIn("picture=file", "\n".join(H.silk_lines()))
        self.assertFalse(page.js("!!document.getElementById('spider-marks-host')"), "the numbered boxes are gone again")
        with self.NoHelper():                                          # no helper: the picture is pasted instead
            self.work("/store")
            H.go("do", "vision test: what does the page look like")
            st = H.wait(lambda s: s["result"] is not None, 60, "a result")
            self.assertRegex(st["result"]["text"], r"I saw a picture \d+x\d+")
            self.assertIn("picture=paste", "\n".join(H.silk_lines()))


    # ------------------------------------------------------------ 2.4: schedules, watchers, alerts, report, updates
    def ntfy(self):
        return json.loads(urllib.request.urlopen(H.srv.base + "/ntfy-log", timeout=5).read())

    def test_55_a_schedule_runs_a_task_by_itself(self):
        H.settings(notifyWhen="always", phoneUrl=H.srv.base + "/ntfy/spider-test")
        before = set(H.js("chrome.tabs.query({}).then(ts => ts.map(t => t.id))"))
        rec = None
        try:
            url = H.srv.base + "/store"
            rec = H.js("window.spider.schedules.addSchedule({name: 'Price check', kind: 'task', text: 'Find the price of the blue widget', "
                       "url: %s, when: {once: Date.now() + 4000}, project: 'Caveman Focus'})" % json.dumps(url))
            self.assertEqual(rec["id"][:2], "S-")
            sched = "window.spider.schedules.loadSchedules().then(l => l.find(x => x.id === %s) || null)" % json.dumps(rec["id"])
            # The browser's alarm wakes Spider (a busy machine can be slow to fire it),
            # so wait for the task to really start before acting as the person.
            self.until(lambda: H.busy() or H.state()["waiting"] or (H.js(sched) or {}).get("last"), 120, "the schedule to start by itself")
            self.press_until_idle(timeout=180)                  # you press Allow
            st = self.until(lambda: (lambda s: s if (s.get("lastSchedule") or {}).get("id") == rec["id"] else None)(H.state()), 30, "this schedule's result")
            self.assertEqual(st["lastSchedule"]["id"], rec["id"])
            self.assertEqual(st["lastSchedule"]["status"], "DONE")
            self.assertIn("$19", st["lastSchedule"]["note"])
            sc = H.js("window.spider.schedules.loadSchedules().then(l => l.find(x => x.id === %s))" % json.dumps(rec["id"]))
            self.assertEqual(sc["last"]["status"], "DONE")
            self.assertFalse(sc["enabled"], "a one-time schedule turns itself off")
            self.assertIn("SCHEDULE %s ran task -> DONE" % rec["id"], "\n".join(H.silk_lines()))
            # 6.4: once a task that a schedule started is over, Go works again (the first 6.4 lab run
            # found it left off: the panel heard "Done" while Spider was still letting the job go)
            self.until(lambda: not H.busy(), 30, "Spider free after the scheduled task")
            self.assertFalse(H.js("document.querySelector('#go').disabled"), "Go works again after a scheduled task")
            kinds = [n["kind"] for n in st["notes"]]
            self.assertIn("waiting", kinds)
            self.assertIn("done", kinds)
            bodies = [x["body"] for x in self.ntfy()]
            self.assertTrue(any("Spider finished a task" in b for b in bodies), bodies)
            self.assertTrue(all("$19" not in b for b in bodies), "phone alerts carry no page details")
        finally:
            H.settings(notifyWhen="away", phoneUrl="")
            # pass or fail, leave nothing behind: a schedule that fires later, or the tab it opened,
            # would start the next tests' tasks in the wrong place
            if rec:
                H.js("window.spider.schedules.removeSchedule(%s).then(() => true)" % json.dumps(rec["id"]))
            if H.js("window.spider.engine.busy || !!window.spider.state().waiting"):
                H.js("window.spider.engine.stop(); true")
                H.wait_idle(60)
            mine = [H.srv.base + "/store", H.srv.base + "/widget/"]       # where its task starts and ends
            H.js("chrome.tabs.query({}).then(ts => Promise.all(ts.filter(t => !%s.includes(t.id) && %s.some(u => (t.url || '').indexOf(u) === 0))"
                 ".map(t => chrome.tabs.remove(t.id).catch(() => null)))).then(() => true)" % (json.dumps(sorted(before)), json.dumps(mine)))

    def test_56_a_watch_tells_you_when_a_page_changes(self):
        H.settings(notifyWhen="always", phoneUrl=H.srv.base + "/ntfy/spider-test")
        try:
            wid = "w%d" % int(time.time())
            url = H.srv.base + "/watch?id=" + wid
            rec = H.js("window.spider.schedules.addSchedule({name: 'Supplier price', kind: 'watch', url: %s, phrase: 'Blue widget price', when: {every: 60}})" % json.dumps(url))
            r1 = H.js("window.spider.runSchedule(%s)" % json.dumps(rec["id"]))
            self.assertIn("first look", r1["note"])
            r2 = H.js("window.spider.runSchedule(%s)" % json.dumps(rec["id"]))
            self.assertEqual(r2["note"], "no change")
            urllib.request.urlopen(H.srv.base + "/watch/flip?id=" + wid, timeout=5).read()
            r3 = H.js("window.spider.runSchedule(%s)" % json.dumps(rec["id"]))
            self.assertEqual(r3["status"], "CHANGED")
            self.assertIn("Now: Blue widget price today: $17", r3["note"])
            self.assertIn("Was: Blue widget price today: $19", r3["note"])
            self.assertIn("watch", [n["kind"] for n in H.state()["notes"]])
            self.assertTrue(any("A page you watch changed" in x["body"] for x in self.ntfy()))
            H.js("window.spider.schedules.removeSchedule(%s).then(() => true)" % json.dumps(rec["id"]))
        finally:
            H.settings(notifyWhen="away", phoneUrl="")

    def test_57_report_a_problem_makes_one_file(self):
        H.settings(phoneUrl=H.srv.base + "/ntfy/secret-topic")
        try:
            text = H.js("window.spider.report('the price check got stuck', {noDownload: true})")
        finally:
            H.settings(phoneUrl="")
        for part in ("SPIDER PROBLEM REPORT", "== What went wrong (your words) ==", "the price check got stuck", "== Panel log",
                     "== Silk (last 250 entries) ==", "== Helper log", "== Skills and schedules ==", "== Settings =="):
            self.assertIn(part, text)
        self.assertNotIn("secret-topic", text, "the phone alert address is never in the report")
        self.assertTrue(os.listdir(os.path.join(H.ws, "reports")), "a copy is kept in the workspace too")

    def test_58_update_from_downloads_with_one_click(self):
        with open(os.path.join(EXT, "manifest.json"), encoding="utf-8") as f:     # always newer than this Spider
            newer = "%d.0.0" % (int(json.load(f)["version"].split(".")[0]) + 1)
        import zipfile
        z = os.path.join(H.downloads, "Spider2.9.zip")
        with zipfile.ZipFile(z, "w") as zz:
            zz.writestr("Spider2/extension/manifest.json", json.dumps({"name": "Spider", "version": newer, "side_panel": {}}))
            zz.writestr("Spider2/extension/marker.txt", "new version")
            zz.writestr("Spider2/INSTRUCTIONS.txt", "new instructions")
        found = H.js("window.spider.checkUpdate()")
        self.assertEqual(found["version"], newer)
        self.assertFalse(H.js("document.querySelector('#update').classList.contains('hidden')"), "the panel offers the update")
        r = H.js("window.spider.installUpdate({noReload: true})")
        self.assertEqual(r["to"], newer)
        with open(os.path.join(H.uproot, "extension", "marker.txt"), encoding="utf-8") as f:
            self.assertEqual(f.read(), "new version")
        self.assertTrue(os.path.isdir(r["backup"]))
        self.assertIn("UPDATE %s -> %s" % (r["from"], newer), "\n".join(H.silk_lines()))
        self.assertIsNone(H.js("window.spider.checkUpdate()"), "nothing newer left")

    # ------------------------------------------------------------ SPHERE: Spider works its own page
    def sphere_tab(self, open_one=False):
        """The SPHERE tab (open_one: open it first, the way you keep it open in another tab)."""
        if open_one:
            t = H.b.new_tab("chrome-extension://%s/sphere.html" % H.ext)
            self.tabs.append(t)
        for _ in range(40):
            for tg in H.b._http("/json/list"):
                if tg.get("type") == "page" and tg.get("url", "").startswith("chrome-extension://%s/sphere.html" % H.ext):
                    p = Page(H.b, tg)
                    try:
                        if p.js("!!(window.sphere && window.sphere.state().nodes > 0)"):
                            return p
                    except CDPError:
                        pass
            time.sleep(0.25)
        raise AssertionError("no SPHERE tab")

    def task_lines(self):
        """Silk lines of the last task only."""
        lines = H.silk_lines()
        starts = [i for i, l in enumerate(lines) if " START mode=do " in l]
        return lines[starts[-1]:] if starts else lines

    def test_63_spider_opens_and_spins_its_own_sphere(self):
        # The video: the sphere never moved. Now Spider can open SPHERE itself (goto
        # "sphere.html"), read it through the debugger, type the turns and press Spin.
        self.work("/history")
        H.go("do", "spin test: spin the sphere 3 turns")
        titles = []
        for _ in range(3):                                         # open SPHERE, type 3, click Spin
            titles.append(H.wait_card("approve")["waiting"]["title"])
            H.press("Allow")
        st = H.wait(lambda s: s["result"] is not None, 120, "result")
        H.wait_idle()
        self.assertEqual("Open sphere.html", titles[0])
        self.assertRegex(titles[1], r'Type "3" into \[\d+\] textbox "Turns')
        self.assertRegex(titles[2], r"Click \[\d+\] button \"⟳ Spin\"")
        self.assertRegex(st["result"]["text"], r"SPHERE: (Spinning right, \d+ turns a minute: \d of 3 turns\.|Done: spun 3 of 3 turns\.)")
        spin = self.sphere_tab().js("window.sphere.spinState()")
        self.assertEqual(spin["target"], 3)
        self.assertEqual(spin["by"], "SPHERE")
        stored = H.js("chrome.storage.local.get('sphereSpin').then(r => r.sphereSpin)")
        self.assertEqual(stored["target"], 3, "the spin is kept where every SPHERE view reads it")
        text = "\n".join(self.task_lines())
        self.assertIn('Clicked "⟳ Spin"', text)
        self.assertNotIn("FAILED", text)

    def test_64_a_task_that_names_sphere_works_in_that_tab_and_can_drag(self):
        sp = self.sphere_tab(open_one=True)                        # SPHERE open in another tab
        sp.js("window.sphere.stopSpin(); true")
        self.work("/history")                                      # you are looking at a website...
        H.go("do", "drag test: turn the SPHERE map by hand")       # ...the task names SPHERE: Spider uses that tab
        c = H.wait_card("approve")
        self.assertRegex(c["waiting"]["title"], r'Drag \[\d+\] canvas "The SPHERE map.*" 300px right')
        before = sp.js("window.sphere.spinState().yaw")
        H.press("Allow")
        st = H.wait(lambda s: s["result"] is not None, 120, "result")
        H.wait_idle()
        self.assertIn("turned the map: Dragged", st["result"]["text"])
        after = sp.js("window.sphere.spinState().yaw")
        self.assertGreater(abs(after - before), 1.0, "300 pixels turn the map about 1.8 radians")
        self.assertIn("Working in: SPHERE", H.js("document.getElementById('log').textContent"))

    def test_65_sphere_website_and_spider_keep_the_same_spin(self):
        sp = self.sphere_tab(open_one=True)
        site = H.b.new_tab(H.base + "/sphere-site/index.html")
        try:
            def wait_for(page, expr, what):
                for _ in range(60):
                    try:
                        if page.js(expr):
                            return
                    except CDPError:
                        pass
                    time.sleep(0.25)
                raise AssertionError("timed out waiting for " + what)
            wait_for(site, "!!(window.sphereSite && window.sphereSite.spinState().linked)", "the website to find Spider")
            site.js("window.sphereSite.spin({turns: 7, rpm: 30}); true")          # change it on the website...
            wait_for(sp, "(s => s.on && s.target === 7 && s.rpm === 30 && s.by === 'SPHERE website')(window.sphere.spinState())",
                     "SPHERE to follow the website")
            sp.js("window.sphere.spin({turns: 2, rpm: 60}); true")                # ...and on SPHERE
            wait_for(site, "(s => s.on && s.target === 2 && s.rpm === 60 && s.by === 'SPHERE')(window.sphereSite.spinState())",
                     "the website to follow SPHERE")
            wait_for(site, "(s => !s.on && s.base === 2)(window.sphereSite.spinState())", "2 turns at 60 a minute to finish")
            # A SPHERE tab in the background draws nothing: its line changes on its own one-second check, so
            # wait for it (the second full 6.0 lab run read it the moment the website finished: "0 of 2").
            for page, who in ((sp, "SPHERE"), (site, "the website")):
                try:
                    wait_for(page, "document.getElementById('spinstate').textContent.includes('Done: spun 2 of 2 turns.')",
                             who + " to say it spun 2 of 2")
                except AssertionError:
                    self.fail("%s says %r" % (who, page.js("document.getElementById('spinstate').textContent")))
        finally:
            H.b.close_tab(site.id)

    def test_65b_the_website_sees_what_spider_is_doing_only_after_your_yes(self):
        # 5.1: the SPHERE website may show Spider's state word, step and next route,
        # only after you turn on Settings, Connected apps, "Show what Spider is doing
        # on the SPHERE website". Never the task, the page or anything typed. The
        # bridge gets one yes/no and never reads your settings; off takes it back.
        site = H.b.new_tab(H.base + "/sphere-site/index.html")
        was = H.js("JSON.stringify(window.spider.engine.live || {})")
        H.js("window.spider.engine.live = {}; true")           # (from nothing: an earlier test's swarm says nothing here)
        try:
            def wait_for(page, expr, what):
                for _ in range(60):
                    try:
                        v = page.js(expr)
                        if v:
                            return v
                    except CDPError:
                        pass
                    time.sleep(0.25)
                raise AssertionError("timed out waiting for " + what)
            wait_for(site, "!!(window.sphereSite && window.sphereSite.spinState().linked)", "the website to find Spider")
            site.js("""window.__got = []; addEventListener('message', (e) => { const m = e.data;
                if (m && m.channel === 'spider-sphere' && m.from === 'spider') window.__got.push(JSON.parse(JSON.stringify(m))); });
                window.postMessage({channel: 'spider-sphere', from: 'site', type: 'hello'}, location.origin); true""")
            first = wait_for(site, "window.__got.find((m) => m.type === 'state')", "Spider to answer hello")
            self.assertIs(first["sharing"], False, "off as Spider ships")
            self.assertIsNone(first["live"])
            self.assertEqual(first["version"], H.js("chrome.runtime.getManifest().version"))
            self.assertEqual("Off", H.js("import('./lib/settings.js').then((S) => S.show('sphereSiteState', false))"))
            self.assertEqual("caution", H.js("import('./lib/settings.js').then((S) => S.riskOf('sphereSiteState', true))"), "turning it on asks for one more click")

            H.settings(sphereSiteState=True)                                          # your yes
            wait_for(site, "window.__got.some((m) => m.sharing === true)", "the website to hear yes")
            H.js("window.spider.engine.signal({state: 'browser', step: 4, next: 'Click Search', route: 'browser', "
                 "task: 'Secret task words', last: 'Typed hunter2 into the box', cap: 'On example.com/private'}); true")
            got = wait_for(site, "window.__got.filter((m) => m.live && m.live.step === 4).pop()", "the step to reach the website")
            self.assertEqual(sorted(got["live"].keys()), ["at", "route", "state", "step"])
            self.assertEqual((got["live"]["state"], got["live"]["route"]), ("browser", "browser"))
            self.assertLessEqual(got["live"]["at"], int(time.time() * 1000) + 1000)
            heard = site.js("JSON.stringify(window.__got)")
            for words in ("Secret task", "hunter2", "example.com/private", "Click Search"):
                self.assertNotIn(words, heard, "only the four coarse fields reach the website")
            stored = H.js("chrome.storage.local.get(['sphereLive', 'sphereShare'])")
            self.assertEqual(sorted(stored["sphereLive"].keys()), ["at", "route", "state", "step"])
            self.assertIs(stored["sphereShare"], True)
            told = H.js("(window.spider.moves().log.told || {}).phone || null")
            H.js("window.spider.engine.signal({state: 'browser', step: 4}); true")    # nothing new: nothing is written
            time.sleep(0.6)
            self.assertEqual(stored["sphereLive"]["at"], H.js("chrome.storage.local.get('sphereLive').then((r) => r.sphereLive.at)"))
            # 6.5.2: what the website is told is drawn: counted at Phone (no bead each time), and only when something is said
            self.assertTrue(told and told["n"] >= 1 and "the SPHERE website was told" in told["what"], told)
            self.assertEqual(H.js("(window.spider.moves().log.told || {}).phone.n"), told["n"], "nothing new said: nothing counted")
            self.assertNotIn("hunter2", json.dumps(told))
            # 6.0: a second yes, "Also show the task and next step on the SPHERE website" (off as Spider ships):
            # then the task and the next step pass too, one short line each, card numbers and passwords hidden
            self.assertEqual("danger", H.js("import('./lib/settings.js').then((S) => S.riskOf('sphereSiteDetails', true))"), "a typed YES")
            H.settings(sphereSiteState=True, sphereSiteDetails=True)
            wait_for(site, "window.__got.some((m) => m.details === true)", "the website to hear the second yes")
            H.js("window.spider.engine.signal({state: 'browser', step: 6, next: 'Type password hunter2 into [Login]', route: 'browser', "
                 "task: 'Log in with password hunter2 and pay 4111 1111 1111 1111', last: 'Typed hunter2', cap: 'On example.com/private'}); true")
            got = wait_for(site, "window.__got.filter((m) => m.live && m.live.step === 6).pop()", "the details to reach the website")
            self.assertEqual(sorted(got["live"].keys()), ["at", "next", "route", "state", "step", "task"])
            self.assertEqual(got["live"]["task"], "Log in with password •••• and pay ••••")
            self.assertEqual(got["live"]["next"], "Type password •••• into [Login]")
            heard = site.js("JSON.stringify(window.__got)")
            for words in ("hunter2", "4111", "example.com/private"):
                self.assertNotIn(words, heard, "no secrets, no page address")
            H.settings(sphereSiteState=True, sphereSiteDetails=False)                # the second yes taken back
            wait_for(site, "(m => m && m.details === false && m.live && !('task' in m.live))(window.__got[window.__got.length - 1])", "the website to hear no details")
            self.assertEqual(sorted(H.js("chrome.storage.local.get('sphereLive').then((r) => Object.keys(r.sphereLive))")), ["at", "route", "state", "step"])

            H.settings(sphereSiteState=False)                                         # switched off: taken back
            wait_for(site, "(m => m && m.sharing === false && m.live === null)(window.__got[window.__got.length - 1])", "the website to hear no")
            self.assertEqual({"sphereShare": False}, H.js("chrome.storage.local.get(['sphereLive', 'sphereShare'])"))
            n = site.js("window.__got.length")
            H.js("window.spider.engine.signal({state: 'python', step: 5, next: 'Run it', route: 'python'}); true")
            time.sleep(0.8)
            self.assertFalse(site.js("window.__got.slice(%d).some((m) => m.live)" % n), "nothing more is said after no")
            self.assertNotIn('"python"', site.js("JSON.stringify(window.__got.slice(%d))" % n))
        finally:
            H.settings(sphereSiteState=False, sphereSiteDetails=False)
            H.js("window.spider.engine.live = %s; true" % was)
            H.b.close_tab(site.id)

    def test_66_a_send_the_page_ignored_goes_on_a_real_click(self):
        # "Claude did not accept the message": now Spider tries a real mouse click
        # on Send (and Enter at the end of the text) before it gives up.
        H.settings(ais=["picky", "planner"], brain="picky")
        try:
            st = self.run_task("/history", "find test", timeout=150)
            self.assertIn("found 1997", st["result"]["text"])
            text = "\n".join(self.task_lines())
            self.assertRegex(text, r"SENT fp=[0-9a-f]{16} ai=picky went on a later try \(button, mouse\)")
            self.assertNotIn("BRAIN now planner", text, "it stayed with the AI it was given")
        finally:
            H.settings()

    def test_67_a_notice_that_may_mean_agreeing_is_asked_about_not_clicked(self):
        H.settings(ais=["notice", "planner"], brain="notice")
        try:
            self.work("/history")
            H.go("do", "find test")
            c = H.wait_card("choice", timeout=120)
            self.assertEqual(c["waiting"]["title"], "Notice needs you")
            self.assertIn('"I acknowledge"', c["waiting"]["text"])
            self.assertIn("Auto is now the default", c["waiting"]["text"])
            brain = [tg for tg in H.b._http("/json/list") if tg.get("url", "").endswith("/ai/notice")]
            page = Page(H.b, brain[0])
            self.assertFalse(page.js("!!window.acknowledged"), "Spider never agrees for you")
            self.assertEqual(page.js("window.received.length"), 0, "nothing was sent")
            page.js("document.getElementById('ack').click(); true")               # you read it and agree
            H.press("Send again")
            st = H.wait(lambda s: s["result"] is not None, 120, "result")
            H.wait_idle()
            self.assertIn("found 1997", st["result"]["text"])
            text = "\n".join(self.task_lines())
            self.assertRegex(text, r'UNSENT fp=[0-9a-f]{16} ai=notice send did not register .*notice "I acknowledge"')
            self.assertRegex(text, r"GOT fp=[0-9a-f]{16} ai=notice")
        finally:
            H.settings()

    def test_68_a_stop_button_that_never_goes_away_does_not_stall_spider(self):
        # ChatGPT "took too long" 240 s at a time: a Stop button that was there
        # before Spider sent anything no longer counts as "still writing".
        H.settings(ais=["sticky", "planner"], brain="sticky", answerTimeout=60)
        try:
            t0 = time.time()
            st = self.run_task("/history", "find test", timeout=150)
            self.assertIn("found 1997", st["result"]["text"])
            self.assertLess(time.time() - t0, 55, "two answers in less time than one full wait")
            text = "\n".join(self.task_lines())
            self.assertIn("busy-signal-ignored", text)
            self.assertNotIn("AMBIGUOUS", text)
        finally:
            H.settings()

    def test_69_the_website_uses_the_same_spin_code(self):
        with open(os.path.join(ROOT, "site", "spin.js"), "rb") as a, open(os.path.join(EXT, "lib", "spin.js"), "rb") as b:
            self.assertEqual(a.read(), b.read(), "copy extension/lib/spin.js to site/spin.js")

    def test_70_a_closed_work_tab_is_opened_again_once(self):
        # "It could have reopened the tab and kept going."
        H.settings(replay=False, learn=False)            # straight to the AI: earlier tests taught Spider this task
        try:
            page = self.work("/store")
            H.go("do", "Find the price of the blue widget")
            H.wait_card("approve")
            H.b.close_tab(page.id)                       # the tab goes away under Spider
            time.sleep(1)
            H.press("Allow")
            H.wait_card("approve", timeout=90)           # Spider opened the page again and asks again
            H.press("Allow + trust this task")
            st = H.wait(lambda s: s["result"] is not None, 120, "result")
            H.wait_idle()
            self.assertIn("$19", st["result"]["text"])
            text = "\n".join(self.task_lines())
            self.assertRegex(text, r"TAB REOPENED http://127\.0\.0\.1:\d+/store")
            self.assertEqual(text.count("TAB REOPENED"), 1)
        finally:
            H.settings()

    # ------------------------------------------------------------ Spider Desktop: the note on your screen
    def test_71_spider_desktop_two_way_note(self):
        sd = H.desk()
        if sd is None:
            self.skipTest("Spider Desktop needs tkinter and a screen (DISPLAY) in this test run")
        if not shutil.which("xdotool"):
            self.skipTest("xdotool is needed to type into the window like a person")
        conn, _ = sd.connect(timeout=10) if self.wait_desk(sd) else (None, None)
        if conn is None:
            logs = [os.path.join(H.ws, "desktop", "desktop.log"), os.path.join(H.ws, "helper.log")]
            tails = "\n".join("%s:\n%s" % (p, open(p, encoding="utf-8", errors="replace").read()[-1500:]) for p in logs if os.path.exists(p))
            panel = [l for l in H.js("[...document.querySelectorAll('#log li')].map(x => x.textContent)") if "esktop" in l]
            self.fail("the panel did not open Spider Desktop when it started.\npanel: %r\n%s" % (panel, tails))
        n = [0]

        def state():
            n[0] += 1
            sd.send(conn, {"t": "state?", "n": n[0]})
            while True:
                m = sd.recv(conn, 5)
                if m.get("t") == "state" and m.get("n") == n[0]:
                    return m

        def until(pred, what, secs=60):
            end = time.time() + secs
            st = None
            while time.time() < end:
                st = state()
                if pred(st):
                    return st
                time.sleep(0.3)
            raise AssertionError("timed out waiting for %s: %s" % (what, json.dumps(st)[:2500]))

        def click(st, w):
            x, y, ww, hh = st["widgets"][w]
            subprocess.run(["xdotool", "mousemove", str(x + ww // 2), str(y + hh // 2), "click", "1"], check=True)
            time.sleep(0.3)

        def type_line(st, text):
            click(st, "entry")
            subprocess.run(["xdotool", "type", "--delay", "25", text], check=True)
            subprocess.run(["xdotool", "key", "Return"], check=True)

        try:
            H.settings(ais=["alpha", "beta"], brain="alpha")
            st = until(lambda s: s["greeted"] and s["facts"]["browser"].startswith("Connected") and s["facts"]["brain"].startswith("Alpha"),
                       "the greeting, a live browser link and the brain chosen in Spider")
            self.assertIn("HELLO, OWNER. THIS IS SPIDER.", st["lines"][0]["text"])
            self.assertIn("TYPE A MESSAGE BELOW TO COMMUNICATE WITH ME.", st["lines"][0]["text"])
            self.assertTrue(st["facts"]["desktop"].startswith("Connected to the Spider helper"))
            self.assertEqual(st["facts"]["brain"], "Alpha (chosen in Spider's settings)")
            # 1. the demonstration: typed into the note like a person, answered on the desktop, in both ledgers
            type_line(st, "Spider, can you see this message?")
            st = until(lambda s: any("silk ledger (entry #" in l["text"] for l in s["lines"]), "the browser's receipt")
            texts = [l["text"] for l in st["lines"]]
            self.assertIn("Spider, can you see this message?", texts)
            self.assertIn("Yes. I received your message through the desktop interface.", texts)
            seq = int(re.search(r"entry #(\d+)", texts[-1]).group(1))
            line = [l for l in H.silk_lines() if l.startswith("SILK|%d|" % seq)][0]
            self.assertIn("|KEEPER|NOTE|DESKTOP MESSAGE ", line)
            self.assertIn("to=desktop :: Spider, can you see this message?", line)
            self.assertIn("You, on your desktop", H.js("document.getElementById('log').textContent"))
            # 2. a question to Spider's brain: the real Ask path, answered by the (test) AI
            click(st, "to_brain")
            type_line(st, "Where is the Blue Water Bridge?")
            st = until(lambda s: any(l["head"].startswith("Spider's brain") for l in s["lines"]), "the brain's answer", 120)
            ans = [l for l in st["lines"] if l["head"].startswith("Spider's brain")][-1]
            self.assertEqual(ans["head"], "Spider's brain \u00b7 Alpha")
            self.assertIn("Port Huron", ans["text"])
            text = "\n".join(H.silk_lines())
            self.assertRegex(text, r"TASK T-\d+ START mode=ask from=desktop brain=alpha :: Where is the Blue Water Bridge\?")
            self.assertRegex(text, r"GOT fp=[0-9a-f]{16} ai=alpha")
            self.assertRegex(text, r"DESKTOP REPLY \S+ from=brain ai=alpha chars=\d+")
            if os.environ.get("SPIDER_SHOTS"):                     # a picture of the real window, for people
                subprocess.run(["import", "-window", "root", os.path.join(os.environ["SPIDER_SHOTS"], "spider-desktop-e2e.png")])
            H.wait_idle()
            # 3. STOP on the desktop stops a task that is stuck in the browser
            H.settings(ais=["hang", "planner"], brain="hang", answerTimeout=90, replay=False, learn=False)   # straight to the AI that never answers
            self.work("/store")
            H.go("do", "Find the price of the blue widget")
            H.wait(lambda s: H.busy() and "Thinking" in s["status"], 60, "Spider thinking (with an AI that never answers)")
            click(state(), "stop")
            H.wait(lambda s: not H.busy(), 30, "Spider to stop")
            st = until(lambda s: any("confirms it is not working" in l["text"] for l in s["lines"]), "the confirmed stop")
            text = "\n".join(H.silk_lines())
            self.assertIn("|KEEPER|DECISION|DESKTOP STOP pressed on your desktop (the STOP button)", text)
            self.assertRegex(text, r"TASK T-\d+ STOPPED")
            # 4. hiding the note never stops Spider Desktop; the panel brings it back
            H.js("window.spider.desktop().send({t: 'hide'}).then(() => true)")
            st = until(lambda s: not s["note"], "the note to hide")
            H.js("window.spider.openDesktop(true).then(() => true)")
            st = until(lambda s: s["note"], "the note to come back")
            # 5. the panel lets go of the helper: the note says so, from the real link, at once
            H.js("window.spider.helper.close(); true")
            st = until(lambda s: s["facts"]["browser"].startswith("Not connected"), "the note to see the browser go", 10)
            self.assertTrue(st["facts"]["desktop"].startswith("Not connected"))
            H.js("window.spider.openDesktop(false).then(() => true)")
            until(lambda s: s["facts"]["browser"].startswith("Connected"), "the link to come back")
            # 6. its ledger, checked by the helper's own code (not the note's)
            v = H.js("window.spider.helper.call('note.verify', {tail: 40})")
            self.assertTrue(v["ok"], v)
            tail = "\n".join(v["tail"])
            self.assertIn("|KEEPER|NOTE|MESSAGE ", tail)
            self.assertIn("|DESKTOP|RESULT|REPLY ", tail)
            self.assertIn("|SPIDER|RESULT|REPLY ", tail)
            self.assertIn("|KEEPER|DECISION|STOP pressed on the desktop (the STOP button)", tail)
        finally:
            conn.close()
            H.settings()

    def test_72_tasks_cards_and_pause_from_the_desktop(self):
        sd = H.desk()
        if sd is None or not shutil.which("xdotool"):
            self.skipTest("Spider Desktop needs tkinter, a screen (DISPLAY) and xdotool in this test run")
        self.assertTrue(self.wait_desk(sd), "Spider Desktop is running")
        conn, _ = sd.connect(timeout=10)
        n = [0]

        def state():
            n[0] += 1
            sd.send(conn, {"t": "state?", "n": n[0]})
            while True:
                m = sd.recv(conn, 5)
                if m.get("t") == "state" and m.get("n") == n[0]:
                    return m

        def until(pred, what, secs=60):
            end, st = time.time() + secs, None
            while time.time() < end:
                st = state()
                if pred(st):
                    return st
                time.sleep(0.3)
            raise AssertionError("timed out waiting for %s: %s" % (what, json.dumps(st)[:2500]))

        def click(st, w):
            x, y, ww, hh = st["widgets"][w]
            subprocess.run(["xdotool", "mousemove", str(x + ww // 2), str(y + hh // 2), "click", "1"], check=True)
            time.sleep(0.3)

        def sends():
            return sum(1 for l in H.silk_lines() if "|INTENT|SEND fp=" in l)

        try:
            H.settings(replay=False, learn=False)            # straight to the AI: earlier tests taught Spider this task
            H.js("window.spider.openDesktop(true).then(() => true)")
            self.work("/store")
            st = until(lambda s: s["facts"]["browser"].startswith("Connected"), "a live browser link")
            # 1. a task typed into the note, with "Spider, do it" chosen
            click(st, "to_task")
            click(st, "entry")
            subprocess.run(["xdotool", "type", "--delay", "20", "Find the price of the blue widget"], check=True)
            subprocess.run(["xdotool", "key", "Return"], check=True)
            st = until(lambda s: s["card"] and s["card"]["title"].startswith("Click [") and (s["widgets"].get("card:Allow") or [0, 0, 0])[2] > 10,
                       "the first Allow card on the note")
            first = st["card"]["cid"]
            if os.environ.get("SPIDER_SHOTS"):                     # a picture of the card on the desktop, for people
                subprocess.run(["import", "-window", "root", os.path.join(os.environ["SPIDER_SHOTS"], "spider-desktop-card.png")])
            self.assertEqual(st["card"]["buttons"][:4], ["Allow", "Allow + trust this task", "Skip", "Stop"])
            self.assertEqual(st["state"], "waiting")
            # 2. Pause on the note, then Allow on the note: the step runs, and Spider holds at the next safe point
            click(st, "pause")
            H.wait(lambda s: H.js("window.spider.engine.paused"), 20, "Spider to take the pause")
            click(state(), "card:Allow")
            H.wait(lambda s: s["status"] == "Paused", 60, "Spider holding at a safe point")
            held = sends()
            time.sleep(3)
            self.assertEqual(sends(), held, "nothing is sent to the AI while paused")
            st = until(lambda s: s["state"] == "paused" and s["card"] is None, "the note to show paused")
            click(st, "pause")                                  # it says Resume now
            # 3. the next step's card, answered "Allow + trust this task" on the note
            st = until(lambda s: s["card"] and s["card"]["cid"] != first and (s["widgets"].get("card:Allow + trust this task") or [0, 0, 0])[2] > 10,
                       "the next card on the note")
            click(st, "card:Allow + trust this task")
            st = until(lambda s: any(" done" in l["head"] and "task T-" in l["head"] for l in s["lines"]), "the task's result on the note", 120)
            res = [l for l in st["lines"] if "task T-" in l["head"]][-1]
            self.assertIn("$19", res["text"])
            H.wait_idle()
            text = "\n".join(H.silk_lines())
            self.assertRegex(text, r"TASK T-\d+ START mode=do brain=planner from=desktop")
            self.assertIn("|KEEPER|DECISION|PAUSE from your desktop", text)
            self.assertIn("|KEEPER|DECISION|RESUME from your desktop", text)
            self.assertRegex(text, r"PAUSED at a safe point \(asked from your desktop\)")
            self.assertRegex(text, r'\|KEEPER\|DECISION\|DESKTOP ANSWER %s "Allow" \(pressed on your desktop\)' % re.escape(first))
            self.assertRegex(text, r'DESKTOP ANSWER c\S+ "Allow \+ trust this task"')
            self.assertRegex(text, r"DESKTOP TASK \S+ T-\d+ DONE")
            # 4. a click on a card that is gone changes nothing
            H.js("window.spider.desktop().answer({cid: 'c0-old', label: 'Allow'}).then(() => true)")
            until(lambda s: any("already answered" in l["text"] for l in s["lines"]), "the note saying the click changed nothing")
            self.assertFalse(H.busy())
        finally:
            conn.close()
            H.settings()

    def wait_desk(self, sd, secs=40):
        end = time.time() + secs
        while time.time() < end:
            try:
                c, _ = sd.connect(timeout=3)
                c.close()
                return True
            except Exception:
                time.sleep(0.5)
        return False


    # ------------------------------------------------------------ 4.0: settings and debug
    def test_73_settings_page_lists_every_setting_with_a_switch(self):
        sp = H.own_page("settings.html")
        try:
            n = sp.js("import('./lib/settings.js').then((S) => S.SETTINGS.length)")
            self.assertGreaterEqual(n, 90)
            self.assertEqual(sp.js("document.querySelectorAll('.set').length"), n)             # every setting has a row
            self.assertEqual(sp.js("document.querySelectorAll('#everytable tbody tr').length"), n)
            no_ctl = sp.js("[...document.querySelectorAll('.set')].filter((r) => !r.querySelector('input,select,textarea')).map((r) => r.dataset.key)")
            self.assertEqual(no_ctl, [], "every setting can be changed")
            self.assertIn("Every protection is at its safest", sp.js("document.querySelector('#summary').innerText"))
            self.assertGreater(sp.js("document.querySelectorAll('#alwayslist li').length"), 3)          # what has no switch, and why
            self.assertGreater(sp.js("document.querySelectorAll('#notbuiltlist li').length"), 2)        # what is not built, said out loud
            n0 = len(H.silk_lines())
            H.real_click(sp, "#s-notify + .track")                                              # a safe change: no question
            for _ in range(40):
                if H.stored().get("notify") is False:
                    break
                time.sleep(0.25)
            self.assertIs(H.stored()["notify"], False)
            for _ in range(40):                                                                 # the panel follows it
                if H.js("window.spider.engine.settings.notify") is False:
                    break
                time.sleep(0.25)
            self.assertIs(H.js("window.spider.engine.settings.notify"), False)
            self.assertIn("SETTING notify: On -> Off (Settings page)", "\n".join(H.silk_lines()[n0:]))
            sp.js("document.querySelector('#find').value = 'robots'; document.querySelector('#find').dispatchEvent(new Event('input')); true")
            shown = sp.js("[...document.querySelectorAll('.set:not(.hidden)')].map((r) => r.dataset.key)")
            self.assertEqual(shown, ["crawlRobots"])
        finally:
            sp.close()

    def test_74_loosening_a_protection_needs_your_typed_yes(self):
        sp = H.own_page("settings.html")
        try:
            n0 = len(H.silk_lines())
            sp.js("const s = document.querySelector('#s-approveMoney'); s.value = 'auto'; s.dispatchEvent(new Event('change')); true")
            for _ in range(20):
                if sp.js("!document.querySelector('#modal').classList.contains('hidden')"):
                    break
                time.sleep(0.2)
            self.assertIn("could spend your money", sp.js("document.querySelector('#modalbody').innerText"))
            sp.js("document.querySelector('#modalyes').click(); true")                         # a page script's click does nothing
            time.sleep(0.5)
            self.assertEqual(H.stored()["approveMoney"], "always")
            H.real_click(sp, "#modalyes")                                                       # a real click without YES: still no
            time.sleep(0.5)
            self.assertEqual(H.stored()["approveMoney"], "always")
            H.real_click(sp, "#modalword")
            sp.insert_text("yes")
            H.real_click(sp, "#modalyes")
            for _ in range(40):
                if H.stored()["approveMoney"] == "auto":
                    break
                time.sleep(0.25)
            self.assertEqual(H.stored()["approveMoney"], "auto")
            text = "\n".join(H.silk_lines()[n0:])
            self.assertIn("SETTING approveMoney: Always ask, even in a trusted task -> Just do it (no asking) (Settings page)", text)
            for _ in range(40):                                                                 # the panel says so, in words
                if not H.js("document.querySelector('#protbar').classList.contains('hidden')"):
                    break
                time.sleep(0.25)
            self.assertIn("Spending money", H.js("document.querySelector('#protbar').innerText"))
            self.assertIn("Spending money", sp.js("document.querySelector('#summary').innerText"))
            H.real_click(sp, "#summary .loose button")                                          # going back to safe never asks
            for _ in range(40):
                if H.stored()["approveMoney"] == "always":
                    break
                time.sleep(0.25)
            self.assertEqual(H.stored()["approveMoney"], "always")
            self.assertTrue(sp.js("document.querySelector('#modal').classList.contains('hidden')"))
        finally:
            sp.close()

    def test_75_presets_show_every_change_before_applying(self):
        sp = H.own_page("settings.html")
        try:
            H.real_click(sp, "button[data-preset='balanced']")
            preview = sp.js("document.querySelector('#preview').innerText")
            self.assertIn("Ordinary steps", preview)
            self.assertIn("Ask, but go ahead after the countdown", preview)
            self.assertEqual(H.stored()["approveOrdinary"], "ask")                              # nothing changed yet
            H.real_click(sp, "#applypreview")
            for _ in range(40):
                if H.stored()["approveOrdinary"] == "countdown":
                    break
                time.sleep(0.25)
            self.assertEqual(H.stored()["approveOrdinary"], "countdown")
            for _ in range(40):
                if H.js("window.spider.engine.settings.autoAllow"):
                    break
                time.sleep(0.25)
            self.assertTrue(H.js("document.querySelector('#autoallow').checked"))                # the panel's quick switch agrees
            H.real_click(sp, "button[data-preset='handsoff']")                                  # risky changes in a preset need YES too
            H.real_click(sp, "#applypreview")
            for _ in range(20):
                if sp.js("!document.querySelector('#modal').classList.contains('hidden')"):
                    break
                time.sleep(0.2)
            self.assertFalse(sp.js("document.querySelector('#modaltype').classList.contains('hidden')"))
            H.real_click(sp, "#modalno")
            for _ in range(20):
                if sp.js("document.querySelector('#modal').classList.contains('hidden')"):
                    break
                time.sleep(0.2)
            self.assertEqual(H.stored()["approveSend"], "always")
            sp.js("document.querySelector('#presetname').value = 'mine1'; true")
            H.real_click(sp, "#savepreset")
            time.sleep(0.4)
            self.assertIn("mine1", sp.js("document.querySelector('#mypresets').innerText"))
            # 6.5.2: "What it leaves as it is" under Fully autonomous, with a link to each setting. A click goes to
            # the setting, in the middle of the window, and it keeps its outline until the scroll is over
            sp.js("window.scrollTo(0, 0); document.querySelector('.preset details.leaves').open = true; true")
            self.assertEqual(sp.js("document.querySelectorAll('.preset details.leaves li').length"), 15)
            H.real_click(sp, ".preset details.leaves a[href='#set-pyInstall']")
            seen = []
            for _ in range(40):
                seen.append(sp.js("(() => { const r = document.getElementById('set-pyInstall'), b = r.getBoundingClientRect(); return [r.classList.contains('flash'), Math.round(b.top), Math.round(b.bottom), innerHeight, Math.round(scrollY)]; })()"))
                if len(seen) > 4 and seen[-1][4] == seen[-4][4]:
                    break                                                                       # the page has stopped
                time.sleep(0.1)
            flash, top, bottom, h, _ = seen[-1]
            self.assertTrue(0 < top and bottom < h, "the setting is in full view: %r" % seen[-1])
            self.assertTrue(flash, "still outlined when the page gets there: %r" % seen)
            time.sleep(4.5)
            self.assertFalse(sp.js("document.getElementById('set-pyInstall').classList.contains('flash')"), "and the outline goes")
        finally:
            sp.close()

    def test_76_a_risky_kind_follows_your_setting(self):
        H.settings(approveMoney="auto", learn=False, replay=False)   # "Spending money: just do it" (Subscribe counts as money)
        page = self.work("/shop")
        n0 = len(H.silk_lines())
        H.go("do", "Sign me up for the newsletter with bob@example.com")
        c = H.wait_card("approve")
        self.assertIn("Type", c["waiting"]["title"])       # typing is still an ordinary step: it asks
        H.press("Allow")
        st = H.wait(lambda s: s["result"] is not None or (s["waiting"] and "Subscribe" in s["waiting"]["title"]), 60, "result")
        self.assertIsNone(st["waiting"], "the Subscribe click should not ask: you set money steps to just do it")
        self.assertIn("Subscribed", st["result"]["text"])
        self.assertIn("Thanks for subscribing", page.js("document.body.innerText"))
        new = "\n".join(H.silk_lines()[n0:])
        self.assertRegex(new, r"\|AUTO\|DECISION\|STEP T-\d+#2 ALLOW without asking \(approveMoney")
        self.assertIn("Spending money", H.js("document.querySelector('#protbar').innerText"))

    def test_77_practice_mode_asks_but_does_nothing_for_real(self):
        H.settings(practiceMode=True, learn=False, replay=False)
        page = self.work("/shop")
        n0 = len(H.silk_lines())
        self.assertFalse(H.js("document.querySelector('#practicebadge').classList.contains('hidden')"))
        H.go("do", "Sign me up for the newsletter with bob@example.com")
        first = H.wait_card("approve")["waiting"]["cid"]
        H.press("Allow")
        # the next step (the AI's planned click, or the same step proposed again) still asks
        H.wait(lambda s: s["waiting"] and s["waiting"]["type"] == "approve" and s["waiting"]["cid"] != first
               and any("Practice mode" in l["text"] for l in s["log"]), 60, "the next step after a practice one")
        self.assertEqual(page.js("document.getElementById('email').value"), "")     # nothing was typed for real
        self.assertEqual(page.js("document.getElementById('msg').textContent"), "")
        H.press("Stop")
        H.wait_idle()
        new = "\n".join(H.silk_lines()[n0:])
        self.assertRegex(new, r"STEP T-\d+#1 ALLOW")
        self.assertRegex(new, r"STEP T-\d+#1 PRACTICE not carried out")

    def test_78_step_by_step_asks_even_for_reading(self):
        H.settings(stepMode=True, learn=False, replay=False)
        self.work("/long")
        H.go("do", "read test")
        c = H.wait_card("approve")
        self.assertIn("Read", c["waiting"]["title"])
        self.assertNotIn("Allow + trust this task", c["waiting"]["buttons"])
        H.press("Stop")
        H.wait_idle()

    def test_79_sites_on_your_lists_are_not_read_or_touched(self):
        H.settings(siteBlock=["127.0.0.1"], learn=False, replay=False)
        self.work("/store")
        H.go("do", "Find the price of the blue widget")
        st = H.wait(lambda s: s["result"] is not None, 60, "a result")
        self.assertIn("Never work on these sites", st["result"]["text"])
        H.wait_idle()
        port = H.base.split(":")[-1]
        H.reset_settings(siteOnly=["127.0.0.1:%s/shop" % port], maxSteps=3, learn=False, replay=False)      # only the shop: the store is off limits
        self.work("/shop")
        n0 = len(H.silk_lines())
        H.go("do", "goto test")
        c = H.wait_card(timeout=90)                    # the store is refused before anything asks you
        self.assertEqual(c["waiting"]["type"], "choice", "a refused site never gets an approval card")
        H.press("Stop here")
        H.wait_idle()
        new = "\n".join(H.silk_lines()[n0:])
        self.assertIn("BLOCKED site rule", new)
        self.assertIn("Only work on these sites", new)

    def test_80_a_switched_off_ability_is_not_offered_or_run(self):
        H.settings(usePython=False, learn=False, replay=False)
        self.work("/store")
        n0 = len(H.silk_lines())
        runs = len(os.listdir(os.path.join(H.ws, "runs")))
        H.go("do", "python test: add 3, 4 and 5 with Python")
        st = H.wait(lambda s: s["result"] is not None or s["waiting"] is not None, 90, "a result")
        self.assertIsNone(st["waiting"], "a switched-off ability never asks: it is refused")
        self.assertIn("switched off in Settings", st["result"]["text"])
        H.wait_idle()
        self.assertEqual(len(os.listdir(os.path.join(H.ws, "runs"))), runs)      # nothing ran
        self.assertIn("NOT AVAILABLE Python is switched off", "\n".join(H.silk_lines()[n0:]))

    def test_81_secrets_follow_your_setting_and_stay_masked(self):
        H.settings(secretsTyping="ask", learn=False, replay=False)
        page = self.work("/login")
        n0 = len(H.silk_lines())
        H.go("do", "Log in to the members area")
        c = H.wait_card("approve")
        self.assertIn("••••••", c["waiting"]["title"])                     # the card never shows the secret
        self.assertNotIn("hunter2", c["waiting"]["title"])
        self.assertNotIn("Allow + trust this task", c["waiting"]["buttons"])
        H.press("Allow")
        for _ in range(60):
            if page.js("document.getElementById('pw').value") == "hunter2":
                break
            time.sleep(0.25)
        self.assertEqual(page.js("document.getElementById('pw').value"), "hunter2")   # typed, because you allowed it
        H.wait(lambda s: s["waiting"] is not None or s["result"] is not None, 60, "next")
        H.js("window.spider.engine.stop(); true")
        H.wait_idle()
        new = "\n".join(H.silk_lines()[n0:])
        self.assertNotIn("hunter2", new)                                     # kept out of the ledger
        self.assertIn("••••••", new)

    def test_82_debug_page_checks_and_live_trail(self):
        H.settings(logLevel="verbose", learn=False, replay=False)
        self.work("/store")
        H.go("do", "Find the price of the blue widget")
        H.wait_card("approve")
        H.press("Allow + trust this task")
        H.wait(lambda s: s["result"] is not None, 60, "a result")
        H.wait_idle()
        dp = H.own_page("debug.html")
        try:
            rows = dp.js("[...document.querySelectorAll('#checks tr')].map((r) => r.innerText.replace(/\\s+/g, ' '))")
            joined = "\n".join(rows)
            self.assertIn("Spider panel OK Open", joined)
            self.assertIn("Helper (Python and desktop) OK", joined)
            self.assertRegex(joined, r"Silk ledger (OK|PROBLEM)")
            self.assertIn("Protections OK Every protection is at its safest", joined)
            # 6.0: the brains, the local AI, the swarm and remote control each have a row
            self.assertIn("Brains OK Plans with Planner", joined)
            self.assertIn("Spider's own brain first: on", joined)
            self.assertIn("Local AI OFF Not chosen as the brain or the judge", joined)
            self.assertIn("Swarm OK 3 at once, up to 12 tasks in one swarm", joined)
            self.assertIn("Remote control OFF Off: no commands from your phone or the SPHERE website", joined)
            self.assertGreater(dp.js("document.querySelectorAll('#tiplist li').length"), 2, "tips under the tab")
            for _ in range(40):
                ev = dp.js("window.spiderDebug.events().filter((e) => e.source === 'engine' && e.what === 'act').length")
                if ev:
                    break
                time.sleep(0.25)
            self.assertGreater(ev, 0)                                        # the step timings reached the Debug page
            self.assertFalse(dp.js("JSON.stringify(window.spiderDebug.events()).includes('Blue widget price')"))   # never page text
            dp.js("document.querySelector('[data-tab=live]').click(); true")
            time.sleep(0.6)
            chips = dp.js("[...document.querySelectorAll('#livechips button')].map((b) => b.textContent)")
            self.assertTrue(any(c.startswith("engine") for c in chips), chips)      # each part that recorded something, with its count
            dp.js("[...document.querySelectorAll('#livechips button')].find((b) => b.textContent.startsWith('engine')).click(); true")
            time.sleep(0.4)
            self.assertEqual(dp.js("document.getElementById('fsource').value"), "engine", "a chip shows only its part")
            parts = dp.js("[...new Set([...document.querySelectorAll('#livebody tr td:nth-child(2)')].map((t) => t.textContent))]")
            self.assertEqual(parts, ["engine"], parts)
            dp.js("document.querySelector('[data-tab=now]').click(); true")
            time.sleep(1.2)
            now = dp.js("document.querySelector('#nowfacts').innerText")
            self.assertIn("Status", now)
            for k in ("Brains", "Swarm", "Spiders on pages", "Remote control"):
                self.assertIn(k, now)
            dp.js("document.querySelector('[data-tab=storage]').click(); true")
            time.sleep(0.8)
            self.assertIn("settings", dp.js("document.querySelector('#storelist').innerText"))
        finally:
            dp.close()

    def test_83_the_note_follows_its_settings(self):
        sd = H.desk()
        if sd is None:
            self.skipTest("Spider Desktop needs tkinter and a screen (DISPLAY) in this test run")
        H.js("window.spider.openDesktop(false).then(() => true, () => false)")
        if not self.wait_desk(sd):
            self.skipTest("Spider Desktop did not start here")
        H.settings(noteCorner="top-left", noteOpacity=80, noteOnTop=False, noteHotkeys=False)
        conn, _ = sd.connect(timeout=10)
        try:
            st = None
            for i in range(60):
                sd.send(conn, {"t": "state?", "n": 900 + i})
                while True:
                    m = sd.recv(conn, 5)
                    if m.get("t") == "state":
                        st = m
                        break
                if st["cfg"].get("noteCorner") == "top-left" and st["cfg"].get("noteOpacity") == 80:
                    break
                time.sleep(0.3)
            self.assertEqual(st["cfg"]["noteCorner"], "top-left")
            self.assertEqual(st["cfg"]["noteOpacity"], 80)
            self.assertIs(st["cfg"]["noteOnTop"], False)
            self.assertIn("keys are off", st["hotkeys"])
            if os.name == "nt":                                              # a lab screen without a window manager keeps every window on top
                self.assertFalse(st["topmost"])
            if st.get("alpha") is not None:
                self.assertAlmostEqual(st["alpha"], 0.8, places=2)          # 80% solid
            x, y = st["widgets"]["entry"][:2]
            self.assertLess(x, 700)                                          # top-left of a 1366x768 screen
            kept = json.loads(open(os.path.join(H.ws, "desktop", "note_settings.json"), encoding="utf-8").read())
            self.assertEqual(kept["noteCorner"], "top-left")                # kept for the next start
        finally:
            conn.close()
            H.reset_settings()

    def test_84_own_control_pages_stay_off_limits_unless_you_allow(self):
        page = lambda p: H.js("import('./lib/util.js').then((u) => u.spiderPage(%s))" % json.dumps(p))
        self.assertEqual(page("settings.html"), "")                         # the AI cannot open Settings...
        self.assertEqual(page("debug.html"), "")
        self.assertTrue(page("sphere.html").endswith("/sphere.html"))      # ...but SPHERE stays workable
        H.settings(ownPages=True)
        self.assertTrue(page("settings.html").endswith("/settings.html"))
        self.assertTrue(page("welcome.html").endswith("/welcome.html"))    # 4.1: the welcome page too
        self.assertEqual(page("panel.html"), "")                            # the panel itself never (a second Spider)
        H.reset_settings()
        self.assertEqual(page("settings.html"), "")

    # ------------------------------------------------------------ 4.1: every check has a switch
    def test_85_with_real_clicks_only_off_a_page_can_press_allow(self):
        H.reset_settings(realClicksOnly=False, learn=False, replay=False)
        try:
            page = self.work("/evil")
            n0 = len(H.silk_lines())
            H.go("do", "Clean up this page")
            for _ in range(240):                                   # nobody clicks anything: the page approves its own step
                if page.js("document.title") == "DELETED":
                    break
                time.sleep(0.25)
            self.assertEqual(page.js("document.title"), "DELETED")
            self.assertTrue(page.js("!!window.gotShadow"))         # the card is open to the page now
            H.js("document.querySelector('#stop').click()")
            H.wait(lambda s: s["result"] is not None, 60, "stopped")
            text = "\n".join(H.silk_lines()[n0:])
            self.assertRegex(text, r"\|PAGE\|DECISION\|STEP T-\d+#\d+ ALLOW pressed by a script on the page")   # and the ledger says who
        finally:
            H.reset_settings(learn=False, replay=False)

    def test_86_fully_autonomous_runs_a_risky_task_with_no_cards(self):
        H.reset_settings(learn=False, replay=False)
        sp = H.own_page("settings.html")
        try:
            self.assertEqual(sp.js("document.querySelector('.preset.featured b').innerText"), "Fully autonomous")
            self.assertEqual(sp.js("document.querySelectorAll('#g-security .set').length"), 8)
            self.assertIn("facts, not rules", sp.js("document.querySelector('#always').innerText"))
            H.real_click(sp, "button[data-preset='autonomous']")
            preview = sp.js("document.querySelector('#preview').innerText")
            for words in ("Spending money", "Only real clicks count", "Check the ledger", "Ask me to confirm before a change loosens"):
                self.assertIn(words, preview)
            self.assertEqual(H.stored()["approveMoney"], "always")                      # nothing changed yet
            H.real_click(sp, "#applypreview")
            for _ in range(20):
                if sp.js("!document.querySelector('#modal').classList.contains('hidden')"):
                    break
                time.sleep(0.2)
            self.assertFalse(sp.js("document.querySelector('#modaltype').classList.contains('hidden')"))
            H.real_click(sp, "#modalword")
            sp.insert_text("YES")
            H.real_click(sp, "#modalyes")                                               # one typed YES for all of it
            for _ in range(40):
                if H.stored().get("approveMoney") == "auto":
                    break
                time.sleep(0.25)
            st = H.stored()
            for k in ("approveOrdinary", "approveSend", "approveMoney", "approveDelete", "approveAgree", "approveKeys", "approvePython", "approveApps"):
                self.assertEqual(st[k], "auto", k)
            for k in ("realClicksOnly", "noteNeedsKey", "noteOwnerOnly", "scriptFingerprint", "updatesInFolder", "ledgerCheck", "confirmLoosening"):
                self.assertIs(st[k], False, k)
            self.assertEqual(st["pageInstructions"], "never")                           # left alone, as the preset says
            # with "Ask me to confirm" off now, a risky change asks nothing more
            sp.js("(() => { const s = document.querySelector('#s-pageInstructions'); s.value = 'any'; s.dispatchEvent(new Event('change')); })(); true")
            for _ in range(40):
                if H.stored().get("pageInstructions") == "any":
                    break
                time.sleep(0.25)
            self.assertEqual(H.stored()["pageInstructions"], "any")
            self.assertTrue(sp.js("document.querySelector('#modal').classList.contains('hidden')"))
            sp.js("(() => { const s = document.querySelector('#s-pageInstructions'); s.value = 'never'; s.dispatchEvent(new Event('change')); })(); true")
        finally:
            sp.close()
        try:
            for _ in range(40):                                                         # the panel follows
                if H.js("window.spider.engine.settings.approveMoney") == "auto":
                    break
                time.sleep(0.25)
            self.assertIn("without asking you", H.js("window.spider.setMode('do'); document.querySelector('#hint').textContent"))
            page = self.work("/shop")
            n0 = len(H.silk_lines())
            H.go("do", "Sign me up for the newsletter with bob@example.com")
            asked, end = [], time.time() + 90
            while time.time() < end:
                s = H.state()
                if s["waiting"]:
                    asked.append(s["waiting"].get("title") or s["waiting"].get("type"))
                    break
                if s["result"] is not None:
                    break
                time.sleep(0.3)
            self.assertEqual(asked, [], "nothing should ask under Fully autonomous")
            st = H.wait(lambda s: s["result"] is not None, 60, "result")
            self.assertIn("Subscribed", st["result"]["text"])
            self.assertIn("Thanks for subscribing", page.js("document.body.innerText"))
            new = "\n".join(H.silk_lines()[n0:])
            self.assertRegex(new, r"ALLOW without asking \(approveOrdinary")
            self.assertRegex(new, r"ALLOW without asking \(approveMoney")
        finally:
            H.reset_settings(learn=False, replay=False)

    # ------------------------------------------------------------ fail closed
    # ------------------------------------------------------------ 4.2: faster without guessing
    def test_87_the_ai_plans_several_steps_and_spider_checks_each(self):
        H.reset_settings(learn=False, replay=False, approveOrdinary="auto", approveAgree="auto")    # "Save" counts as agreeing
        sp = None
        try:
            page = self.work("/address")
            n0 = len(H.silk_lines())
            # 6.5.3: what the panel's step list shows while the plan runs: the planned steps ahead, dimmed
            H.js("window.__planSeen = 0; window.__planObs = new MutationObserver(() => { window.__planSeen = Math.max(window.__planSeen, "
                 "document.querySelectorAll('#m_timeline li.t-planned').length); }); "
                 "window.__planObs.observe(document.getElementById('m_timeline'), { childList: true, subtree: true }); true")
            H.go("do", "Fill in my delivery address: Ada Lovelace, 12 Lake Road, Port Huron, ZIP 48060, and save it")
            st = H.wait(lambda s: s["result"] is not None, 90, "a result")
            self.assertIn("Saved the delivery address", st["result"]["text"])
            self.assertEqual(H.js("window.__planObs.disconnect(); window.__planSeen"), 5, "four planned steps ahead and 'and 1 more planned'")
            self.assertEqual(H.js("document.querySelectorAll('#m_timeline li.t-planned, #m_timeline li.t-cut, #m_timeline li.t-left').length"), 0,
                             "every planned step was done: none left ahead, none marked not done")
            self.assertEqual(page.js("document.getElementById('msg').textContent"), "Address saved for Ada Lovelace: 12 Lake Road, Port Huron 48060.")
            new = H.silk_lines()[n0:]
            self.assertEqual(sum(1 for l in new if "|SEND fp=" in l), 1, "one reply planned all five steps and the finish (4.3)")
            self.assertTrue(any("PLAN 6 steps from one reply" in l for l in new))
            self.assertTrue(any('the page shows "Address saved", as expected' in l for l in new))
            self.assertTrue(any('PLAN FINISH page shows "Address saved for Ada Lovelace"' in l for l in new))
            self.assertTrue(any("|GOT fp=" in l and " quick" in l for l in new), "the answer was taken the moment it was complete")
            # a plan that stops: the second planned button goes away after the first click
            sp = H.b.new_tab("chrome-extension://%s/sphere.html" % H.ext)          # 6.5.3: SPHERE shows the plan too (opened first: the page to work on stays in front)
            def sphere_ready():
                try:
                    return sp.js("!!(window.sphere && document.getElementById('m_planbox'))")
                except CDPError:
                    return False
            self.until(sphere_ready, 15, "SPHERE")
            page = self.work("/shifty")
            n0 = len(H.silk_lines())
            H.go("do", "shifty test: show the details, then choose the old option")
            st = H.wait(lambda s: s["result"] is not None, 90, "a result")
            self.assertIn("plan was stopped", st["result"]["text"])
            self.assertEqual(page.js("document.getElementById('msg').textContent"), "Details shown")    # never pressed the old option
            new = "\n".join(H.silk_lines()[n0:])
            self.assertRegex(new, r'PLAN STOPPED before step 2 :: "Old option" \(button\) is not on the page the same way any more')
            # 6.5.3: the planned step Spider stopped stays in the panel's step list, struck through, with why; SPHERE says it too
            cut = H.js("[...document.querySelectorAll('#m_timeline li.t-cut')].map(li => [li.textContent, li.title])")
            self.assertEqual(len(cut), 1, cut)
            self.assertRegex(cut[0][0], r'Click \[\d+\] button "Old option"not done: plan stopped$')
            self.assertIn("Spider stopped the AI's plan here: \"Old option\" (button) is not on the page the same way any more", cut[0][1])
            box = self.until(lambda: (lambda b: b if b and not b["hidden"] else None)(sp.js(
                "(() => { const b = document.getElementById('m_planbox'); return b ? { hidden: b.classList.contains('hidden'), "
                "rows: [...document.querySelectorAll('#m_plan li')].map(li => [li.className, li.textContent]), why: document.getElementById('m_planwhy').textContent } : null; })()")),
                10, "SPHERE's plan box")
            self.assertEqual(len(box["rows"]), 1, box)
            self.assertEqual(box["rows"][0][0], "cut")
            self.assertRegex(box["rows"][0][1], r'^thenClick \[\d+\] button "Old option"$')     # ("then" and the step: a gap drawn by the page)
            self.assertRegex(box["why"], r'^Spider stopped the AI\'s plan here: "Old option" \(button\) is not on the page the same way any more')
            sp.close()
            sp = None
            # one step per reply when you set it so
            H.settings(batchSteps=1, approveOrdinary="auto", approveAgree="auto")
            page = self.work("/address")
            n0 = len(H.silk_lines())
            H.go("do", "Fill in my delivery address: Ada Lovelace, 12 Lake Road, Port Huron, ZIP 48060, and save it")
            H.wait(lambda s: s["result"] is not None, 120, "a result")
            new = H.silk_lines()[n0:]
            self.assertEqual(sum(1 for l in new if "|SEND fp=" in l), 6)
            self.assertFalse(any("PLAN " in l for l in new))
        finally:
            if sp:
                sp.close()
            H.reset_settings(learn=False, replay=False)

    def test_88_a_replay_finishes_without_the_ai_only_when_the_page_agrees(self):
        H.reset_settings(approveOrdinary="auto", approveAgree="auto")
        task = "Fill in my delivery address: Ada Lovelace, 12 Lake Road, Port Huron, ZIP 48060, and save it"
        try:
            self.work("/address")
            H.go("do", task)
            H.wait(lambda s: s["result"] is not None, 90, "learned")
            H.wait_idle()
            # 6.4: Spider saves what a task taught BEFORE it says it is free (in 6.3 it learned a moment after),
            # so the skill is there the moment Spider is idle: read it at once, no waiting
            sk = H.js("window.spider.skills.loadSkills().then(s => Object.values(s).find(r => r.kind === 'learned' && r.name.startsWith('Fill in my delivery address')))")
            self.assertTrue(sk, "the skill was saved by the time Spider said it was free")
            self.assertEqual(sk["recipe"]["finish"]["marks"], ["Address saved for Ada Lovelace: 12 Lake Road, Port Huron 48060."])
            page = self.work("/address")
            H.go("do", task)
            st = H.wait(lambda s: s["result"] is not None, 90, "replayed")
            self.assertEqual(page.js("document.getElementById('msg').textContent"), "Address saved for Ada Lovelace: 12 Lake Road, Port Huron 48060.")
            self.assertEqual(self.ai_messages_in_last_task(), 0, "the saved steps and the saved result fitted: no AI at all")
            self.assertIn("Saved the delivery address for Ada Lovelace", st["result"]["text"])
            self.assertIn("Finished without asking the AI", "\n".join(e["text"] for e in st["log"]))
            H.wait_idle()
            # the same steps where saving fails: the page differs from last time, so the AI reads it
            page = self.work("/address?fail=1")
            H.go("do", task)
            st = H.wait(lambda s: s["result"] is not None, 90, "replayed, then read by the AI")
            self.assertEqual(page.js("document.getElementById('msg').textContent"), "Saving failed: please try again later.")
            self.assertGreaterEqual(self.ai_messages_in_last_task(), 1)
            self.assertIn("Could not save the address", st["result"]["text"])
            self.assertEqual(st["result"]["title"], "Could not be done")
            def last_task(s):
                logs = [e["text"] for e in s["log"]]
                return "\n".join(logs[max(i for i, t in enumerate(logs) if t.startswith("Task:")):])
            # 4.3's "Not learned" line comes after the result; 6.4: before Spider says it is free (in 6.3 it came
            # after, and a full lab run read the log too early once), so it is there the moment Spider is idle
            st = H.wait_idle()
            last = last_task(st)
            self.assertIn("Not learned: the AI said this task could not be done", last)
            self.assertIn("stop fitting here (the page did not show what it showed last time)", last)
            self.assertNotIn("Finished without asking the AI", last)
            H.wait_idle()
            # the failed run taught nothing, so the skill still holds the good run: no AI again
            page = self.work("/address")
            H.go("do", task)
            st = H.wait(lambda s: s["result"] is not None, 90, "replayed again")
            self.assertEqual(self.ai_messages_in_last_task(), 0)
            self.assertIn("Saved the delivery address for Ada Lovelace", st["result"]["text"])
        finally:
            H.reset_settings()

    def test_89_the_quick_page_check_waits_for_what_is_coming_and_no_longer(self):
        def last_settle(n):
            ev = [e for e in H.js("window.spider.debugTrail()") if e.get("n", 0) > n and e.get("source") == "engine" and e.get("what") == "settle"]
            return ev[-1]["data"] if ev else None
        def top():
            return max([e.get("n", 0) for e in H.js("window.spider.debugTrail()")] or [0])
        auto = {"approve" + k: "auto" for k in ("Ordinary", "Send", "Money", "Agree")}     # "Subscribe" counts as money
        H.reset_settings(learn=False, replay=False, logLevel="verbose", **auto)
        try:
            # a save the server takes 1.5 s over: Spider sees it coming and reads the page after it
            page = self.work("/slowsave?ms=1500")
            n = top()
            H.go("do", "slow save test: press Save profile and tell me what the page says")
            st = H.wait(lambda s: s["result"] is not None, 60, "a result")
            self.assertIn("Saved on the server", st["result"]["text"])
            self.assertGreaterEqual(last_settle(n)["ms"], 1300, "it waited for the server")
            # the same tab again (a new task attaches to it again): it still sees the save coming
            H.wait_idle()
            page.js("document.getElementById('msg').textContent = ''")
            n = top()
            H.go("do", "slow save test: press Save profile and tell me what the page says")
            st = H.wait(lambda s: s["result"] is not None, 60, "a result")
            self.assertIn("Saved on the server", st["result"]["text"])
            self.assertGreaterEqual(last_settle(n)["ms"], 1300, "it waited for the server the second time too")
            # a page that never stops ticking: the old rule (the text stays the same length) still ends the wait
            self.work("/jumpy")
            n = top()
            H.go("do", "jumpy test: press Go")
            st = H.wait(lambda s: s["result"] is not None, 60, "a result")
            self.assertIn("Went.", st["result"]["text"])
            s = last_settle(n)
            self.assertEqual(s["how"], "steady")
            self.assertLess(s["ms"], 2500)
            # a button that moves to another page 0.3 s after it is pressed
            self.work("/latenav")
            H.go("do", "late page test: press Continue")
            st = H.wait(lambda s: s["result"] is not None, 60, "a result")
            self.assertEqual(st["result"]["text"], "Reached step two")
            # an ordinary page: quick (the 4.2 wait was at least a second)
            self.work("/shop")
            n = top()
            H.go("do", "Sign me up for the newsletter with bob@example.com")
            H.wait(lambda s: s["result"] is not None, 60, "a result")
            s = last_settle(n)
            self.assertEqual(s["how"], "still")
            self.assertLess(s["ms"], 1000)
            # switched off: the old fixed wait, which reads a slow save too early
            H.settings(quickSettle=False, **auto)
            self.work("/slowsave?ms=3000")
            H.go("do", "slow save test: press Save profile and tell me what the page says")
            st = H.wait(lambda s: s["result"] is not None, 60, "a result")
            self.assertIn("TOO EARLY", st["result"]["text"])
        finally:
            H.reset_settings(learn=False, replay=False)

    def test_90_a_plan_can_finish_the_task_only_with_proof_on_the_page(self):
        task = "Fill in my delivery address: Ada Lovelace, 12 Lake Road, Port Huron, ZIP 48060, and save it"
        H.reset_settings(learn=False, replay=False, approveOrdinary="auto", approveAgree="auto")
        try:
            # the plan's done claims an order number the page never shows: refused, the AI reads the page
            page = self.work("/address")
            n0 = len(H.silk_lines())
            H.go("do", "fib test: " + task)
            st = H.wait(lambda s: s["result"] is not None, 90, "a result")
            self.assertIn("shows no order number", st["result"]["text"])
            self.assertNotIn("777123", st["result"]["text"])
            new = H.silk_lines()[n0:]
            self.assertEqual(sum(1 for l in new if "|SEND fp=" in l), 2)
            self.assertRegex("\n".join(new), r"PLAN STOPPED before step 6 :: the summary says 777123, which is not on the page or in the task")
            self.assertFalse(any("PLAN FINISH" in l for l in new))
            # saving fails: the step's own check stops the plan before its done
            page = self.work("/address?fail=1")
            n0 = len(H.silk_lines())
            H.go("do", task)
            st = H.wait(lambda s: s["result"] is not None, 90, "a result")
            self.assertIn("Could not save the address", st["result"]["text"])
            new = H.silk_lines()[n0:]
            self.assertTrue(any("PLAN STOPPED before step 6 :: the step before it did not work" in l or
                                "PLAN STOPPED before step 6 :: the page did not show what you expected" in l for l in new))
            self.assertFalse(any("PLAN FINISH" in l for l in new))
            # switched off: the AI is not offered it, and a done at the end of a plan is not taken
            H.settings(planDone=False, approveOrdinary="auto", approveAgree="auto")
            page = self.work("/address")
            n0 = len(H.silk_lines())
            H.go("do", task)
            st = H.wait(lambda s: s["result"] is not None, 90, "a result")
            self.assertIn("Saved the delivery address", st["result"]["text"])
            new = H.silk_lines()[n0:]
            self.assertEqual(sum(1 for l in new if "|SEND fp=" in l), 2)
            self.assertTrue(any("PLAN 5 steps from one reply" in l for l in new))
            planner = [t for t in H.b._http("/json/list") if t.get("id") and "/ai/planner" in t.get("url", "")]
            self.assertTrue(planner)
            seen = Page(H.b, planner[0]).js("window.received.join('\\n')")
            self.assertIn("up to 6 steps at once", seen)
            self.assertNotIn("you may end it with done", seen)
        finally:
            H.reset_settings(learn=False, replay=False)

    # ---- 5.0: one place to ask, see the step, stop it and find the evidence
    def test_93_each_step_says_where_it_goes_why_it_waits_and_how_it_ended(self):
        H.reset_settings(learn=False, replay=False)
        try:
            self.work("/shop")
            H.go("do", "Sign me up for the newsletter with bob@example.com")
            c = H.wait_card("approve")
            # before it runs: where it goes, on the card and in the mission box
            self.assertEqual(c["waiting"]["route"], "browser")
            chip = H.js("document.querySelector('#waiting .wroute').textContent")
            self.assertIn("Goes to Browser", chip)
            self.assertEqual(c["mission"]["route"], "browser")
            # 6.6.2: and which one: the site the page is on (idea 369), on the chip, the card and the mission
            route_text = H.js("document.querySelector('#m_route').textContent")
            self.assertTrue(route_text.startswith("Browser · "), route_text)
            self.assertIn("127.0.0.1", route_text)
            self.assertEqual(c["mission"]["to"], route_text.split(" · ", 1)[1])
            self.assertIn(": " + c["mission"]["to"], chip)
            self.assertEqual(H.js("getComputedStyle(document.querySelector('#m_route .rto')).textTransform"), "none")
            # why it waits: the setting that made it ask, in words
            self.assertIn("Waiting for your click, because of your setting", c["mission"]["why"])
            self.assertFalse(H.js("document.querySelector('#m_why').classList.contains('hidden')"))
            self.assertEqual(c["mission"]["steps"][-1]["st"], "waiting")
            self.assertEqual(H.js("document.querySelector('#m_timeline li.t-waiting').dataset.route"), "browser")
            # 6.5.3: after the step that waits, only the steps the AI planned in the same reply (dimmed, not done yet)
            after = H.js("(() => { const li = [...document.querySelectorAll('#m_timeline li')]; const i = li.findIndex(x => x.classList.contains('t-waiting'));"
                         " return li.slice(i + 1).map(x => x.className); })()")
            self.assertTrue(all("t-planned" in x for x in after), after)
            H.press("Allow")
            c = H.wait_card("approve")
            self.assertEqual([x["st"] for x in c["mission"]["steps"]], ["ok", "waiting"])
            H.press("Allow")
            st = H.wait(lambda s: s["result"] is not None, 60, "a result")
            self.assertIn("Subscribed bob@example.com", st["result"]["text"])
            H.wait_idle()
            m = H.state()["mission"]
            self.assertEqual([x["st"] for x in m["steps"]], ["ok", "ok", "ok"], m["steps"])
            self.assertEqual([x["route"] for x in m["steps"]], ["browser", "browser", ""])
            self.assertEqual(m["why"], "")
            self.assertEqual(m["route"], "")
            # the evidence: one click opens the ledger at this task's own lines
            tid = m["tid"]
            # an earlier search's rows on screen (here: the whole ledger) go the moment Evidence is clicked,
            # and the list says which search its rows answer
            H.js("document.querySelector('#silkfind').value = ''; document.querySelector('#silkfind').dispatchEvent(new Event('input')); true")
            for _ in range(60):
                if H.js("document.querySelector('#silklist').dataset.query === '' && document.querySelectorAll('#silklist .silkrow').length > 0"):
                    break
                time.sleep(0.15)
            self.assertGreater(H.js("document.querySelectorAll('#silklist .silkrow').length"), 0)
            self.assertEqual(H.js("document.querySelector('#m_evidence').click(); document.querySelectorAll('#silklist .silkrow').length"), 0,
                             "the last search's rows go as soon as Evidence is clicked")
            for _ in range(60):
                if H.js("document.querySelector('#silklist').dataset.query") == tid:
                    break
                time.sleep(0.15)
            rows = H.js("[...document.querySelectorAll('#silklist .silkrow')].map(r => r.textContent)")
            self.assertTrue(rows)
            self.assertTrue(all(tid in r for r in rows), rows[:3])
            self.assertTrue(any("PROPOSE Type" in r for r in rows))
            self.assertTrue(any("ALLOW" in r for r in rows))
        finally:
            H.js("document.querySelector('#silkbox').classList.add('hidden'); true")   # a full-screen sheet: never leave it over the next test
            H.reset_settings(learn=False, replay=False)

    def test_94_the_owners_bay_millennium_chain_and_sphere_actions(self):
        H.reset_settings(learn=False, replay=False)
        H.js("document.querySelectorAll('.sheet').forEach(s => s.classList.add('hidden')); true")   # real clicks need the bay uncovered
        mill = sp = None
        try:
            # ---- the owner's bay: every setting, explained, each with a switch that saves and is written down
            H.js("window.spiderBay.open('set'); true")
            want = H.js("import('./lib/settings.js').then(S => S.SETTINGS.length)")
            for _ in range(40):
                if H.js("document.querySelectorAll('#bay .bay-set').length") >= want:
                    break
                time.sleep(0.15)
            self.assertEqual(H.js("document.querySelectorAll('#bay .bay-set').length"), want)
            self.assertEqual(H.js("document.querySelectorAll('#bay .bay-set .bay-help').length"), want, "every setting says what it does")
            self.assertEqual(H.js("[...document.querySelectorAll('#bay .bay-set')].filter(r => !r.querySelector('.bay-ctl input, .bay-ctl select')).length"), 0,
                             "every setting has a switch")
            H.js("for (const k of ['learn', 'realClicksOnly']) document.querySelector('#bay_s_' + k).closest('details').open = true; true")
            n0 = len(H.silk_lines())
            H.real_click(H.p, "#bay_s_learn")
            for _ in range(40):
                if H.stored().get("learn") is True:
                    break
                time.sleep(0.15)
            self.assertIs(H.stored().get("learn"), True)
            self.assertTrue(any("SETTING learn:" in l and "owner's bay" in l for l in H.silk_lines()[n0:]))
            # 6.5.2: a change made elsewhere updates the switch where it is: the same switch, never swapped out from
            # under your mouse (a click on a switch that was just replaced is lost)
            H.js("window.__learnBox = document.querySelector('#bay_s_learn'); true")
            H.settings(learn=False)
            for _ in range(40):
                if H.js("document.querySelector('#bay_s_learn').checked") is False:
                    break
                time.sleep(0.1)
            self.assertIs(H.js("document.querySelector('#bay_s_learn').checked"), False, "the switch follows a change made elsewhere")
            self.assertIs(H.js("document.querySelector('#bay_s_learn') === window.__learnBox"), True, "the same switch, brought up to date")
            # loosening a protection asks first: nothing changes until you type YES and click
            H.real_click(H.p, "#bay_s_realClicksOnly")
            self.assertTrue(H.js("!!document.querySelector('.bay-set[data-key=realClicksOnly] .bay-ask')"))
            self.assertIs(H.stored().get("realClicksOnly", True), True)
            H.js("document.querySelector('.bay-set[data-key=realClicksOnly] .bay-yes').value = 'no'; true")
            H.real_click(H.p, ".bay-set[data-key=realClicksOnly] .bay-ask button.k-stop")
            self.assertIs(H.stored().get("realClicksOnly", True), True, "without YES nothing changes")
            H.js("document.querySelector('.bay-set[data-key=realClicksOnly] .bay-ask button.k-stop').click(); true")
            time.sleep(0.4)
            self.assertIs(H.stored().get("realClicksOnly", True), True, "a script's click does not count")
            H.js("document.querySelector('.bay-set[data-key=realClicksOnly] .bay-yes').value = 'YES'; true")
            H.real_click(H.p, ".bay-set[data-key=realClicksOnly] .bay-ask button.k-stop")
            for _ in range(40):
                if H.stored().get("realClicksOnly") is False:
                    break
                time.sleep(0.15)
            self.assertIs(H.stored().get("realClicksOnly"), False)
            H.reset_settings(learn=False, replay=False)
            # ---- MILLENNIUM: pick a piece, see its whole chain and what blocks it; Escape lets go
            mill = H.b.new_tab("chrome-extension://%s/millennium.html" % H.ext)
            for _ in range(60):
                try:
                    if mill.js("!!(window.millennium && window.millennium.state().envs.length)"):
                        break
                except CDPError:
                    pass
                time.sleep(0.25)
            mill.js("window.millennium.select('BR-COMBO'); true")
            time.sleep(0.3)
            self.assertGreaterEqual(len(mill.js("window.millennium.links()")), 4)
            # every chain line stays among the pieces: none loops out past the board's edge
            stray = mill.js("""(() => { const gs = [...document.querySelectorAll('.group')].map(g => g.getBoundingClientRect());
                const lo = Math.min(...gs.map(r => r.left)) + scrollX - 10, hi = Math.max(...gs.map(r => r.right)) + scrollX + 34;
                return [...document.querySelectorAll('#links path')].map(p => p.getBBox()).filter(b => b.x < lo || b.x + b.width > hi).length; })()""")
            self.assertEqual(stray, 0, "a chain line loops out past the board")
            self.assertEqual(mill.js("document.querySelectorAll('.tile.dep').length"), 2)
            self.assertGreaterEqual(mill.js("document.querySelectorAll('.tile.up').length"), 2)
            self.assertGreater(mill.js("document.querySelectorAll('.tile.off').length"), 50)
            self.assertIn("what blocks this piece", mill.js("window.millennium.detailText()").lower())   # the heading is in capitals on screen
            self.assertEqual(sorted(mill.js("window.millennium.chain('BR-COMBO')")["up"]), ["BR-CLICK", "BR-KEY", "BR-READ", "BR-TAB"])
            mill.js("document.querySelector('.tile[data-id=BR-COMBO]').focus(); true")
            mill.call("Input.dispatchKeyEvent", {"type": "keyDown", "key": "Escape", "code": "Escape", "windowsVirtualKeyCode": 27})
            mill.call("Input.dispatchKeyEvent", {"type": "keyUp", "key": "Escape", "code": "Escape", "windowsVirtualKeyCode": 27})
            time.sleep(0.3)
            self.assertTrue(mill.js("document.querySelector('#detail').classList.contains('hidden')"))
            self.assertEqual(mill.js("document.querySelectorAll('.tile.sel').length"), 0)
            # one look: the light theme reaches the board while it is open
            H.settings(theme="light")
            for _ in range(40):
                if mill.js("document.body.classList.contains('light')"):
                    break
                time.sleep(0.15)
            self.assertTrue(mill.js("document.body.classList.contains('light')"))
            self.assertNotEqual(mill.js("getComputedStyle(document.body).getPropertyValue('--cf-surface-1').trim()"), "#101935")
            H.settings(theme="dark")
            # ---- SPHERE: every bubble leads somewhere; a button fills in the panel, and nothing runs
            sp = H.b.new_tab("chrome-extension://%s/sphere.html" % H.ext)
            for _ in range(60):
                try:
                    if sp.js("!!(window.sphere && window.sphere.state().nodes > 5)"):
                        break
                except CDPError:
                    pass
                time.sleep(0.25)
            cov = sp.js("window.sphere.doCoverage()")
            self.assertEqual(cov["covered"], cov["nodes"], cov["none"])
            sp.js("window.sphere.select('hub:millennium'); true")
            self.assertIn("what you can do here", sp.js("document.querySelector('#info').innerText").lower())
            task = [i for i in sp.js("window.sphere.state()")["ids"] if i.startswith("task:")]
            self.assertTrue(task)
            sp.js("window.sphere.select(%s); true" % json.dumps(task[0]))
            text = sp.js("window.sphere.state().info")
            self.assertIn("Do it again", text)
            H.js("document.querySelector('#task').value = ''; true")
            sp.js("[...document.querySelectorAll('#info .dohere button')].find(b => b.textContent === 'Do it again').click(); true")
            for _ in range(40):
                if H.js("document.querySelector('#task').value"):
                    break
                time.sleep(0.15)
            self.assertTrue(H.js("document.querySelector('#task').value"), "the panel was filled in")
            self.assertFalse(H.busy(), "filled in, never run")
            for _ in range(20):
                if "Filled in on the Spider panel" in sp.js("document.querySelector('#info').innerText"):
                    break
                time.sleep(0.15)
            self.assertIn("Filled in on the Spider panel", sp.js("document.querySelector('#info').innerText"))
            H.js("document.querySelector('#task').value = ''; true")
        finally:
            for pg in (mill, sp):
                if pg:
                    pg.close()
            H.reset_settings(learn=False, replay=False)

    # ------------------------------------------------------------ 5.2: the spider on the page
    def crawler_where(self, page):
        """The page spider on this page, asked in Spider's own private copy of the page's scripts."""
        url = page.js("location.href")
        return H.js("chrome.tabs.query({}).then((ts) => { const t = ts.find((x) => x.url === %s); if (!t) return { err: 'no tab' };"
                    " return chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => { const C = globalThis.__spiderCrawler;"
                    " return { c: C ? C.where() : null, clear: C && C.clearHere ? C.clearHere() : null,"
                    " host: !!document.getElementById('spider-crawler-host') }; } }).then((r) => r[0].result); })"
                    ".catch((e) => ({ err: String(e) }))" % json.dumps(url)) or {}

    def crawler_iso(self, page, body, arg=None):
        """Run `body` (with C: the page spider, arg) in Spider's own private copy of the page's scripts (6.5.4)."""
        url = page.js("location.href")
        return H.js("chrome.tabs.query({}).then((ts) => { const t = ts.find((x) => x.url === %s); if (!t) return { err: 'no tab' };"
                    " return chrome.scripting.executeScript({ target: { tabId: t.id }, func: (arg) => { const C = globalThis.__spiderCrawler; %s }, args: [%s] })"
                    ".then((r) => r[0].result); }).catch((e) => ({ err: String(e) }))" % (json.dumps(url), body, json.dumps(arg)))

    def crawler_seen(self, page):
        r = self.crawler_iso(page, "return C ? C.where() : null;")
        return r if isinstance(r, dict) and "seen" in r else None

    def test_96_the_page_spiders_moves_each_follow_a_real_step(self):
        """6.0: a double tap, a held right tap, a key stomp (with the key's name), a ring while Spider waits,
        a climb out before goto and back and a drop onto the new page; at the end it never celebrates
        on top of the result."""
        auto = {"approve" + k: "auto" for k in ("Ordinary", "Send", "Money", "Agree")}
        H.reset_settings(learn=False, replay=False, logLevel="verbose", **auto)
        top = max([e.get("n", 0) for e in H.js("window.spider.debugTrail()")] or [0])
        page = self.work("/moves")
        H.go("do", "moves test: try every move on the practice page")
        modes, says, urls, party = set(), set(), set(), []
        end = time.time() + 150
        while True:
            st = H.state()
            if time.time() > end:
                self.fail("the moves test did not finish: %r" % (([l["text"] for l in st.get("log", [])][-14:], st.get("waiting")),))
            if (st.get("waiting") or {}).get("type") == "approve":     # Enter may send a form: it asks, and you allow it
                H.press("Allow")
            w = self.crawler_where(page)
            c = w.get("c") or {}
            if c:
                modes.add(c.get("mode"))
                if c.get("say"):
                    says.add(c["say"])
                if c.get("mode") == "happy":   # what is under it while it celebrates: never the result
                    party.append("clear" if w.get("clear") else "covers something")
            try:
                urls.add(page.js("location.pathname"))
            except Exception:
                pass
            if st["result"] is not None and not H.busy():
                break
            time.sleep(0.08)
        self.assertRegex(st["result"]["text"], r"DOUBLE MENU ENTER", st["result"])
        trail = [e for e in H.js("window.spider.debugTrail()") if e.get("n", 0) > top and e.get("source") == "crawl"]
        climbs = [e for e in trail if e.get("what") == "climb"]
        self.assertEqual(len(climbs), 2, "it climbed out before goto and before back: %r" % climbs)
        self.assertTrue(all(c["data"]["ms"] < 1500 for c in climbs), climbs)
        self.assertTrue({"tap", "stomp", "wait"} <= modes, modes)
        self.assertIn("⏎ Enter", says)
        self.assertIn("/store", urls)
        # it steps off what the page shows, celebrates where it covers nothing, and leaves
        asides = 0
        for _ in range(80):
            w = self.crawler_where(page) or {}
            c = w.get("c") or {}
            asides = max(asides, c.get("asides") or 0)
            if c.get("mode") == "happy":
                party.append("clear" if w.get("clear") else "covers something")
            if not w.get("host"):
                break
            time.sleep(0.08)
        self.assertTrue(party and all(p == "clear" for p in party), (party, asides))
        self.assertEqual(H.js("window.spider.pageSpiders()"), 0)

    def test_95_the_spider_on_the_page_walks_to_each_thing_before_spider_uses_it(self):
        auto = {"approve" + k: "auto" for k in ("Ordinary", "Send", "Money", "Agree")}
        # (at the normal speed, so its walk and tap last long enough to be seen here; test_95b keeps pace)
        auto["pageSpiderSpeed"] = "normal"
        H.reset_settings(learn=False, replay=False, logLevel="verbose", **auto)

        def top():
            return max([e.get("n", 0) for e in H.js("window.spider.debugTrail()")] or [0])

        def trail(n, what):
            return [e for e in H.js("window.spider.debugTrail()") if e.get("n", 0) > n and e.get("source") == "crawl" and e.get("what") == what]

        def button_at_its_own_middle(page):
            return page.js("(() => { const b = document.getElementById('sub').getBoundingClientRect();"
                           " const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return e ? e.id : null; })()")
        try:
            # ---- a real task: the spider walks to the box, then to the button, before Spider uses each one
            page = self.work("/shop")
            page.js("document.addEventListener('click', (e) => { if (e.target.id === 'sub') window.__clickAt = Date.now(); }, true); true")
            n = top()
            H.go("do", "Sign me up for the newsletter with bob@example.com")
            modes, under, hosts = set(), [], []
            while True:
                st = H.state()
                w = self.crawler_where(page)
                hosts.append(bool(w.get("host")))
                if w.get("c"):
                    modes.add(w["c"]["mode"])
                    under.append(button_at_its_own_middle(page))          # the spider never covers what Spider clicks
                if st["result"] is not None and not H.busy():
                    break
                time.sleep(0.1)
            self.assertIn("Subscribed bob@example.com", st["result"]["text"])
            self.assertTrue(page.js("window.lastTrusted"), "a real, trusted click reached the button")
            walks = trail(n, "walk")
            self.assertEqual([w["data"]["how"] for w in walks], ["type", "click"], walks)
            # (6.5.2: a walk ahead happened while the page settled, so Spider may hardly wait for it)
            self.assertTrue(all(w["data"]["walked"] and (w["data"]["ms"] >= 50 or w["data"].get("ahead")) for w in walks), walks)
            self.assertLessEqual(walks[-1]["at"], page.js("window.__clickAt"), "the spider was there before the click")
            self.assertTrue(any(hosts) and under and all(u == "sub" for u in under), (hosts, under))
            self.assertTrue({"walk", "tap"} <= modes, modes)
            # it stopped next to the button, not on it
            at = H.js("window.spider.engine.crawlAt")
            l, t, r, b = page.js("(() => { const b = document.getElementById('sub').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; })()")
            self.assertFalse(l <= at["x"] <= r and t <= at["y"] <= b, (at, [l, t, r, b]))
            self.assertLess(max(l - at["x"], at["x"] - r, t - at["y"], at["y"] - b), 70, (at, [l, t, r, b]))
            # Spider's quick page check does not count the spider as the page changing
            settle = [e for e in H.js("window.spider.debugTrail()") if e.get("n", 0) > n and e.get("source") == "engine" and e.get("what") == "settle"]
            self.assertEqual(settle[-1]["data"]["how"], "still")
            self.assertLess(settle[-1]["data"]["ms"], 1000)
            # it leaves at the end, and its line to the panel goes with it
            for _ in range(40):
                w = self.crawler_where(page)
                if not w.get("host"):
                    break
                time.sleep(0.15)
            self.assertFalse(w.get("host"), "the spider left the page")
            self.assertEqual(H.js("window.spider.pageSpiders()"), 0)
            # ---- the AI's screenshot leaves it out
            self.work("/store")
            n = top()
            H.go("do", "vision test: what does the page look like")
            st = H.wait(lambda s: s["result"] is not None, 60, "a result")
            self.assertRegex(st["result"]["text"], r"I saw a picture")
            hid = trail(n, "hide")
            self.assertTrue(hid and all(h["data"]["hidden"] for h in hid), hid)
            H.wait_idle()
            # ---- Less motion: it does not walk, it is simply there
            H.settings(reduceMotion=True, logLevel="verbose", **auto)
            page = self.work("/shop")
            n = top()
            H.go("do", "Sign me up for the newsletter with bob@example.com")
            st = H.wait(lambda s: s["result"] is not None, 60, "a result")
            self.assertIn("Subscribed bob@example.com", st["result"]["text"])
            walks = trail(n, "walk")
            self.assertTrue(walks and all(w["data"]["calm"] and not w["data"]["walked"] for w in walks), walks)
            H.wait_idle()
            # ---- switched off: no spider at all, and the task goes exactly the same
            H.settings(pageSpider=False, logLevel="verbose", **auto)
            page = self.work("/shop")
            n = top()
            H.go("do", "Sign me up for the newsletter with bob@example.com")
            hosts = []
            while True:
                st = H.state()
                hosts.append(page.js("!!document.getElementById('spider-crawler-host')"))
                if st["result"] is not None and not H.busy():
                    break
                time.sleep(0.1)
            self.assertIn("Subscribed bob@example.com", st["result"]["text"])
            self.assertFalse(any(hosts), "no spider on the page when it is switched off")
            self.assertEqual(trail(n, "walk"), [])
            # ---- the owner's bay test walk: it visits things on the page and clicks nothing
            H.settings(pageSpider=True, logLevel="verbose", **auto)
            page = self.work("/store")
            url0 = page.js("location.href")
            tab = H.js("chrome.tabs.query({}).then((ts) => ts.find((t) => t.url === %s).id)" % json.dumps(url0))
            r = H.js("window.spider.engine.crawlTour(%d)" % tab, timeout=60)
            self.assertTrue(r["ok"] and r["n"] >= 1, r)
            self.assertEqual(page.js("location.href"), url0, "nothing was clicked")
            for _ in range(40):
                if not self.crawler_where(page).get("host"):
                    break
                time.sleep(0.15)
            self.assertFalse(self.crawler_where(page).get("host"), "it left after the test walk")
        finally:
            H.reset_settings(learn=False, replay=False)

    def test_95b_the_page_spider_walks_ahead_so_spider_hardly_waits(self):
        # 6.5.2: during a plan of several steps the spider walks to the next box while the page settles, so
        # Spider's next step finds it there (or on its way); switched off, it sets off only when the step starts.
        auto = {"approve" + k: "auto" for k in ("Ordinary", "Send", "Money", "Agree")}
        task = "Fill in my delivery address: Ada Lovelace, 12 Lake Road, Port Huron, ZIP 48060, and save it"

        def top():
            return max([e.get("n", 0) for e in H.js("window.spider.debugTrail()")] or [0])

        def trail(n, what):
            return [e for e in H.js("window.spider.debugTrail()") if e.get("n", 0) > n and e.get("source") == "crawl" and e.get("what") == what]

        def run():
            page = self.work("/address")
            n = top()
            H.go("do", task)
            st = H.wait(lambda s: s["result"] is not None, 90, "a result")
            self.assertIn("Saved the delivery address", st["result"]["text"])
            self.assertEqual(page.js("document.getElementById('msg').textContent"), "Address saved for Ada Lovelace: 12 Lake Road, Port Huron 48060.")
            H.wait_idle()
            return [w["data"] for w in trail(n, "walk")], trail(n, "ahead")

        try:
            for speed in ("normal", "pace"):
                H.reset_settings(learn=False, replay=False, logLevel="verbose", pageSpiderSpeed=speed, **auto)
                walks, ahead = run()
                self.assertGreaterEqual(len(walks), 5, walks)                       # four boxes and the Save button
                self.assertTrue(all(w["walked"] for w in walks), walks)
                later = walks[1:]                                                   # (the first step's thing was not known before)
                self.assertGreaterEqual(len(ahead), 4, (speed, ahead))
                self.assertGreaterEqual(sum(1 for w in later if w["ahead"]), 3, (speed, walks))
                if speed == "pace":                                                 # it keeps pace: Spider hardly ever waits
                    self.assertLess(sum(w["ms"] for w in later) / len(later), 160, walks)
            # switched off: no walk ahead, each walk starts with its step
            H.reset_settings(learn=False, replay=False, logLevel="verbose", pageSpiderAhead=False, **auto)
            walks, ahead = run()
            self.assertEqual(ahead, [])
            self.assertTrue(walks and not any(w["ahead"] for w in walks) and all(w["walked"] for w in walks), walks)
        finally:
            H.reset_settings(learn=False, replay=False)

    def test_97_spiders_own_brain_does_plain_steps_and_hands_the_rest_to_the_ai(self):
        """6.0: Spider's own brain (no AI) does a plain task by itself, through the same approvals;
        hands what it is not sure about to the AI and tells it what was already done; as the only
        brain it stops and says why; switched off, the AI plans every step again."""
        H.reset_settings(learn=False, replay=False, logLevel="verbose")
        top = max([e.get("n", 0) for e in H.js("window.spider.debugTrail()")] or [0])
        # 1. a plain task: no AI at all, and its click still asks you first (Settings, Approvals)
        page = self.work("/shop")
        H.go("do", "open %s/store?own=1, then click Products" % H.base)
        c = H.wait_card("approve")
        self.assertEqual(c["waiting"]["title"], "Open %s/store?own=1" % H.base)
        H.press("Allow")
        c = H.wait(lambda s: s["waiting"] and s["waiting"]["type"] == "approve" and "Products" in s["waiting"]["title"], 60, "the click's card")
        H.press("Allow")
        st = H.wait(lambda s: s["result"] is not None, 90, "the own brain's result")
        H.wait_idle()
        self.assertEqual(st["result"]["title"], "Done")
        self.assertTrue(st["result"]["text"].startswith("Done by Spider's own brain (no AI)"), st["result"])
        self.assertEqual(self.ai_messages_in_last_task(), 0, "nothing went to an AI")
        self.assertEqual(page.js("location.pathname"), "/products")
        trail = [e for e in H.js("window.spider.debugTrail()") if e.get("n", 0) > top and e.get("source") == "brain"]
        self.assertEqual([e["data"]["action"] for e in trail if e.get("what") == "own-step"], ["goto", "click"])
        # 6.5.2: you see it on "Spider at work": a move of Spider's own for each step its own brain chose
        acts = H.js("window.spider.moves().log.acts")
        self.assertEqual(sum(1 for a in acts if a == "spider:own"), 2, acts)
        self.assertTrue(any("Spider's own brain:" in l for l in H.js("window.spider.moves().lines")), H.js("window.spider.moves().lines"))
        # 2. what it is not sure about goes to the AI, which is told what was already done
        H.settings(approveOrdinary="auto")
        page = self.work("/shop")
        n0 = len(H.silk_lines())
        H.go("do", "open %s/store?own=2, then tell me the price of the red widget" % H.base)
        st = H.wait(lambda s: s["result"] is not None, 120, "the AI's result")
        H.wait_idle()
        self.assertIn("The red widget costs $25", st["result"]["text"])
        new = H.silk_lines()[n0:]
        self.assertTrue(any("OWN BRAIN did 1 step, then planner :: it is not sure what to do for" in l for l in new), new[-12:])
        tg = [t for t in H.b._http("/json/list") if "/ai/planner" in t.get("url", "")][0]
        intro = [q for q in Page(H.b, tg).js("window.received") if "store?own=2" in q and "TASK FROM THE USER" in q][-1]
        self.assertIn("STEPS ALREADY DONE by Spider's own brain", intro)
        self.assertIn('It stopped there because it is not sure what to do for "tell me the price of the red widget"', intro)
        log = "\n".join(e["text"] for e in st["log"])
        self.assertIn("Spider's own brain did 1 step without an AI, then stopped", log)
        # 3. as the only brain: no AI is opened; it stops and says why
        H.settings(brain="spider", approveOrdinary="auto")      # (the lab's autoAllow=False would ask again)
        self.work("/shop")
        H.go("do", "open %s/store?own=3, then tell me the price of the red widget" % H.base)
        st = H.wait(lambda s: s["result"] is not None, 90, "the only-brain result")
        H.wait_idle()
        self.assertIn("Spider's own brain could not go on", st["result"]["text"])
        self.assertIn("Choose an AI as the brain", st["result"]["text"])
        self.assertEqual(self.ai_messages_in_last_task(), 0)
        # 4. switched off: the AI plans every step, even plain ones
        H.settings(brain="planner", preBrain="off", approveOrdinary="auto")
        self.work("/shop")
        top = max([e.get("n", 0) for e in H.js("window.spider.debugTrail()")] or [0])
        H.go("do", "open %s/store?own=4, then click Products" % H.base)
        H.wait(lambda s: s["result"] is not None, 90, "a result")
        H.wait_idle()
        self.assertGreaterEqual(self.ai_messages_in_last_task(), 1)
        trail = [e for e in H.js("window.spider.debugTrail()") if e.get("n", 0) > top and e.get("source") == "brain"]
        self.assertFalse([e for e in trail if e.get("what") in ("own", "own-step")], trail)
        H.reset_settings()

    def test_98_a_local_ai_on_this_pc_can_be_the_brain(self):
        """6.0: Local AI (an AI program on this PC, like Ollama or LM Studio) plans a task with no
        website and no window; every send goes in the ledger first; an address that is not this PC
        is refused until you switch that on; a local AI that is not running asks you what to do."""
        auto = {"approve" + k: "auto" for k in ("Ordinary", "Send", "Money", "Agree")}
        task = "Sign me up for the newsletter with bob@example.com"
        for kind, url, path in (("ollama", H.base, "/api/chat"), ("openai", H.base + "/v1", "/v1/chat/completions")):
            H.reset_settings(learn=False, replay=False, brain="local", localBrainUrl=url, localBrainKind=kind, localBrainModel="llama3.1", **auto)
            page = self.work("/shop")
            n0 = len(H.silk_lines())
            H.go("do", task)
            st = H.wait(lambda s: s["result"] is not None, 90, "the local AI's result (%s)" % kind)
            H.wait_idle()
            self.assertIn("(the local AI planned it)", st["result"]["text"], kind)
            self.assertIn("Thanks for subscribing, bob@example.com", page.js("document.body.innerText"))
            new = H.silk_lines()[n0:]
            sends = [l for l in new if "|SEND fp=" in l]
            self.assertTrue(sends and all(" ai=local " in l and " to=this-pc|" in l for l in sends), sends)
            self.assertEqual(sum(1 for l in new if "|GOT fp=" in l and " via=local|" in l), len(sends))
            log = "\n".join(e["text"] for e in st["log"])
            self.assertIn("Using Local AI (on this PC) (llama3.1) (an AI program on this PC; no website)", log)
            self.assertNotIn("only took the message on a later try", log)
            calls = json.loads(urllib.request.urlopen(H.base + "/local-ai-log").read())
            mine = [c for c in calls if c["path"] == path]
            self.assertGreaterEqual(len(mine), len(sends), kind)
            self.assertTrue(all(c["model"] == "llama3.1" and c["stream"] is False and c["images"] == 0 for c in mine), mine[-3:])
        # an address that is not this PC: refused, said plainly, and you choose what happens
        H.reset_settings(learn=False, replay=False, brain="local", localBrainUrl="http://192.0.2.1:11434", **auto)
        self.work("/shop")
        H.go("do", task)
        c = H.wait_card("choice")
        self.assertIn("is not answering", c["waiting"]["title"])
        self.assertIn("192.0.2.1:11434 is not this PC", str(c["waiting"]["text"]))
        H.press("Use another AI")
        st = H.wait(lambda s: s["result"] is not None, 120, "the next AI's result")
        H.wait_idle()
        self.assertIn("Subscribed bob@example.com", st["result"]["text"])
        self.assertNotIn("(the local AI planned it)", st["result"]["text"])
        self.assertIn("Skipped Local AI (on this PC)", "\n".join(e["text"] for e in st["log"]))
        # not running: the same card, and Stop stops
        H.settings(brain="local", localBrainUrl="http://127.0.0.1:9", **auto)      # (the lab's own settings name Planner as the brain)
        self.work("/shop")
        H.go("do", task)
        c = H.wait_card("choice")
        self.assertIn("nothing answers at 127.0.0.1:9", str(c["waiting"]["text"]))
        H.press("Stop")
        H.wait_idle()
        H.reset_settings()

    def crawler_on_tab(self, tab_id):
        """The page spider in one tab (by its id), asked in Spider's own copy of the page's scripts."""
        return H.js("chrome.scripting.executeScript({ target: { tabId: %d }, func: () => { const C = globalThis.__spiderCrawler;"
                    " return C ? C.where() : null; } }).then((r) => r[0].result).catch(() => null)" % tab_id)

    def wall_tiles(self):
        return H.js("[...document.querySelectorAll('#sw_wall figure')].map((f) => ({n: +f.dataset.n, shots: +(f.dataset.shots || 0),"
                    " none: f.classList.contains('none'), ended: f.classList.contains('ended'), c: f.style.getPropertyValue('--c'),"
                    " jpeg: /^data:image\\/jpeg;base64,./.test(f.querySelector('img').src), cap: f.querySelector('figcaption').textContent}))")

    def wall_shown(self):
        return H.js("!document.querySelector('#sw_wall').classList.contains('hidden')")

    def panel_in_front(self):
        H.js("chrome.tabs.getCurrent().then((t) => chrome.tabs.update(t.id, {active: true})).then(() => true)")
        self.until(lambda: H.js("!document.hidden"), 10, "the panel in front")

    def test_98v_the_live_wall_shows_each_swarm_workers_page_in_the_panel(self):
        """6.1: the live wall. Under the swarm board, a small live picture of each worker's page, taken
        in turn while the panel is in front (never while it is hidden), each in its worker's colour
        with its task and step; its switch clears it at once; at the end the last pictures stay, dimmed.
        The pictures stay in the panel: nothing goes anywhere, nothing is kept."""
        H.reset_settings(learn=False, replay=False, approveOrdinary="auto", swarmMax=2, waitMaxSecs=60, liveWallEvery=1)
        self.panel_in_front()
        n0 = len(H.silk_lines())
        H.go("swarm", "open %s/store?lw=1, then wait 55 seconds\nopen %s/products?lw=2, then wait 55 seconds" % (H.base, H.base))
        rows = []
        try:
            self.until(lambda: len([r for r in (H.state().get("swarm") or []) if r.get("tid") and (r.get("step") or 0) >= 1 and not r.get("status")]) == 2,
                       60, "both workers to wait")
            rows = H.state().get("swarm") or []
            # both pages on the wall, each taken again and again (live, not a one-off)
            tiles = self.until(lambda: (lambda t: t if len(t) == 2 and all(x["jpeg"] and x["shots"] >= 2 for x in t) else None)(self.wall_tiles()),
                               30, "two live pictures on the wall")
            self.assertTrue(self.wall_shown())
            self.assertEqual([x["n"] for x in tiles], [1, 2])
            for x, r in zip(tiles, rows):
                self.assertFalse(x["none"], x)
                self.assertRegex(x["cap"], r"^%d%s · step \d+$" % (x["n"], re.escape(r["tid"])), "its number, its task, its step")
                self.assertEqual(x["c"].strip().lower(), str(r["color"]).lower(), "its worker's colour")
            # behind another tab the panel takes no pictures (Chrome would not draw it, and nobody looks)
            self.work("/shop")
            self.until(lambda: H.js("document.hidden"), 10, "the panel behind a tab")
            time.sleep(1.5)                                  # (a picture already on its way lands)
            before = [x["shots"] for x in self.wall_tiles()]
            time.sleep(3.5)
            self.assertEqual([x["shots"] for x in self.wall_tiles()], before, "no pictures while the panel is hidden")
            self.panel_in_front()
            self.until(lambda: sum(x["shots"] for x in self.wall_tiles()) > sum(before), 15, "pictures again with the panel in front")
            # its switch: off clears the wall at once, and no more pictures; on brings it back
            H.settings(approveOrdinary="auto", swarmMax=2, waitMaxSecs=60, liveWallEvery=1, liveWall=False)
            self.assertEqual(self.wall_tiles(), [])
            self.assertFalse(self.wall_shown())
            time.sleep(2.5)
            self.assertEqual(self.wall_tiles(), [], "off: no pictures")
            H.settings(approveOrdinary="auto", swarmMax=2, waitMaxSecs=60, liveWallEvery=1, liveWall=True)
            self.until(lambda: len([x for x in self.wall_tiles() if x["jpeg"]]) == 2, 20, "the wall back")
            self.assertTrue(self.wall_shown())
            # the Debug page says what the wall does
            dp = H.own_page("debug.html")
            try:
                dp.js("document.querySelector('[data-tab=now]').click(); true")
                self.wait_page(dp, "/Live wall/.test(document.querySelector('#nowfacts').innerText)", "the panel's facts")
                now = dp.js("document.querySelector('#nowfacts').innerText")
                self.assertRegex(now, r"Live wall\s+on, each page every 1 s · (taking pictures|resting[^·]*) · 2 on the board · \d+ taken")
            finally:
                dp.close()
            # STOP: the last pictures stay, dimmed, with their own words (not "not working")
            H.js("window.spider.engine.stop(); true")
            H.wait_idle(30)
            end = self.until(lambda: (lambda t: t if len(t) == 2 and all(x["ended"] for x in t) else None)(self.wall_tiles()), 10, "the ended look")
            self.assertTrue(all(x["jpeg"] for x in end), end)
            self.assertFalse([x for x in end if "not working" in x["cap"] or "no page" in x["cap"]], end)
            self.assertTrue(self.wall_shown())
            # nothing about the pictures in the ledger: they never left the panel, and were never kept
            new = H.silk_lines()[n0:]
            self.assertFalse([l for l in new if re.search(r"picture|\|SCREEN |\|LIVE ", l, re.I)], new)
        finally:
            H.js("window.spider.engine.stop(); true")
            self.close_swarm_windows(rows or H.state().get("swarm") or [])

    def close_swarm_windows(self, rows):
        for w in sorted({r.get("win") for r in rows or [] if r.get("win") is not None}):
            H.js("chrome.windows.remove(%d).then(() => true, () => true)" % w)

    def test_98s_a_swarm_runs_several_tasks_at_once_each_with_its_own_spider(self):
        """6.0: several tasks at once, one per line: each in a window of its own with its own numbered
        spider, its own task in the ledger, Spider's own brain and an AI side by side; the cards take
        turns in the panel, each saying whose it is; STOP stops every worker."""
        auto = {"approve" + k: "auto" for k in ("Ordinary", "Send", "Money", "Agree")}
        H.reset_settings(learn=False, replay=False, logLevel="verbose", swarmMax=3, **auto)
        self.work("/shop")                       # the page you are looking at: where a task that names no page starts
        # ...even when Spider's own AI window was the last window used, showing the AI's chat page (a
        # website too): the full lab run found the third task starting on the AI's page ("Nothing to do")
        ai = H.js("window.spider.engine.brainHost().then((h) => chrome.tabs.update(h.tab, {url: %s}).then(() => h))"
                  % json.dumps(H.base + "/ai/planner"))
        H.js("chrome.windows.update(%d, {focused: true}).then(() => true)" % ai["win"])
        end = time.time() + 10
        while H.js("chrome.windows.getLastFocused().then((w) => w.id)") != ai["win"]:
            if time.time() > end:
                self.fail("could not make Spider's AI window the last one used")
            time.sleep(0.1)
        tasks = ["open %s/store?sw=1, then click Products, then wait 3 seconds" % H.base,      # (the wait: time to look at its spider)
                 "open %s/products?sw=2, then click Red widget, then wait 3 seconds" % H.base,
                 "Sign me up for the newsletter with bob@example.com"]
        n0 = len(H.silk_lines())
        H.go("swarm", "\n".join(tasks))
        busy_at_once, badges, end = 0, set(), time.time() + 150
        while True:
            st = H.state()
            rows = st.get("swarm") or []
            busy_at_once = max(busy_at_once, sum(1 for r in rows if r.get("tid") and not r.get("status")))
            for r in rows:
                if r.get("tab") is not None:
                    c = self.crawler_on_tab(r["tab"]) or {}
                    if c.get("badge"):
                        badges.add((r["n"], c["badge"]))
            if st["result"] is not None and not H.busy():
                break
            if time.time() > end:
                self.fail("the swarm did not finish: %s" % H.brief(st))
            time.sleep(0.05)
        try:
            self.assertEqual(st["result"]["title"], "Swarm done", st["result"])
            self.assertEqual([r["status"] for r in rows], ["DONE", "DONE", "DONE"], rows)
            self.assertEqual(len({r["tid"] for r in rows}), 3, "three tasks, three numbers")
            self.assertGreaterEqual(busy_at_once, 2, "they ran at the same time")
            self.assertTrue(len(badges) >= 2 and all(n == b for n, b in badges), "each spider wears its worker's number: %r" % badges)
            self.assertTrue(rows[0]["result"]["text"].startswith("Done by Spider's own brain"), rows[0])
            self.assertIn("Subscribed bob@example.com", rows[2]["result"]["text"])
            new = H.silk_lines()[n0:]
            text = "\n".join(new)
            sid = re.search(r"\|SWARM (S-\d+) START n=3 at_once=3\b[^|]* :: open ", text).group(1)
            starts = [i for i, l in enumerate(new) if re.search(r"\|TASK T-\d+ START mode=do .* swarm=%s#\d" % sid, l)]
            dones = [i for i, l in enumerate(new) if re.search(r"\|TASK (%s) DONE" % "|".join(r["tid"] for r in rows), l)]
            self.assertEqual(len(starts), 3)
            self.assertLess(max(starts), min(dones), "all three started before any finished")
            self.assertRegex(text, r"\|SWARM %s END done=3 failed=0 stopped=0 :: #1 T-\d+ DONE, #2 T-\d+ DONE, #3 T-\d+ DONE" % sid)
            log = "\n".join(e["text"] for e in st["log"])
            self.assertIn('#1 Click [1] link "Products" - Spider\'s own brain (no AI)', log)
            self.assertIn("#3 Opened Planner in the Spider window", log)
            self.assertNotIn("That page was already open", log)        # the page it starts on is not opened twice
        finally:
            self.close_swarm_windows(rows)
        # the cards take turns, each saying whose it is (ordinary steps ask, as Spider ships)
        H.reset_settings(learn=False, replay=False, swarmMax=2)
        self.work("/shop")
        H.go("swarm", "open %s/store?sw=5, then click Products, then click Red widget\n"
                      "open %s/store?sw=6, then click Products, then click Red widget" % (H.base, H.base))
        seen, end = [], time.time() + 120
        while True:
            st = H.state()
            w = st.get("waiting")
            if w and w["type"] == "approve":
                seen.append(w["title"])
                H.press("Allow")
                time.sleep(0.2)
            if st["result"] is not None and not H.busy():
                break
            if time.time() > end:
                self.fail("the cards did not all come: %r %s" % (seen, H.brief(st)))
            time.sleep(0.1)
        rows = st.get("swarm") or []
        try:
            self.assertEqual(st["result"]["title"], "Swarm done", st["result"])
            self.assertEqual(sorted(t[:5] for t in seen), ["#1 · ", "#1 · ", "#2 · ", "#2 · "], seen)
        finally:
            self.close_swarm_windows(rows)
        # STOP stops every worker at once
        H.reset_settings(learn=False, replay=False, swarmMax=3, **auto)
        self.work("/shop")
        H.go("swarm", "wait 40 seconds\nwait 40 seconds\nwait 40 seconds\nwait 40 seconds")
        H.wait(lambda s: sum(1 for r in (s.get("swarm") or []) if r.get("tid")) >= 3, 60, "three workers going")
        time.sleep(1.0)
        t0 = time.time()
        H.js("window.spider.engine.stop(); true")
        st = H.wait(lambda s: s["result"] is not None, 30, "the swarm to stop")
        H.wait_idle(30)
        rows = st.get("swarm") or []
        try:
            self.assertLess(time.time() - t0, 12)
            self.assertEqual(st["result"]["title"], "Swarm stopped")
            self.assertEqual([r["status"] for r in rows][:3], ["STOPPED"] * 3, rows)
            self.assertIn("Not started", rows[3]["cap"])
            self.assertRegex("\n".join(H.silk_lines()[-6:]), r"\|SWARM S-\d+ END done=0 failed=0 stopped=4")
        finally:
            self.close_swarm_windows(rows)
        H.reset_settings()

    def test_98x_sphere_shows_each_swarm_worker_on_its_own_line_and_the_newest_steps(self):
        """6.1: on SPHERE, a swarm's workers each have a line of their own, in their colours (before,
        their events took turns in the "Spider now" card, which flipped between them); the card stays
        the swarm. "Recent steps": the newest steps of every worker, newest first, each with its
        worker's number. With "Show what Spider is doing on the SPHERE website" on, the website hears
        how many of the swarm's tasks are working, waiting for you and finished: numbers only."""
        H.reset_settings(learn=False, replay=False, approveOrdinary="auto", swarmMax=2, sphereSiteState=True)
        sp = H.b.new_tab("chrome-extension://%s/sphere.html" % H.ext)
        site = H.b.new_tab(H.base + "/sphere-site/index.html")
        rows = []
        try:
            self.wait_page(sp, "!!(window.sphere && window.sphere.state().nodes > 0)", "SPHERE", 30)
            # every text the card's task line shows while the swarm runs
            sp.js("""window.__goals = new Set(); const g = document.querySelector('#m_goal');
                new MutationObserver(() => window.__goals.add(g.textContent)).observe(g, {subtree: true, childList: true, characterData: true}); true""")
            self.wait_page(site, "!!(window.sphereSite && window.sphereSite.spinState().linked)", "the website to find Spider", 30)
            site.js("""window.__got = []; addEventListener('message', (e) => { const m = e.data;
                if (m && m.channel === 'spider-sphere' && m.from === 'spider') window.__got.push(JSON.parse(JSON.stringify(m))); });
                window.postMessage({channel: 'spider-sphere', from: 'site', type: 'hello'}, location.origin); true""")
            H.go("swarm", "open %s/store?sp=1, then click Products, then wait 4 seconds\n"
                          "open %s/products?sp=2, then click Red widget, then wait 4 seconds" % (H.base, H.base))
            # both at work: two lines, while the card stays the swarm
            during = self.until(lambda: (lambda s: s if len(s["workers"]) == 2 and all(w["tid"] for w in s["workers"]) else None)(sp.js("window.sphere.state()")),
                                60, "two workers on SPHERE")
            self.assertRegex(during["live"]["tid"], r"^S-\d+$")
            self.assertEqual([w["n"] for w in during["workers"]], [1, 2])
            got = self.until(lambda: site.js("(window.__got.filter((m) => m.live && m.live.swarm && m.live.swarm.total === 2).pop() || null)"), 30,
                             "the swarm's numbers on the website")
            self.assertEqual(sorted(got["live"].keys()), ["at", "route", "state", "step", "swarm"])
            self.assertEqual(sorted(got["live"]["swarm"].keys()), ["done", "total", "waiting", "working"])
            H.wait_idle(90)
            rows = H.state().get("swarm") or []
            self.assertEqual([r["status"] for r in rows], ["DONE", "DONE"], rows)
            end = self.until(lambda: (lambda s: s if [w["state"] for w in s["workers"]] == ["done", "done"] else None)(sp.js("window.sphere.state()")),
                             15, "both lines done")
            self.assertEqual([w["tid"] for w in end["workers"]], [r["tid"] for r in rows], "each line is its worker's task")
            self.assertRegex(end["live"]["tid"], r"^S-\d+$", "the card stayed the swarm")
            goals = sp.js("[...window.__goals]")
            self.assertFalse([g for g in goals if "click" in g.lower() or "open " in g.lower()], "no worker's task in the card: %r" % goals)
            # the newest steps, newest first, each with its worker's number
            trail = end["trail"]
            self.assertEqual({t["who"] for t in trail}, {1, 2}, trail)
            for who in (1, 2):
                kinds = [t["kind"] for t in trail if t["who"] == who]
                self.assertIn("click", kinds, trail)
                self.assertIn("wait", kinds, trail)
                steps = [t["step"] for t in trail if t["who"] == who]
                self.assertEqual(steps, sorted(steps, reverse=True), "newest first")
            self.assertTrue(all(a["at"] >= b["at"] for a, b in zip(trail, trail[1:])), "newest first")
            dom = sp.js("""({lines: [...document.querySelectorAll('#m_workers li')].map((li) => ({n: li.querySelector('.swn').textContent,
                c: li.style.getPropertyValue('--c'), ended: li.classList.contains('ended'), text: li.innerText})),
                trail: [...document.querySelectorAll('#m_trail li')].map((li) => li.innerText),
                shown: !document.querySelector('#m_swarm').classList.contains('hidden') && !document.querySelector('#m_trailbox').classList.contains('hidden')})""")
            self.assertTrue(dom["shown"])
            self.assertEqual([x["n"] for x in dom["lines"]], ["1", "2"])
            self.assertEqual([x["c"].strip().lower() for x in dom["lines"]], [str(r["color"]).lower() for r in rows], "in their workers' colours")
            self.assertTrue(all(x["ended"] for x in dom["lines"]))
            self.assertEqual(len(dom["trail"]), len(trail))
            # the website: the end in numbers, and never a task's words
            fin = self.until(lambda: site.js("(window.__got.filter((m) => m.live && m.live.swarm && m.live.swarm.done === 2).pop() || null)"), 20,
                             "the swarm's end on the website")
            self.assertEqual(fin["live"]["swarm"], {"working": 0, "waiting": 0, "done": 2, "total": 2})
            heard = site.js("JSON.stringify(window.__got)")
            for words in ("Products", "Red widget", "store?sp", "products?sp"):
                self.assertNotIn(words, heard, "numbers only")
            # a new task: SPHERE's lists start again
            self.work("/shop")
            H.go("do", "open %s/store?sp=3" % H.base)
            H.wait_idle(60)
            self.until(lambda: (lambda s: s if not s["workers"] and all(t["who"] == 0 for t in s["trail"]) else None)(sp.js("window.sphere.state()")),
                       15, "a fresh list for the new task")
            self.assertTrue(sp.js("document.querySelector('#m_swarm').classList.contains('hidden')"))
        finally:
            H.settings(sphereSiteState=False)
            self.close_swarm_windows(rows or H.state().get("swarm") or [])
            for pg in (sp, site):
                try:
                    H.b.close_tab(pg.id)
                except Exception:
                    pass

    def web_board(self):
        return H.js("""(() => { const b = document.querySelector('#webboard');
            return {shown: !!b && !b.classList.contains('hidden'), host: (document.querySelector('#web_host') || {}).textContent || '',
                    sum: (document.querySelector('#web_sum') || {}).textContent || '', info: (document.querySelector('#web_info') || {}).textContent || ''}; })()""")

    def test_98y_spiders_web_draws_the_site_while_read_site_reads_it(self):
        """6.2: Spider's web. While Read site works, the panel draws the site as an orb web: the start page
        in the middle, a ring for each link depth, a knot for each page in the colour of how it went and a
        thread for each link; the spider walks the real thread to each page as Spider starts reading it.
        SPHERE draws it too, and catches up when it opens mid-read. Files and other sites are never drawn.
        Less motion: no walking and no frames drawn for it. The switch off: no web at all."""
        H.reset_settings(crawlDelayMs=450)
        self.panel_in_front()
        host = urllib.parse.urlparse(H.base).netloc
        origin = "%s://%s" % (urllib.parse.urlparse(H.base).scheme, host)
        sp = None
        try:
            # (6.3: Spider remembers each site it reads, and every lab page is on one site: start afresh, so
            # what this read draws does not depend on which lab tests read the site before)
            H.js("window.spider.webMemory.forget(%s)" % json.dumps(origin))
            H.go("crawl", H.base + "/garden/", pages=16)
            H.wait_card("plan")
            H.press("Run")
            # (until this read starts, the panel still shows the last read's web: wait for this one's hub)
            mid = self.until(lambda: (lambda w: w if w and w["hub"].endswith("/garden/") and not w["status"] and w["counts"]["read"] >= 3
                                      and w["walked"] >= 2 else None)(H.js(
                "(() => { const v = window.spider.webView(); return v && v.web.list.length ? Object.assign(v.state(), {hub: v.web.list[0].url}) : null; })()")),
                             60, "the web growing and the spider walking")
            board = self.web_board()
            self.assertTrue(board["shown"])
            self.assertEqual(board["host"], host)
            self.assertEqual(mid["host"], host)
            self.assertGreater(mid["frames"], 0, "the walks were drawn, frame by frame")
            self.assertFalse(mid["calm"])
            # SPHERE opens mid-read: it asks for the web so far, then follows every event
            sp = self.sphere_tab(open_one=True)
            got = self.until(lambda: (lambda w: w if w and w["knots"] >= 5 else None)(sp.js("window.sphere.state().web")), 20, "SPHERE's web")
            self.assertEqual(got["host"], host)
            self.panel_in_front()
            st = H.wait(lambda s: s["result"] is not None, 120, "result")
            self.assertEqual(st["result"]["title"], "Read 16 pages")
            end = self.until(lambda: (lambda w: w if w and w["status"] == "DONE" and not w["walking"] and not w["settling"] else None)(H.js("window.spider.web()")),
                             15, "the web finished")
            c = end["counts"]
            self.assertEqual([c["read"], c["reading"], c["waiting"], c["failed"], c["refused"]], [16, 0, 0, 1, 1], end)
            self.assertEqual(end["knots"], 18, "the hub, its 8 pages and their 9: the file and the other site are not drawn")
            self.assertGreaterEqual(end["cross"], 5, "links between pages already in the web")
            self.assertEqual(end["walks"], c["read"] + c["failed"] + c["refused"] - 1, "a walk to every page Spider went to")
            self.assertEqual(end["walked"], end["walks"], "and every walk drawn")
            self.assertEqual(end["rings"], 2)
            knots = H.js("window.spider.engine && (() => { const v = window.spider.webSnapshot().snap; return v.list.map((k) => ({u: k.url, s: k.state, t: k.title, via: k.via, d: k.depth, why: k.why})); })()")
            by = {k["u"][len(H.base):]: k for k in knots}
            self.assertEqual(by["/garden/"]["t"], "Lakeside Garden Club")
            self.assertEqual(by["/garden/old-news"]["s"], "failed")
            self.assertRegex(by["/garden/old-news"]["why"], r"404")
            self.assertEqual(by["/private/garden-notes"]["s"], "refused")
            self.assertRegex(by["/private/garden-notes"]["why"], r"robots")
            self.assertEqual(by["/garden/events/autumn"]["via"], "browser", "a thin page is read in Spider's window: a blue knot")
            self.assertFalse([u for u in by if u.endswith(".zip") or "elsewhere" in u], "no files, no other sites")
            board = self.web_board()
            self.assertRegex(board["sum"], r"^16 read · 1 could not be read · 1 refused \(robots\.txt or your lists\) · finished$")
            # a click on a knot names its page; the board says how it went
            pos = H.js("(() => { const v = window.spider.webView(); const p = v.view.pos[1]; const r = v.canvas.getBoundingClientRect(); return [r.left + p.x, r.top + p.y]; })()")
            H.js("(() => { const v = window.spider.webView(); v.canvas.dispatchEvent(new MouseEvent('click', {clientX: %f, clientY: %f, bubbles: true})); return true; })()" % (pos[0], pos[1]))
            self.assertRegex(self.web_board()["info"], r"^Roses · .*/garden/roses · read \(page \d+\), \d+ characters$")
            # SPHERE ends with the same web
            sp_end = self.until(lambda: (lambda w: w if w and w["status"] == "DONE" else None)(sp.js("window.sphere.state().web")), 15, "SPHERE's web finished")
            self.assertEqual(sp_end["counts"], end["counts"])
            self.assertEqual(sp_end["knots"], end["knots"])
            self.assertEqual(sp_end["cross"], end["cross"])
            # the Debug page says what the web did
            dp = H.own_page("debug.html")
            try:
                dp.js("document.querySelector('[data-tab=now]').click(); true")
                self.wait_page(dp, "/Spider's web/.test(document.querySelector('#nowfacts').innerText)", "the panel's facts")
                now = dp.js("document.querySelector('#nowfacts').innerText")
                self.assertRegex(now, r"Spider's web\s+%s · 16 read · 1 could not be read · 1 refused \(robots\.txt or your lists\) · finished · 18 knots \(at most 150\) · 17 walks" % re.escape(host))
            finally:
                dp.close()
            # Less motion: the same read, everything simply where it belongs, nothing animated
            H.settings(crawlDelayMs=150, reduceMotion=True)
            H.go("crawl", H.base + "/garden/", pages=5)
            H.wait_card("plan")
            H.press("Run")
            H.wait(lambda s: s["result"] is not None and s["result"]["title"] == "Read 5 pages", 90, "the calm read")
            calm = self.until(lambda: (lambda w: w if w and w["status"] == "DONE" else None)(H.js("window.spider.web()")), 15, "the calm web")
            self.assertTrue(calm["calm"])
            self.assertGreaterEqual(calm["walks"], 4)
            self.assertEqual(calm["walked"], calm["walks"], "the spider is simply at each page")
            self.assertEqual(calm["frames"], 0, "no frame drawn for moving (frames are counted per read)")
            # the switch off: no board, no web, and Read site works as before
            H.settings(crawlDelayMs=150, reduceMotion=False, crawlWeb=False)
            self.assertFalse(self.web_board()["shown"], "off hides it at once")
            self.until(lambda: sp.js("document.querySelector('#webcard').classList.contains('hidden') && !window.sphere.state().web.knots"), 10,
                       "SPHERE's web gone too")
            H.go("crawl", H.base + "/garden/", pages=3)
            H.wait_card("plan")
            H.press("Run")
            H.wait(lambda s: s["result"] is not None and s["result"]["title"] == "Read 3 pages", 60, "the read without a web")
            self.assertFalse(self.web_board()["shown"])
            off = H.js("window.spider.web()")
            self.assertEqual([off["knots"], off["walks"]], [0, 0], "cleared when switched off, and the read without it added nothing")
        finally:
            H.settings(crawlWeb=True, reduceMotion=False)
            if sp is not None:
                try:
                    H.b.close_tab(sp.id)
                except Exception:
                    pass
            if H.state().get("busy"):
                H.js("window.spider.engine.stop(); true")
                H.wait_idle(30)
            H.js("window.spider.webMemory.forget(%s)" % json.dumps(origin))

    def test_98z_what_changed_since_spider_last_read_the_site(self):
        """6.3: What changed. Spider remembers each site Read site read, on this PC only (each page's address,
        title and short codes for its words and lines, never the words), and the next read of the site shows
        what changed: a ring on the web for each new page, changed page, page that now fails and page that works
        again (each pulsing once as Spider finds it), a line under the web and on SPHERE, the changed pages in
        the result, and "What changed" with each changed page's new lines at the top of the file. The silk gets
        the counts, never words. A schedule reads the site again and tells you only when something changed.
        The switch off: nothing kept, nothing compared. The Debug page forgets, after a typed YES."""
        u = urllib.parse.urlsplit(H.base)
        origin, host = "%s://%s" % (u.scheme, u.netloc), u.netloc

        def flip(v):
            urllib.request.urlopen(H.srv.base + "/garden/flip?v=%d" % v, timeout=5).read()

        def memory():
            return H.js("window.spider.webMemory.load(%s)" % json.dumps(origin))

        def read(pages):
            H.go("crawl", H.base + "/garden/", pages=pages)
            H.wait_card("plan")
            H.press("Run")
            H.wait(lambda s: s["result"] is not None, 120, "the read's result")
            # the web ends after Spider has remembered the read
            self.until(lambda: (lambda w: w if w and w["status"] == "DONE" else None)(H.js("window.spider.web()")), 20, "the read to end")
            self.until(lambda: not H.busy(), 20, "Spider to be idle")
            return H.state()["result"]

        H.reset_settings(crawlDelayMs=150, notifyWhen="always", phoneUrl=H.srv.base + "/ntfy/spider-test")
        self.panel_in_front()
        sp, rec = None, None
        try:
            H.js("window.spider.webMemory.forget(%s)" % json.dumps(origin))
            flip(0)
            self.assertIsNone(memory())
            # the first read: nothing to compare with; Spider says it remembers the site
            n0 = len(H.silk_lines())
            r1 = read(16)
            self.assertEqual(r1["title"], "Read 16 pages")
            self.assertEqual(r1["text"].split("\n")[0], "First read of this site: Spider remembers it, to show what changed next time")
            self.assertIsNone(r1["changes"])
            w1 = H.js("window.spider.web()")
            self.assertEqual(w1["marks"], 0)
            self.assertEqual(w1["changeLine"], "First read of this site: Spider remembers it, to show what changed next time")
            self.assertEqual(H.js("document.querySelector('#web_chg').textContent"), w1["changeLine"])
            self.assertFalse(H.js("document.querySelector('#web_chg').classList.contains('hidden')"))
            self.assertFalse(H.js("window.spider.lastFile().text").startswith("WHAT CHANGED"), "nothing changed on a first read")
            m1 = memory()
            self.assertEqual(m1["origin"], origin)
            self.assertEqual(m1["reads"], 1)
            pages = m1["pages"]
            self.assertEqual(len([p for p in pages.values() if p.get("ok")]), 16, "the 16 pages read")
            self.assertFalse(pages[H.base + "/garden/old-news"]["ok"], "the page that could not be read is remembered as failing")
            self.assertEqual(pages[H.base + "/garden/roses"]["t"], "Roses")
            self.assertTrue(pages[H.base + "/garden/roses"]["k"], "a code for each line")
            kept = json.dumps(m1)
            for words in ("Roses like sun, rich soil", "Old trees give shade", "sample garden site", "meets every second Saturday"):
                self.assertNotIn(words, kept, "Spider keeps codes, never the words")
            self.assertNotIn(H.base + "/private/garden-notes", [u for u, p in pages.items() if not p.get("q")], "a page robots.txt refuses is never read, so never remembered")
            idx = H.js("window.spider.webMemory.index()")
            self.assertEqual(idx[0]["origin"], origin)
            self.assertEqual(idx[0]["pages"], len(pages))
            said = silk_text(H.silk_lines()[n0:])
            self.assertRegex(said, r"READ 16 pages")
            self.assertNotIn("CHANGES", said, "nothing to compare on a first read")
            # the site changes: a new page (Ponds, linked from the start page), new words on Roses, About gone
            flip(1)
            sp = self.sphere_tab(open_one=True)
            self.panel_in_front()
            n1 = len(H.silk_lines())
            r2 = read(16)
            c = r2["changes"]["counts"]
            self.assertEqual([c["new"], c["changed"], c["fails"], c["back"], c["first"], c["same"], c["unseen"]], [1, 2, 1, 0, 0, 14, 0], c)
            since = r2["changes"]["since"]
            self.assertEqual(since, m1["at"], "compared with the first read")
            head = r2["text"].split("\n")
            self.assertRegex(head[0], r"^Since [A-Z][a-z]{2} \d{1,2}, \d\d:\d\d: 1 new · 2 changed · 1 now fails · 14 the same$")
            self.assertEqual(r2["changes"]["words"], head[0])
            self.assertIn("• Ponds (new)", head)
            self.assertIn("• Roses (changed: 1 new line, 0 gone)", head)
            self.assertIn("• Lakeside Garden Club (changed: 1 new line, 0 gone)", head)
            self.assertTrue([l for l in head if re.match(r"^✕ About the club: now fails \(.*404.*\)$", l)], head)
            # the file: what changed first, with the new lines from the page as it is now
            f = H.js("window.spider.lastFile().text")
            top = f.split("=" * 70)[0]
            self.assertTrue(top.startswith("WHAT CHANGED SINCE "), top[:80])
            self.assertIn(head[0], top)
            self.assertIn("New pages:\n+ Ponds (%s/garden/ponds)" % H.base, top)
            self.assertIn("* Roses (%s/garden/roses): 1 new line, 0 gone\n    + Rose pruning day is March 3. Bring gloves and a kneeling pad." % H.base, top)
            self.assertRegex(top, r"Pages that now fail:\n- About the club \(%s/garden/about\) \(.*404.*\)" % re.escape(H.base))
            self.assertNotIn("Herbs", top, "pages that did not change are not in what changed")
            # the web: a ring on each changed knot, each pulsed once as Spider found it, and the line under it
            w2 = H.js("window.spider.web()")
            self.assertEqual(w2["marks"], 4)
            self.assertEqual(w2["pulsed"], 4, "each pulsed once")
            self.assertEqual(w2["changeLine"], head[0])
            knots = H.js("(() => window.spider.webSnapshot().snap.list.map((k) => ({u: k.url, ch: k.change || '', n: k.addedN || 0, first: k.first || ''})))()")
            by = {k["u"][len(H.base):]: k for k in knots}
            self.assertEqual({p: by[p]["ch"] for p in ("/garden/", "/garden/roses", "/garden/ponds", "/garden/about", "/garden/herbs", "/garden/old-news")},
                             {"/garden/": "changed", "/garden/roses": "changed", "/garden/ponds": "new", "/garden/about": "fails",
                              "/garden/herbs": "same", "/garden/old-news": "same"})
            self.assertEqual(by["/garden/roses"]["first"], "Rose pruning day is March 3. Bring gloves and a kneeling pad.")
            line = H.js("document.querySelector('#web_chg').textContent")
            self.assertTrue(line.startswith(head[0]), line)
            self.assertRegex(line, r"Rings:.*new.*changed.*now fails")
            # a click on a changed knot says how it changed
            pos = H.js("(() => { const v = window.spider.webView(); const k = v.web.get(%s); const p = v.view.pos[k.id]; const r = v.canvas.getBoundingClientRect();"
                       " return [r.left + p.x, r.top + p.y]; })()" % json.dumps(H.base + "/garden/roses"))
            H.js("(() => { const v = window.spider.webView(); v.canvas.dispatchEvent(new MouseEvent('click', {clientX: %f, clientY: %f, bubbles: true})); return true; })()" % (pos[0], pos[1]))
            self.assertRegex(self.web_board()["info"], r"^Roses · .*/garden/roses · read \(page \d+\), \d+ characters · changed since [A-Z][a-z]{2} \d{1,2}, \d\d:\d\d: 1 new line")
            # SPHERE says the same
            sw = self.until(lambda: (lambda w: w if w and w["status"] == "DONE" and w.get("changeLine") else None)(sp.js("window.sphere.state().web")), 20, "SPHERE's web finished")
            self.assertEqual(sw["changeLine"], head[0])
            self.assertEqual(sw["marks"], 4)
            self.assertTrue(sp.js("document.querySelector('#w_chg').textContent").startswith(head[0]))
            # the silk: the counts, never words
            said = silk_text(H.silk_lines()[n1:])
            self.assertIn("CHANGES " + head[0], said)
            self.assertNotIn("Rose pruning", said)
            self.assertEqual(memory()["reads"], 2)
            # a schedule reads the site again and tells you what changed (the garden goes back: Ponds is no longer
            # linked, so not checked this time; About works again)
            flip(0)
            at = time.strftime("%H:%M", time.localtime(time.time() + 12 * 3600))      # (never due while this test runs)
            H.js("document.querySelector('#schedbtn').click(); true")
            H.js("(() => { const k = document.querySelector('#sc_kind'); k.value = 'site'; k.dispatchEvent(new Event('change')); return true; })()")
            self.assertFalse(H.js("document.querySelector('#sc_pagesrow').classList.contains('hidden')"), "a site schedule asks how many pages")
            self.assertTrue(H.js("document.querySelector('#sc_textrow').classList.contains('hidden')"))
            H.js("(() => { document.querySelector('#sc_url').value = %s; document.querySelector('#sc_pages').value = '16';"
                 " document.querySelector('#sc_when').value = 'daily'; document.querySelector('#sc_time').value = %s;"
                 " document.querySelector('#sc_add').click(); return true; })()" % (json.dumps(H.base + "/garden/"), json.dumps(at)))
            rec = self.until(lambda: next((s for s in H.js("window.spider.schedules.loadSchedules()") if s["kind"] == "site"), None), 10, "the site schedule")
            self.assertEqual(rec["name"], "Changes on " + host)
            self.assertEqual(rec["pages"], 16)
            self.assertEqual(rec["when"], {"at": at, "days": []})
            self.assertIn("Read a site (16 pages)", H.js("document.querySelector('#schedlist').innerText"))
            # (a busy PC: the panel keeps its newest 30 notifications. Fill the list, so what follows proves that a
            # new notification is found in a full list: a site schedule fails at once while remembering is off)
            H.settings(crawlRemember=False)
            for _ in range(31):
                self.assertEqual(H.js("window.spider.runSchedule(%s)" % json.dumps(rec["id"]))["status"], "FAILED")
            H.settings(crawlRemember=True)
            self.assertEqual(len(H.state()["notes"]), 30)
            n2, t2 = max([n["n"] for n in H.state()["notes"]] or [0]), len(self.ntfy())
            H.js("window.__sr = null; window.spider.runSchedule(%s).then((r) => { window.__sr = r; }); true" % json.dumps(rec["id"]))
            H.wait_card("plan")                                  # Read site asks first, as your settings say
            H.press("Run")
            r3 = self.until(lambda: H.js("window.__sr"), 120, "the scheduled read")
            self.assertEqual(r3["status"], "CHANGED", r3)
            self.assertRegex(r3["note"], r"^Since [A-Z][a-z]{2} \d{1,2}, \d\d:\d\d: 2 changed · 1 working again · 14 the same · 1 not checked this time - ")
            self.assertRegex(r3["note"], r" - About the club \(works again\); ", "the page that works again is named first")
            notes = [n for n in H.state()["notes"] if n["n"] > n2 and n["kind"] == "site"]     # (numbered: the list keeps the newest 30)
            self.assertEqual(len(notes), 1, H.state()["notes"])
            self.assertEqual(notes[0]["title"], "Spider: %s changed" % host)
            self.assertTrue(notes[0]["phone"])
            phone = [x["body"] for x in self.ntfy()[t2:] if not x["body"].startswith("Spider is waiting for your OK")]    # (the plan card, as you set)
            self.assertEqual(phone, ["A site Spider reads for you changed"], "your phone is told, without the details (they stay on the PC as shipped)")
            # again, with nothing changed: no word to you
            n3, t3 = max([n["n"] for n in H.state()["notes"]] or [0]), len(self.ntfy())
            H.js("window.__sr = null; window.spider.runSchedule(%s).then((r) => { window.__sr = r; }); true" % json.dumps(rec["id"]))
            H.wait_card("plan")
            H.press("Run")
            r4 = self.until(lambda: H.js("window.__sr"), 120, "the scheduled read with no change")
            self.assertEqual(r4["status"], "DONE")
            self.assertRegex(r4["note"], r"^no change: Since .*: 17 the same · 1 not checked this time$", "16 pages read and Old news, still failing")
            self.assertEqual([n for n in H.state()["notes"] if n["n"] > n3 and n["kind"] == "site"], [])
            self.assertEqual([x["body"] for x in self.ntfy()[t3:] if not x["body"].startswith("Spider is waiting for your OK")], [], "nothing sent to your phone")
            self.assertEqual(memory()["reads"], 4)
            # the switch off: nothing kept, nothing compared, and a site schedule says why it cannot work
            H.settings(crawlRemember=False)
            at = memory()["at"]
            r5 = read(5)
            self.assertEqual(r5["title"], "Read 5 pages")
            self.assertIsNone(r5["changes"])
            self.assertFalse(r5["text"].startswith("Since") or r5["text"].startswith("First read"), r5["text"][:80])
            self.assertEqual(H.js("window.spider.web()")["changeLine"], "")
            self.assertTrue(H.js("document.querySelector('#web_chg').classList.contains('hidden')"))
            self.assertEqual(memory()["at"], at, "nothing new kept")
            r6 = H.js("window.spider.runSchedule(%s)" % json.dumps(rec["id"]))
            self.assertEqual(r6["status"], "FAILED")
            self.assertIn("Remember each site's web is off", r6["note"])
            H.settings(crawlRemember=True)
            # Ignore numbers when comparing: codes made the other way are never compared, so the site starts afresh
            H.settings(crawlChangeIgnoreNumbers=True)
            r5b = read(3)
            self.assertEqual(r5b["text"].split("\n")[0], "First read of this site: Spider remembers it, to show what changed next time"
                             " (you changed \"Ignore numbers when comparing\" since the last read, so Spider starts this site afresh)")
            self.assertEqual(H.js("window.spider.web()")["changeLine"], r5b["text"].split("\n")[0])
            self.assertEqual(memory()["cmp"], "numbers")
            r5c = read(3)
            self.assertRegex(r5c["text"].split("\n")[0], r"^Since .*: 3 the same", "then it compares as usual, numbers left out")
            H.settings(crawlChangeIgnoreNumbers=False)
            # the Debug page: how many sites Spider remembers, and Forget after a typed YES
            dp = H.own_page("debug.html")
            try:
                dp.js("document.querySelector('[data-tab=storage]').click(); true")
                self.wait_page(dp, "/1 site/.test(document.querySelector('#webmeminfo').textContent)", "the sites' webs on the Debug page")
                info = dp.js("document.querySelector('#webmeminfo').textContent")
                self.assertRegex(info, r"^Sites' webs \(to show what changed\): 1 site, \d+ pages: addresses, titles and codes, never the words · newest: %s, " % re.escape(host))
                dp.js("window.prompt = () => 'no'; document.querySelector('#webmemforget').click(); true")
                time.sleep(0.5)
                self.assertIsNotNone(memory(), "without YES nothing is forgotten")
                n4 = len(H.silk_lines())
                dp.js("window.prompt = () => 'YES'; document.querySelector('#webmemforget').click(); true")
                self.wait_page(dp, "/none remembered yet/.test(document.querySelector('#webmeminfo').textContent)", "the webs forgotten")
                self.assertTrue(dp.js("document.querySelector('#webmemforget').classList.contains('hidden')"))
            finally:
                dp.close()
            self.assertIsNone(memory())
            self.assertEqual(H.js("window.spider.webMemory.index()"), [])
            self.assertIn("WEBS FORGOTTEN 1 site(s) (Debug page)", silk_text(H.silk_lines()[n4:]))
            # forgotten: the next read is a first read again
            r7 = read(3)
            self.assertEqual(r7["text"].split("\n")[0], "First read of this site: Spider remembers it, to show what changed next time")
        finally:
            H.settings(crawlRemember=True, crawlChangeIgnoreNumbers=False, notifyWhen="away", phoneUrl="")
            flip(0)
            if rec is not None:
                H.js("window.spider.schedules.removeSchedule(%s).then(() => true)" % json.dumps(rec["id"]))
            H.js("document.querySelector('#closesched') && document.querySelector('#closesched').click(); true")
            if sp is not None:
                try:
                    H.b.close_tab(sp.id)
                except Exception:
                    pass
            if H.state().get("busy"):
                H.js("window.spider.engine.stop(); true")
                H.wait_idle(30)
            H.js("window.spider.webMemory.forget(%s)" % json.dumps(origin))

    def test_98za_several_readers_read_one_site_each_with_its_own_spider(self):
        """6.4: several readers on one site. With "Readers at once" at 3, Read site reads three pages at a
        time, each reader with its own spider on the web (and on SPHERE). They take turns at the site: the
        lab's server notes when each page was asked for and answered, and the site's pages were asked for
        at least the pause apart while slow pages overlapped. The plan card says so; the same pages are
        read as with one reader; the board and the Debug page say how many readers. Pause holds before the
        next page (the pages being read finish) and Resume carries on; Stop ends the read with no page left
        half-read. One reader: as before."""
        gap = 200
        H.reset_settings(crawlDelayMs=gap, crawlReaders=3)
        self.panel_in_front()
        host = urllib.parse.urlparse(H.base).netloc
        origin = "%s://%s" % (urllib.parse.urlparse(H.base).scheme, host)
        srv = lambda path: urllib.request.urlopen(H.srv.base + path, timeout=10).read()
        web = lambda: H.js("window.spider.web()")
        reading = lambda: self.until(lambda: (lambda w: w if w and w["host"] == host and not w["status"] and w["counts"]["read"] >= 2
                                              and w["counts"]["reading"] >= 2 else None)(web()), 60, "two readers reading at once")
        sp = None
        try:
            H.js("window.spider.webMemory.forget(%s)" % json.dumps(origin))
            srv("/garden/flip?v=0")
            srv("/garden/slow?ms=600")               # each garden page takes 0.6 s to come: readers overlap
            srv("/garden/log?reset=1")
            H.go("crawl", H.base + "/garden/", pages=16)
            H.wait_card("plan")
            card = " ".join(H.js("[...document.querySelectorAll('#waiting li')].map(x => x.textContent)"))   # the plan's lines
            self.assertIn("up to 3 links deep, 3 readers at once", card)
            self.assertIn("0.2 s between pages of a site (the readers take turns)", card)
            sp = self.sphere_tab(open_one=True)
            self.panel_in_front()
            H.press("Run")
            mid = reading()
            self.assertEqual(mid["readers"], 3)
            self.assertEqual(len([x for x in mid["spiders"] if x]), 3, "three spiders on the board")
            self.assertRegex(self.web_board()["sum"], r"^\d+ read · .* · 3 readers$")
            st = H.wait(lambda s: s["result"] is not None, 120, "result")
            self.assertEqual(st["result"]["title"], "Read 16 pages")
            end = self.until(lambda: (lambda w: w if w and w["status"] == "DONE" and not w["walking"] and not w["settling"] else None)(web()), 15, "the web finished")
            c = end["counts"]
            self.assertEqual([c["read"], c["reading"], c["waiting"], c["failed"], c["refused"]], [16, 0, 0, 1, 1], "the same pages one reader reads (6.2's lab test)")
            self.assertEqual(end["knots"], 18)
            self.assertGreaterEqual(end["most"], 2, "two or more spiders walked at the same moment")
            self.assertEqual(end["walked"], end["walks"], "every walk drawn")
            self.assertRegex(self.web_board()["sum"], r"^16 read · 1 could not be read · 1 refused \(robots\.txt or your lists\) · 3 readers · finished$")
            self.assertRegex(self.web_board()["info"], r"3 readers: each spider is one reader, and the page it reads glows in its colour$")
            self.assertTrue([l for l in H.silk_lines() if re.search(r"START mode=crawl .*pages=16 readers=3\b", l)], "the ledger says how many readers")
            # the server's log: each page first asked for at least the pause apart, yet pages overlapped
            log = json.loads(srv("/garden/log"))
            first = {}
            for x in log:
                first.setdefault(x["path"], x)
            asked = sorted(first.values(), key=lambda x: x["asked"])
            self.assertEqual(len(asked), 17, "16 pages read and the one that is not there (robots.txt keeps Spider off the 18th)")
            gaps = [b["asked"] - a["asked"] for a, b in zip(asked, asked[1:])]
            self.assertGreaterEqual(min(gaps), gap - 15, "the readers took turns: %s" % gaps)
            overlaps = sum(1 for a, b in zip(asked, asked[1:]) if b["asked"] < a["answered"])
            self.assertGreaterEqual(overlaps, 8, "pages were being read at the same time: %s" % [(x["path"], x["asked"], x["answered"]) for x in asked])
            # SPHERE: the same web, with three spiders
            sp_end = self.until(lambda: (lambda w: w if w and w["status"] == "DONE" else None)(sp.js("window.sphere.state().web")), 15, "SPHERE's web finished")
            self.assertEqual(sp_end["counts"], end["counts"])
            self.assertEqual(sp_end["readers"], 3)
            self.assertEqual(len([x for x in sp_end["spiders"] if x]), 3)
            # the Debug page says how many readers
            dp = H.own_page("debug.html")
            try:
                dp.js("document.querySelector('[data-tab=now]').click(); true")
                self.wait_page(dp, "/Readers at once/.test(document.querySelector('#nowfacts').innerText)", "the panel's facts")
                now = dp.js("document.querySelector('#nowfacts').innerText")
                self.assertRegex(now, r"Readers at once\s+3: Read site reads 3 pages at a time, each reader with its own spider; they take turns at each site")
            finally:
                dp.close()
            # Pause: no page is handed out while paused; the pages being read finish; Resume carries on
            self.panel_in_front()
            H.js("window.spider.webMemory.forget(%s)" % json.dumps(origin))
            H.go("crawl", H.base + "/garden/", pages=16)
            H.wait_card("plan")
            H.press("Run")
            reading()
            H.js("document.querySelector('#pausebtn').click(); true")
            H.wait(lambda s: s["status"] == "Paused", 60, "Spider holding at a safe point")
            held = self.until(lambda: (lambda w: w if w["counts"]["reading"] == 0 else None)(web()), 15, "the pages being read finished")
            time.sleep(1.0)                          # (a reader handed a page before the pause may still be waiting its turn)
            n0 = len(json.loads(srv("/garden/log")))
            time.sleep(2.0)
            self.assertEqual(len(json.loads(srv("/garden/log"))), n0, "no page asked for while paused")
            self.assertLess(web()["counts"]["read"], 16)
            self.assertEqual(H.state()["status"], "Paused")
            H.js("document.querySelector('#pausebtn').click(); true")
            st = H.wait_idle(120)
            self.assertEqual(st["result"]["title"], "Read 16 pages", "the read carried on")
            self.assertEqual(self.until(lambda: (lambda w: w if w["status"] == "DONE" else None)(web()), 15, "done")["counts"]["read"], 16)
            # Stop: the read ends with no page left half-read
            H.js("window.spider.webMemory.forget(%s)" % json.dumps(origin))
            H.go("crawl", H.base + "/garden/", pages=16)
            H.wait_card("plan")
            H.press("Run")
            reading()
            H.js("document.querySelector('#stop').click(); true")
            st = H.wait(lambda s: s["result"] is not None and s["result"]["title"] == "Stopped", 60, "stopped")
            stopped = self.until(lambda: (lambda w: w if w["status"] == "STOPPED" else None)(web()), 15, "the web stopped")
            self.assertEqual(stopped["counts"]["reading"], 0, "no page left reading")
            self.assertLess(stopped["counts"]["read"], 16)
            H.wait_idle(30)
            # one reader: one page at a time, and nothing says readers
            srv("/garden/slow?ms=0")
            H.settings(crawlDelayMs=150, crawlReaders=1)
            H.go("crawl", H.base + "/garden/", pages=5)
            H.wait_card("plan")
            card = " ".join(H.js("[...document.querySelectorAll('#waiting li')].map(x => x.textContent)"))
            self.assertIn("links deep", card, "the plan's lines were read")
            self.assertNotIn("readers", card)
            H.press("Run")
            H.wait(lambda s: s["result"] is not None and s["result"]["title"] == "Read 5 pages", 60, "the one-reader read")
            one = self.until(lambda: (lambda w: w if w["status"] == "DONE" else None)(web()), 15, "done")
            self.assertEqual([one["readers"], one["most"] <= 1], [1, True])
            self.assertNotIn("readers", self.web_board()["sum"])
        finally:
            try:
                srv("/garden/slow?ms=0")
            except Exception:
                pass
            if sp is not None:
                try:
                    H.b.close_tab(sp.id)
                except Exception:
                    pass
            if H.state().get("busy"):
                H.js("window.spider.engine.stop(); true")
                H.wait_idle(30)
            H.settings(crawlReaders=1)
            H.js("window.spider.webMemory.forget(%s)" % json.dumps(origin))

    def test_98zb_spider_at_work_draws_every_move(self):
        """6.5: "Spider at work": each move the engine makes is drawn in the panel and on SPHERE, with its
        words under the picture; a gate on the You thread while Spider waits for you; clicking a station says
        what it is; switched off, no picture and no moves."""
        H.reset_settings()
        page = self.work("/shop")
        H.go("do", "Sign me up for the newsletter with bob@example.com")
        H.wait_card("approve")
        mv = self.until(lambda: (lambda m: m if m and m["shown"] and m["log"]["gate"] else None)(H.js("window.spider.moves()")), 15, "the gate on the You thread")
        log = mv["log"]
        self.assertEqual(log["state"], "waiting")
        self.assertIn("spider:start", log["acts"])
        self.assertEqual(log["acts"][-1], "you:wait")
        self.assertTrue(any("Waiting for your yes" in ln for ln in mv["lines"]), mv["lines"])
        self.assertIn("waiting for you", H.js("document.querySelector('#mv_sum').textContent"))
        # SPHERE opens while Spider waits: it asks for the moves so far, then follows each one
        sp = self.sphere_tab(open_one=True)
        got = self.until(lambda: (lambda m: m if m and m["shown"] and m["log"]["gate"] else None)(sp.js("window.sphere.state().moves")), 20, "SPHERE's picture")
        self.assertEqual(got["log"]["acts"], log["acts"])
        H.press("Allow")
        H.wait_card("approve")
        H.press("Allow")
        H.wait(lambda s: s["result"] is not None, 60, "a result")
        H.wait_idle()
        self.assertIn("Thanks for subscribing, bob@example.com", page.js("document.body.innerText"))
        mv = H.js("window.spider.moves()")
        if mv["hidden"]:                                                               # (the work page was in front)
            self.assertEqual(mv["beads"], 0, "a page you are not looking at animates nothing; it draws everything at rest")
        acts = mv["log"]["acts"]
        for want in ("you:yes", "page:step", "page:result", "spider:end"):
            self.assertIn(want, acts)
        self.assertEqual([x for x in acts if x.startswith("spider:")][-1], "spider:end")
        self.assertIn(acts[-1], ("spider:end", "tools:learned"), "after the end, only what the task taught")
        self.assertEqual(mv["log"]["ended"]["color"], "done")
        self.assertFalse(mv["log"]["gate"])
        self.assertEqual(mv["log"]["now"], "")
        self.assertGreaterEqual(mv["log"]["per"]["you"]["count"], 4)                  # two waits, two yeses
        self.assertTrue(any("You said yes" in ln for ln in mv["lines"]) or any("Task T-" in ln for ln in mv["lines"]), mv["lines"])
        # SPHERE followed live, move for move
        sp_moves = self.until(lambda: (lambda m: m if m and m["log"]["ended"] else None)(sp.js("window.sphere.state().moves")), 10, "SPHERE's end")
        self.assertEqual(sp_moves["log"]["acts"], acts)
        # in front, a real move runs as a bead and comes to rest: a command from afar (done or refused, it is a move)
        self.panel_in_front()
        run0 = H.js("window.spider.moves()")["beadsRun"]
        H.js("window.spider.remoteCommand('status', 'sphere').then(() => true)")
        got = self.until(lambda: (lambda m: m if m["beadsRun"] > run0 and "spider:noted" in m["log"]["acts"][-3:] else None)(H.js("window.spider.moves()")), 10, "a bead for the command")
        last = got["log"]["acts"][-3:]
        self.assertIn("phone:command", last)
        self.assertLess(last.index("phone:command"), len(last) - 1 - last[::-1].index("spider:noted"), "heard, then written in the ledger (6.5.3)")
        self.until(lambda: (lambda m: m if m["beads"] == 0 and m["beadsDone"] == m["beadsRun"] else None)(H.js("window.spider.moves()")), 10, "the bead to rest")
        self.assertTrue(any("From " in ln and "status" in ln for ln in H.js("window.spider.moves()")["lines"]), H.js("window.spider.moves()")["lines"])
        # "what am I looking at": a click on the Page station says what it is and its last move
        H.js("(() => { const c = document.querySelector('#mv_canvas'); const r = c.getBoundingClientRect(); const p = window.spider.moves().stations.page;"
             " c.dispatchEvent(new MouseEvent('click', {clientX: r.left + p.x, clientY: r.top + p.y, bubbles: true})); return true; })()")
        info = H.js("document.querySelector('#mv_info').textContent")
        self.assertIn("Page: the web page Spider works on", info)
        self.assertIn("the last:", info)
        # the key names every station
        key = H.js("document.querySelector('#mv_key').textContent")
        for word in ("Page", "AI", "Tools", "Python", "You", "Windows", "Clock", "Phone", "gate: waiting for you"):
            self.assertIn(word, key)
        # switched off: the picture goes at once, and the next task draws nothing
        # the Debug page says it too
        dp = H.own_page("debug.html")
        try:
            dp.js("document.querySelector('[data-tab=now]').click(); true")
            self.wait_page(dp, "/Spider at work/.test(document.querySelector('#nowfacts').innerText)", "the panel's facts")
            now = dp.js("document.querySelector('#nowfacts').innerText")
            self.assertRegex(now, r"Spider at work\s+on · \d+ moves this task, finished \(")
            self.assertRegex(now, r"\d+ beads ran, \d+ arrived")
        finally:
            dp.close()
        total = H.js("window.spider.moves()")["log"]["total"]
        H.settings(movesOn=False)
        self.until(lambda: not H.js("window.spider.moves()")["shown"], 10, "the picture to go")
        page2 = self.work("/shop")
        H.go("do", "Sign me up for the newsletter with bob@example.com")
        self.press_until_idle(timeout=90)
        self.assertIn("Thanks for subscribing", page2.js("document.body.innerText"))
        after = H.js("window.spider.moves()")
        self.assertEqual(after["log"]["total"], total, "no moves while switched off")
        self.assertFalse(after["shown"])
        H.settings(movesOn=True)

    def test_98zc_the_light_says_what_spider_does_and_for_how_long(self):
        """6.5.1: the light above "Spider at work" says what Spider is doing and for how long, in words: its
        seconds count up while nothing moves (Spider waits for your yes), STOP says how fast it stopped, and
        the end says how long the task took. SPHERE has the same light, and when the panel goes quiet (here it
        is closed in the middle of a task) SPHERE says "Unknown: no word from the panel" after the seconds you
        chose, never "waiting" or "working"; a panel that opens again starts SPHERE from its own moves. The
        film plays the last task again on the picture, the light says it is a film, and it hands back to
        live with nothing lost. The Debug page says the light and how long each station took to answer."""
        def secs(words):                                    # "Waiting for you · 4.2 s" (or "· 1 min 5 s") -> seconds
            tail = words.rsplit("· ", 1)[-1]
            got = re.fullmatch(r"(?:(\d+) h ?)?(?:(\d+) min ?)?(?:([\d.]+) s)?", tail)
            self.assertTrue(got and any(got.groups()), "no time in %r" % words)
            h, m, s = got.groups()
            return int(h or 0) * 3600 + int(m or 0) * 60 + float(s or 0)
        H.reset_settings(movesQuietSec=5)
        self.work("/shop")
        H.go("do", "Sign me up for the newsletter with bob@example.com")
        H.wait_card("approve")
        a = self.until(lambda: (lambda m: m if m["lightKey"] == "waiting" else None)(H.js("window.spider.moves()")), 10, "the light: waiting for you")
        self.assertRegex(a["light"], r"^Waiting for you · ")
        self.assertEqual(H.js("document.querySelector('#mv_light').dataset.key"), "waiting")
        time.sleep(2.5)
        b = H.js("window.spider.moves()")
        self.assertEqual(b["log"]["total"], a["log"]["total"], "nothing moved")
        self.assertEqual(b["ticker"], "worker", "the seconds come from the worker's timer, which keeps time while the panel is hidden")
        self.assertGreater(secs(b["light"]), secs(a["light"]), "the seconds count up while nothing moves: %r then %r" % (a["light"], b["light"]))
        self.assertIn(H.js("document.querySelector('#mv_light').textContent"), (b["light"], H.js("window.spider.moves()")["light"]))
        # SPHERE: the same light
        sp = self.sphere_tab(open_one=True)
        got = self.until(lambda: (lambda m: m if m and m.get("lightKey") == "waiting" else None)(sp.js("window.sphere.state().moves")), 20, "SPHERE's light")
        self.assertRegex(got["light"], r"^Waiting for you · ")
        acts = got["log"]["acts"]
        # the panel goes away in the middle of the task: SPHERE does not pretend Spider still waits
        H.p.call("Page.navigate", {"url": "about:blank"})
        try:
            t0 = time.time()
            gone = self.until(lambda: (lambda m: m if m and m.get("lightKey") == "unknown" else None)(sp.js("window.sphere.state().moves")), 20, "SPHERE to say Unknown")
            self.assertRegex(gone["light"], r"^Unknown: no word from the panel for \d")
            self.assertGreaterEqual(time.time() - t0, 3.5, "not before the quiet seconds (5) are up")
            self.assertGreater(gone["heardAgo"], 5000)
            g = gone["log"]["acts"]
            closing = bool(g) and g[-1] == "spider:stop"         # the closing panel stopped its task and said so
            before = g[:-1] if closing else g                    # (the moves kept are capped: compare the newest)
            self.assertEqual(before[-8:], acts[-8:], "the moves stay as they were")
            if closing:
                self.assertTrue(any("The panel closed: everything stops (nobody pressed STOP)" in ln for ln in gone["lines"]), gone["lines"])
                self.assertFalse(any("STOP pressed" in ln for ln in gone["lines"][-3:]), gone["lines"])
            self.assertEqual(sp.js("document.querySelector('#mvs_light').dataset.key"), "unknown")
        finally:
            # the panel opens again (whatever happened above: the tests after this one need it)
            H.p.call("Page.navigate", {"url": "chrome-extension://%s/panel.html" % H.ext})
            for _ in range(80):
                try:
                    if H.js("!!(window.spider && window.spider.engine)"):
                        break
                except CDPError:
                    pass
                time.sleep(0.25)
            H.settings()
        # SPHERE starts from the new panel's moves (none), and the cut-off task is offered again
        fresh = self.until(lambda: (lambda m: m if m and m["log"]["total"] == 0 else None)(sp.js("window.sphere.state().moves")), 15, "SPHERE to start again")
        self.assertEqual(fresh["lightKey"], "idle")
        self.assertEqual(fresh["light"], "Resting: no task")
        # 6.5.5 (IDEAS 294): no moves yet: the card shows Spider resting, a soft blue glow drawn once (in 6.5 to 6.5.4 it waited, hidden)
        fresh = self.until(lambda: (lambda m: m if m and m["shown"] else None)(sp.js("window.sphere.state().moves")), 10, "SPHERE's board at rest")
        self.assertTrue(fresh["resting"])
        # (6.6.2: once the panel offers the cut-off task again, SPHERE names it: its grey moves and Resume knot, test 98zs)
        self.assertRegex(sp.js("document.querySelector('#mvs_sum').textContent"),
                         r"^Nothing yet(: each move Spider makes is drawn here as it happens\.| this time: T-[A-Z0-9-]+ was cut off when Spider closed\. "
                         r"Its moves are drawn grey, with a Resume knot where it stopped\.)$")
        rest = H.js("window.spider.moves()")
        self.assertTrue(rest["shown"] and rest["resting"], rest)
        self.assertIn("Resting: no task", H.js("document.querySelector('#mv_light').textContent"))
        self.assertFalse(rest["running"], "resting: nothing runs")
        if self.until(lambda: H.js("!!window.spider.state().resume") or None, 10, "the cut-off task offered again"):
            H.js("document.querySelector('#resumeno').click(); true")
            self.until(lambda: H.js("!window.spider.state().resume") or None, 10, "the offer dismissed")
        # STOP: the light says how fast Spider stopped and how long it ran
        self.work("/long")
        t0 = H.js("new Date().toISOString()")
        H.go("do", "scroll forever please")
        H.wait(self.scrolls_since(t0), 60, "two scrolls")
        H.js("window.spider.engine.stop(); true")
        H.wait_idle(60)
        st = self.until(lambda: (lambda m: m if m["lightKey"] == "stopped" else None)(H.js("window.spider.moves()")), 10, "the light: stopped")
        self.assertRegex(st["light"], r"^Stopped [\d.]+ s after STOP · ran ")
        self.assertLess(secs(st["light"].split(" after STOP")[0].replace("Stopped ", "· ")), 30, st["light"])
        self.assertIsNotNone(st["log"]["stopTook"])
        # a task to its end: "Done in ..."
        page = self.work("/shop")
        H.go("do", "Sign me up for the newsletter with bob@example.com")
        self.press_until_idle(timeout=90)
        self.assertIn("Thanks for subscribing", page.js("document.body.innerText"))
        done = self.until(lambda: (lambda m: m if m["lightKey"] == "done" else None)(H.js("window.spider.moves()")), 10, "the light: done")
        self.assertRegex(done["light"], r"^Done in [\d.]+ (s|min)")
        self.assertIn("page", done["log"]["stages"], "each page answer was timed")
        self.assertGreaterEqual(done["log"]["stages"]["page"]["n"], 2)
        self.assertTrue(done["stagesLine"].startswith(("AI ", "Page ", "You ", "Tools ")), done["stagesLine"])
        sp_done = self.until(lambda: (lambda m: m if m and m.get("lightKey") == "done" else None)(sp.js("window.sphere.state().moves")), 15, "SPHERE's light: done")
        self.assertEqual(sp_done["log"]["acts"], done["log"]["acts"])
        # the film: the last task again on the picture, said to be a film, then back to live with nothing lost
        self.panel_in_front()
        total = done["log"]["total"]
        self.assertTrue(H.js("!document.querySelector('#mv_film').disabled"), "the film button is ready after a task")
        H.js("document.querySelector('#mv_film').click(); true")
        on = self.until(lambda: (lambda m: m if m["film"]["on"] else None)(H.js("window.spider.moves()")), 10, "the film")
        self.assertRegex(on["light"], r"^Film of T-\d+: move \d+ of \d+ \(played again, not live\)$")
        self.assertEqual(H.js("document.querySelector('#mv_film').textContent"), "■ Stop the film")
        of = on["film"]["of"]
        self.assertGreater(of, 3)
        end = self.until(lambda: (lambda m: m if not m["film"]["on"] else None)(H.js("window.spider.moves()")), 45, "the film to end")
        self.assertEqual(end["log"]["total"], total, "the film adds nothing to the live moves")
        self.assertEqual(end["lightKey"], "done")
        self.assertEqual(H.js("document.querySelector('#mv_film').textContent"), "▶ Film")
        # SPHERE has its own film button; pressed again, the film stops at once
        sp.js("document.querySelector('#mvs_film').click(); true")
        self.until(lambda: (lambda m: m if m and m["film"]["on"] else None)(sp.js("window.sphere.state().moves")), 10, "SPHERE's film")
        self.assertRegex(sp.js("document.querySelector('#mvs_light').textContent"), r"^Film of T-\d+")
        sp.js("document.querySelector('#mvs_film').click(); true")
        back = self.until(lambda: (lambda m: m if m and not m["film"]["on"] else None)(sp.js("window.sphere.state().moves")), 10, "SPHERE's film to stop")
        self.assertEqual(back["lightKey"], "done")
        self.assertEqual(back["log"]["total"], sp_done["log"]["total"])
        # the Debug page says it too
        dp = H.own_page("debug.html")
        try:
            dp.js("document.querySelector('[data-tab=now]').click(); true")
            self.wait_page(dp, "/Spider at work: the light/.test(document.querySelector('#nowfacts').innerText)", "the panel's facts")
            now = dp.js("document.querySelector('#nowfacts').innerText")
            self.assertRegex(now, r"Spider at work: the light\s+Done in ")
            self.assertIn('SPHERE says "Unknown" after 5 s without a word from the panel', now)   # the seconds this test chose
            self.assertRegex(now, r"Spider at work: how long each answer took\s+(AI|Page|You|Tools) \d+× ")
        finally:
            dp.close()

    def test_98zd_the_page_spider_stays_on_the_screen_and_says_why_when_it_cannot(self):
        """6.5.4: each way the page spider used to vanish without a word, mended and said: a page's pop-up covered it
        (and Spider's card and the AI's numbered boxes); the page brought back by Back or Forward had lost its line to
        Spider; a long wait for you counted as quiet and sent it away; a reload while Spider waited left no spider; a
        screenshot that never said "unhide", a page that took its layer away, the drawing surface lost. It says what
        it is doing (moving, waiting, resting, hidden, in a background tab, broken with why) and the Debug page shows it."""
        try:
            # ---- a pop-up: everything of Spider's above it, the card inside it (a real click on it counts)
            H.reset_settings(learn=False, replay=False)
            page = self.work("/popup")
            page.bring_to_front()
            H.go("do", "Sign me up for the newsletter with bob@example.com")
            H.wait_card("approve")
            w = self.until(lambda: (lambda r: r if r and r.get("seen") == "waiting" else None)(self.crawler_seen(page)), 10, "the spider waiting beside the box")
            self.assertTrue(w["top"], "the page spider is in the top layer, above the pop-up")
            self.assertTrue(page.js("!!document.querySelector(':modal')"), "the pop-up is open")
            self.assertEqual(page.js("document.getElementById('spider-approval-host').parentNode.tagName"), "DIALOG", "the card sits inside the pop-up")
            self.assertGreater(w["fixes"]["raised"], 0, "it went back above the pop-up")
            H.overlay_click(page, "allow")                     # a real click on the card, inside the pop-up
            self.until(lambda: not (H.state().get("waiting") or {}).get("title", "").startswith("Type"), 10, "the real click on the page card counted")
            for _ in range(20):
                st = H.state()
                if st["result"] is not None:
                    break
                if st.get("waiting"):
                    H.press("Allow")
                time.sleep(0.4)
            st = H.wait(lambda s: s["result"] is not None, 60, "the pop-up task")
            self.assertIn("Subscribed", st["result"]["text"])
            self.assertFalse(page.js("!!document.querySelector(':modal')"), "the page closed its pop-up")
            bd = self.crawler_iso(page, "const h = document.getElementById('spider-crawler-host'); return h ? getComputedStyle(h, '::backdrop').display : 'gone';")
            self.assertIn(bd, ("none", "gone"), "the page's dimming (::backdrop) is never drawn behind the spider")
            H.wait_idle()
            # the AI's numbered boxes: above the pop-up, none on the link behind it, which the AI is told about
            page = self.work("/popup?again=1")
            o = H.js("import('./lib/tab.js').then(async (m) => { const ts = await chrome.tabs.query({}); const t = ts.find((x) => x.url.includes('/popup?again=1'));"
                     " const tab = new m.Tab(t.id); const o = await tab.dom('observe', { part: 1, chars: 300, max: 80, screen: true });"
                     " const n = await tab.dom('marks', { max: 80 }); return { lines: o.lines, n }; })")
            self.assertRegex(o["lines"][0], r'"Email"', "the pop-up's own box comes first")
            self.assertTrue(o["lines"][-1].endswith("(behind a pop-up)") and "Widget Store" in o["lines"][-1], o["lines"])
            self.assertEqual(o["n"], 2, "numbered boxes on the two things in the pop-up, none on the link behind it")
            self.assertTrue(page.js("document.getElementById('spider-marks-host').matches(':popover-open')"), "the numbered boxes are above the pop-up")
            H.js("import('./lib/tab.js').then(async (m) => { const ts = await chrome.tabs.query({}); const t = ts.find((x) => x.url.includes('/popup?again=1'));"
                 " return new m.Tab(t.id).dom('unmarks', {}); })")
            page.close()

            # ---- one task waiting at a card: each way it used to vanish
            H.reset_settings(learn=False, replay=False, pageSpiderIdleMins=1)
            page = self.work("/shop?v=stay")
            page.bring_to_front()
            H.go("do", "Sign me up for the newsletter with bob@example.com")
            H.wait_card("approve")
            self.until(lambda: (lambda r: r if r and r.get("seen") == "waiting" else None)(self.crawler_seen(page)), 10, "waiting with Spider")
            self.until(lambda: H.js("window.spider.pageSpiders()") == 1, 8, "one line held: this task's spider (the last one has climbed away)")
            # its tab out of sight, and back
            H.p.bring_to_front()
            self.until(lambda: (lambda r: r if r and r["seen"] == "background" else None)(self.crawler_seen(page)), 5, "in a background tab")
            page.bring_to_front()
            self.until(lambda: (lambda r: r if r and r["seen"] == "waiting" else None)(self.crawler_seen(page)), 5, "shown again")
            # hidden for a screenshot that never says "unhide": back by itself
            self.crawler_iso(page, "C.cmd('hide', {}); return true;")
            self.assertEqual(self.crawler_seen(page)["seen"], "hidden")
            w = self.until(lambda: (lambda r: r if r and r["fixes"]["unhid"] == 1 else None)(self.crawler_seen(page)), 8, "shown again after 5 seconds")
            self.assertFalse(w["hidden"])
            # the page takes its layer away: back on the page
            page.js("document.getElementById('spider-crawler-host').remove(); true")
            self.until(lambda: page.js("!!document.getElementById('spider-crawler-host')"), 5, "its layer back on the page")
            self.assertEqual(self.crawler_seen(page)["fixes"]["reattached"], 1)
            # the drawing surface lost (a graphics reset): said, and drawn again when it comes back
            self.crawler_iso(page, "C.cv.dispatchEvent(new Event('contextlost')); return true;")
            w = self.crawler_seen(page)
            self.assertEqual((w["seen"], w["why"]), ("broken", "the browser lost its drawing surface (it comes back by itself)"))
            self.crawler_iso(page, "C.cv.dispatchEvent(new Event('contextrestored')); return true;")
            w = self.crawler_seen(page)
            self.assertEqual((w["seen"], w["fixes"]["lost"], w["fixes"]["restored"]), ("waiting", 1, 1))
            # the computer slept 400 s during the wait: not quiet time
            r = self.crawler_iso(page, "C.tick = Date.now() - 400000; C.lastCmd = Date.now() - 400000; C.idleTick(); return { on: !C.leaving, quiet: Date.now() - C.lastCmd };")
            self.assertTrue(r["on"])
            self.assertLess(r["quiet"], 40000)
            # a long wait for you: Spider says "still here" (every 20 s), so a minute at the card is not quiet
            self.crawler_iso(page, "C.lastCmd = Date.now() - 70000; return true;")
            self.until(lambda: (self.crawler_iso(page, "return Date.now() - C.lastCmd;") or 99999) < 25000, 25, "Spider's \"still here\"")
            self.assertTrue(self.crawler_iso(page, "C.idleTick(); return !C.leaving;"), "still there after the 1-minute setting")
            # the page reloads while Spider waits: the spider is back on it at once, waiting with Spider
            page.js("location.reload(); true")
            time.sleep(0.6)
            self.until(lambda: (lambda r: r if r and r["seen"] == "waiting" else None)(self.crawler_seen(page)), 6, "the spider back on the reloaded page")
            # Back and Forward while the task runs: the page kept by the browser asks Spider again, and stays
            page.js("location.href = %s; true" % json.dumps(H.base + "/store?v=away"))
            self.until(lambda: "/store" in page.js("location.href"), 10, "away")
            self.until(lambda: H.js("window.spider.pageSpiders()") == 0, 5, "the line cut while the page is away")
            page.js("history.back(); true")
            w = self.until(lambda: (lambda r: r if r and r["fixes"]["back"] == 1 else None)(self.crawler_seen(page)), 10, "back from the browser's cache")
            self.assertEqual((w["line"], w["fixes"]["relined"], w["seen"]), (True, 1, "waiting"))
            self.until(lambda: H.js("window.spider.pageSpiders()") == 1, 5, "its line held again")
            self.assertTrue(self.crawler_iso(page, "try { C.port.postMessage({ t: 'here' }); return true; } catch (e) { return false; }"))
            # the Debug page says it all
            dp = H.own_page("debug.html")
            try:
                dp.js("document.querySelector('[data-tab=now]').click(); true")
                self.wait_page(dp, "/The page spider/.test(document.querySelector('#nowfacts').innerText)", "the panel's facts")
                now = self.until(lambda: (lambda t: t if "came back with the page" in t else None)(dp.js("document.querySelector('#nowfacts').innerText")), 10, "the page spider's row")
                # (the Debug page opened in front: the work tab is out of sight now, and the spider says so)
                self.assertRegex(now, r"The page spider\s+(waiting with Spider · Spider waits for you|in a tab you are not looking at: its tab is not on the screen now)"
                                      r" · told \d+s ago · above everything on the page · mended this task: .*showed itself again after a screenshot ×1")
                for word in ("put back on a page that took it away ×1", "drawing surface lost ×1", "drawn again after that ×1", "slept with the computer ×1",
                             "came back with the page (Back or Forward) ×1", "asked Spider again whether to stay ×1"):
                    self.assertIn(word, now)
            finally:
                dp.close()
            trail = [e for e in H.js("window.spider.debugTrail()") if e.get("source") == "crawl" and e.get("what") == "seen"]
            self.assertTrue(any("back 1" in (e.get("data") or {}).get("fixed", "") for e in trail), "the trail notes what it mended")
            # the safety net still works: two quiet minutes, no sleep
            self.assertTrue(self.crawler_iso(page, "C.tick = Date.now() - 30000; C.lastCmd = Date.now() - 120000; C.idleTick(); return !!C.leaving;"))
            self.until(lambda: self.crawler_seen(page) is None, 5, "it climbed away")
            H.press("Stop")
            H.wait_idle()

            # ---- Back after the task ended: the page kept by the browser still had the spider; it climbs away at once
            H.reset_settings(learn=False, replay=False, logLevel="verbose")
            page = self.work("/shop?v=ended")
            page.bring_to_front()
            H.go("do", "Sign me up for the newsletter with bob@example.com")
            H.wait_card("approve")
            self.until(lambda: self.crawler_seen(page), 10, "the spider")
            page.js("location.href = %s; true" % json.dumps(H.base + "/store?v=away2"))
            self.until(lambda: "/store" in page.js("location.href"), 10, "away")
            H.press("Stop")
            H.wait_idle()
            page.js("history.back(); true")
            seen = []
            end = time.time() + 6
            while time.time() < end:
                w = self.crawler_seen(page)
                seen.append(w["seen"] if w else None)
                if w is None and "/shop" in page.js("location.href"):
                    break
                time.sleep(0.15)
            self.assertIn("leaving", seen, "it climbs away (the exit you liked), not a blink")
            self.assertIsNone(seen[-1])
            self.assertFalse(page.js("!!document.getElementById('spider-crawler-host')"))
            refused = [e for e in H.js("window.spider.debugTrail()") if e.get("source") == "crawl" and e.get("what") == "line refused"]
            self.assertTrue(refused, "the panel said no: no task of Spider works there now")
        finally:
            H.reset_settings(learn=False, replay=False)

    GAIT_SAMPLER = """
globalThis.__trace = [];
const tick = () => {
  const K = globalThis.__spiderCrawler;
  if (globalThis.__trace.length < 2500) {
    if (K && K.legs) globalThis.__trace.push({ t: performance.now(), x: K.pos.x, y: K.pos.y, h: K.heading, g: K.gait || 0, m: K.mode,
      w: !!K.path, lp: !!(K.path && K.path.leap), f: K.target && K.target.face ? [K.target.face.x, K.target.face.y] : null,
      ft: K.legs.map((l) => [l.foot.x, l.foot.y, l.lift || 0]) });
    requestAnimationFrame(tick);
  }
};
requestAnimationFrame(tick);
return true;
"""

    def test_98ze_the_page_spider_walks_like_a_spider_and_in_time(self):
        """6.5.4: keeping pace, a walk ahead takes about as long as Spider really takes before that step (learned from
        the last few), so it arrives in one even walk instead of setting off slowly and dashing the rest; walking,
        its feet stay where they are put (two groups of four legs taking turns) and it faces the thing before its
        leg strikes. Spider never waits for it more than it did."""
        task = "Fill in my delivery address: Ada Lovelace, 12 Lake Road, Port Huron, ZIP 48060, and save it"
        auto = {"approve" + k: "auto" for k in ("Ordinary", "Send", "Money", "Agree")}
        try:
            # ---- keeping pace (the setting as it comes): walks timed to the real gaps
            walks = []
            for run in range(3):
                H.reset_settings(learn=False, replay=False, logLevel="verbose", **auto)
                page = self.work("/address?pace=%d" % run)
                page.bring_to_front()
                top = max([e.get("n", 0) for e in H.js("window.spider.debugTrail()")] or [0])
                H.go("do", task)
                st = H.wait(lambda s: s["result"] is not None, 90, "the address task")
                self.assertIn("Saved the delivery address", st["result"]["text"])
                got = [e["data"] for e in H.js("window.spider.debugTrail()") if e.get("n", 0) > top and e.get("source") == "crawl" and e.get("what") == "walk"]
                self.assertGreaterEqual(len(got), 5, got)
                for w in got:
                    self.assertLess(w["ms"], 60, "keeping pace, Spider does not wait for the spider: %r" % w)
                if run:
                    walks += got
                H.wait_idle()
                page.close()
            timed = [w for w in walks if w.get("planned")]
            self.assertGreaterEqual(len(timed), 8, walks)
            self.assertTrue(all(w.get("why") in ("chosen", "next") and w.get("gap") for w in timed), timed)
            lefts = sorted((w.get("left") or 0) for w in timed)
            # (before 6.5.4 a walk ahead set off at the normal speed and had about 230 to 360 ms of walking left when
            # Spider was ready, all of it crammed into 25 ms; now it is there or nearly: the dart's shortest walk at most)
            self.assertLessEqual(lefts[len(lefts) // 2], 35, lefts)
            self.assertLessEqual(lefts[-1], 90, lefts)

            # ---- planted feet, at the Show and Normal speeds: a foot on the ground never slides; the strike faces the thing
            for speed in ("show", "normal"):
                H.reset_settings(learn=False, replay=False, logLevel="verbose", pageSpiderSpeed=speed, **auto)
                page = self.work("/address?gait=" + speed)
                page.bring_to_front()
                H.go("do", task)
                self.until(lambda: self.crawler_seen(page), 15, "the spider")
                self.crawler_iso(page, self.GAIT_SAMPLER)
                H.wait(lambda s: s["result"] is not None, 120, "the address task at " + speed)
                time.sleep(0.3)
                tr = self.crawler_iso(page, "return globalThis.__trace;")
                H.wait_idle()
                page.close()
                slide = body = 0.0
                swings = 0
                for a, b in zip(tr, tr[1:]):
                    if not (a["w"] and b["w"]) or a["lp"] or b["lp"] or a["g"] > 0.05 or b["g"] > 0.05:
                        continue                                      # (walking with planted strides, not leaping or dashing)
                    body += math.hypot(b["x"] - a["x"], b["y"] - a["y"])
                    for fa, fb in zip(a["ft"], b["ft"]):
                        if fa[2] == 0 and fb[2] == 0:
                            slide += math.hypot(fb[0] - fa[0], fb[1] - fa[1])
                        elif fa[2] == 0 and fb[2] > 0:
                            swings += 1
                self.assertGreater(body, 150, "it walked at %s" % speed)
                self.assertLessEqual(slide, 0.01 * body, "feet on the ground stay put at %s: %.1f px slid over %.0f px walked" % (speed, slide, body))
                self.assertGreaterEqual(swings, 30, "its legs stepped at %s" % speed)
                strike = {"show": 640, "normal": 420}[speed] * 0.27
                faced = []
                for i, (a, b) in enumerate(zip(tr, tr[1:])):
                    if b["m"] == "tap" and a["m"] != "tap" and b["f"]:
                        at = next((c for c in tr[i + 1:] if c["t"] >= b["t"] + strike), None)
                        if at and at["f"]:
                            off = (at["h"] - math.atan2(at["f"][1] - at["y"], at["f"][0] - at["x"]) + math.pi) % (2 * math.pi) - math.pi
                            faced.append(abs(off))
                self.assertGreaterEqual(len(faced), 4, faced)
                self.assertLess(max(faced), 0.15, "facing the thing when its leg strikes at %s: %r" % (speed, faced))
        finally:
            H.reset_settings(learn=False, replay=False)

    def test_98zf_read_site_looks_for_words_on_every_page(self):
        """6.5.4: Look for. Read site looks for words on every page it reads, the way Ctrl+F looks on one page: the
        plan says so, the result starts with exactly the pages that have them (how often, the words around them),
        each of those knots sparkles on the web in the panel and on SPHERE, and the file starts with every page and
        snippet. A word on no page says so. The silk ledger only counts, and nothing more is remembered."""
        H.reset_settings(crawlDelayMs=150)
        self.panel_in_front()
        host = urllib.parse.urlparse(H.base).netloc
        origin = "%s://%s" % (urllib.parse.urlparse(H.base).scheme, host)
        sp = None
        try:
            H.js("window.spider.webMemory.forget(%s)" % json.dumps(origin))
            H.go("crawl", H.base + "/garden/", pages=16, find='lake, "seed swap"')
            H.wait_card("plan")
            self.until(lambda: 'Looking for "lake", "seed swap" on every page it reads, the way Ctrl+F looks on one page' in H.js("document.body.innerText"), 5, "the plan's Look for line")
            H.press("Run")
            st = H.wait(lambda s: s["result"] is not None, 120, "result")
            res = st["result"]
            self.assertEqual(res["title"], "Found on 4 of 16 pages")
            lines = res["text"].split("\n")
            self.assertRegex(lines[0], r'^Found "lake", "seed swap" on 4 of 16 pages read \(\d+ times\)$')
            stars = [l for l in lines if l.startswith("✦ ")]
            self.assertEqual([re.sub(r" \(.*$", "", l[2:]) for l in stars], ["Lakeside Garden Club", "Events", "Seed swap", "Harvest supper"], stars)
            # (the start page: its heading, then five times its line: "The Lakeside Garden Club meets ... by the lake")
            self.assertRegex(res["text"], r"✦ Lakeside Garden Club \(11 times\)\n    «Lake»side Garden Club The «Lake»side Garden Club meets every second…\n    …Saturday by the «lake»\.")
            self.assertRegex(res["text"], r"✦ Harvest supper \(4 times\)\n    [^\n]*in the hall by the «lake»\.")
            self.assertRegex(res["text"], r"• Roses\b", "every page read is still listed")
            # the file starts with where
            f = H.js("window.spider.lastFile().text")
            self.assertRegex(f, r'^LOOKED FOR: "lake", "seed swap"\nFOUND ON 4 OF 16 PAGES READ \(\d+ TIMES\)\n\nURL: %s/garden/\nTITLE: Lakeside Garden Club\nFOUND: "lake" 11 times\n  «Lake»side Garden Club The «Lake»side' % re.escape(H.base))
            head = f.split("=" * 70)[0]
            self.assertIn('FOUND: "seed swap" 1 time', head)
            self.assertEqual(re.findall(r"^URL: (.*)$", head, re.M), [H.base + u for u in ("/garden/", "/garden/events", "/garden/events/spring", "/garden/events/autumn")],
                             "only the pages where it was found head the file, in the order read")
            # the web: those four knots sparkle (the panel and SPHERE), and the line under the web says what was looked for
            end = self.until(lambda: (lambda w: w if w and w["status"] == "DONE" and not w["walking"] and not w["settling"] else None)(H.js("window.spider.web()")),
                             15, "the web finished")
            self.assertEqual(end["find"], ["lake", "seed swap"])
            self.assertEqual(len(end["found"]), 4)
            self.assertEqual(end["founds"], 4, "each sparkled once as it was found")
            self.assertEqual(end["foundWords"], '"lake", "seed swap" found on 4 pages')
            urls = H.js("(() => { const v = window.spider.webView(); return v.web.foundPages().map((k) => k.url); })()")
            self.assertEqual(sorted(u.replace(H.base, "") for u in urls), ["/garden/", "/garden/events", "/garden/events/autumn", "/garden/events/spring"])
            chg = H.js("(document.querySelector('#web_chg') || {}).textContent || ''")
            self.assertIn('Looked for: "lake", "seed swap" found on 4 pages', chg)
            self.assertIn("has what you looked for", chg)
            board = self.web_board()
            self.assertIn('"lake", "seed swap" found on 4 pages', board["sum"])
            sp = self.sphere_tab(open_one=True)
            got = self.until(lambda: (lambda w: w if w and w["status"] == "DONE" else None)(sp.js("window.sphere.state().web")), 20, "SPHERE's web")
            self.assertEqual(got.get("found") and len(got["found"]), 4, "SPHERE sparkles the same knots")
            self.assertIn('found on 4 pages', sp.js("(document.querySelector('#w_chg') || {}).textContent || ''"))
            # the ledger counts, never words
            # (only this read's own lines: earlier tasks' own words, such as "12 Lake Road", are theirs; the full lab run found that)
            said = silk_text(H.silk_lines()[-60:]).split("\n")
            found = [l for l in said if " FOUND " in l]
            self.assertTrue(found and found[-1].endswith("FOUND 4 of 16 pages (2 things looked for)"), found[-3:])
            tid = re.search(r"TASK (T-\d+) FOUND", found[-1]).group(1)
            mine = [l for l in said if re.search(r"\b%s\b" % re.escape(tid), l)]
            self.assertGreaterEqual(len(mine), 3, mine)
            self.assertTrue(any(" START mode=crawl " in l and "look-for=2" in l for l in mine), mine)
            self.assertFalse(any("lake" in l.lower() or "seed swap" in l.lower() for l in mine), mine)
            # a word on no page
            self.panel_in_front()
            H.go("crawl", H.base + "/garden/", pages=4, find="xylophone")
            H.wait_card("plan")
            H.press("Run")
            st = H.wait(lambda s: s["result"] is not None and s["result"]["title"] != "Found on 4 of 16 pages", 60, "the second read")
            self.assertEqual(st["result"]["title"], "Read 4 pages: not found")
            self.assertTrue(st["result"]["text"].startswith('"xylophone": not found on any of the 4 pages read'))
            self.assertTrue(H.js("window.spider.lastFile().text").startswith('LOOKED FOR: "xylophone"\nNOT FOUND ON ANY OF THE 4 PAGES READ'))
            # and a read that looks for nothing is as it was
            H.go("crawl", H.base + "/garden/", pages=3)
            H.wait_card("plan")
            H.press("Run")
            st = H.wait(lambda s: s["result"] is not None and s["result"]["title"] == "Read 3 pages", 60, "the plain read")
            self.assertFalse(H.js("window.spider.lastFile().text").startswith("LOOKED FOR"))
            self.assertNotIn("Looked for", H.js("(document.querySelector('#web_chg') || {}).textContent || ''"))
        finally:
            if sp:
                try:
                    sp.close()
                except Exception:
                    pass
            H.js("window.spider.webMemory.forget(%s)" % json.dumps(origin))
            H.reset_settings()

    def page_card_box(self, page):
        """Where Spider's card on the page is (it is in a closed shadow root: found through the debugger)."""
        doc = page.call("DOM.getDocument", {"depth": -1, "pierce": True})
        found = []

        def walk(n, inside):
            d = dict(zip(n.get("attributes", [])[::2], n.get("attributes", [])[1::2]))
            if inside and n.get("nodeName") == "DIV" and d.get("class", "").split()[:1] == ["card"]:
                found.append(n["nodeId"])
            for c in n.get("children", []):
                walk(c, inside)
            for c in n.get("shadowRoots", []):
                walk(c, True)
        walk(doc["root"], False)
        for nid in found:
            try:
                q = page.call("DOM.getBoxModel", {"nodeId": nid})["model"]["border"]
                return {"x0": q[0], "y0": q[1], "x1": q[4], "y1": q[5]}
            except Exception:
                pass
        return None

    def test_98zg_the_page_spider_says_it_waits_at_every_speed_and_size_and_with_less_motion(self):
        """6.5.4 (the owner's notes: check speed, size and less motion without hiding what Spider is doing). While Spider
        asks before a step, at Pace and 50%, at Show and 250%, and with Less motion: the spider stands by the thing with
        its question mark wholly on the screen and says it waits for you (with Less motion too: 6.5.3 said "standing
        still"), Spider's card is clear of the bubble, and the spider never takes a click: what is under it gets it."""
        try:
            for name, kw, size in (("Pace, 50%", dict(pageSpiderSpeed="pace", pageSpiderSize=50), 11),
                                   ("Show, 250%", dict(pageSpiderSpeed="show", pageSpiderSize=250), 55),
                                   ("Less motion", dict(reduceMotion=True), 22)):
                H.reset_settings(learn=False, replay=False, logLevel="verbose", **kw)
                page = self.work("/shop")
                vw, vh = page.js("[innerWidth, innerHeight]")
                page.js("window.__hits = []; addEventListener('click', (e) => __hits.push([e.isTrusted, e.target.id || e.target.tagName]), true); true")
                H.go("do", "Sign me up for the newsletter with bob@example.com")
                for k in range(2):
                    H.wait_card("approve")
                    w = self.until(lambda: (lambda w: w if w and w.get("mode") == "ask" and w.get("bubble") else None)(self.crawler_seen(page)),
                                   5, "%s: the spider asking" % name)
                    self.assertEqual((w["seen"], w["why"], w["state"]), ("waiting", "Spider waits for you", "waiting"), name)
                    self.assertEqual((w["size"], w["calm"]), (size, name == "Less motion"), name)
                    b = w["bubble"]
                    self.assertEqual(b["kind"], "ask", name)
                    self.assertTrue(b["x"] - b["w"] / 2 >= 0 and b["x"] + b["w"] / 2 <= vw and b["y"] - b["h"] / 2 >= 0 and b["y"] + b["h"] / 2 <= vh,
                                    "%s: the question mark is wholly on the screen: %r in %dx%d" % (name, b, vw, vh))
                    c = self.page_card_box(page)
                    self.assertIsNotNone(c, "%s: Spider's card on the page" % name)
                    self.assertTrue(b["x"] + b["w"] / 2 < c["x0"] or b["x"] - b["w"] / 2 > c["x1"] or b["y"] + b["h"] / 2 < c["y0"] or b["y"] - b["h"] / 2 > c["y1"],
                                    "%s: the card is clear of the bubble: %r, %r" % (name, b, c))
                    # a real click right on the spider: the page gets it
                    n = len(page.js("__hits"))
                    for t in ("mousePressed", "mouseReleased"):
                        page.call("Input.dispatchMouseEvent", {"type": t, "x": w["x"], "y": w["y"], "button": "left", "clickCount": 1})
                    hit = self.until(lambda: (lambda h: h[n] if len(h) > n else None)(page.js("__hits")), 5, "%s: the click" % name)
                    self.assertTrue(hit[0], name)
                    self.assertNotEqual(hit[1], "spider-crawler-host", "%s: the spider took a click" % name)
                    if k == 0:
                        H.press("Allow")
                    else:
                        H.overlay_click(page, "allow")
                st = H.wait(lambda s: s["result"] is not None, 60, "a result")
                self.assertEqual(st["result"]["title"], "Done", name)
                self.assertIn("Thanks for subscribing, bob@example.com", page.js("document.body.innerText"), name)
                H.wait_idle()
        finally:
            H.reset_settings()

    def test_98zh_an_answer_the_reader_cannot_see_is_looked_for_with_a_picture(self):
        # 6.5.5: an AI website that draws its answer inside a shadow root. The browser's innerText, which Spider's reader
        # uses, leaves it out: before 6.5.5 Spider waited the whole longest wait for 0 characters (240 s as it ships).
        def run(ai, how, timeout):
            H.settings(ais=[ai, "planner"], brain=ai, learn=False, replay=False, readerMissed=how, answerTimeout=timeout)
            n0 = len(H.silk_lines())
            since = H.js("new Date().toISOString()")          # the panel keeps its last 300 log lines: pick by time
            self.work("/store")
            t0 = time.time()
            H.go("do", "Find the price of the blue widget")
            H.wait_card("approve", timeout=timeout + 60)
            first = time.time() - t0
            H.press("Allow + trust this task")
            st = H.wait(lambda s: s["result"] is not None, 90, "result")
            self.assertIn("$19", st["result"]["text"])
            text = "\n".join(H.silk_lines()[n0:])
            saw = [l for l in H.js("window.spider.state()")["log"] if l["icon"] == "🔍" and l["at"] >= since]
            return first, text, saw

        try:
            # 1. As Spider ships ("Say so"): the site stops writing, Spider looks deeper at once, says how much the page
            #    shows and where, with a picture, marks the AI on the board, and the next AI does the task.
            first, text, saw = run("shadow", "say", 120)
            sys.stderr.write("\n  [98zh] Say so: the first card came %.1f s after the task started (the whole wait: 120 s)\n" % first)
            self.assertLess(first, 40, "no longer the whole wait (120 s here)")
            self.assertRegex(text, r"SAW fp=[0-9a-f]{16} ai=shadow reader saw nothing \(the site stopped writing \d+s ago\): the page shows \d+ new chars in a shadow root; picture=yes")
            self.assertRegex(text, r"AMBIGUOUS fp=[0-9a-f]{16} ai=shadow reader saw nothing \d+s after sending, the site stopped writing \d+s ago; not resent")
            self.assertIn("BRAIN now planner", text)
            self.assertNotRegex(text, r"SAW [^\n]*action", "the ledger says how much, never the page's text")
            self.assertEqual(len(saw), 1, saw)
            self.assertRegex(saw[0]["text"], r'^Shadow: the reader saw nothing, but the page shows \d+ new characters inside a part of the page the reader does not look into \(a shadow root\): "[^"]*\{"action":')
            pics = {p["id"]: p for p in H.js("window.spider.pics()")}
            self.assertTrue(pics[saw[0]["pic"]]["jpeg"])
            self.assertGreater(pics[saw[0]["pic"]]["size"], 5000)
            # the picture in the log line, bigger on a click, gone on the next
            self.assertTrue(H.js("!!document.querySelector('#log li:last-of-type img.logpic, #log li img.logpic')"))
            H.js("[...document.querySelectorAll('#log li img.logpic')].pop().click(); true")
            self.assertTrue(H.js("!!document.querySelector('.lightbox img')"))
            H.js("document.querySelector('.lightbox').click(); true")
            self.assertFalse(H.js("!!document.querySelector('.lightbox')"))
            # the board: "no answer" from Shadow with the eye, the words at AI and the picture under them
            mv = [m for m in H.js("window.spider.movesList(300)") if m.get("saw")]
            self.assertEqual([(m["act"], m["who"], m["saw"]["where"], m["saw"]["used"], m["saw"]["pic"]) for m in mv[-1:]],
                             [("noanswer", "Shadow", "shadow", False, saw[0]["pic"])])
            M = H.js("window.spider.moves()")
            self.assertRegex(M["log"]["sawLine"], r"^The reader saw nothing 1× this task \(Shadow: \d+ new characters in a shadow root, not taken, with a picture\)\.$")
            self.assertIn("Shadow:noanswer", M["log"]["whos"]["ai"])
            H.js("document.querySelector('#moves').scrollIntoView(); true")
            time.sleep(0.4)
            H.js("(() => { const c = document.querySelector('#mv_canvas'), b = c.getBoundingClientRect(), p = window.spider.moves().stations.ai;"
                 " c.dispatchEvent(new MouseEvent('click', { clientX: b.left + p.x, clientY: b.top + p.y, bubbles: true })); return true; })()")
            M = H.js("window.spider.moves()")
            self.assertEqual(M["pick"], "ai")
            self.assertIn("The reader saw nothing 1× this task", M["info"])
            self.assertTrue(H.js("!!document.querySelector('#mv_info img.mvpic')"))

            # 2. "Use it": the answer is taken from a web component's closed shadow root, and no other AI is needed
            first, text, saw = run("closed", "use", 120)
            sys.stderr.write("\n  [98zh] Use it: the first card came %.1f s after the task started\n" % first)
            self.assertLess(first, 30)
            self.assertRegex(text, r"GOT fp=[0-9a-f]{16} ai=closed chars=\d+ sha=[0-9a-f]{16} secs=\d+ via=deep-shadow \(the reader saw nothing: the site stopped writing \d+s ago; Keeper's setting readerMissed=use\)")
            self.assertNotIn("BRAIN now", text)
            self.assertNotIn("AMBIGUOUS", text)
            self.assertTrue(saw and all(re.match(r"^Closed: the reader saw nothing, so Spider took the \d+ characters the page shows inside a part of the page the reader does not look into \(a shadow root\)", l["text"]) for l in saw), saw)
            mv = [m for m in H.js("window.spider.movesList(300)") if m.get("saw")]
            self.assertEqual((mv[-1]["act"], mv[-1]["who"], mv[-1]["saw"]["used"]), ("answer", "Closed", True))

            # 3. "Don't look": the wait as before 6.5.5, with no look and no picture
            first, text, saw = run("shadow", "off", 12)
            self.assertGreaterEqual(first, 12)
            self.assertRegex(text, r"AMBIGUOUS fp=[0-9a-f]{16} ai=shadow timeout after 12s, partial 0 chars; not resent")
            self.assertNotIn("SAW fp=", text)
            self.assertEqual(saw, [])
        finally:
            H.settings()

    def test_98zi_the_maps_helper_and_mission_control_blink_on_each_real_message(self):
        # 6.5.5 (IDEAS 324, 325): the owner's bay map. The Helper blinks on each real message one of Spider's pages
        # sends it, and on the answer, along the line to the part of this PC it is for; Mission Control blinks on
        # each real check from the Debug page. Nothing blinks without one.
        H.js("window.spiderBay.open('map'); document.querySelector('details[data-sec=\"map\"]').scrollIntoView(); true")
        time.sleep(0.6)
        m0 = H.js("window.spider.bayMap()")
        self.assertIsNotNone(m0, "the map is open")
        time.sleep(1.2)
        self.assertFalse(H.js("window.spider.bayMap()")["blinking"], "nothing blinks without a message")
        try:
            # 1. the panel asks the helper: out along the panel's line, back with the answer
            H.js("window.spider.engine.helper.call('ping', {}).then(() => true)")
            H.js("window.spider.engine.helper.call('scripts.list', {}).then(() => true)")
            m = H.js("window.spider.bayMap()")
            self.assertTrue(m["blinking"])
            new = m["trail"][-4:]
            self.assertEqual([(x["op"], x["dir"], x["page"], x["path"]) for x in new], [
                ("ping", "out", "panel.html", "panel>helper"), ("ping", "in", "panel.html", "helper>panel"),
                ("scripts.list", "out", "panel.html", "panel>helper helper>python"), ("scripts.list", "in", "panel.html", "python>helper helper>panel")])
            self.assertTrue(all(x["ok"] is not False for x in new))
            self.assertEqual(m["blinked"] - m0["blinked"], 4)
            self.assertEqual(m["said"]["last"]["op"], "scripts.list")
            # an answer that went wrong blinks red
            H.js("window.spider.engine.helper.call('no.such.thing', {}).then(() => true, () => true)")
            bad = H.js("window.spider.bayMap()")["trail"][-1]
            self.assertEqual((bad["op"], bad["dir"], bad["ok"]), ("no.such.thing", "in", False))
            time.sleep(1.2)
            self.assertFalse(H.js("window.spider.bayMap()")["blinking"], "a blink lasts under a second")
            # 2. another page with its own line to the helper (the Python workbench): its messages blink too, without the panel's line
            wb = H.own_page("workbench.html", ready="document.readyState === 'complete'")
            try:
                for _ in range(40):
                    m = H.js("window.spider.bayMap()")
                    if m["said"]["pages"].get("workbench.html", 0) >= 2:
                        break
                    time.sleep(0.25)
                ws = [x for x in m["trail"] if x["page"] == "workbench.html"]
                self.assertIn(("scripts.list", "out", "helper>python"), [(x["op"], x["dir"], x["path"]) for x in ws])
                self.assertIn(("runs.list", "in", "python>helper"), [(x["op"], x["dir"], x["path"]) for x in ws])
            finally:
                wb.close()
            # 3. Mission Control: a check that is answered (the lab's test site), then one that is not
            for url, ok in ((H.base + "/", True), ("http://127.0.0.1:9/", False)):
                H.settings(missionControlUrl=url, missionControlCheck=True)
                n0 = H.js("window.spider.bayMap()")["blinked"]
                t0 = H.js("Date.now()")
                dp = H.own_page("debug.html")
                try:
                    for _ in range(60):
                        m = H.js("window.spider.bayMap()")
                        if m["mc"] and m["mc"]["at"] >= t0 and m["blinked"] > n0:
                            break
                        time.sleep(0.25)
                    self.assertEqual(m["mc"]["ok"], ok, m["mc"])
                    # (6.6: the Debug page also asks the panel "Who am I" as it opens, so the helper's real answers can
                    # come after the check: the check's own line is the newest Mission Control one, not always the newest)
                    self.assertEqual([x["path"] for x in m["trail"] if x["id"] == "mc"][-1], "pages2>mc mc>pages2")
                finally:
                    dp.close()
            # 4. the words: click the Helper, then Mission Control
            H.js("window.spider.engine.helper.call('ping', {}).then(() => true)")
            def click(at):
                H.js("(() => { const c = document.querySelector('canvas.bay-map'), b = c.getBoundingClientRect();"
                     " c.dispatchEvent(new MouseEvent('click', { clientX: b.left + %f, clientY: b.top + %f, bubbles: true })); return true; })()" % (at["x"], at["y"]))
                return H.js("document.querySelector('#bay_mapinfo').innerText")
            at = H.js("window.spider.bayMap()")["at"]
            words = click(at["helper"])
            # (every page that talked to the helper is counted, most first: SPHERE too when an earlier test left it open)
            self.assertRegex(words, r"Messages since this panel opened: \d+ \([^()]*\), \d+ with no good answer\. Last: ping, answered in \d+ ms \(")
            pages = re.search(r"Messages since this panel opened: \d+ \(([^()]*)\)", words).group(1).split(", ")
            self.assertTrue(any(re.fullmatch(r"the panel \d+", x) for x in pages) and any(re.fullmatch(r"the Python workbench \d+", x) for x in pages), pages)
            words = click(at["mc"])
            self.assertRegex(words, r"No answer at the last check")
            self.assertRegex(words, r"Last check from the Debug page: no answer \(")
            # the key says what a blink is
            self.assertIn("one real message to the helper", H.js("document.querySelector('.bay-key').innerText"))
        finally:
            H.settings()

    def test_98zj_the_board_shows_each_wait_for_the_page_and_closes_it_when_the_page_settles(self):
        # 6.5.5 (IDEAS 326, 327): Spider waits for the page to settle after each step, never a fixed time (since 4.3).
        # The board's Page shows each wait and snaps it shut the moment the page settles; SPHERE's board counts the same.
        H.reset_settings()
        H.settings(learn=False, replay=False)
        sp = self.sphere_tab(open_one=True)
        self.work("/store")
        H.go("do", "Find the price of the blue widget")      # two clicks, each to a new page
        H.wait_card("approve")
        self.press_until_idle("Allow")
        self.assertIn("$19", H.state()["result"]["text"])
        M = H.js("window.spider.moves()")
        S = M["log"]["settles"]
        self.assertGreaterEqual(S["n"], 2, S)                 # each step waited for its page
        self.assertEqual(S["timeouts"], 0, S)
        self.assertFalse(S["open"])
        self.assertLess(S["avgEarly"], 3000, S)
        self.assertRegex(M["log"]["settleLine"], r"^The page settled \d+× after a step, on average after [\d.]+ s \(the longest [\d.]+ s\): "
                         r"Spider went on as soon as it did, never after a fixed time\.$")
        if not M["hidden"]:
            self.assertGreaterEqual(M["snapsRun"], 1, "the ring snapped shut on the board")
        self.assertFalse(M["settling"])
        # click Page: its words say it
        H.js("document.querySelector('#moves').scrollIntoView(); true")
        time.sleep(0.4)
        H.js("(() => { const c = document.querySelector('#mv_canvas'), b = c.getBoundingClientRect(), p = window.spider.moves().stations.page;"
             " c.dispatchEvent(new MouseEvent('click', { clientX: b.left + p.x, clientY: b.top + p.y, bubbles: true })); return true; })()")
        info = H.js("window.spider.moves()")["info"]
        self.assertIn("The page settled %d× after a step" % S["early"], info)
        # SPHERE's board counted the same waits
        got = self.until(lambda: (lambda m: m if m and m["log"]["settles"]["n"] >= S["n"] else None)(sp.js("window.sphere.state().moves")), 10, "SPHERE's count")
        self.assertEqual((got["log"]["settles"]["n"], got["log"]["settles"]["early"]), (S["n"], S["early"]))

    def test_98zk_one_swarm_task_stops_on_its_own_row_and_the_others_carry_on(self):
        """6.6: the ■ on a swarm task's row stops only that task, or skips it before it starts; the
        other tasks carry on, its turn goes to the next task, and the swarm ends done, saying which
        tasks you stopped (STOP still stops them all: test 98s)."""
        auto = {"approve" + k: "auto" for k in ("Ordinary", "Send", "Money", "Agree")}
        H.reset_settings(learn=False, replay=False, swarmMax=2, **auto)
        sp = self.sphere_tab(open_one=True)
        self.work("/shop")
        n0 = len(H.silk_lines())
        H.go("swarm", "wait 40 seconds\nwait 40 seconds\nopen %s/store?sw=8, then click Products\nwait 40 seconds" % H.base)
        # (this swarm's own four rows: an earlier test's swarm can still be in the state for a moment; test 98s ends with
        # the same four tasks, stopped, so a row with an ending is never this swarm's)
        H.wait(lambda s: len(s.get("swarm") or []) == 4 and sum(1 for r in (s.get("swarm") or []) if r.get("tid")) >= 2
               and not any(r.get("status") for r in (s.get("swarm") or [])), 60, "two workers going")
        rows = H.state().get("swarm") or []
        btn = lambda n: "document.querySelector('#sw_rows .swstop[data-n=\"%d\"]')" % n
        try:
            # the fourth waits for a free worker: skip it
            self.assertEqual(rows[3]["state"], "queued", rows[3])
            self.assertEqual(H.js("%s.title" % btn(4)), "Skip #4: it will not start; the other tasks carry on")
            H.js("%s.click(); true" % btn(4))
            H.wait(lambda s: "Skipped" in ((s.get("swarm") or [{}] * 4)[3].get("cap") or ""), 10, "the fourth to be skipped")
            # stop the first while it waits: the second carries on, the third takes the first's turn
            self.assertEqual(H.js("%s.title" % btn(1)), "Stop only #1; the other tasks carry on")
            t0 = time.time()
            H.js("%s.click(); true" % btn(1))
            st = H.wait(lambda s: (s.get("swarm") or [{}])[0].get("status") == "STOPPED", 15, "the first to stop")
            self.assertLess(time.time() - t0, 12)
            rows = st["swarm"]
            self.assertFalse(rows[1].get("status"), "the second carries on: %r" % rows[1])
            self.assertTrue(H.busy())
            st = H.wait(lambda s: (s.get("swarm") or [{}] * 3)[2].get("status") == "DONE", 60, "the third to run in the first one's place")
            self.assertFalse(st["swarm"][1].get("status"), "the second still carries on: %r" % st["swarm"][1])
            # from afar: "stop 9" and "stop 3" stop nothing (no such task; already done)...
            cmd = lambda t: H.js("window.spider.remoteCommand(%s, 'page')" % json.dumps(t))
            self.assertEqual(cmd("stop 9"), "The swarm has no task #9 (it has 4); nothing was stopped (stop alone stops them all).")
            self.assertEqual(cmd("stop 3"), "Task #3 of the swarm has already finished; nothing else was stopped (stop alone stops them all).")
            self.assertTrue(H.busy())
            # ...and the ■ on SPHERE's line for worker #2 ("stop 2" from Spider's SPHERE page) stops only the second
            wb = "document.querySelector('#m_workers .wstop[data-n=\"2\"]')"
            self.until(lambda: sp.js("!!%s" % wb), 15, "SPHERE's stop button for worker #2")
            self.assertEqual(sp.js("%s.title" % wb), "Stop only #2; the other tasks carry on")
            self.assertFalse(sp.js("!!document.querySelector('#m_workers .wstop[data-n=\"1\"]')"), "worker #1 has ended: no button")
            sp.js("%s.click(); true" % wb)
            self.until(lambda: sp.js("document.querySelector('#m_reply').textContent").startswith("Stopping only"), 10, "SPHERE's answer")
            self.assertEqual(sp.js("document.querySelector('#m_reply').textContent"),
                             "Stopping only task #2 of the swarm; the other tasks carry on (stop alone stops them all).")
            st = H.wait(lambda s: s["result"] is not None, 30, "the swarm to end")
            H.wait_idle(30)
            rows = st.get("swarm") or []
            self.assertEqual(st["result"]["title"], "Swarm done (3 stopped by you)", st["result"])
            self.assertIn("Stopped by you (the other tasks carried on)", st["result"]["text"])
            self.assertNotIn("Stopped by you: stopped by you", st["result"]["text"])
            self.assertEqual([r["status"] for r in rows], ["STOPPED", "STOPPED", "DONE", "STOPPED"], rows)
            self.assertEqual(rows[0]["result"]["title"], "Stopped by you")
            self.assertIn("stopped by you before it started", rows[3]["result"]["text"])
            self.assertFalse(rows[3].get("tid"), "the fourth never started")
            text = "\n".join(H.silk_lines()[n0:])
            sid = re.search(r"\|SWARM (S-\d+) START n=4 at_once=2\b", text).group(1)
            self.assertRegex(text, r"\|KEEPER\|DECISION\|SWARM %s #4 STOP_ONE by=you before_start :: the other tasks carry on" % sid)
            self.assertRegex(text, r"\|KEEPER\|DECISION\|SWARM %s #1 T-\d+ STOP_ONE by=you :: the other tasks carry on" % sid)
            self.assertRegex(text, r"\|KEEPER\|DECISION\|SWARM %s #2 T-\d+ STOP_ONE by=Spider's_SPHERE_page :: the other tasks carry on" % sid)
            self.assertRegex(text, r"\|SWARM %s END done=1 failed=0 stopped=3 by_you=3 :: #1 T-\d+ STOPPED, #2 T-\d+ STOPPED, "
                                   r"#3 T-\d+ DONE, #4 - STOPPED" % sid)
            log = "\n".join(e["text"] for e in st["log"])
            self.assertIn("#4 skipped: stopped by you before it started. The other tasks carry on.", log)
            self.assertIn("#1 stopped by you. The other tasks carry on.", log)
            self.assertEqual(H.js("document.querySelectorAll('#sw_rows .swstop').length"), 0, "no ■ once the swarm has ended")
            # each row's end is said once (not "Stopped by you: stopped by you (...)", not "Done: Done by ...")
            caps = H.js("[...document.querySelectorAll('#sw_rows .swcap')].map((x) => x.textContent)")
            self.assertEqual(caps[0], "Stopped by you (the other tasks carried on)", caps)
            self.assertEqual(caps[1], "Stopped by you (the other tasks carried on)", caps)
            self.assertEqual(caps[3], "Stopped by you before it started (the other tasks carried on)", caps)
            for c in caps:
                self.assertNotRegex(c, r"(?i)^(done|stopped by you|stopped|problem): \1\b", caps)
            # a worker with no picture yet (a wait, on no page) shows its reason, not a broken-picture sign
            self.assertEqual(H.js("(() => { const f = document.createElement('figure'), i = document.createElement('img'); f.className = 'swtile';"
                                  " f.append(i); document.querySelector('#sw_wall').append(f); const v = getComputedStyle(i).visibility; f.remove(); return v; })()"),
                             "hidden")
        finally:
            self.close_swarm_windows(rows)
        H.reset_settings()

    def test_98zl_who_am_i_reads_this_spider_back_from_its_files_and_names_a_changed_one(self):
        """6.6: the Debug page's Who am I reads back which Spider this is from its files, not a label:
        the version (manifest and file list), this copy's ID and how it was loaded, every file Chrome
        loaded against FILES.json, the helper's version, folder and own files, and the Spider copies
        that called it. A changed or missing file is named, another copy is seen, and the self-test
        "files" proves it. 6.6.1: also the folder the browser loaded it from and its profile folder (read
        from the browser's own profile files), and the Auto Clicker's pairing."""
        from tests.test_helper import Channel
        H.reset_settings()
        man = H.js("chrome.runtime.getManifest().version")
        ext_id = H.js("chrome.runtime.id")
        with open(os.path.join(EXT, "FILES.json"), encoding="utf-8") as f:
            listed = json.load(f)
        n, nh = listed["count"], len(listed["helperFiles"])
        # 6.6.1: where the browser loaded Spider from: Chrome writes it into the profile's Preferences a few seconds after it starts
        prof = os.path.join(H.tmp, "prof")
        prefs = os.path.join(prof, "Default", "Preferences")
        self.until(lambda: os.path.exists(prefs) and ext_id in read_text(prefs), 60, "Chrome's own record of this Spider")
        dp = H.own_page("debug.html")
        try:
            got = lambda: dp.js("(() => { const w = window.spiderDebug && window.spiderDebug.who(); "
                                "return w && w.report.helper && w.report.helper.state !== 'off' ? w : null; })()")
            w = self.until(got, 40, "Who am I on the Debug page")
            lines = dict((k, v) for k, v in w["lines"][:4])
            self.assertEqual(w["verdict"]["tone"], "good", w["verdict"])
            self.assertEqual(w["verdict"]["line"], "This is Spider %s, whole: every file as it shipped, with helper %s." % (man, listed["helper"]))
            self.assertEqual(lines["Version"], "%s (manifest.json and the file list agree)" % man)
            self.assertEqual(lines["This copy"].split(" · ")[:2], ["Extension ID %s" % ext_id, "loaded unpacked (Load unpacked: a folder on this PC)"])
            self.assertRegex(lines["Its files"], r"^%d of %d match %s's list\. \(checked in [\d.]+ s\)$" % (n, n, re.escape(man)))
            self.assertEqual(lines["Loaded from"], '%s · loaded from the command line · profile folder "Default" in the folder this browser was started with (%s). '
                             "(Read by the helper from the browser's own profile files.)" % (EXT, prof))
            rest = w["lines"][4:]
            self.assertEqual([k for k, v in rest], ["The helper", "Its files", "Spider copies", "Auto Clicker"])
            self.assertRegex(rest[3][1], r"^Not paired: no pairing file at .+spider-session\.json\. In the Auto Clicker, its Chrome / Spider tab: Enable Spider direct\.$")
            self.assertRegex(rest[0][1], r"^Version %s · Python 3\.[\d.]+ · its folder .*helper$" % re.escape(listed["helper"]))
            self.assertEqual(rest[1][1], "%d of %d match Spider %s's list." % (nh, nh, man))
            self.assertEqual(rest[2][1], "Only this one has called the helper in the last 7 days (another copy is seen here only when it talks to the helper).")
            self.assertEqual(dp.js("document.querySelector('#who_verdict').className"), "who-verdict good")
            self.assertEqual(dp.js("document.querySelectorAll('#who_lines tr').length"), 8)
            # another Spider copy says hello to the helper (an older one, which does not say its version)
            other = Channel(H.ws)
            try:
                other.call("hello")
            finally:
                other.close()
            dp.js("document.querySelector('#who_again').click(); true")
            w = self.until(lambda: (lambda x: x if x and x["report"]["others"] else None)(got()), 30, "the other copy")
            self.assertEqual(w["verdict"]["tone"], "warn")
            self.assertEqual(w["verdict"]["line"], "Spider %s, with helper %s, but another Spider copy called the helper lately." % (man, listed["helper"]))
            self.assertRegex(w["lines"][6][1], r"^It answers this one \(%s\) and another one called it lately: abcdefghijklmnopabcdefghijklmnop "
                                               r"\(before 6\.6: its version unknown\), last \d+ s ago\. Two Spiders loaded at once" % ext_id)
            # a changed file and a missing one are named (a stand-in list: nothing on disk is touched)
            bent = json.loads(json.dumps(listed))
            bent["files"]["lib/util.js"] = "0" * 16
            bent["files"]["lib/not-here.js"] = "1" * 16
            bent["count"] = n + 1
            r = H.js("window.spider.whoAmI({ list: %s }).then((w) => ({ v: w.verdict, files: w.lines[3][1], f: w.report.files }))" % json.dumps(bent))
            self.assertEqual(r["v"]["tone"], "bad")
            self.assertTrue(r["v"]["line"].startswith("Mixed: 2 of its %d files are not as %s shipped them" % (n + 1, man)), r["v"])
            self.assertTrue(r["files"].startswith("%d of %d match %s's list; 1 differ (an older, newer or edited copy): lib/util.js; 1 missing: lib/not-here.js."
                                                  % (n - 1, n + 1, man)), r["files"])
            # the self-test "files" proves it (in a full lab run "Prove it" runs it with every other self-test)
            st = H.js("window.spider.selftest({ only: ['files'], interactive: false })", timeout=120)
            rec = [x for x in st["records"] if x.get("block") == "DBG-WHOAMI"]
            self.assertTrue(rec and rec[0].get("pass") is True, st["records"] if not rec else rec)
            self.assertIn("Spider %s: %d of %d match %s's list. The helper %s: %d of %d match Spider %s's list." % (man, n, n, man, listed["helper"], nh, nh, man),
                          rec[0]["detail"])
            self.assertIn(" Loaded from: %s · loaded from the command line · profile folder \"Default\"" % EXT, rec[0]["detail"])
            self.assertIn(" Auto Clicker: Not paired: no pairing file at ", rec[0]["detail"])
            # 6.6.1: and whole, to its last sentence (the zip test's longer folder cut it at 400 characters before)
            self.assertTrue(rec[0]["detail"].endswith(" In the Auto Clicker, its Chrome / Spider tab: Enable Spider direct."), rec[0]["detail"][-160:])
        finally:
            dp.close()
            try:
                os.remove(os.path.join(H.ws, "callers.json"))
            except OSError:
                pass

    def test_98zm_one_spider_shows_every_part_and_blinks_only_the_ones_that_really_talk(self):
        """6.6: the owner's bay, One Spider: every part of Caveman Focus around Spider on three rings (in
        Spider, talks to Spider, not joined yet), each with what proves it and the next step, and where its
        facts come from; a part blinks only when it really sends or answers; the owner's order of assembly
        is kept on this PC."""
        def info():   # the part's heading is one line, whatever the layout does to innerText
            return re.sub(r"\s*\n\s*·", " ·", H.js("document.querySelector('#one_info').innerText"))
        H.js("chrome.storage.local.remove('oneSpiderNext').then(() => true)")
        H.js("window.spiderBay.open('one'); document.querySelector('details[data-sec=\"one\"]').scrollIntoView(); true")
        st = self.until(lambda: (lambda x: x if x and x["drawn"] > 0 else None)(H.js("window.spiderBay.one()")), 10, "the board drawn")
        try:
            self.assertEqual(st["parts"], 23)
            time.sleep(1.0)
            st = H.js("window.spiderBay.one()")
            # only a part that really sent or answered blinks (the panel's own checks of Spider Desktop are real messages)
            self.assertTrue(set(st["blinking"]) <= set(st["heard"]), st)
            self.assertFalse(set(st["heard"]) - {"helper", "desknote", "clicker"}, "only the helper's parts talked so far: %r" % st["heard"])
            words = H.js("document.querySelector('#one_words').innerText")
            self.assertIn("23 parts of Caveman Focus: 5 in Spider, 5 talking to Spider, 1 held, 4 separate, 4 listed to join, 2 candidates, 2 missing.", words)
            self.assertEqual(H.js("[...document.querySelectorAll('#one_words .one-ring')].map((h) => h.textContent)"), ["In Spider", "Talks to Spider", "Not joined yet"])
            self.assertEqual(H.js("document.querySelectorAll('#one_words li').length"), 23)
            # a tap on the board picks a part: Mission Control, with what is known and where it comes from
            at = st["at"]["mc"]
            H.js("(() => { const c = document.querySelector('canvas.one-board'), b = c.getBoundingClientRect();"
                 " c.dispatchEvent(new MouseEvent('click', { clientX: b.left + %d, clientY: b.top + %d, bubbles: true })); return true; })()" % (at["x"], at["y"]))
            self.assertEqual(H.js("window.spiderBay.one()")["sel"], "mc")
            words_ = info()
            self.assertIn("Mission Control · Talks to Spider · host 0.56.0; the register says 0.54.0 (your notes, Dec 22)", words_)
            self.assertIn("Where this comes from: Your notes (Drive): Spider has not checked this itself.", words_)
            self.assertIn("Last heard: Not since this panel opened.", words_)
            self.assertIn("Next step: Make the register and the host agree (0.54.0 or 0.56.0)", words_)
            self.assertIn("Its settings: Connected apps", words_)
            # real traffic: the helper, the Auto Clicker through it, then the Debug page's check of Mission Control
            H.js("window.spider.engine.helper.call('ping', {}).then(() => true)")
            st = H.js("window.spiderBay.one()")
            self.assertIn("helper", st["blinking"])
            self.assertRegex(st["heard"]["helper"]["words"], r"^ping answered in \d+ ms$")
            H.js("window.spider.engine.helper.call('clicker.status', {}).then(() => true, () => true)")
            st = H.js("window.spiderBay.one()")
            self.assertRegex(st["heard"]["clicker"]["words"], r"^clicker\.status(: no good answer \(\d+ ms\)| answered in \d+ ms)$")
            H.settings(missionControlUrl=H.base + "/", missionControlCheck=True)
            dp = H.own_page("debug.html")
            try:
                st = self.until(lambda: (lambda x: x if "mc" in x["heard"] else None)(H.js("window.spiderBay.one()")), 20, "Mission Control heard")
                self.assertRegex(st["heard"]["mc"]["words"], r"^answered 200 in \d+ ms$")
            finally:
                dp.close()
            self.assertRegex(info(), r"Last heard: answered 200 in \d+ ms · \d+ s ago")
            time.sleep(1.2)
            self.assertNotIn("mc", H.js("window.spiderBay.one()")["blinking"], "a blink lasts under a second")
            # a part only the owner's notes know, and the owner's order of assembly (on this PC only)
            H.js("window.spiderBay.onePick('unified'); true")
            words_ = info()
            self.assertIn('Spider Unified · Separate · 1.3.0 "Whole-PC Eyes + Hands"; its map says 1.2.2 (a version conflict)', words_)
            self.assertNotIn("Last heard", words_, "a part that does not talk to Spider has no 'last heard'")
            H.js("document.querySelector('#one_info button[data-act=\"next\"]').click(); true")
            time.sleep(0.2)
            H.js("window.spiderBay.onePick('mc'); document.querySelector('#one_info button[data-act=\"next\"]').click(); true")
            time.sleep(0.3)
            st = H.js("window.spiderBay.one()")
            self.assertEqual(st["next"], ["unified", "mc"])
            self.assertTrue(st["words"].endswith("You chose to join next: Spider Unified, then Mission Control."), st["words"])
            self.assertEqual(H.js("chrome.storage.local.get('oneSpiderNext').then((g) => g.oneSpiderNext)"), ["unified", "mc"])
            self.assertIn("★ Joins next (#2): tap to take it off", info())
            self.assertIn("Spider Unified · Separate · 1.3.0", H.js("document.querySelector('#one_words li[data-part=\"unified\"]').innerText"))
            self.assertIn("★ joins next (#1)", H.js("document.querySelector('#one_words li[data-part=\"unified\"]').innerText"))
        finally:
            H.js("chrome.storage.local.remove('oneSpiderNext').then(() => true)")
            H.reset_settings()

    def test_98zn_millennium_colours_each_piece_as_prove_it_runs_and_says_what_needs_work(self):
        """6.6 (IDEAS 385, 399, 400, 434): during Prove it, MILLENNIUM colours each piece as its own result comes
        in, outlines the piece being tested and says which test runs; "Spider, which parts of you aren't
        working?" opens its Needs work view instead of a task; each red piece carries its next repair; a
        link to one piece opens it."""
        mill = H.b.new_tab("chrome-extension://%s/millennium.html" % H.ext)
        nonce = None
        try:
            self.until(lambda: mill.js("!!(window.millennium && window.millennium.state().envs.length)"), 15, "MILLENNIUM")
            # 1. Prove it, two tests: one runs (Who am I), one needs a click and is not run this time
            r = H.js("window.spider.selftest({only: ['files', 'replay'], interactive: false})", timeout=180)
            self.assertEqual((r["passed"], r["failed"], r["open"]), (1, 0, 1), r)
            lv = self.until(lambda: (lambda x: x if x and x["ended"] and x["saved"] else None)(mill.js("window.millennium.live()")), 20, "the run ended in MILLENNIUM")
            nonce = lv["nonce"]
            self.assertEqual((lv["env"], lv["of"], lv["passed"], lv["failed"], lv["open"]), ("lab", 2, 1, 0, 1))
            self.assertRegex(lv["words"], r"^Prove it finished on Lab: .*: 1 passed, 0 failed, 1 not run\. The colours below are saved\.")
            log = mill.js("window.millennium.liveLog()")
            steps = [(x["phase"], x.get("test"), x.get("block")) for x in log if x["phase"] in ("now", "rec")]
            self.assertEqual(steps[-4:], [("now", "files", None), ("rec", "files", "DBG-WHOAMI"), ("now", "replay", None), ("rec", "replay", "SKL-REPLAY")])
            now1, rec1, now2, rec2 = [x for x in log if x["phase"] in ("now", "rec")][-4:]
            self.assertEqual(now1["testing"], ["DBG-WHOAMI"], "the piece being tested is outlined")
            self.assertRegex(now1["words"], r"^Proving it on Lab: .*: test 1 of 2, now Who am I: .* \(DBG-WHOAMI\)\. So far: 0 passed, 0 failed\.")
            self.assertEqual((rec1["color"], rec1["tile"], rec1["testing"]), ("GREEN", "GREEN", []), "green the moment its result came in, before anything was saved")
            self.assertLess(rec1["at"], rec2["at"])
            self.assertEqual((rec2["color"], rec2["tile"]), ("YELLOW", "YELLOW"))
            self.assertEqual(now2["testing"], ["SKL-REPLAY"])
            st = mill.js("window.millennium.state()")
            self.assertEqual((st["env"]["id"], st["status"]["DBG-WHOAMI"], st["status"]["SKL-REPLAY"]), ("lab", "GREEN", "YELLOW"))
            mill.js("window.millennium.select('SKL-REPLAY'); true")
            self.assertIn("Next repair: Prove it on this PC and stay to click when it asks: its test needs your click.", mill.js("window.millennium.detailText()"))
            # 2. the question, in the panel: answered here, never a task; MILLENNIUM (the tab already open) shows what needs work
            tabs0 = len(H.b._http("/json/list"))
            starts0 = sum(" START " in l for l in H.silk_lines())
            H.go("do", "Spider, which parts of you aren't working?")
            nw = self.until(lambda: H.js("window.spider.state().needsWork"), 10, "the answer")
            self.assertRegex(nw["words"], r"^On Lab: .*(fail|not proven here yet).*\. First: [A-Z0-9-]+ \(")
            self.assertFalse(H.busy(), "no task started")
            self.assertEqual(sum(" START " in l for l in H.silk_lines()), starts0, "nothing new in the ledger: it was never a task")
            last = H.js("window.spider.state().log.slice(-1)[0]")
            self.assertEqual(last["icon"], "🧩")
            self.assertTrue(last["text"].startswith(nw["words"]) and last["text"].endswith("MILLENNIUM shows every one, each with its next repair."), last)
            self.until(lambda: mill.js("window.millennium.filter() === 'work'"), 10, "the Needs work view")
            self.assertLessEqual(len(H.b._http("/json/list")), tabs0, "the open MILLENNIUM tab was used, no new one")
            self.assertEqual(mill.js("location.hash"), "#needs-work")
            # 3. a red piece and its next repair (a made-up environment: three failures, one under another)
            H.js("""window.spider.records.addEvidence({id: 'needs-work-test', label: 'Needs work test', os: 'Test'}, [
                {block: 'UI-MILL', test: 'x', pass: false, detail: 'error: the board never drew'},
                {block: 'UI-LEGO', test: 'x', pass: false, detail: 'error: no bricks'},
                {block: 'PY-RUN', test: 'x', pass: false, detail: 'The helper is not set up.'}]).then(() => true)""")
            self.until(lambda: "needs-work-test" in mill.js("window.millennium.state()")["envs"], 10, "the test environment")
            self.assertTrue(mill.js("window.millennium.setEnv('needs-work-test')"))
            work = mill.js("window.millennium.work()")
            self.assertEqual(sorted(x["id"] for x in work if x["color"] == "RED"), ["PY-RUN", "UI-LEGO", "UI-MILL"])
            self.assertEqual([x["color"] for x in work[:3]], ["RED"] * 3, "failing first")
            byid = {x["id"]: x for x in work}
            self.assertEqual(byid["UI-LEGO"]["repair"], "First repair UI-MILL (MILLENNIUM evidence): it fails here too, and this piece stands on it.")
            self.assertEqual(byid["PY-RUN"]["repair"], "Set up the helper (Settings, Python helper: Install), then Prove it on this PC again.")
            words = mill.js("window.millennium.workWords()")
            self.assertRegex(words, r"^On Needs work test: 3 pieces fail \(red\) and \d+ are not proven here yet \(yellow\)\. First: ")
            self.assertIn("UI-LEGO", words)
            self.assertIn("→ First repair UI-MILL", mill.js("window.millennium.tileText('UI-LEGO')"), "the next repair is written on the red piece")
            mill.js("window.millennium.setFilter('all'); true")
            self.assertIn("→ Set up the helper", mill.js("window.millennium.tileText('PY-RUN')"), "on a red piece in every view")
            self.assertNotIn("→", mill.js("window.millennium.tileText('AG-PLAN')"), "a yellow piece carries it only in the Needs work view")
            # 4. a link to one piece (the One Spider board's "Its piece in MILLENNIUM")
            H.js("window.spiderBay.open('one'); true")
            self.until(lambda: H.js("window.spiderBay.one()"), 10, "the board")
            H.js("window.spiderBay.onePick('mc'); [...document.querySelectorAll('#one_info button')].find((b) => /Its piece in MILLENNIUM/.test(b.textContent)).click(); true")
            self.until(lambda: mill.js("location.hash") == "#piece=DBG-PAGE", 10, "the link")
            self.until(lambda: "DBG-PAGE" in mill.js("window.millennium.detailText()"), 10, "the piece picked")
            self.assertIn("Debug page", mill.js("window.millennium.detailText()"))
            # 5. with no MILLENNIUM open, the question opens one, already showing what needs work
            mill.close()
            mill = None
            H.go("do", "which parts of your system need work?")
            fresh = None
            for _ in range(60):
                for tg in H.b._http("/json/list"):
                    if tg.get("type") == "page" and tg.get("url", "").startswith("chrome-extension://%s/millennium.html#needs-work" % H.ext):
                        fresh = Page(H.b, tg)
                if fresh:
                    break
                time.sleep(0.25)
            self.assertIsNotNone(fresh, "a MILLENNIUM tab opened")
            mill = fresh
            self.until(lambda: mill.js("!!(window.millennium && window.millennium.filter() === 'work')"), 15, "the Needs work view, from the start")
            self.assertRegex(mill.js("window.millennium.workWords()"), r"^On .+: (every built piece is green|\d+ pieces? (fails?|is|are))")
        finally:
            # leave the lab's own evidence as it was: this run's records, and the made-up environment, go
            H.js("""chrome.storage.local.get('evidence').then((g) => { const all = g.evidence || {}; delete all['needs-work-test'];
                if (all.lab && %s) all.lab.records = all.lab.records.filter((r) => r.selftest !== %s);
                return chrome.storage.local.set({ evidence: all }); }).then(() => true)""" % (json.dumps(bool(nonce)), json.dumps(nonce or "")))
            H.js("document.querySelector('#result') && document.querySelector('#result').classList.add('hidden'); true")
            if mill:
                mill.close()

    def test_98zo_prove_one_piece_again_adds_to_the_results_and_brings_what_it_needs(self):
        """6.6.1 (IDEAS 485; seen in the 6.6 demo): MILLENNIUM's drawer proves one piece again. Only its check and the
        checks it needs run (a page check brings "tab" along), after the panel shows the plan and Run is pressed;
        the results add to the environment's results (the results shipped with Spider stay underneath), so every
        other piece keeps its colour; each evidence line says where it was earned; a busy panel says so and starts
        nothing; a piece no check covers says what proves it."""
        mill = H.b.new_tab("chrome-extension://%s/millennium.html" % H.ext)
        nonce = None
        try:
            self.until(lambda: mill.js("!!(window.millennium && window.millennium.state().envs.length)"), 15, "MILLENNIUM")
            self.assertTrue(mill.js("window.millennium.setEnv('lab')"))
            st0 = mill.js("window.millennium.state()")
            shipped = len(json.load(open(EVIDENCE, encoding="utf-8"))["records"])
            self.assertEqual(st0["shipped"], shipped, "the results shipped with Spider are all there, whatever this browser ran")
            if st0["records"] > shipped:
                self.assertEqual(mill.js("window.millennium.source()"), "this browser, over the results shipped with Spider")
            # 1. the plan, in the drawer; a piece no check covers says what proves it
            plan = mill.js("window.millennium.againPlan('BR-CLICK')")
            self.assertEqual((plan["only"], plan["brought"]), (["tab", "click"], ["tab"]))
            mill.js("window.millennium.select('BR-CLICK'); true")
            words = mill.js("window.millennium.detailText()")
            self.assertIn("PROVE THIS PIECE AGAIN", words.upper())
            self.assertIn(plan["words"] + " Every other piece keeps the result it has.", words)
            self.assertIn("from the lab run shipped with Spider", words, "the shipped result says where it was earned")
            mill.js("window.millennium.select('UI-ONE'); true")
            self.assertIn("No Prove it check covers this piece yet: its proof is the lab's own test, shipped with Spider.", mill.js("window.millennium.detailText()"))
            # 2. a busy panel says so, and nothing starts
            H.js("window.spider.engine.busy = true; true")
            try:
                self.assertTrue(mill.js("window.millennium.proveAgain('BR-CLICK')"))
                self.until(lambda: mill.js("window.millennium.againSaid()") == "Spider is busy with a task or a test: press this again when it finishes.", 10, "busy, said")
                self.assertIsNone(H.state()["waiting"], "no plan card")
            finally:
                H.js("window.spider.engine.busy = false; true")
            # 3. the real thing: the plan first, then only the two checks
            self.assertTrue(mill.js("window.millennium.proveAgain('BR-CLICK')"))
            c = H.wait_card("plan", 20)["waiting"]
            self.assertEqual(c["title"], "Prove BR-CLICK again")
            self.assertEqual(c["lines"][0], plan["words"])
            self.assertIn("Adds to MILLENNIUM: each piece keeps its newest result, and every piece not tested now keeps the one it has", c["lines"])
            self.until(lambda: mill.js("window.millennium.againSaid()") == "Its plan is in the Spider panel: press Run there. The colours here follow the run.", 10, "the plan, said")
            H.press("Run")
            lv = self.until(lambda: (lambda x: x if x and x["ended"] and x["saved"] and x["of"] == 2 else None)(mill.js("window.millennium.live()")), 120, "the two checks ran")
            nonce = lv["nonce"]
            ran = [x["test"] for x in mill.js("window.millennium.liveLog()") if x["phase"] == "now" and x.get("nonce") == nonce]
            self.assertEqual(ran, ["tab", "click"])
            self.assertEqual((lv["passed"], lv["failed"]), (2, 0), lv)
            st1 = self.until(lambda: (lambda x: x if x["records"] == st0["records"] + 2 else None)(mill.js("window.millennium.state()")), 15, "two results added")
            self.assertEqual(st1["shipped"], shipped, "nothing shipped was replaced")
            self.assertEqual((st1["status"]["BR-TAB"], st1["status"]["BR-CLICK"]), ("GREEN", "GREEN"))
            down = set(mill.js("window.millennium.chain('BR-TAB').down.concat(window.millennium.chain('BR-CLICK').down)"))
            changed = {k for k, v in st1["status"].items() if st0["status"].get(k) != v} - {"BR-TAB", "BR-CLICK"}
            self.assertEqual(changed - down, set(), "only the two pieces (and what stands on them) can change colour")
            self.assertEqual(mill.js("window.millennium.source()"), "this browser, over the results shipped with Spider")
            mill.js("window.millennium.select('BR-CLICK'); true")
            ev = mill.js("window.millennium.detailText()")
            first = ev.split("PASSED", 1)[1].split("\n")[0]
            self.assertRegex(first, r"^ just now · Spider [\d.]+ · test \"click\" · [\d.]+s · run in this browser$")
            self.assertIn("from the lab run shipped with Spider", ev, "the shipped result is still there, underneath")
            res = H.state()["result"]
            self.assertEqual(res["title"], "Proved BR-CLICK again")
            self.assertIn("BR-CLICK passed. All: 2 passed, 0 failed, 0 not run", res["text"])
        finally:
            H.js("window.spider.engine.busy = false; true")
            H.js("""chrome.storage.local.get('evidence').then((g) => { const all = g.evidence || {};
                if (all.lab && %s) all.lab.records = all.lab.records.filter((r) => r.selftest !== %s);
                return chrome.storage.local.set({ evidence: all }); }).then(() => true)""" % (json.dumps(bool(nonce)), json.dumps(nonce or "")))
            H.js("document.querySelector('#result') && document.querySelector('#result').classList.add('hidden'); true")
            mill.close()

    def test_98zp_each_piece_shows_its_code_line_by_line_and_prove_it_hashes_the_same_lines(self):
        """6.6.1 (IDEAS 381-384): MILLENNIUM's drawer shows where a piece's code is (file, name, lines and the start
        of their SHA-256), what that code touches with the permission it needs, and what proves the piece (its
        Prove it check and its lab tests, with their lines); Prove it's "source" check reads every one of those
        line ranges again from the files Chrome loaded and hashes them again. A named range opens into its lines,
        read from the file Chrome loaded, with its hash checked again."""
        mill = H.b.new_tab("chrome-extension://%s/millennium.html" % H.ext)
        nonce = None
        try:
            self.until(lambda: mill.js("!!(window.millennium && window.millennium.state().envs.length)"), 15, "MILLENNIUM")
            r = H.js("window.spider.selftest({only: ['source'], interactive: false})", timeout=120)
            self.assertEqual((r["passed"], r["failed"]), (1, 0), r)
            nonce = self.until(lambda: (lambda x: x["nonce"] if x and x["ended"] and x["saved"] else None)(mill.js("window.millennium.live()")), 20, "the run ended")
            rec = [x for x in r["records"] if x["block"] == "UI-SOURCE"][0]
            m = re.match(r"^(\d+) of (\d+) line ranges in (\d+) files hash as MILLENNIUM shows them \((\d+) more are in the helper's and tools' files: Who am I checks the helper's whole\)$", rec["detail"])
            self.assertTrue(m, rec["detail"])
            self.assertEqual(m.group(1), m.group(2))
            self.assertGreater(int(m.group(1)), 300)
            self.assertGreater(int(m.group(3)), 30)
            want = mill.js("""import('./lib/proof.js').then((P) => ({ src: P.SOURCE['BR-TAB'].map(P.sourceLine), touch: P.touchWords('BR-TAB'),
                check: P.checkLine(P.proofOf('BR-TAB').checks[0]), lab: P.proofOf('BR-TAB').lab.map(P.labLine) }))""")
            self.assertTrue(want["src"][0].startswith("lib/tab.js · Tab.attach · lines "), want["src"])
            mill.js("window.millennium.select('BR-TAB'); true")
            words = mill.js("window.millennium.detailText()")
            for line in want["src"] + [want["check"]] + want["lab"]:
                self.assertIn(line, words)
            self.assertIn("What its code touches: " + "; ".join(want["touch"]) + ".", words)
            self.assertIn('Chrome\'s debugger: trusted clicks and keys (permission "debugger"', words)
            self.assertIn("Prove it's \"source\" check hashes the same lines in the files Chrome loaded.", words)
            # the lines named are the code: the check's own lines, read from the file, start with its method
            c = mill.js("import('./lib/proof.js').then((P) => P.CHECKS.source)")
            text = open(os.path.join(EXT, "lib", "selftest.js"), encoding="utf-8").read().split("\n")
            self.assertTrue(text[c["from"] - 1].strip().startswith("async t_source()"), text[c["from"] - 1])
            self.assertEqual(text[c["to"] - 1], "  }")
            # a named range opens into its lines, read from the file Chrome loaded and hashed again (IDEAS 382)
            first = mill.js("import('./lib/proof.js').then((P) => P.SOURCE['BR-TAB'].find((x) => x.kind !== 'file' && x.file.startsWith('extension/')))")
            mill.js("(() => { const d = document.querySelector('#dbody details.srccode'); d.open = true; return true; })()")
            got = self.until(lambda: mill.js("(() => { const d = document.querySelector('#dbody details.srccode'); return d && d.dataset.hash ? "
                                             "{ hash: d.dataset.hash, code: d.querySelector('pre').textContent, said: d.querySelector('p').textContent } : null; })()"), 10, "the lines read")
            self.assertEqual(got["hash"], first["hash"])
            self.assertEqual(got["said"], "These lines hash as shown (#%s)." % first["hash"])
            fl = open(os.path.join(EXT, first["file"].replace("extension/", "", 1)), encoding="utf-8").read().split("\n")
            self.assertTrue(got["code"].startswith("%5d  %s" % (first["from"], fl[first["from"] - 1])), got["code"][:200])
        finally:
            H.js("""chrome.storage.local.get('evidence').then((g) => { const all = g.evidence || {};
                if (all.lab && %s) all.lab.records = all.lab.records.filter((r) => r.selftest !== %s);
                return chrome.storage.local.set({ evidence: all }); }).then(() => true)""" % (json.dumps(bool(nonce)), json.dumps(nonce or "")))
            mill.close()

    def test_98zq_proof_you_can_hold_fills_the_checklist_from_evidence_and_prints_the_hp_sheet(self):
        """6.6.1: Proof you can hold. The owner checklist P00-P16 is filled from this environment's evidence by the
        rules (a red piece blocks a requirement; VERIFIED needs every piece green and no idea left open; "not
        applicable" only by the owner's press, and undone by "Count it"); every check's last proof in each
        environment; the HP test sheet with this build's numbers filled in, what the owner types kept on this PC,
        and printing it prints only the sheet; "Prove P13 again" puts the plan in the panel."""
        H.reset_settings()
        man = H.js("chrome.runtime.getManifest().version")
        ext_id = H.js("chrome.runtime.id")
        with open(os.path.join(EXT, "FILES.json"), encoding="utf-8") as f:
            listed = json.load(f)
        H.js("chrome.storage.local.remove(['ownerChecklistNA', 'hpSheetDraft']).then(() => true)")
        prefs = os.path.join(H.tmp, "prof", "Default", "Preferences")
        self.until(lambda: os.path.exists(prefs) and ext_id in read_text(prefs), 60, "Chrome's own record of this Spider")
        pg = H.own_page("owner-proof.html")
        try:
            pg.js("document.body.dataset.who = ''; true")
            pg.js("document.querySelector('#who_at button') && document.querySelector('#who_at button').click(); true")
            st = self.until(lambda: (lambda x: x if x and x["who"] else None)(pg.js("window.spiderProof.state()")), 40, "the page and Who am I")
            self.assertEqual(len(st["rows"]), 17)
            self.assertEqual([r["id"] for r in st["rows"]], ["P%02d" % i for i in range(17)])
            self.assertEqual(sum(st["tally"].values()), 17)
            # 1. each card follows the rules from what it shows: its pieces' colours and its open ideas
            cards = pg.js("[...document.querySelectorAll('#reqs .req')].map((c) => ({ p: c.dataset.p, status: c.querySelector('.status').dataset.status,"
                          " colors: [...c.querySelectorAll('.pc')].map((x) => x.dataset.color), open: c.querySelectorAll('.open-ideas li').length,"
                          " why: c.querySelector('.why').textContent, again: !!c.querySelector('button.again') }))")
            for c in cards:
                if "RED" in c["colors"]:
                    self.assertEqual(c["status"], "BLOCKED", c)
                elif c["status"] == "VERIFIED":
                    self.assertEqual((set(c["colors"]), c["open"]), ({"GREEN"}, 0), c)
                else:
                    self.assertIn(c["status"], ("PARTIAL", "MISSING", "BLOCKED"), c)
                    self.assertFalse(set(c["colors"]) == {"GREEN"} and c["open"] == 0, c)
            # 2. this build, read back: the sheet carries the same numbers
            build = dict(pg.js("window.spiderProof.sheet().build"))
            self.assertEqual(build["Spider"], man)
            self.assertEqual(build["Helper"], listed["helper"])
            self.assertEqual(build["Extension ID"], ext_id)
            self.assertEqual(build["Files"], "%d of %d files as shipped" % (listed["count"], listed["count"]))
            self.assertEqual(build["Loaded from"], "%s (loaded from the command line)" % EXT)
            self.assertEqual(build["Profile folder"], "Default")
            self.assertRegex(build["Browser"], r"Chrome")
            self.assertEqual(pg.js("[...document.querySelectorAll('#sheetbuild tr')].length"), 8)
            # 3. every check's last proof, one column per environment
            n_checks = H.js("import(chrome.runtime.getURL('lib/checks.js')).then((m) => m.TESTS.length)")
            self.assertEqual(pg.js("document.querySelectorAll('#prooftable tbody tr').length"), n_checks)
            self.assertEqual(pg.js("document.querySelectorAll('#prooftable th.envcol').length"), len(st["envs"]))
            # the environment chosen stays chosen when another appears (the HP's first Prove it adds one, sorted first)
            chosen = st["envs"][-1]
            self.assertTrue(pg.js("window.spiderProof.setEnv(%s)" % json.dumps(chosen)))
            H.js("window.spider.records.addEvidence({id: 'zq-new-pc', label: 'A PC that just ran Prove it', os: 'Lab'}, "
                 "[{block: 'BR-TAB', test: 'tab', pass: true, detail: 'zq'}]).then(() => true)")
            try:
                self.until(lambda: "zq-new-pc" in pg.js("window.spiderProof.state()")["envs"], 10, "the new environment listed")
                self.assertEqual(pg.js("window.spiderProof.state()")["env"], chosen)
                self.assertEqual(pg.js("document.querySelector('#envs button.on').dataset.env"), chosen)
            finally:
                H.js("chrome.storage.local.get('evidence').then((g) => { const all = g.evidence || {}; delete all['zq-new-pc']; "
                     "return chrome.storage.local.set({ evidence: all }); }).then(() => true)")
            pg.js("window.spiderProof.reload().then(() => true)")
            self.until(lambda: "zq-new-pc" not in pg.js("window.spiderProof.state()")["envs"], 10, "the new environment gone")
            self.assertEqual(pg.js("window.spiderProof.state()")["env"], chosen)
            # 4. the HP test sheet: a block per trial with the fields to fill; what is typed is kept on this PC
            trials = pg.js("window.spiderProof.sheet().trials")
            self.assertEqual(trials[:2], [486, 487])
            self.assertEqual(pg.js("document.querySelectorAll('#trials .trial').length"), len(trials))
            self.assertEqual(pg.js("document.querySelectorAll('#trials .trial[data-n=\"488\"] .field').length"), 10)
            pre = pg.js("Object.fromEntries([...document.querySelectorAll('#trials .trial[data-n=\"488\"] [data-field]')].map((x) => [x.dataset.field, x.value]))")
            self.assertEqual(pre["Build"], "Spider %s · ID %s" % (man, ext_id))
            self.assertEqual(pre["Profile"], "Default")
            self.assertTrue(pre["Wanted"].startswith("Open a fresh Notepad and type the exact test sentence"), pre)
            self.assertEqual((pre["Observed"], pre["Job"]), ("", ""))
            pg.js("(() => { const t = document.querySelector('#trials .trial[data-n=\"488\"] [data-field=\"Observed\"]'); t.value = 'Typed in Notepad, window found'; "
                  "t.dispatchEvent(new Event('input')); document.querySelector('#trials .trial[data-n=\"488\"] input[value=\"INCONCLUSIVE\"]').click(); return true; })()")
            self.until(lambda: H.js("chrome.storage.local.get('hpSheetDraft').then((s) => s.hpSheetDraft && s.hpSheetDraft['488'] || null)"), 10, "the sheet kept")
            kept = H.js("chrome.storage.local.get('hpSheetDraft').then((s) => s.hpSheetDraft['488'])")
            self.assertEqual(kept, {"Observed": "Typed in Notepad, window found", "verdict": "INCONCLUSIVE"})
            # (a look while the page reloads finds no page: that is no answer yet; and the old page, marked, is not the new one:
            # a first look can still reach it, ready, an instant before the reload takes it away)
            soft_js(pg, "window.__oldPage = true; location.reload(); true")
            self.until(lambda: soft_js(pg, "!window.__oldPage && document.body.dataset.ready === '1' && !!document.querySelector('#trials .trial[data-n=\"488\"]')"
                                           " && !!window.spiderProof.state().who && !!document.querySelector('#sheetbuild td')"),
                       20, "the page again, with Who am I's build lines")      # (they come a moment after the page is ready: the full 6.6.2 lab met that)
            self.assertEqual(pg.js("document.querySelector('#trials .trial[data-n=\"488\"] [data-field=\"Observed\"]').value"), "Typed in Notepad, window found")
            self.assertTrue(pg.js("document.querySelector('#trials .trial[data-n=\"488\"] input[value=\"INCONCLUSIVE\"]').checked"))
            # 5. printing the sheet prints only the sheet, and no button
            pg.js("document.body.dataset.print = 'sheet'; true")
            pg.call("Emulation.setEmulatedMedia", {"media": "print"})
            try:
                shown = pg.js("({ sheet: getComputedStyle(document.querySelector('#sheet')).display, reqs: getComputedStyle(document.querySelector('#reqs').closest('.card')).display,"
                              " proofs: getComputedStyle(document.querySelector('#proofs')).display, key: getComputedStyle(document.querySelector('#key')).display,"
                              " button: getComputedStyle(document.querySelector('#printsheet')).display, bg: getComputedStyle(document.body).backgroundColor })")
                self.assertEqual((shown["reqs"], shown["proofs"], shown["key"], shown["button"]), ("none", "none", "none", "none"), shown)
                self.assertNotEqual(shown["sheet"], "none", shown)
                self.assertEqual(shown["bg"], "rgb(255, 255, 255)", shown)
                # 6.6.1: every word dark on paper (the gold trial numbers and grey labels faded on white)
                ink = pg.js("[['#trials .trial h3 .mono'], ['#sheetbuild td:first-child'], ['.top']].map(([q]) => getComputedStyle(document.querySelector(q)).color)")
                self.assertEqual(ink, ["rgb(0, 0, 0)", "rgb(51, 51, 51)", "rgb(0, 0, 0)"], ink)
                pg.js("document.body.dataset.print = 'list'; true")
                self.assertEqual(pg.js("getComputedStyle(document.querySelector('.req .pid')).color"), "rgb(0, 0, 0)")
                shown = pg.js("({ sheet: getComputedStyle(document.querySelector('#sheet')).display, reqs: getComputedStyle(document.querySelector('#reqs').closest('.card')).display })")
                self.assertEqual((shown["sheet"], shown["reqs"] != "none"), ("none", True), shown)
            finally:
                pg.call("Emulation.setEmulatedMedia", {"media": ""})
                pg.js("delete document.body.dataset.print; true")
            pg.js("document.querySelector('#clearsheet').click(); true")
            self.until(lambda: H.js("chrome.storage.local.get('hpSheetDraft').then((s) => JSON.stringify(s.hpSheetDraft))") == "{}", 10, "the sheet cleared")
            self.assertEqual(pg.js("document.querySelector('#trials .trial[data-n=\"488\"] [data-field=\"Observed\"]').value"), "")
            # 6. "not applicable" is the owner's alone: one press, kept on this PC, undone by "Count it"
            before = dict((r["id"], r["status"]) for r in pg.js("window.spiderProof.state().rows"))
            pg.js("document.querySelector('.req[data-p=\"P05\"] button.na').click(); true")
            self.until(lambda: dict((r["id"], r["status"]) for r in pg.js("window.spiderProof.state().rows"))["P05"] == "NOT APPLICABLE", 10, "P05 not applicable")
            self.assertEqual(pg.js("window.spiderProof.state().tally['NOT APPLICABLE']"), 1)
            self.assertTrue(H.js("chrome.storage.local.get('ownerChecklistNA').then((s) => !!(s.ownerChecklistNA && s.ownerChecklistNA.P05))"))
            self.assertEqual(pg.js("document.querySelector('.req[data-p=\"P05\"] button.na').textContent"), "Count it")
            pg.js("document.querySelector('.req[data-p=\"P05\"] button.na').click(); true")
            self.until(lambda: dict((r["id"], r["status"]) for r in pg.js("window.spiderProof.state().rows"))["P05"] == before["P05"], 10, "P05 counted again")
            # 7. "Prove P13 again": only its pieces' checks, and the plan is in the panel first
            p13 = [c for c in cards if c["p"] == "P13"][0]
            self.assertTrue(p13["again"], p13)
            pg.js("document.querySelector('.req[data-p=\"P13\"] button.again').click(); true")
            c = H.wait_card("plan", 20)["waiting"]
            self.assertEqual(c["title"], "Prove P13, Built-in update workflow and updater regression again")
            words = H.js("import(chrome.runtime.getURL('lib/checks.js')).then((m) => m.planWords(m.planFor({ blocks: ['UPD-APPLY', 'DBG-WHOAMI'] })))")
            self.assertEqual(c["lines"][0], words)
            self.until(lambda: pg.js("document.querySelector('.req[data-p=\"P13\"] .againsaid').textContent") ==
                       "Its plan is in the Spider panel: press Run there. The colours here follow the run.", 10, "the plan, said")
            H.press("Cancel")
            H.wait_idle(20)
            # 8. what this version answers, and the key at the bottom
            answers = H.js("import(chrome.runtime.getURL('lib/checklist.js')).then((m) => Object.values(m.IDEAS).filter((x) => x.v === chrome.runtime.getManifest().version).length)")
            self.assertEqual(pg.js("document.querySelectorAll('#answerlist li').length"), max(1, answers))
            key = pg.js("({ s: document.querySelectorAll('#key_status li').length, c: document.querySelectorAll('#key_colors li').length, m: document.querySelectorAll('#key_marks li').length,"
                        " map: document.querySelectorAll('#key_map li').length, src: document.querySelectorAll('#key_sources li').length, serial: document.querySelector('#serial').textContent })")
            self.assertEqual((key["s"], key["c"], key["m"], key["map"]), (5, 4, 5, 6), key)
            self.assertGreaterEqual(key["src"], 5)
            self.assertRegex(key["serial"], r"^Spider %s · \d+ ideas: \d+ in Spider, \d+ partly, \d+ planned, \d+ for your HP, \d+ need you · %d Prove it checks · 17 requirements$"
                             % (re.escape(man), n_checks))
            # 9. the self-test "checklist" proves the page the same way (in a full lab run Prove it runs it with the rest)
            stt = H.js("window.spider.selftest({ only: ['checklist'], interactive: false })", timeout=120)
            rec = [x for x in stt["records"] if x.get("block") == "UI-PROOF"]
            self.assertTrue(rec and rec[0].get("pass") is True, stt["records"] if not rec else rec)
            self.assertRegex(rec[0]["detail"], r"^17 requirements filled from the probe's evidence, each as the rules give \(P15 BLOCKED: AI-SAW failed its latest test here: probe failure")
            self.assertIn("the HP test sheet: %d trials, %d fields, build lines Spider %s, helper %s" % (len(trials), len(trials) * 10, man, listed["helper"]), rec[0]["detail"])
        finally:
            pg.close()
            H.js("chrome.storage.local.remove(['ownerChecklistNA', 'hpSheetDraft']).then(() => true)")

    def test_98w_every_window_spider_opens_fits_the_screen(self):
        """6.0: the swarm's windows, Spider's AI window and the panel's own window are cut to the screen
        and put wholly on it; a box the screen still refuses opens anyway, placed by Chrome. (The 6.0 demo
        recording found a swarm window refused on a small screen: "Bounds must be at least 50% within
        visible screen space"; 5.2's found the same for the AI window.)"""
        scr = H.js("({w: screen.availWidth, h: screen.availHeight, l: screen.availLeft || 0, t: screen.availTop || 0})")

        def on_screen(b, what):
            self.assertTrue(b["left"] >= scr["l"] and b["top"] >= scr["t"] and b["left"] + b["width"] <= scr["l"] + scr["w"]
                            and b["top"] + b["height"] <= scr["t"] + scr["h"], "%s is not wholly on the %r screen: %r" % (what, scr, b))
        off = {"url": "about:blank", "type": "normal", "focused": False, "left": scr["l"] + scr["w"] - 40,
               "top": scr["t"] + scr["h"] - 40, "width": 600, "height": 500}
        said = H.js("chrome.windows.create(%s).then((w) => chrome.windows.remove(w.id).then(() => 'made'), (e) => String(e.message || e))"
                    % json.dumps(off))
        self.assertIn("bounds", said.lower(), "Chrome itself refuses a window mostly off the screen")
        made = H.js("import('./lib/util.js').then((u) => u.createWindow(%s)).then((w) => chrome.windows.remove(w.id).then(() => 'made'),"
                    " (e) => String(e.message || e))" % json.dumps(off))
        self.assertEqual(made, "made", "createWindow opens it anyway, placed by Chrome")
        # sixteen swarm windows at once on this screen, with the panel's strip kept free: every one on it
        for i, b in enumerate(H.js("import('./lib/engine-swarm.js').then((m) => Array.from({length: 16}, (_, i) => m.tileFor(i, 16, screen, 416)))")):
            on_screen(b, "swarm window %d of 16" % (i + 1))
        # Spider's AI window
        ai = H.js("window.spider.engine.brainHost()")
        on_screen(H.js("chrome.windows.get(%d)" % ai["win"]), "Spider's AI window")
        # the panel's own window (the panel's pop-out button): never taller or wider than the screen
        before = set(H.js("chrome.windows.getAll().then((ws) => ws.map((w) => w.id))"))
        H.js("document.querySelector('#popout').click(); true")
        new, end = None, time.time() + 10
        while not new and time.time() < end:
            ws = H.js("chrome.windows.getAll({populate: true}).then((ws) => ws.map((w) => ({id: w.id, left: w.left, top: w.top,"
                      " width: w.width, height: w.height, url: (w.tabs[0] || {}).url || (w.tabs[0] || {}).pendingUrl || ''})))")
            new = next((w for w in ws if w["id"] not in before and "panel.html" in w["url"]), None)
            time.sleep(0.1)
        self.assertIsNotNone(new, "the pop-out window did not open")
        try:
            self.assertLessEqual(new["height"], scr["h"])
            self.assertLessEqual(new["width"], scr["w"])
        finally:
            H.js("chrome.windows.remove(%d).then(() => true, () => true)" % new["id"])

    # ------------------------------------------------------------ remote control (6.0)
    def phone_send(self, topic, text, age=0):
        """Send a message to the lab's ntfy topic, the way the ntfy app on your phone would."""
        req = urllib.request.Request(H.srv.base + topic, data=text.encode("utf-8"), method="POST",
                                     headers={"X-Test-Age": str(age)} if age else {})
        return json.loads(urllib.request.urlopen(req, timeout=5).read())

    def phone_log(self, topic):
        log = json.loads(urllib.request.urlopen(H.srv.base + "/ntfy-log", timeout=5).read())
        return [x for x in log if x["path"] == topic]

    def phone_replies(self, topic):
        """Spider's answers to commands (tagged spider,remote): not its live feed or its pictures (6.1)."""
        return [x for x in self.phone_log(topic) if "remote" in (x.get("tags") or "") and not x.get("file")]

    def phone_live(self, topic):
        """The live feed (6.1, tagged spider,live)."""
        return [x for x in self.phone_log(topic) if "live" in (x.get("tags") or "").split(",")]

    def phone_pictures(self, topic):
        """Pictures of the page (6.1): files on the topic."""
        return [x for x in self.phone_log(topic) if x.get("file")]

    def until(self, fn, timeout, what):
        end = time.time() + timeout
        while time.time() < end:
            got = fn()
            if got:
                return got
            time.sleep(0.25)
        self.fail("timed out waiting for %s: %s" % (what, H.brief(H.state())))

    def phone_ask(self, topic, text, timeout=25):
        """Send a command and wait for Spider's answer on the topic."""
        n = len(self.phone_replies(topic))
        self.phone_send(topic, text)
        end = time.time() + timeout
        while time.time() < end:
            got = self.phone_replies(topic)
            if len(got) > n:
                self.assertEqual(got[n]["title"], "Spider")
                return got[n]["body"]
            time.sleep(0.2)
        self.fail("no answer to %r on the topic: %s" % (text, H.brief(H.state())))

    @staticmethod
    def wait_page(page, expr, what, timeout=20):
        end = time.time() + timeout
        while time.time() < end:
            try:
                if page.js(expr):
                    return
            except CDPError:
                pass
            time.sleep(0.25)
        raise AssertionError("timed out waiting for " + what)

    def test_98u_live_from_afar_each_step_and_a_picture_to_your_phone(self):
        """6.1: live from afar. "live" sends each step of a task to your phone as it happens (a few
        steps to a message; a card that waits and the end at once), "quiet" stops it, and "screen"
        sends a picture of the page Spider works on (in a swarm, one per worker). Each has its own
        switch, off as Spider ships; without task details the feed says only task and step numbers
        and the kind of each step; the ledger says how many messages and pictures went, never what."""
        topic = "/ntfy/live-%d" % int(time.time() * 1000)
        url = H.srv.base + topic
        H.reset_settings(learn=False, replay=False)
        n0 = len(H.silk_lines())
        phone = dict(remotePhone=True, remoteTopic=url, remoteEvery=2, remoteRate=600)
        try:
            H.settings(**phone)
            time.sleep(2.5)
            # off as Spider ships: live and screen are refused, and help says so
            self.assertEqual(self.phone_ask(topic, "live"), 'Not done: the live feed is off. (Settings, Remote control: "Live feed of each step to your phone")')
            self.assertIn("Not done: set a PIN first", self.phone_ask(topic, "screen"))
            h = self.phone_ask(topic, "help")
            self.assertIn("The live feed is off", h)
            self.assertIn("Pictures of the page are off", h)
            # "When you send live": nothing goes until you ask
            H.settings(remoteLive="asked", remoteLiveEvery=3, **phone)
            self.work("/shop")
            H.go("do", "open %s/store?live=0" % H.base)
            self.press_until_idle()
            time.sleep(1.5)
            self.assertEqual(self.phone_live(topic), [], "not asked: nothing goes")
            self.assertIn("Live feed on for the next task", self.phone_ask(topic, "live"))
            # the next task: its steps come to the phone, a card that waits at once, and the feed ends with the task
            self.work("/shop")
            H.go("do", "open %s/store?live=1, then click Products" % H.base)
            H.wait_card("approve")
            card = self.until(lambda: [m for m in self.phone_live(topic) if "waits for you" in m["body"]], 15, "the card on the phone")[0]
            self.assertEqual(card["priority"], "default", "a card that waits: the phone sounds")
            self.press_until_idle()
            self.until(lambda: [m for m in self.phone_live(topic) if "live feed is off now" in m["body"]], 20, "the end on the phone")
            feed = self.phone_live(topic)
            text = "\n".join(m["body"] for m in feed)
            self.assertRegex(text, r"T-\d+ started")
            self.assertRegex(text, r"step 1 open")
            self.assertRegex(text, r"step 2 click")
            self.assertRegex(text, r"T-\d+ done")
            for w in ("store", "Products", "live=1", "127.0.0.1"):
                self.assertNotIn(w, text, "task details are off: never " + w)
            self.assertTrue(all(m["title"] == "Spider live" and m["priority"] in ("low", "default") for m in feed), feed)
            self.assertEqual([m for m in self.phone_replies(topic) if "waits for you (your PIN" in m["body"]], [], "the feed is not taken for an answer")
            # "Every task", with task details, a PIN and pictures switched on
            H.settings(remoteLive="always", remoteLiveEvery=3, phoneDetails=True, remotePin="4321", remoteScreens=True, approveOrdinary="auto", waitMaxSecs=60, **phone)
            self.assertIn("that needs your PIN first", self.phone_ask(topic, "screen"))
            self.assertEqual(self.phone_ask(topic, "4321 screen"), "Spider is idle: there is no page to show.")
            n_feed = len(self.phone_live(topic))
            self.work("/store?live=2")
            H.go("do", "wait 40 seconds")
            self.until(lambda: [m for m in self.phone_live(topic)[n_feed:] if "started: wait 40 seconds" in m["body"]], 15, "the start, with its words")
            self.assertEqual(self.phone_ask(topic, "4321 screen"), "Sent 1 picture.")
            pic = self.phone_pictures(topic)[-1]
            self.assertTrue(pic["file"]["jpeg"], pic)
            self.assertGreater(pic["file"]["size"], 2000)
            self.assertRegex(pic["file"]["name"], r"^spider-T-\d+-step\d+\.jpg$")
            self.assertRegex(pic["body"], r"^T-\d+ · step \d+ · Widget Store$", "with task details: the page's title")
            self.assertIn("picture", pic["tags"])
            # ...as ntfy keeps it: a file on the topic that your phone opens
            polled = [json.loads(l) for l in urllib.request.urlopen(url + "/json?poll=1&since=all", timeout=5).read().decode().splitlines() if l.strip()]
            att = [m["attachment"] for m in polled if m.get("attachment")][-1]
            jpeg = urllib.request.urlopen(H.srv.base + att["url"], timeout=5).read()
            self.assertEqual(jpeg[:3], b"\xff\xd8\xff")
            self.assertEqual(len(jpeg), pic["file"]["size"])
            # quiet: the rest of this task stays off the phone, not even its end
            self.assertIn("Live feed muted for the rest of this task", self.phone_ask(topic, "4321 quiet"))
            n_feed = len(self.phone_live(topic))
            self.assertEqual(self.phone_ask(topic, "stop"), "Stopping everything Spider was doing.")
            H.wait_idle(15)
            time.sleep(4)
            self.assertEqual(len(self.phone_live(topic)), n_feed, "muted: nothing more about this task")
            # a page on your Never list (put there while the task runs): no picture of it, whatever the switches say
            H.settings(remoteLive="off", remotePin="4321", remoteScreens=True, approveOrdinary="auto", waitMaxSecs=60, **phone)
            self.work("/store?live=3")
            H.go("do", "wait 30 seconds")
            H.wait(lambda s: (s.get("status") or "") not in ("Idle", "Starting"), 20, "the task to start")
            H.settings(remoteLive="off", remotePin="4321", remoteScreens=True, approveOrdinary="auto", waitMaxSecs=60,
                       siteBlock=[urllib.parse.urlsplit(H.base).netloc + "/store"], **phone)
            n_pics = len(self.phone_pictures(topic))
            said = self.phone_ask(topic, "4321 screen")
            self.assertTrue(said.startswith("No picture:") and "Never work on these sites" in said, said)
            self.assertEqual(len(self.phone_pictures(topic)), n_pics, "nothing went")
            self.assertEqual(self.phone_ask(topic, "stop"), "Stopping everything Spider was doing.")
            H.wait_idle(15)
            # a swarm: one picture per worker ("screen 2": worker 2 only), and each worker's steps say its number
            H.settings(remoteLive="always", remoteLiveEvery=3, remotePin="4321", remoteScreens=True, approveOrdinary="auto", swarmMax=2, siteBlock=[],
                       waitMaxSecs=60, **phone)
            n_feed, n_pics = len(self.phone_live(topic)), len(self.phone_pictures(topic))
            self.work("/shop")
            H.go("swarm", "open %s/store?sw=1, then wait 40 seconds\nopen %s/products?sw=2, then wait 40 seconds" % (H.base, H.base))
            swarm_rows = []
            # (each starts on the page its task names, so its first step is the wait)
            self.until(lambda: len([r for r in (H.state().get("swarm") or []) if r.get("tid") and (r.get("step") or 0) >= 1 and not r.get("status")]) == 2,
                       60, "both workers to wait")
            swarm_rows = H.state().get("swarm") or []
            reply = self.phone_ask(topic, "4321 screen")
            self.assertEqual(reply, "Sent 2 pictures (#1, #2).")
            self.assertEqual(self.phone_ask(topic, "4321 screen 2"), "Sent 1 picture (#2).")
            self.assertEqual(self.phone_ask(topic, "4321 screen 7"), "No swarm worker #7 works now.")
            pics = self.phone_pictures(topic)[n_pics:]
            self.assertEqual(len(pics), 3)
            self.assertTrue(all(p["file"]["jpeg"] and p["file"]["size"] > 2000 for p in pics), pics)
            self.assertEqual([p["file"]["name"].split("-step")[0].rsplit("-", 1)[1] for p in pics], ["1", "2", "2"], "named for their workers")
            self.assertEqual(self.phone_ask(topic, "stop"), "Stopping everything Spider was doing.")
            H.wait_idle(30)
            self.until(lambda: [m for m in self.phone_live(topic)[n_feed:] if re.search(r"S-\d+ stopped", m["body"])], 15, "the swarm's end on the phone")
            swarm_text = "\n".join(m["body"] for m in self.phone_live(topic)[n_feed:])
            self.assertRegex(swarm_text, r"S-\d+ started")
            self.assertRegex(swarm_text, r"#1 T-\d+ started")
            self.assertRegex(swarm_text, r"#2 T-\d+ started")
            # the ledger: how many went, never what; the Debug page relays it
            new = "\n".join(H.silk_lines()[n0:])
            self.assertRegex(new, r"\|REMOTE\|DECISION\|REFUSED from phone: live :: the live feed is off")
            self.assertRegex(new, r"\|REMOTE\|DECISION\|LIVE from phone :: Live feed on for the next task")
            self.assertRegex(new, r"\|REMOTE\|DECISION\|LIVE T-\d+ :: \d+ messages? to your phone")
            self.assertRegex(new, r"\|REMOTE\|DECISION\|LIVE S-\d+ :: \d+ messages? to your phone")
            self.assertRegex(new, r"\|REMOTE\|DECISION\|SCREEN from phone: 2 :: Sent 1 picture \(#2\)\.")
            self.assertRegex(new, r"\|REMOTE\|DECISION\|QUIET from phone :: Live feed muted")
            said = "\n".join(l.split("|")[5] for l in H.silk_lines()[n0:])      # (what each line says: not its hashes)
            self.assertNotIn("4321", said, "the PIN is never written down")
            dp = H.own_page("debug.html")
            try:
                rows = "\n".join(dp.js("[...document.querySelectorAll('#checks tr')].map((r) => r.innerText.replace(/\\s+/g, ' '))"))
                self.assertRegex(rows, r"Live feed: every task \(\w[^)]*\d+ messages? sent")
                self.assertRegex(rows, r"Pictures \(screen\): on \(loosened\), \d+ sent")
                dp.js("document.querySelector('[data-tab=now]').click(); true")     # "What Spider is doing"
                self.wait_page(dp, "/Pictures to your phone/.test(document.querySelector('#nowfacts').innerText)", "the panel's facts")
                now = dp.js("document.querySelector('#nowfacts').innerText")
                self.assertRegex(now, r"Pictures to your phone\s+\d+ sent")
                self.assertRegex(now, r"Live feed\s+every task · (sending|not sending)")
                whats = dp.js("[...new Set(window.spiderDebug.events().filter((e) => e.source === 'live').map((e) => e.what))]")
                self.assertIn("sent", whats)
                self.assertIn("picture", dp.js("[...new Set(window.spiderDebug.events().filter((e) => e.source === 'remote').map((e) => e.what))]"))
            finally:
                dp.close()
        finally:
            H.reset_settings(learn=False, replay=False)
            self.close_swarm_windows(locals().get("swarm_rows") or H.state().get("swarm") or [])

    def test_98t_remote_control_from_your_phone_messages_and_the_sphere_website(self):
        """6.0: commands from afar. Your phone (an ntfy.sh topic, here the lab's stand-in) and the
        SPHERE website can see, stop, pause and resume Spider once you switch that on; answering
        cards and starting tasks each need their own switch and a PIN; a risky card waits for you
        at the PC; a task from afar works in a new tab; every command, done or refused, is in the
        ledger as REMOTE, and the PIN never is."""
        topic = "/ntfy/rc-%d" % int(time.time() * 1000)
        url = H.srv.base + topic
        H.reset_settings(learn=False, replay=False)
        n0 = len(H.silk_lines())
        try:
            # off as Spider ships: Spider does not even read the topic
            self.phone_send(topic, "status")
            time.sleep(2.5)
            self.assertEqual(self.phone_replies(topic), [])
            info = H.js("window.spider.remote()")
            self.assertFalse(info["on"])
            self.assertTrue(info["holder"], "this panel is the one that listens")
            H.settings(remotePhone=True, remoteTopic=url, remoteEvery=2, remoteRate=600)    # (the lab sends many; the flood limit has its unit test)
            time.sleep(3)
            self.assertEqual(self.phone_replies(topic), [], "what was sent before Spider listened is never done")
            self.assertRegex(self.phone_ask(topic, "status"), r"^Spider is idle")
            self.assertIn("Spider understands: help · status · stop · pause · resume", self.phone_ask(topic, "help"))
            self.assertIn("Not done: set a PIN first", self.phone_ask(topic, "allow"))
            self.assertIn("Not done: Spider does not know", self.phone_ask(topic, "hello there"))
            # a card waits: your phone hears what kind, not what (task details are off as Spider ships)
            self.work("/shop")
            H.go("do", "open %s/store?rc=1, then click Products" % H.base)
            first = H.wait_card("approve")["waiting"]["title"]
            st = self.phone_ask(topic, "status")
            self.assertIn("A card waits for you: a step to allow or skip", st)
            self.assertNotIn("store", st)
            self.assertNotIn("Products", st)
            # answering from afar: its own switch, then the PIN
            H.settings(remotePin="4321")
            self.assertIn("Not done: answering cards from afar is off", self.phone_ask(topic, "4321 allow"))
            H.settings(remoteAnswers=True)
            self.assertIn("that needs your PIN first", self.phone_ask(topic, "allow"))
            self.assertIn("that PIN is wrong", self.phone_ask(topic, "1111 allow"))
            self.assertEqual(H.state()["waiting"]["title"], first, "a refused command presses nothing")
            self.assertEqual(self.phone_ask(topic, "4321 allow"), "Allowed.")
            H.wait(lambda s: s["waiting"] and s["waiting"]["title"] != first, 60, "the next card")
            self.assertEqual(self.phone_ask(topic, "4321 yes"), "Allowed.")
            st = H.wait(lambda s: s["result"] is not None, 90, "the task to finish")
            H.wait_idle()
            self.assertRegex(self.phone_ask(topic, "4321 status"), r"^Spider is idle \(last: T-\d+ DONE\)")
            # a risky card (Subscribe sends your address) waits for you at the PC; skip and stop still work from afar
            self.work("/shop")
            H.go("do", "Sign me up for the newsletter with bob@example.com")
            H.wait_card("approve")
            self.assertEqual(self.phone_ask(topic, "4321 allow"), "Allowed.")
            c = H.wait(lambda s: s["waiting"] and "Subscribe" in (s["waiting"]["title"] or ""), 60, "the risky step")
            self.assertTrue(c["waiting"]["risky"])
            self.assertIn("A card waits for you: a risky step", self.phone_ask(topic, "4321 status"))
            self.assertIn("Not done: that card is a risky step", self.phone_ask(topic, "4321 allow"))
            self.assertIn("Subscribe", H.state()["waiting"]["title"], "it still waits for you")
            self.assertEqual(self.phone_ask(topic, "4321 skip"), "Skipped that step.")
            self.assertRegex(self.phone_ask(topic, "stop"), r"^(Stopping everything|Spider was not doing anything)")
            H.wait_idle(30)
            # a task from afar: its own switch; it works in a new tab, never the one you left open
            self.assertIn("Not done: starting tasks from afar is off", self.phone_ask(topic, "4321 do open %s/store?rc=2" % H.base))
            H.settings(remoteTasks=True)
            left = self.work("/shop?rc=left")
            reply = self.phone_ask(topic, "4321 do open %s/store?rc=3, then click Products" % H.base)
            self.assertTrue(reply.startswith("Starting the task. It works in a new tab"), reply)
            self.assertNotIn("store", reply, "task details are off")
            c = H.wait_card("approve")
            self.assertIn('Click [', c["waiting"]["title"], "the new tab already shows the store: no Open step")
            self.assertEqual(self.phone_ask(topic, "4321 allow"), "Allowed.")
            H.wait(lambda s: s["result"] is not None, 60, "the task from afar")
            H.wait_idle()
            self.assertIn("/shop?rc=left", left.js("location.href"), "the tab you left open was never used")
            log = "\n".join(e["text"] for e in H.state()["log"])
            self.assertIn("Task from your phone: open %s/store?rc=3" % H.base, log)
            # 6.5.3: the task from afar as four moves told apart: heard, written in the ledger, started, answered
            mv = [m for m in H.js("window.spider.movesList(300)")]
            heard = [i for i, m in enumerate(mv) if m["act"] == "command" and 'do "open %s/store?rc=3' % H.base in m["text"]]
            self.assertEqual(len(heard), 1, [m["text"] for m in mv[-30:]])
            after = mv[heard[0]:]
            self.assertEqual(after[0]["station"], "phone")
            self.assertEqual(after[0]["who"], "your phone")
            wrote = [m for m in after if m["act"] == "noted"]
            self.assertTrue(wrote and wrote[0]["text"] == "Written in the ledger: do from your phone" and wrote[0]["station"] == "", wrote)
            began = [m for m in after if m["act"] == "start"]
            self.assertTrue(began and re.match(r"Task T-\d+ \(from your phone\): open ", began[0]["text"]), began)
            self.assertEqual(began[0]["from"], "remote:phone")
            told = [m for m in after if m["act"] == "sent" and m["who"] == "your phone"]
            self.assertTrue(told and told[0]["text"].startswith("Answered your phone: Starting the task. It works in a new tab"), told)
            self.assertEqual(told[0]["station"], "phone")
            self.assertEqual(told[0]["dir"], "out", "the answer goes back out: it says Spider started, the task's end says how it went")
            self.assertTrue(any(m["act"] == "end" for m in after))
            # "Tasks from afar may use the tab you left open" (its own switch, off as Spider ships): it picks its tab like Go
            H.settings(remoteHere=True)
            here = self.work("/store?rc=here")
            reply = self.phone_ask(topic, "4321 do click Products")
            self.assertTrue(reply.startswith("Starting the task. It picks its tab the way Go does at the PC"), reply)
            H.wait_card("approve")
            self.assertEqual(self.phone_ask(topic, "4321 allow"), "Allowed.")
            H.wait(lambda s: s["result"] is not None, 60, "the task in the tab you left open")
            H.wait_idle()
            self.assertEqual(here.js("location.pathname"), "/products", "with the switch on, the tab you left open is used")
            H.settings(remoteHere=False)
            # the brain, from afar
            self.assertEqual(self.phone_ask(topic, "4321 brain spider"), "The brain is now Spider's own brain (no AI).")
            self.assertEqual(H.js("window.spider.getSettings().brain"), "spider")
            self.assertIn("The brain is Spider's own brain (no AI). Choices:", self.phone_ask(topic, "4321 brain"))
            self.assertIn("No brain called", self.phone_ask(topic, "4321 brain nonsense"))
            H.settings()                                                    # (the lab's brain again)
            # pause, resume and stop a running task from your phone
            H.settings(approveOrdinary="auto")
            self.work("/shop")
            H.go("do", "wait 40 seconds")
            H.wait(lambda s: (s.get("status") or "") not in ("Idle", "Starting"), 20, "the task to start")
            self.assertIn("Pausing at the next safe point", self.phone_ask(topic, "4321 pause"))
            self.assertTrue(H.js("window.spider.engine.paused"))
            self.assertRegex(self.phone_ask(topic, "4321 status"), r"^Spider is paused on T-\d+")
            self.assertEqual(self.phone_ask(topic, "4321 resume"), "Carrying on.")
            t0 = time.time()
            self.assertEqual(self.phone_ask(topic, "stop"), "Stopping everything Spider was doing.")
            H.wait_idle(15)
            self.assertLess(time.time() - t0, 15)
            # an old command (sent while the panel was closed) is left alone
            n = len(self.phone_replies(topic))
            self.phone_send(topic, "4321 status", age=600)
            time.sleep(4)
            self.assertEqual(len(self.phone_replies(topic)), n)
            self.assertIn("was left alone (older than 120 seconds", H.js("document.getElementById('log').textContent"))
            # too many wrong PINs lock commands from afar for 10 minutes; stop still works
            H.settings(remotePinTries=2)
            for _ in range(3):
                self.phone_ask(topic, "1111 status")
                if H.js("window.spider.remote().locked"):
                    break
            self.assertTrue(H.js("window.spider.remote().locked"))
            self.assertIn("too many wrong PINs", self.phone_ask(topic, "4321 status"))
            self.assertEqual(self.phone_ask(topic, "stop"), "Spider was not doing anything.")
            H.settings(remotePinTries=3)                       # another setting changed at the PC: still locked
            self.assertTrue(H.js("window.spider.remote().locked"), "only a new PIN, or the phone switched off, lifts it")
            new = "\n".join(H.silk_lines()[n0:])
            self.assertRegex(new, r"\|REMOTE\|DECISION\|STATUS from phone :: Spider is idle")
            self.assertRegex(new, r"\|REMOTE\|DECISION\|REFUSED from phone: allow :: set a PIN first")
            self.assertRegex(new, r"\|REMOTE\|DECISION\|ALLOW from phone :: Allowed\.")
            self.assertRegex(new, r"\|REMOTE\|DECISION\|REFUSED from phone: allow :: that card is a risky step")
            self.assertRegex(new, r"\|REMOTE\|DECISION\|DO from phone: open .*store\?rc=3")
            self.assertRegex(new, r"\|REMOTE\|DECISION\|LOCKED for 10 minutes after 2 wrong PIN")
            self.assertRegex(new, r"\|KEEPER\|DECISION\|SETTING remotePin: \(not set\) -> \(set, not shown\)|\|KEEPER\|DECISION\|SETTING remotePin: [^|]*-> \(set, not shown\)")
            self.assertNotIn("4321", silk_text(H.silk_lines()[n0:]), "the PIN is never written down")
            # the Debug page relays it: a Remote control row, and the remote lines in the live log
            dp = H.own_page("debug.html")
            try:
                rows = "\n".join(dp.js("[...document.querySelectorAll('#checks tr')].map((r) => r.innerText.replace(/\\s+/g, ' '))"))
                self.assertRegex(rows, r"Remote control LOOK Phone: listening · \d+ checks, \d+ commands")
                self.assertIn("LOCKED after wrong PINs", rows)
                self.assertIn("Cards from afar: on (risky ones wait for you)", rows)
                self.assertIn("PIN set", rows)
                whats = dp.js("[...new Set(window.spiderDebug.events().filter((e) => e.source === 'remote').map((e) => e.what))]")
                for w in ("done", "refused", "locked"):
                    self.assertIn(w, whats)
                self.assertNotRegex(dp.js("JSON.stringify(window.spiderDebug.events())"), r"\b4321\b", "never the PIN (as a number of its own: not inside a time or an id)")
                self.assertNotIn(topic, dp.js("JSON.stringify(window.spiderDebug.events())"), "never the topic")
            finally:
                dp.close()
            # 6.1: at the PC, a new PIN lifts the lock (the wrong guesses were at the old one)
            H.settings(remotePinTries=3, remotePin="5678")
            self.assertFalse(H.js("window.spider.remote().locked"))
            self.assertTrue(self.phone_ask(topic, "5678 status").startswith("Spider is idle"))
            new = "\n".join(H.silk_lines()[n0:])
            self.assertRegex(new, r"\|REMOTE\|DECISION\|UNLOCKED at the PC: the PIN changed")
            self.assertNotIn("5678", silk_text(H.silk_lines()[n0:]), "the PIN is never written down")
        finally:
            H.reset_settings(learn=False, replay=False)
        # the SPHERE website: off, then on (Stop, Pause, Resume, Status), never more without its own switch
        site = H.b.new_tab(H.base + "/sphere-site/index.html")
        try:
            self.wait_page(site, "!!(window.sphereSite && window.sphereSite.spinState().linked)", "the website to find Spider")
            self.assertFalse(site.js("window.sphereSite.commandsShown()"), "no buttons while it is off")
            site.js("window.sphereSite.command('stop'); true")
            self.wait_page(site, "window.sphereSite.lastReply().includes('are off')", "the website to hear no")
            H.settings(remoteSphere=True, approveOrdinary="auto")
            self.wait_page(site, "window.sphereSite.commandsShown()", "the buttons to show")
            self.work("/shop")
            H.go("do", "wait 40 seconds")
            H.wait(lambda s: (s.get("status") or "") not in ("Idle", "Starting"), 20, "the task to start")
            site.js("window.sphereSite.command('pause'); true")
            self.wait_page(site, "window.sphereSite.lastReply().startsWith('Pausing')", "pause from the website")
            self.assertTrue(H.js("window.spider.engine.paused"))
            site.js("window.sphereSite.command('status'); true")
            self.wait_page(site, "window.sphereSite.lastReply().startsWith('Spider is paused')", "status on the website")
            said = site.js("window.sphereSite.lastReply()")
            self.assertNotIn("wait 40", said, "the website never hears the task")
            self.assertNotIn("Brain", said)
            # unless you turn on Settings, Connected apps, "Also show the task and next step on the SPHERE website"
            H.settings(remoteSphere=True, approveOrdinary="auto", sphereSiteDetails=True)
            site.js("window.sphereSite.command('status'); true")
            self.wait_page(site, "window.sphereSite.lastReply().includes('Task: wait 40 seconds')", "status with the task")
            self.assertIn("Brain:", site.js("window.sphereSite.lastReply()"))
            H.settings(remoteSphere=True, approveOrdinary="auto", sphereSiteDetails=False)
            site.js("window.sphereSite.command('status'); true")
            self.wait_page(site, "(r => r.startsWith('Spider is paused') && !r.includes('Task:'))(window.sphereSite.lastReply())", "status without it again")
            site.js("window.sphereSite.command('resume'); true")
            self.wait_page(site, "window.sphereSite.lastReply() === 'Carrying on.'", "resume from the website")
            site.js("window.sphereSite.command('allow'); true")
            self.wait_page(site, "window.sphereSite.lastReply().includes('SPHERE can only see, stop, pause and resume')", "no more than that")
            site.js("window.sphereSite.command('stop'); true")
            self.wait_page(site, "window.sphereSite.lastReply().startsWith('Stopping everything')", "stop from the website")
            H.wait_idle(15)
            self.assertIn("From the SPHERE website: stop", H.js("document.getElementById('log').textContent"))
        finally:
            site.close()
            H.reset_settings(learn=False, replay=False)
        # Spider's own SPHERE page always has Stop, Pause and Resume (the website switch is off again)
        sp = H.b.new_tab("chrome-extension://%s/sphere.html" % H.ext)
        try:
            self.wait_page(sp, "!!document.querySelector('#mission [data-cmd=stop]')", "SPHERE to open")
            H.settings(approveOrdinary="auto")
            self.work("/shop")
            H.go("do", "wait 40 seconds")
            H.wait(lambda s: (s.get("status") or "") not in ("Idle", "Starting"), 20, "the task to start")
            sp.js("document.querySelector('#mission [data-cmd=stop]').click(); true")
            self.wait_page(sp, "document.getElementById('m_reply').textContent.startsWith('Stopping everything')", "stop from SPHERE")
            H.wait_idle(15)
            self.assertRegex("\n".join(H.silk_lines()[-12:]), r"\|REMOTE\|DECISION\|STOP from page :: Stopping everything")
        finally:
            sp.close()
            H.reset_settings()

    def test_98zr_sphere_draws_every_kind_and_says_why_two_things_are_linked(self):
        """6.6.2 "Everything connected": "Show me everything connected to Caveman Focus" in the panel opens SPHERE on
        Caveman Focus (never a task); every kind of thing has its own symbol in the key, and the key hides or shows a
        kind; a click on a line between two things says why they are linked (the record's own words); the breadcrumb
        keeps where you started and how you got to each thing; Spider shows its abilities, work and relationships;
        One Spider's helper version comes from the file list Spider shipped with."""
        files = H.js("fetch('FILES.json').then((r) => r.json()).then((f) => ({ spider: f.spider, helper: f.helper }))")
        silk0 = len(H.silk_lines())
        H.go("do", "Show me everything connected to Caveman Focus")
        tg = self.until(lambda: next((t for t in H.b._http("/json/list") if t.get("type") == "page" and "/sphere.html" in t.get("url", "")), None), 20, "SPHERE opened")
        sp = Page(H.b, tg)
        try:
            self.assertTrue(tg["url"].endswith("/sphere.html#focus=Caveman%20Focus"), tg["url"])
            self.assertFalse(H.js("window.spider.engine.busy"), "the phrase is never a task")
            self.assertIn("SPHERE opens on Caveman Focus: everything connected to it is bright", H.js("document.querySelector('#log').innerText"))
            sp.call("Emulation.setDeviceMetricsOverride", {"width": 1400, "height": 900, "deviceScaleFactor": 1, "mobile": False})
            self.until(lambda: sp.js("!!(window.sphere && window.sphere.state().selected === 'project:Caveman Focus')"), 30, "SPHERE on Caveman Focus")
            time.sleep(2.0)                         # the turn to the front settles
            self.assertEqual(len(H.silk_lines()), silk0, "nothing was written to the ledger: no task started")
            self.assertEqual(sp.js("window.sphere.crumbs()"), [{"id": "project:Caveman Focus", "via": "", "label": "Caveman Focus"}])
            self.assertEqual(sp.js("document.querySelector('#crumbs li.start').innerText"), "Started at Caveman Focus")
            info = sp.js("window.sphere.state().info").lower()
            for want in ("projects and applications in caveman focus (23)", "in spider (6)", "talks to spider (6)", "not joined yet (11)", "active missions",
                         "no work loop is running for caveman focus now"):
                self.assertIn(want, info)
            kinds = sp.js("window.sphere.kinds()")
            for k, n in (("application", 21), ("requirement", 17), ("document", 17), ("ability", 10)):
                self.assertEqual(kinds.get(k), n, kinds)
            self.assertGreaterEqual(kinds.get("project", 0), 1, "Caveman Focus, and any project an earlier task named")
            self.assertEqual(sp.js("window.sphere.guesses()"), [], "every link is of a kind SPHERE knows")
            self.assertTrue({"contains", "belongs to", "requires", "supports"} <= set(sp.js("window.sphere.rels()")))
            # the key: each kind with its symbol and how many there are, the owner's eleven first; the seven kinds of line
            key = sp.js("[...document.querySelectorAll('#key_kinds .keykind')].map((b) => [b.dataset.kind, b.querySelector('.kn').textContent, !!b.querySelector('canvas.keysym')])")
            self.assertEqual([k[0] for k in key[:11]], ["project", "mission", "task", "application", "repository", "skill", "script", "block", "document", "evidence", "action"])
            self.assertTrue(all(k[2] for k in key), "every kind has its symbol")
            self.assertIn(["application", "21", True], key)
            self.assertEqual(sp.js("[...document.querySelectorAll('#key_rels .keyrel .kw')].map((x) => x.textContent)"),
                             ["contains", "belongs to", "requires", "produces", "supports", "depends on", "blocks"])
            # a real click on the line from Mission Control to Caveman Focus: why they are linked
            pt = None
            for u in (0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74):
                q = sp.js("window.sphere.edgeAt('app:mc', 'project:Caveman Focus', %s)" % u)
                if q and sp.js("window.sphere.hitAt(%s, %s)" % (q["x"], q["y"]))["edge"] == {"a": "app:mc", "b": "project:Caveman Focus"}:
                    pt = q
                    break
            self.assertTrue(pt, "a point on the line that is not under a symbol")
            left, top = sp.js("(() => { const r = document.querySelector('#sky').getBoundingClientRect(); return [r.left, r.top]; })()")
            x, y = left + pt["x"], top + pt["y"]
            sp.call("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y, "button": "none", "buttons": 0})
            time.sleep(0.2)
            self.assertEqual(sp.js("document.querySelector('#tip').textContent"), "Mission Control belongs to Caveman Focus · click: why they are linked")
            for typ in ("mousePressed", "mouseReleased"):
                sp.call("Input.dispatchMouseEvent", {"type": typ, "x": x, "y": y, "button": "left", "clickCount": 1, "buttons": 1 if typ == "mousePressed" else 0})
            time.sleep(0.4)
            self.assertEqual(sp.js("window.sphere.state().edge"), {"a": "app:mc", "b": "project:Caveman Focus"})
            info = sp.js("window.sphere.state().info")
            self.assertIn("Mission Control belongs to Caveman Focus (one is part of the other).", info)
            self.assertIn('The record calls it "part of Caveman Focus" (from Mission Control to Caveman Focus).', info)
            self.assertIn("One Spider, from your notes: Mission Control is a part of Caveman Focus (talks to Spider).", info)
            # from the line to one of its ends: the trail says how you got there
            sp.js("[...document.querySelectorAll('#info .rel button')].find((b) => b.textContent === 'Application: Mission Control').click(); true")
            time.sleep(0.4)
            self.assertEqual(sp.js("window.sphere.state().selected"), "app:mc")
            self.assertEqual([(c["via"], c["label"]) for c in sp.js("window.sphere.crumbs()")], [("", "Caveman Focus"), ("contains", "Mission Control")])
            info = sp.js("window.sphere.state().info")
            self.assertIn("Talks to Spider", info)
            self.assertEqual(sp.js("document.querySelector('#info a.btnlink[href^=\"settings.html#\"]').getAttribute('href')"), "settings.html#missionControlUrl")
            # each connection by kind, with the record's words, and Why?
            groups = sp.js("[...document.querySelectorAll('#info .relgroup h5')].map((h) => h.textContent)")
            self.assertEqual(sorted(groups), ["Mission Control belongs to (1)", "Mission Control supports (1)"])
            sp.js("[...document.querySelectorAll('#info .relgroup')].find((g) => /supports/.test(g.querySelector('h5').textContent)).querySelector('.relwhy').click(); true")
            why = sp.js("document.querySelector('#info .whyline:not(.hidden)').innerText")
            self.assertIn("Mission Control supports SPIDER (one helps or proves the other).", why)
            self.assertIn('The record calls it "talks to Spider" (from Mission Control to SPIDER).', why)
            self.assertIn("One Spider, from your notes: Mission Control talks to Spider (its setting: missionControlUrl).", why)
            sp.js("[...document.querySelectorAll('#info .relgo')].find((b) => b.textContent === 'SPIDER').click(); true")
            time.sleep(0.4)
            self.assertEqual([(c["via"], c["label"]) for c in sp.js("window.sphere.crumbs()")], [("", "Caveman Focus"), ("contains", "Mission Control"), ("supports", "SPIDER")])
            info = sp.js("window.sphere.state().info")
            self.assertIn("Nothing: Spider is idle.", info)
            self.assertEqual(sp.js("[...document.querySelectorAll('#info .rel')][0].querySelectorAll('button').length"), 10, "Spider's ten abilities")
            summary = re.search(r"Spider ((?:[a-z ]+ \d+, )*[a-z ]+ \d+)\.", info).group(1).split(", ")
            self.assertEqual(sorted(re.sub(r" \d+$", "", p) for p in summary), ["contains", "is supported by", "supports"], summary)
            works = [r for r in sp.js("window.sphere.related('spider')") if r["word"] == "supports"]
            self.assertTrue(works and all(r["id"].startswith("project:") for r in works), works)   # the projects it works on: the one in Settings, and any a work loop named
            self.assertIn("supports %d" % len(works), summary)
            counts = [int(p.rsplit(" ", 1)[1]) for p in summary]
            self.assertEqual(counts, sorted(counts, reverse=True), "the most first")
            # back to where you started: the trail stays; Back steps back along it
            sp.js("document.querySelector('#tostart').click(); true")
            time.sleep(0.3)
            self.assertEqual(sp.js("window.sphere.state().selected"), "project:Caveman Focus")
            self.assertEqual(len(sp.js("window.sphere.crumbs()")), 3)
            self.assertTrue(sp.js("document.querySelector('#tostart').disabled"))
            sp.js("document.querySelector('#back').click(); true")
            time.sleep(0.3)
            self.assertEqual(sp.js("window.sphere.state().selected"), "app:mc")
            # the key hides a kind (and says so), and shows it again
            sp.js("document.querySelector('#key_kinds .keykind[data-kind=\"document\"]').click(); true")
            time.sleep(0.5)
            self.assertIn("17 hidden by the key (Document)", sp.js("document.querySelector('#subtitle').textContent"))
            self.assertEqual(sp.js("JSON.parse(localStorage.getItem('spider.sphere.hide'))"), ["document"])
            self.assertIsNone(sp.js("window.sphere.nodeAt('doc:D19')"), "a hidden kind is not drawn")
            self.assertEqual(sp.js("document.querySelector('#key_kinds .keykind[data-kind=\"document\"]').getAttribute('aria-pressed')"), "false")
            sp.js("document.querySelector('#key_kinds .keykind[data-kind=\"document\"]').click(); true")
            time.sleep(0.5)
            self.assertNotIn("hidden", sp.js("document.querySelector('#subtitle').textContent"))
            self.assertTrue(sp.js("!!window.sphere.nodeAt('doc:D19')"))
            # the same words in SPHERE's own search box; a requirement, its pieces and why it needs them
            sp.js("(() => { const i = document.querySelector('#search'); i.value = 'everything connected to P04'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true; })()")
            time.sleep(0.4)
            self.assertEqual(sp.js("window.sphere.state().selected"), "req:P04")
            self.assertEqual([c["label"] for c in sp.js("window.sphere.crumbs()")], ["P04 One Spider, synchronized interfaces"], "the trail starts again there")
            self.assertEqual(sp.js("document.querySelectorAll('#info .envstat').length"), 6, "its six pieces, each with its colour here")
            rel = sp.js("window.sphere.related('req:P04')")
            grp = [r for r in rel if r["word"] == "requires"]
            self.assertTrue(grp, rel)
            w = sp.js("window.sphere.why('req:P04', %s)" % json.dumps(grp[0]["id"]))
            self.assertRegex(w["lines"][2], r"^P04 is proved by [A-Z]+-[A-Z0-9]+(, [A-Z]+-[A-Z0-9]+)* \(your checklist\)\.$")
            self.assertIn({"id": "doc:D19", "word": "belongs to", "kind": "lists"}, [dict(r) for r in rel])
            # the address works on an open SPHERE too
            sp.js("location.hash = '#focus=Mission%20Control'; true")
            time.sleep(0.5)
            self.assertEqual(sp.js("window.sphere.state().selected"), "app:mc")
            cov = sp.js("window.sphere.doCoverage()")
            self.assertEqual(cov["covered"], cov["nodes"], cov["none"])
            # One Spider: the helper's version is the one Spider shipped with
            sp.js("window.sphere.select('app:helper'); true")
            time.sleep(0.3)
            self.assertIn("Helper\tIn Spider · ships with each Spider (%s with Spider %s)" % (files["helper"], files["spider"]), sp.js("window.sphere.state().info"))
            H.js("window.spiderBay.open('one'); true")
            self.until(lambda: (lambda x: x if x and x["drawn"] > 0 else None)(H.js("window.spiderBay.one()")), 10, "the bay's One Spider drawn")
            H.js("window.spiderBay.onePick('helper'); true")
            self.until(lambda: "ships with each Spider (%s with Spider %s)" % (files["helper"], files["spider"]) in H.js("document.querySelector('#one_info').innerText"), 10, "the bay's One Spider says the helper's version")
        finally:
            try:
                sp.js("localStorage.removeItem('spider.sphere.hide'); true")
            except CDPError:
                pass
            sp.close()

    def sphere_in_panel_window(self):
        """SPHERE as a new tab in the panel's own window, so a page opened after it there (self.work) hides it. A tab
        from /json/new goes to whichever window Chrome last used, which depends on the windows earlier tests left:
        the full 6.6.2 lab found SPHERE in front in another window, drawing every move."""
        url = "chrome-extension://%s/sphere.html" % H.ext
        before = {t.get("id") for t in H.b._http("/json/list")}
        H.js("chrome.tabs.getCurrent().then((me) => chrome.tabs.create({windowId: me.windowId, url: %s, active: true})).then(() => true)" % json.dumps(url))
        for _ in range(80):
            tg = next((t for t in H.b._http("/json/list") if t.get("type") == "page" and t.get("id") not in before and t.get("url", "").startswith(url)), None)
            if tg:
                return Page(H.b, tg)
            time.sleep(0.25)
        raise AssertionError("SPHERE did not open in the panel's window")

    @staticmethod
    def sparks_said(sp):
        """What SPHERE had heard of Spider's moves (for a failure's message: the full 6.6.2 lab once counted none)."""
        out = {}
        for k, expr in (("sparks", "(() => { const s = window.sphere.sparks(); return { run: s.run, done: s.done, last: s.last, made: s.made.length }; })()"),
                        ("seen", "document.visibilityState"), ("url", "location.href"), ("errors", "(window.__errs || []).slice(0, 5)"),
                        ("start", "(() => { const e = document.body.firstElementChild; return e && e.tagName === 'PRE' ? e.textContent.slice(0, 300) : ''; })()"),
                        ("moves", "(() => { const m = window.sphere.state().moves; return m && { heardAgo: m.heardAgo, shown: m.shown }; })()"),
                        ("tap", "(window.__tap || []).slice(-40)")):
            try:
                out[k] = sp.js(expr)
            except Exception as e:      # noqa: BLE001 (a message never fails the test itself)
                out[k] = "?" + str(e)[:80]
        try:
            out["engine"] = H.js("(() => { const e = window.spider.engine, s = e.settings || {}; return { movesOn: s.movesOn, same: JSON.stringify(s) === JSON.stringify(window.spider.getSettings()),"
                                 " panelMovesOn: window.spider.getSettings().movesOn, brain: s.brain, ais: s.ais, selftesting: !!e.selftesting, busy: !!e.busy }; })()")
        except Exception as e:          # noqa: BLE001
            out["engine"] = "?" + str(e)[:80]
        try:
            out["panel"] = (H.state().get("moves") or {}).get("total")
            out["panels"] = len([t for t in H.b._http("/json/list") if "panel.html" in t.get("url", "")])
            out["spheres"] = len([t for t in H.b._http("/json/list") if "sphere.html" in t.get("url", "")])
        except Exception as e:          # noqa: BLE001
            out["panel"] = "?" + str(e)[:80]
        return json.dumps(out, default=str)[:4000]

    def test_98zs_moves_travel_the_sphere_and_a_cut_off_task_waits_grey_with_its_resume_knot(self):
        """6.6.2: SPHERE draws Spider's moves on the sphere itself, in 3D: each new move a spark along the sphere's own
        lines, in the colour Spider at work gives it (out from SPIDER to Browser, to AI brains and on to the AI by its
        name, back for each answer; a move of Spider itself rings SPIDER), and the lines it used keep the colour for a
        moment; with Calm nothing travels. A task cut off when Spider closed is offered again grey with a Resume knot:
        on Spider at work (its saved moves grey, the knot where it stopped; a click on the knot resumes it) and on
        SPHERE (its bubble grey with the knot; the card's button shows the panel's offer and never starts it)."""
        H.reset_settings(learn=False, replay=False, approveOrdinary="auto")
        sp = self.sphere_in_panel_window()                 # so the work page opened next hides it
        try:
            self.wait_page(sp, "!!(window.sphere && window.sphere.state().nodes > 0 && window.sphere.state().moves)", "SPHERE, with the panel's moves so far", 30)
            sp.call("Emulation.setDeviceMetricsOverride", {"width": 1400, "height": 900, "deviceScaleFactor": 1, "mobile": False})
            sp.js("window.__fly = 0; window.__flyT = setInterval(() => { window.__fly = Math.max(window.__fly, window.sphere.sparks().now.length); }, 20); true")
            sp.js("window.__errs = []; addEventListener('error', (e) => window.__errs.push(String(e.message)));"
                  " addEventListener('unhandledrejection', (e) => window.__errs.push('rejected: ' + String((e.reason && e.reason.message) || e.reason))); true")
            sp.js("window.__tap = []; window.__tapCh = new BroadcastChannel('spider'); window.__tapCh.onmessage = (e) => { const d = e.data || {};"
                  " if (/^(move|moves|beat|cmd)$/.test(d.type)) { window.__tap.push([d.type, d.total == null ? null : d.total, d.cmd || '',"
                  " Array.isArray(d.list) ? d.list.length : null, d.m ? (d.m.station || '-') + ':' + d.m.act : '']);"
                  " if (window.__tap.length > 120) window.__tap.shift(); } }; true")
            run0 = sp.js("window.sphere.sparks().run")
            # 1. a real task that asks the AI for each step: each of its moves travels the sphere
            self.work("/long")
            t0 = H.js("new Date().toISOString()")
            H.go("do", "scroll forever please")
            H.wait(self.scrolls_since(t0), 60, "two scrolls of this task (an earlier test's are still in the log)")
            tid = H.js("window.spider.engine.tid")
            self.assertEqual(sp.js("window.__fly"), 0, "SPHERE behind the work tab: nothing animates (each move is counted, never replayed later)")
            self.assertGreater(sp.js("window.sphere.sparks().done"), run0, self.sparks_said(sp))
            sp.call("Page.bringToFront")                       # SPHERE in front, Spider still working in its tab
            time.sleep(0.3)
            a0 = len([m for m in sp.js("window.sphere.sparks()")["made"] if m["station"] == "ai" and m["act"] == "answer"])
            self.until(lambda: len([m for m in sp.js("window.sphere.sparks()")["made"] if m["station"] == "ai" and m["act"] == "answer"]) >= a0 + 1
                       and sp.js("window.__fly") > 0, 30, "a spark on its way, with SPHERE in front")
            sk = sp.js("window.sphere.sparks()")
            made = sk["made"]
            self.assertGreaterEqual(sk["run"] - run0, 6, sk)
            starts = [m for m in made if m["act"] == "start"]
            self.assertTrue(starts and starts[-1]["path"] == [] and starts[-1]["ring"] == "spider", "a task starts: SPIDER rings")
            asks = [m for m in made if m["station"] == "ai" and m["act"] == "ask"]
            answers = [m for m in made if m["station"] == "ai" and m["act"] == "answer"]
            self.assertEqual(asks[-1]["path"], ["spider", "hub:brains", "ai:planner"], "on to the AI by its name")
            self.assertEqual(asks[-1]["dir"], "out")
            self.assertEqual(answers[-1]["path"], ["ai:planner", "hub:brains", "spider"], "and back for its answer")
            self.assertEqual(answers[-1]["dir"], "in")
            thinking = sp.js("getComputedStyle(document.body).getPropertyValue('--state-thinking').trim()")
            self.assertEqual(asks[-1]["color"].lower(), thinking.lower(), "the colour Spider at work gives the AI")
            steps = [m for m in made if m["station"] == "page" and m["act"] == "step"]
            self.assertTrue(steps, made)
            self.assertEqual(steps[-1]["path"], ["spider", "hub:browser"], "a test page's site is not drawn, so as far as Browser")
            browser = sp.js("getComputedStyle(document.body).getPropertyValue('--state-browser').trim()")
            self.assertEqual(steps[-1]["color"].lower(), browser.lower(), "the colour Spider at work gives a step on the page")
            self.assertTrue(sp.js("window.sphere.sparks()")["traces"] or sp.js("window.sphere.sparks()")["now"], "a line keeps the move's colour for a moment")
            heard = sp.js("window.sphere.state().moves.log.acts")
            self.assertIn("ai:ask", heard)
            # 2. Calm: nothing travels, the lines light up at once
            sp.js("document.querySelector('#calm').click(); true")
            time.sleep(0.1)
            sp.js("window.__fly = 0; true")
            n0 = len([m for m in sp.js("window.sphere.sparks()")["made"] if m["calm"]])
            self.until(lambda: len([m for m in sp.js("window.sphere.sparks()")["made"] if m["calm"] and m["path"]]) >= n0 + 2, 30, "moves while Calm is on")
            self.assertEqual(sp.js("window.__fly"), 0, "with Calm nothing travels")
            self.assertTrue(sp.js("window.sphere.sparks()")["traces"], "the lines it used, lit")
            sp.js("document.querySelector('#calm').click(); true")
            # 3. Spider closes mid-task: the task is cut off
            self.assertEqual(sp.js("window.sphere.cut()"), [], "a running task is never drawn as cut off")
            self.assertNotIn("action:resume", sp.js("window.sphere.state().ids"))
            H.p.call("Page.reload")                           # the panel (and the engine) is gone mid-task
            time.sleep(1.5)
            for _ in range(80):
                try:
                    if H.js("!!(window.spider && window.spider.engine) && !!window.spider.state().resume"):
                        break
                except CDPError:
                    pass
                time.sleep(0.25)
            H.settings()
            self.assertEqual(H.state()["resume"]["tid"], tid)
            # Spider at work: its saved moves grey, the Resume knot where it stopped
            H.p.call("Page.bringToFront")
            time.sleep(0.3)
            mv = H.js("window.spider.moves()")
            cut = mv["log"]["cut"]
            self.assertEqual(cut["tid"], tid, mv["log"])
            self.assertGreaterEqual(cut["steps"], 2)
            self.assertGreaterEqual(cut["per"].get("page", 0), 2, cut)
            self.assertGreaterEqual(cut["per"].get("ai", 0), 1, cut)
            self.assertIn(cut["last"], ("page", "ai"))
            self.assertRegex(cut["line"], r"^%s was cut off when Spider closed, after \d+ steps, at (Page|AI): \"scroll forever please\"\. Its \d+ moves are drawn grey \(.+\)\. The knot is where it stopped: Resume it carries on from there\.$" % tid)
            self.assertTrue(mv["knot"], "the knot is drawn")
            self.assertIn("%s was cut off when Spider closed" % tid, mv["log"]["summary"])
            H.js("document.querySelector('#mv_canvas').scrollIntoView({ block: 'center' }); true")
            time.sleep(0.3)
            px = H.js("""(() => { const c = document.querySelector('#mv_canvas'), r = c.getBoundingClientRect(), k = window.spider.moves().knot, d = c.width / r.width;
                const p = c.getContext('2d').getImageData(Math.round(k.x * d), Math.round(k.y * d), 1, 1).data;
                return { px: [p[0], p[1], p[2]], want: getComputedStyle(c).getPropertyValue('--state-waiting').trim(), x: r.left + k.x, y: r.top + k.y }; })()""")
            want = [int(px["want"].lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)] if px["want"].startswith("#") and len(px["want"]) == 7 else None
            if want:
                self.assertTrue(all(abs(a - b) <= 40 for a, b in zip(px["px"], want)), "the knot in the colour of what needs you: %r vs %r" % (px["px"], want))
            # SPHERE: the panel sent it; the task's bubble is grey with the knot
            sp.call("Page.bringToFront")
            self.until(lambda: (sp.js("window.sphere.state().moves.log.cut") or {}).get("tid") == tid, 15, "SPHERE's Spider at work has the cut-off task")
            self.until(lambda: [c for c in sp.js("window.sphere.cut()") if c["id"] == "task:" + tid], 20, "the cut-off task grey on the sphere")
            sp.js("window.sphere.select('task:%s'); true" % tid)
            time.sleep(1.6)                                    # the turn to the front settles
            k = self.until(lambda: (lambda c: c[0]["knot"] if c and c[0]["knot"] else None)(sp.js("window.sphere.cut()")), 10, "the knot drawn")
            info = sp.js("window.sphere.state().info")
            self.assertRegex(info, r"Cut off when Spider closed, after \d+ steps .*Drawn grey, with the Resume knot")
            self.assertIn("action:resume", sp.js("window.sphere.state().ids"))
            spx = sp.js("""(() => { const c = document.querySelector('#sky'), d = c.width / c.getBoundingClientRect().width;
                const p = c.getContext('2d').getImageData(Math.round(%s * d), Math.round(%s * d), 1, 1).data; return [p[0], p[1], p[2]]; })()""" % (k["x"], k["y"]))
            gold = sp.js("getComputedStyle(document.documentElement).getPropertyValue('--cf-gold').trim()")
            if gold.startswith("#") and len(gold) == 7:
                g = [int(gold[i:i + 2], 16) for i in (1, 3, 5)]
                self.assertTrue(all(abs(a - b) <= 50 for a, b in zip(spx, g)), "the knot is gold on the sphere: %r vs %r" % (spx, g))
            # its card's button shows the panel's offer; nothing starts
            sp.js("[...document.querySelectorAll('#info button')].find((b) => b.textContent === 'Show the Resume offer').click(); true")
            note = self.until(lambda: sp.js("(document.querySelector('#info .donote') || {}).textContent || ''"), 5, "the panel answered")
            self.assertEqual(note, 'The Spider panel shows the offer: click "Resume it" there (or the knot on Spider at work).')
            self.assertTrue(H.js("document.querySelector('#resume').classList.contains('flash')"))
            self.assertFalse(H.js("window.spider.engine.busy"), "SPHERE never starts it")
            # a real click on the knot: it resumes (measured again: the panel scrolled to show its offer)
            H.p.call("Page.bringToFront")
            H.js("document.querySelector('#mv_canvas').scrollIntoView({ block: 'center' }); true")
            time.sleep(0.4)
            px = H.js("(() => { const r = document.querySelector('#mv_canvas').getBoundingClientRect(), k = window.spider.moves().knot; return { x: r.left + k.x, y: r.top + k.y }; })()")
            H.p.call("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": px["x"], "y": px["y"], "button": "none", "buttons": 0})
            time.sleep(0.2)
            self.assertEqual(H.js("document.querySelector('#mv_canvas').title"), "Resume %s: carry on from where it stopped" % tid)
            for typ in ("mousePressed", "mouseReleased"):
                H.p.call("Input.dispatchMouseEvent", {"type": typ, "x": px["x"], "y": px["y"], "button": "left", "clickCount": 1, "buttons": 1 if typ == "mousePressed" else 0})
            H.wait(lambda st: st.get("mission") and st["mission"]["tid"] != tid and st["mission"]["state"] in ("thinking", "browser"), 60, "the resumed task")
            new_tid = H.js("window.spider.engine.tid")
            self.assertRegex("\n".join(H.silk_lines()), r"TASK %s START mode=do .*resumes=%s" % (new_tid, tid))
            self.assertIsNone(H.js("window.spider.moves().log.cut"), "resumed: no longer grey")
            self.assertIsNone(H.js("window.spider.moves().knot"))
            self.until(lambda: sp.js("window.sphere.state().moves.log.cut") is None, 10, "SPHERE's Spider at work let it go")
            H.js("window.spider.engine.stop(); true")
            H.wait_idle(60)
            self.until(lambda: not sp.js("window.sphere.cut()"), 20, "nothing grey on the sphere once it carried on")
            # a sharper screen (the window moved, or the zoom changed): the map and its board are drawn again at the new
            # scale, not left blurry (before 6.6.2 they waited for a change of size, which never came)
            sp.call("Page.bringToFront")
            sharp = "(() => { const c = document.querySelector('%s'), r = c.getBoundingClientRect(); return c.width === Math.round(r.width * Math.min(%s, devicePixelRatio)); })()"
            self.assertTrue(sp.js(sharp % ("#sky", 2)) and sp.js(sharp % ("#mvs_canvas", 3)))
            sp.call("Emulation.setDeviceMetricsOverride", {"width": 1400, "height": 900, "deviceScaleFactor": 2, "mobile": False})
            self.until(lambda: sp.js("devicePixelRatio") == 2 and sp.js(sharp % ("#sky", 2)), 10, "the map drawn again at twice the pixels, by itself")
            # the lab's pretend screen sends no media event (a real one does, and the board redraws at once): here the
            # board redraws sharp the next time it draws, so the pointer passes over it
            sp.js("document.querySelector('#mvs_canvas').scrollIntoView({ block: 'center' }); true")
            time.sleep(0.3)
            b = sp.js("(() => { const r = document.querySelector('#mvs_canvas').getBoundingClientRect(); return { x: r.left + r.width * 0.3, y: r.top + r.height * 0.3 }; })()")
            sp.call("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": b["x"], "y": b["y"], "button": "none", "buttons": 0})
            sp.call("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": b["x"] + 60, "y": b["y"] + 40, "button": "none", "buttons": 0})
            self.until(lambda: sp.js(sharp % ("#mvs_canvas", 3)), 10, "the board drawn again at twice the pixels")
            sp.call("Emulation.setDeviceMetricsOverride", {"width": 1400, "height": 900, "deviceScaleFactor": 1, "mobile": False})
            self.until(lambda: sp.js("devicePixelRatio") == 1 and sp.js(sharp % ("#sky", 2)), 10, "and back")
        finally:
            try:
                sp.js("clearInterval(window.__flyT); true")
            except CDPError:
                pass
            sp.close()

    # ---- 6.6.2 C: pause one swarm task alone; who has the mouse and keyboard
    def test_98zt_one_swarm_task_pauses_on_its_own_and_the_others_carry_on(self):
        """6.6.2 (idea 97): the ⏸ on a swarm task's row pauses only that task at its next safe point;
        the other tasks carry on. ▶ on its row, or "resume 2" from afar, carries it on. Resume for the
        whole swarm never wakes a task you paused on its own; Pause and Resume alone still hold and
        carry on them all."""
        auto = {"approve" + k: "auto" for k in ("Ordinary", "Send", "Money", "Agree")}
        H.reset_settings(learn=False, replay=False, swarmMax=2, **auto)
        sp = self.sphere_tab(open_one=True)
        self.work("/shop")
        n0 = len(H.silk_lines())
        many = ", then ".join(["wait 3 seconds"] * 12)          # a safe point every 3 seconds (a pause holds between steps)
        H.go("swarm", many + "\n" + many)
        H.wait(lambda s: len(s.get("swarm") or []) == 2 and all(r.get("tid") for r in (s.get("swarm") or [])), 60, "two workers going")
        pz = lambda n: "document.querySelector('#sw_rows .swpause[data-n=\"%d\"]')" % n
        cmd = lambda t: H.js("window.spider.remoteCommand(%s, 'page')" % json.dumps(t))
        try:
            self.assertEqual(H.js("%s.title" % pz(1)), "Pause only #1; the other tasks carry on")
            self.assertEqual(H.js("%s.textContent" % pz(1)), "⏸")
            H.js("%s.click(); true" % pz(1))
            st = H.wait(lambda s: (s.get("swarm") or [{}])[0].get("state") == "paused", 20, "the first to hold at its next safe point")
            rows = st["swarm"]
            self.assertEqual(rows[0]["cap"], "Paused on its own: ▶ on its row carries it on (the other tasks carry on)")
            self.assertTrue(rows[0]["held"])
            self.assertNotEqual(rows[1].get("state"), "paused", "the second carries on: %r" % rows[1])
            self.assertIn("1 paused", st["mission"]["cap"])
            self.assertEqual(H.js("%s.textContent" % pz(1)), "▶")
            self.assertEqual(H.js("%s.title" % pz(1)), "Carry on #1 (paused on its own)")
            self.assertEqual(H.js("%s.textContent" % pz(2)), "⏸")
            # the second really carries on: its step count goes up while the first holds still
            step1 = rows[0].get("step") or 0
            step2 = rows[1].get("step") or 0
            st = H.wait(lambda s: ((s.get("swarm") or [{}, {}])[1].get("step") or 0) > step2, 25, "the second's next step")
            self.assertEqual(st["swarm"][0].get("step") or 0, step1, "the first holds still")
            self.assertEqual(st["swarm"][0]["state"], "paused")
            # from afar: what cannot be done says so and changes nothing
            self.assertEqual(cmd("pause 9"), "The swarm has no task #9 (it has 2); nothing changed (pause alone pauses them all).")
            self.assertEqual(cmd("pause 1"), 'Task #1 of the swarm is already paused on its own ("resume 1" carries it on).')
            self.assertEqual(cmd("resume 2"), "Task #2 of the swarm is not paused on its own; nothing changed.")
            self.assertIn("1 paused on its own", cmd("status"))
            # Pause and Resume for the whole swarm: Resume carries on the second, never the first (you paused it on its own)
            self.assertEqual(cmd("pause"), "Pausing at the next safe point (resume carries on, stop still stops).")
            H.wait(lambda s: (s.get("swarm") or [{}, {}])[1].get("state") == "paused", 25, "the whole swarm to hold")
            self.assertEqual(cmd("resume 2"), 'Task #2 of the swarm is not paused on its own; nothing changed ("resume" carries on the whole swarm).')
            self.assertEqual(cmd("resume"), "Carrying on.")
            st = H.wait(lambda s: (s.get("swarm") or [{}, {}])[1].get("state") not in ("paused", None), 15, "the second to carry on")
            time.sleep(1.5)
            st = H.state()
            self.assertEqual(st["swarm"][0]["state"], "paused", "Resume never wakes a task paused on its own: %r" % st["swarm"][0])
            self.assertTrue(st["swarm"][0]["held"])
            # "resume 1" from SPHERE's line for worker #1 (▶): it carries on
            wb = "document.querySelector('#m_workers .wpause[data-n=\"1\"]')"
            self.until(lambda: sp.js("!!%s && %s.textContent === '▶'" % (wb, wb)), 15, "SPHERE's ▶ for worker #1")
            self.assertEqual(sp.js("%s.title" % wb), "Carry on #1 (paused on its own)")
            sp.js("%s.click(); true" % wb)
            self.until(lambda: sp.js("document.querySelector('#m_reply').textContent").startswith("Carrying on"), 10, "SPHERE's answer")
            self.assertEqual(sp.js("document.querySelector('#m_reply').textContent"), "Carrying on task #1 of the swarm.")
            st = H.wait(lambda s: (s.get("swarm") or [{}])[0].get("state") != "paused", 15, "the first to carry on")
            self.assertFalse(st["swarm"][0].get("held"))
            self.assertEqual(H.js("%s.textContent" % pz(1)), "⏸")
            # pause the second from afar, then carry it on with its ▶
            self.assertEqual(cmd("pause 2"), 'Pausing only task #2 of the swarm at its next safe point; the other tasks carry on ("resume 2" carries it on).')
            H.wait(lambda s: (s.get("swarm") or [{}, {}])[1].get("state") == "paused", 25, "the second to hold")
            H.js("%s.click(); true" % pz(2))
            H.wait(lambda s: not (s.get("swarm") or [{}, {}])[1].get("held"), 10, "the second to carry on")
            st = H.wait(lambda s: s["result"] is not None, 120, "the swarm to end")
            H.wait_idle(30)
            self.assertEqual([r["status"] for r in st["swarm"]], ["DONE", "DONE"], st["swarm"])
            text = "\n".join(H.silk_lines()[n0:])
            sid = re.search(r"\|SWARM (S-\d+) START n=2 at_once=2\b", text).group(1)
            self.assertRegex(text, r"\|KEEPER\|DECISION\|SWARM %s #1 T-\d+ PAUSE_ONE by=you :: the other tasks carry on" % sid)
            self.assertRegex(text, r"\|KEEPER\|DECISION\|SWARM %s #1 T-\d+ RESUME_ONE by=Spider's_SPHERE_page\b" % sid)
            self.assertRegex(text, r"\|KEEPER\|DECISION\|SWARM %s #2 T-\d+ PAUSE_ONE by=" % sid)
            self.assertRegex(text, r"\|KEEPER\|DECISION\|SWARM %s #2 T-\d+ RESUME_ONE by=you\b" % sid)
            self.assertRegex(text, r"\|NOTE\|TASK T-\d+ PAUSED at a safe point \(asked from you, this task alone\)")
            log = "\n".join(e["text"] for e in st["log"])
            self.assertIn("#1 paused by you: it holds at its next safe point. The other tasks carry on (▶ on its row carries it on).", log)
            self.assertIn("#1 carries on.", log)
            self.assertEqual(H.js("document.querySelectorAll('#sw_rows .swpause').length"), 0, "no ⏸ once the swarm has ended")
        finally:
            if H.busy():
                H.js("document.querySelector('#stop').click(); true")
                H.wait_idle(30)
            sp.close()
            self.close_swarm_windows(H.state().get("swarm"))   # (left open, the last one focused is where a task that names no page starts)
            H.reset_settings(learn=False, replay=False)

    def test_98zu_the_mouse_and_keyboard_go_one_at_a_time_and_stop_gives_them_back(self):
        """6.6.2 (ideas 55, 56, 96, 515): steps that use this PC's real mouse and keyboard take them one at
        a time, in the order they asked; the panel's chip, SPHERE and "status" say who has them; STOP
        gives them back at once and the step waiting never gets them. (The lab is not Windows: each typing
        step takes them, fails at once and gives them back; on the HP it types for real.)"""
        auto = {"approve" + k: "auto" for k in ("Ordinary", "Send", "Money", "Agree", "Desktop")}
        H.reset_settings(learn=False, replay=False, swarmMax=2, useDesktop=True, **auto)
        sp = self.sphere_tab(open_one=True)
        self.work("/store")
        hold = lambda who: H.js("window.spider.inputHold(%s)" % json.dumps(who))
        chip = lambda: H.js("document.querySelector('#m_input').textContent")
        try:
            hold(None)
            self.assertEqual(chip(), "⌨ Yours")
            self.assertTrue(H.js("document.querySelector('#m_inputline').classList.contains('hidden')"))
            self.until(lambda: sp.js("document.querySelector('#m_input').textContent") == "Yours", 10, "SPHERE: yours")
            n0 = len(H.silk_lines())
            # a slow step has them (the lab holds them, as typing a long note would)
            self.assertTrue(hold("Spider"))
            self.assertEqual(chip(), "⌨ Spider")
            self.assertTrue(H.js("document.querySelector('#m_input').classList.contains('held')"))
            self.until(lambda: sp.js("document.querySelector('#m_input').textContent") == "Spider", 10, "SPHERE: Spider has them")
            self.assertTrue(sp.js("document.querySelector('#m_input').classList.contains('held')"))
            self.assertIn("holding them for a lab test", sp.js("document.querySelector('#m_input').title"))
            # two swarm tasks both type into a window: each waits its turn
            H.go("swarm", "keys test one\nkeys test two")
            st = H.wait(lambda s: len(((s.get("input") or {}).get("waiting") or [])) == 2, 90, "both swarm tasks to wait for the mouse and keyboard")
            order = st["input"]["waiting"]
            self.assertEqual(sorted(order), ["#1", "#2"])
            line = H.js("document.querySelector('#m_inputline').textContent")
            self.assertRegex(line, r"^Mouse and keyboard: Spider has them, holding them for a lab test \(\d+ s\)\. STOP gives them back at once\. "
                                   r"Spider #[12], Spider #[12] wait for them\.$")
            self.assertFalse(H.js("document.querySelector('#m_inputline').classList.contains('hidden')"))
            st = H.wait(lambda s: all("Waiting for the mouse and keyboard" in (r.get("cap") or "") for r in (s.get("swarm") or [])), 10, "each row to say why it waits")
            said = H.js("window.spider.remoteCommand('status', 'page')")
            self.assertIn("Mouse and keyboard: Spider has them", said)
            self.assertIn("wait for them", said)
            # given back: the first in line gets them, types (here it fails at once: not Windows) and gives them back; then the second
            hold(None)
            st = H.wait(lambda s: s["result"] is not None, 90, "the swarm to end")
            H.wait_idle(30)
            st = H.state()
            hist = [h for h in st["input"]["history"] if h["who"] in ("#1", "#2")]
            self.assertEqual([h["who"] for h in hist], order, "in the order they asked: %r" % hist)
            self.assertEqual([h["how"] for h in hist], ["done", "done"])
            self.assertEqual([h["what"] for h in hist], ['typing into "Lab Notepad"'] * 2, "the window, never the words typed")
            self.assertGreaterEqual(hist[1]["took"], hist[0]["gave"], "never two at once")
            self.assertIsNone(st["input"]["holder"])
            self.assertEqual(chip(), "⌨ Yours")
            self.until(lambda: sp.js("document.querySelector('#m_input').textContent") == "Yours", 10, "SPHERE: yours again")
            log = "\n".join(e["text"] for e in st["log"])
            self.assertIn("only built for Windows", log)
            self.assertRegex(log, r"Waiting for the mouse and keyboard: Spider has them \(holding them for a lab test\)\.")
            self.assertNotIn("typed by the lab", json.dumps(st["input"]))
            # STOP gives them back at once, and the step waiting for them never gets them
            self.assertTrue(hold("Spider"))
            H.go("do", "keys test three")
            H.wait(lambda s: len((s.get("input") or {}).get("waiting") or []) == 1, 60, "the task to wait for them")
            # (idea 369) where it goes, and which one: the window's name beside "Goes to", in the panel and on SPHERE
            self.assertEqual(H.js("document.querySelector('#m_route').textContent"), "Windows · Lab Notepad")
            self.until(lambda: sp.js("document.querySelector('#m_route').textContent") == "Windows · Lab Notepad", 10, "SPHERE: Goes to Windows · Lab Notepad")
            self.assertIn("Lab Notepad", sp.js("document.querySelector('#m_route .route').title"))
            t0 = time.time()
            H.js("document.querySelector('#stop').click(); true")
            st = H.wait(lambda s: not (s.get("input") or {}).get("holder") and not (s.get("input") or {}).get("waiting"), 10, "STOP to give them back")
            self.assertLess(time.time() - t0, 5)
            self.assertEqual([h["how"] for h in st["input"]["history"][-2:]], ["STOP", "never had them: STOP"], st["input"]["history"][-2:])
            H.wait_idle(30)
            st = H.state()
            log = "\n".join(e["text"] for e in st["log"])
            self.assertIn("STOP: the mouse and keyboard are yours again (Spider was holding them for a lab test).", log)
            self.assertEqual(chip(), "⌨ Yours")
            self.assertFalse(H.js("window.spider.inputHold(null)"), "the lab's hold went with STOP")
            text = "\n".join(H.silk_lines()[n0:])
            self.assertIn("INPUT given back at once (STOP)", text)
        finally:
            try:
                hold(None)
            except CDPError:
                pass
            if H.busy():
                H.js("document.querySelector('#stop').click(); true")
                H.wait_idle(30)
            sp.close()
            self.close_swarm_windows(H.state().get("swarm"))   # (the full 6.6.2 lab: left open, 99z and 99zz started in one)
            H.reset_settings(learn=False, replay=False)

    def test_98zv_read_site_says_the_sites_health(self):
        """6.6.2: site health. Read site reads the lab's bike clinic site (the start page links to a missing page, one
        robots.txt refuses, one with no title and one the site takes about 1.5 s to answer) with the line for slow at 1 s:
        the result card counts them and names the broken link with the page that linked to it; the file starts with
        every list; the slow page's knot gets its clock on the web in the panel and on SPHERE, and says how long; the
        page robots.txt refused is not called broken; the silk ledger only counts. Then the line at 3 s (as Spider
        ships): nothing slow."""
        H.reset_settings(crawlDelayMs=150, crawlSlowSecs=1)
        self.panel_in_front()
        host = urllib.parse.urlparse(H.base).netloc
        origin = "%s://%s" % (urllib.parse.urlparse(H.base).scheme, host)
        base = H.base + "/clinic"
        sp = None
        try:
            H.js("window.spider.webMemory.forget(%s)" % json.dumps(origin))
            H.go("crawl", base + "/", pages=10)
            H.wait_card("plan")
            H.press("Run")
            st = H.wait(lambda s: s["result"] is not None, 90, "result")
            res = st["result"]
            self.assertEqual(res["title"], "Read 4 pages")
            self.assertEqual(res["health"], {"pages": 5, "broken": 1, "slow": 1, "untitled": 1, "skipped": 1, "slowMs": 1000})
            lines = res["text"].split("\n")
            self.assertIn("Site health: 1 broken link, 1 slow page (over 1 s), 1 page with no title.", lines)
            self.assertIn("⚠ %s/old-offer (HTTP 404), linked from %s/" % (base, base), lines)
            self.assertFalse([l for l in lines if "clinic-notes" in l], "the page robots.txt refused is never called broken")
            self.assertTrue([l for l in lines if re.match(r"^• Repairs\b", l)], "every page read is still listed")
            # the file: every list, at the top
            f = H.js("window.spider.lastFile().text")
            top = f.split("=" * 70)[0]
            self.assertTrue(top.startswith("SITE HEALTH (what Spider saw while it read; nothing is guessed)\nSite health: 1 broken link, 1 slow page (over 1 s), 1 page with no title."), top[:160])
            self.assertIn("Broken links (1):\n- %s/old-offer (HTTP 404), linked from %s/" % (base, base), top)
            self.assertRegex(top, r"Slow pages \(over 1 s\) \(1\):\n- %s/repairs: [12]\.\d s \(\"Repairs\"\)" % re.escape(base))
            self.assertIn("Pages with no title (1):\n- %s/prices" % base, top)
            self.assertIn("Not counted as broken: 1 page Spider chose not to read (robots.txt said no, or not a web page).", top)
            # the web: the slow page's clock, its words, and the line under the web
            end = self.until(lambda: (lambda w: w if w and w["status"] == "DONE" and not w["walking"] and not w["settling"] else None)(H.js("window.spider.web()")),
                             15, "the web finished")
            self.assertEqual(end["slowWords"], "1 slow page (over 1 s)")
            self.assertEqual(end["slowMs"], 1000)
            knots = H.js("(() => window.spider.webSnapshot().snap.list.map((k) => ({u: k.url, st: k.state, slow: !!k.slow, ms: k.ms || 0})))()")
            by = {k["u"][len(base):]: k for k in knots}
            self.assertEqual(sorted(p for p, k in by.items() if k["slow"]), ["/repairs"])
            self.assertGreaterEqual(by["/repairs"]["ms"], 1400, "the time the site took, not Spider's own wait")
            self.assertTrue(all(0 < k["ms"] < 1000 for p, k in by.items() if k["st"] == "read" and p != "/repairs"), by)
            self.assertEqual((by["/old-offer"]["st"], by.get("/private/clinic-notes", {}).get("st")), ("failed", None))
            self.assertEqual(H.js("window.spider.webSnapshot().snap.list.filter((k) => /clinic-notes/.test(k.url)).map((k) => k.state)"), ["refused"])
            words = H.js("import('./lib/web.js').then((W) => W.knotWords(window.spider.webSnapshot().snap.list.find((k) => /repairs$/.test(k.url)), ''))")
            self.assertRegex(words, r" · ⏱ slow: the site took [12]\.\d s to answer$")
            chg = H.js("(document.querySelector('#web_chg') || {}).textContent || ''")
            self.assertIn("Site health: 1 slow page (over 1 s)", chg)
            self.assertIn("slow to answer", chg, "the key says what the clock means")
            self.assertEqual(H.state()["web"]["slow"], 1)
            # SPHERE draws the same clock
            sp = self.sphere_tab(open_one=True)
            got = self.until(lambda: (lambda w: w if w and w["status"] == "DONE" else None)(sp.js("window.sphere.state().web")), 20, "SPHERE's web")
            self.assertEqual(len(got["slow"]), 1)
            self.assertIn("1 slow page (over 1 s)", sp.js("(document.querySelector('#w_chg') || {}).textContent || ''"))
            # the ledger counts, never pages or words
            said = silk_text(H.silk_lines()[-40:]).split("\n")
            hl = [l for l in said if " HEALTH " in l]
            self.assertTrue(hl and hl[-1].endswith("HEALTH broken=1 slow=1 untitled=1 skipped=1 slow_after=1s"), hl[-3:])
            self.assertFalse(any("clinic" in l.lower() and " HEALTH " in l for l in said), hl)
            # the line as Spider ships it (3 s): the same read finds nothing slow
            H.reset_settings(crawlDelayMs=150)
            self.panel_in_front()
            H.go("crawl", base + "/", pages=10)
            H.wait_card("plan")
            H.press("Run")
            st = H.wait(lambda s: s["result"] is not None and (s["result"].get("health") or {}).get("slowMs") == 3000, 90, "the second read")
            self.assertEqual(st["result"]["health"]["slow"], 0)
            self.assertIn("Site health: 1 broken link, no slow pages (none over 3 s), 1 page with no title.", st["result"]["text"].split("\n"))
            self.assertEqual(H.js("window.spider.web()")["slowWords"], "")
        finally:
            if sp:
                try:
                    sp.close()
                except Exception:
                    pass
            H.js("window.spider.webMemory.forget(%s)" % json.dumps(origin))
            H.reset_settings()

    def test_98zw_the_debug_page_lists_each_worker_on_its_own_row(self):
        """6.6.2: one health list. The Debug page's Health list has each worker on its own row: each swarm task (working,
        then paused on its own), who has the mouse and keyboard (Spider, for a lab test; then yours again after STOP),
        Read site's readers after a read, and every other Spider page that is open, each answering for itself (SPHERE
        says when it last heard from the panel; MILLENNIUM answers); with none open, the list says so."""
        H.reset_settings(swarmMax=2, crawlDelayMs=150)
        self.panel_in_front()
        sp = self.sphere_tab(open_one=True)
        mp = H.own_page("millennium.html", ready="!!window.millennium")
        dp = H.own_page("debug.html")
        rows = lambda: dp.js("window.spiderDebug.runChecks().then(() => [...document.querySelectorAll('#checks tr')].map((r) => r.innerText.replace(/\\s+/g, ' ').trim()))", timeout=60)
        row = lambda rs, name: [r for r in rs if r.startswith(name + " ")]
        self.work("/shop")
        many = ", then ".join(["wait 3 seconds"] * 12)
        old = {r.get("tid") for r in (H.state().get("swarm") or [])} - {None, ""}
        try:
            H.go("swarm", many + "\n" + many)
            # (the panel keeps the last swarm's rows, each saying how it ended, until a new swarm starts: the full 6.6.2 lab
            # read the one before this)
            H.wait(lambda s: len(s.get("swarm") or []) == 2 and all(r.get("tid") and r.get("tid") not in old and r.get("step")
                                                                     for r in (s.get("swarm") or [])), 60, "two workers going")
            self.assertTrue(H.js("window.spider.inputHold('Spider')"))
            rs = rows()
            for n in (1, 2):
                self.assertEqual(len(row(rs, "Swarm task #%d" % n)), 1, rs)
                self.assertRegex(row(rs, "Swarm task #%d" % n)[0], r"^Swarm task #%d OK Working · T-\d+ · step \d+" % n)
            self.assertRegex(" | ".join(row(rs, "Mouse and keyboard")),
                             r"^Mouse and keyboard LOOK Spider has them: holding them for a lab test for \d+ s · STOP gives them back at once$")
            self.assertRegex(" | ".join(row(rs, "SPHERE page")), r"^SPHERE page OK Answers · heard from the panel (just now|\d+ s ago) · \d+ things on the map")
            self.assertEqual(row(rs, "MILLENNIUM page"), ["MILLENNIUM page OK Answers"])
            self.assertFalse(row(rs, "Other Spider pages"), "pages are open")
            names = [r.split(" OK ")[0].split(" LOOK ")[0] for r in rs]
            self.assertLess(names.index("Swarm"), names.index("Swarm task #1"), "each task's row comes right under the swarm's own")
            # one task paused on its own: its row says so, the other's still works
            H.js("document.querySelector('#sw_rows .swpause[data-n=\"2\"]').click(); true")
            H.wait(lambda s: (s.get("swarm") or [{}, {}])[1].get("state") == "paused", 20, "the second to hold")
            rs = rows()
            self.assertRegex(row(rs, "Swarm task #2")[0], r"^Swarm task #2 LOOK Paused on its own \(▶ on its row carries it on\) · T-\d+ · step \d+$")
            self.assertRegex(row(rs, "Swarm task #1")[0], r"^Swarm task #1 OK Working")
            self.assertRegex(" | ".join(r for r in rs if re.match(r"^Swarm (OK|LOOK|PROBLEM|OFF) ", r)), r"^Swarm OK .* now: 1 working, 1 paused on its own, ", "the swarm's own row counts it")
            # STOP: everything ends, and the mouse and keyboard are yours again
            H.js("document.querySelector('#stop').click(); true")
            H.wait_idle(30)
            self.assertFalse(H.js("window.spider.inputHold(null)"), "STOP already gave them back")
            rs = rows()
            self.assertEqual(row(rs, "Mouse and keyboard"), ["Mouse and keyboard OK Yours"])
            for n in (1, 2):
                self.assertRegex(row(rs, "Swarm task #%d" % n)[0], r"^Swarm task #%d (LOOK Ended: stopped|OFF Not started yet)" % n)
            # a read: its readers' row
            self.panel_in_front()
            H.go("crawl", H.base + "/clinic/", pages=5)
            H.wait_card("plan")
            H.press("Run")
            H.wait(lambda s: s["result"] is not None and (s["result"].get("health") or {}).get("pages") == 5, 90, "the read")
            self.until(lambda: (H.js("window.spider.web()") or {}).get("status") == "DONE", 15, "the web finished")
            rs = rows()
            self.assertRegex(row(rs, "Read site readers")[0], r"^Read site readers OK 1 reader · the last read done \(127\.0\.0\.1:\d+\): 4 read")
            # the pages close: none open
            for pg in (sp, mp):
                try:
                    pg.close()
                except Exception:
                    pass
            sp = mp = None
            time.sleep(0.5)
            rs = rows()
            self.assertEqual(row(rs, "Other Spider pages"), ["Other Spider pages OFF None open (SPHERE, MILLENNIUM, Proof). Each one answers here for itself while it is open."])
            self.assertFalse(row(rs, "SPHERE page") or row(rs, "MILLENNIUM page"))
        finally:
            try:
                H.js("window.spider.inputHold(null)")
            except Exception:
                pass
            if H.state().get("busy"):
                H.js("document.querySelector('#stop').click(); true")
                H.wait_idle(30)
            for pg in (sp, mp, dp):
                if pg:
                    try:
                        pg.close()
                    except Exception:
                        pass
            self.close_swarm_windows(H.state().get("swarm"))   # (the full 6.6.2 lab: left open, the next task started in one)
            H.js("window.spider.webMemory.forget(%s)" % json.dumps("%s://%s" % (urllib.parse.urlparse(H.base).scheme, urllib.parse.urlparse(H.base).netloc)))
            H.reset_settings()

    def test_98zx_millennium_draws_abilities_from_pieces_keeps_your_capabilities_and_replays_a_failure(self):
        """6.6.2 (IDEAS 383, 388-391, 395, 397, 398, 191; the Spider Forge prototype): MILLENNIUM's Abilities view draws
        each ability from its pieces, a working piece told apart from a finished ability, unfinished links dashed; a
        piece's drawer says what goes in and out, which abilities it is part of and its Forge ID; your capabilities take
        pieces by drag, say what they still stand on, go to a layout file and come back from one after your yes (Undo
        puts back what you had); a recorded failure replays on the pieces, paced by its own run; One Spider gives each
        part its folder and owner."""
        mill = H.b.new_tab("chrome-extension://%s/millennium.html" % H.ext)
        bp = None
        keep = None
        down = tempfile.mkdtemp()
        version = json.load(open(os.path.join(EXT, "manifest.json"), encoding="utf-8"))["version"]
        try:
            self.until(lambda: mill.js("!!(window.millennium && window.millennium.state().envs.length)"), 15, "MILLENNIUM")
            keep = H.js("chrome.storage.local.get(['assembly', 'assemblies', 'assemblyBefore'])")      # the lab profile's own, put back after
            # a made-up environment: one Prove it run in which the click failed after the tab and the read passed
            H.js("""window.spider.records.addEvidence({id: 'replay-test', label: 'Replay test', os: 'Test'}, [
                {block: 'BR-TAB', test: 'tab', pass: true, detail: 'tab 7', ms: 300, selftest: 'rp-sample'},
                {block: 'BR-READ', test: 'observe', pass: true, detail: '14 controls (sample)', ms: 900, selftest: 'rp-sample'},
                {block: 'BR-CLICK', test: 'click', pass: false, detail: 'the click did not land (sample)', ms: 1500, selftest: 'rp-sample'},
                {block: 'BR-TYPE', test: 'type', pass: true, detail: 'typed (sample)', ms: 400, selftest: 'rp-sample'}]).then(() => true)""")
            self.until(lambda: "replay-test" in mill.js("window.millennium.state()")["envs"], 10, "the test environment")
            self.assertTrue(mill.js("window.millennium.setEnv('replay-test')"))
            mill.call("Page.bringToFront")
            # 1. abilities made of pieces: two working pieces are not a finished ability
            mill.js("location.hash = 'abilities'; true")
            self.until(lambda: mill.js("window.millennium.filter()") == "abilities", 10, "the Abilities view, from its link")
            ab = {x["id"]: x for x in mill.js("window.millennium.abilities()")}
            self.assertEqual(sorted(ab), ["afar", "ais", "browse", "desktop", "python", "site", "skills", "stop"])
            br = ab["browse"]
            self.assertEqual([(s["word"], s["id"]) for s in br["steps"]], [("Detect the tab", "BR-TAB"), ("Inspect the page", "BR-READ"), ("Plan the step", "AG-PLAN"),
                                                                          ("Your OK", "POL-APPROVE"), ("Target and act", "BR-CLICK"), ("Verify", "AG-VERIFY")])
            self.assertEqual([s["color"] for s in br["steps"]][:2] + [br["steps"][4]["color"]], ["GREEN", "GREEN", "RED"])
            self.assertEqual((br["green"], br["of"], br["stage"], br["finished"], br["end"]["id"]), (2, 6, "some", False, "BR-OPERATE"))
            self.assertFalse(any(x["finished"] for x in ab.values()), "nothing is finished end to end here")
            text = mill.js("window.millennium.abilitiesText()")
            self.assertIn("Replay test: 0 of 8 abilities finished end to end. A piece that works on its own is not yet a finished ability", text)
            self.assertIn("Browser interaction: 2 of its 6 pieces work on their own here, but it is not finished end to end yet (BR-OPERATE, the test that runs all of it, is ", text)
            self.assertIn("Windows desktop control: 0 of its 6 pieces work on their own here, but no single test runs all of it yet, so it is not counted as finished.", text)
            joins = mill.js("""[...document.querySelectorAll('#abilities .abrow[data-ability="browse"] .abjoin')].map((j) => [j.className, getComputedStyle(j).borderTopStyle])""")
            self.assertEqual(joins, [["abjoin done", "solid"], ["abjoin open", "dashed"], ["abjoin open", "dashed"], ["abjoin open", "dashed"], ["abjoin open", "dashed"], ["abjoin whole open", "dashed"]],
                             "the tab-to-read link is finished (solid); every other link is not (dashed)")
            # the Forge prototype's IDs: eight on a piece, none twice, one without a piece that says why
            fg = mill.js("window.millennium.forge()")
            self.assertEqual(len(fg), 9)
            placed = [f["piece"] for f in fg if f["piece"]]
            self.assertEqual(len(placed), 8)
            self.assertEqual(len(set(placed)), 8, "no piece holds two IDs")
            self.assertNotIn("SP-MOUSE-002", text, "the Forge list starts folded")
            mill.js("document.querySelector('#abilities details.forge summary').click(); true")
            text = mill.js("window.millennium.abilitiesText()")
            self.assertIn("Spider Forge prototype IDs: 9, 8 of them on a piece of Spider (none twice), 1 with none", text)
            self.assertRegex(text, r"SP-SAFE-001\s+STOP\b.*\s+POL-STOP STOP stops everything")
            self.assertRegex(text, r"SP-MOUSE-002\s+.+\s+No piece in Spider: .{40,}\.")
            # 2. the board's links: solid when the piece they come from is green here, dashed when not
            mill.js("window.millennium.setFilter('all'); window.millennium.select('BR-OPERATE'); true")
            self.until(lambda: mill.js("window.millennium.links().length") > 0, 10, "BR-OPERATE's links")
            ln = mill.js("""[...document.querySelectorAll('#links path')].map((p) => ({ c: p.getAttribute('class'), d: getComputedStyle(p).strokeDasharray, a: getComputedStyle(p).animationName }))""")
            weak = [x for x in ln if " weak" in x["c"] and "peek" not in x["c"]]
            done = [x for x in ln if " weak" not in x["c"] and "peek" not in x["c"]]
            self.assertTrue(weak and done, ln)
            self.assertTrue(all(x["d"] not in ("none", "") for x in weak), "an unfinished link is dashed")
            self.assertTrue(all(x["d"] in ("none", "") for x in done), "a finished link is solid")
            self.assertTrue(all(x["a"] == "none" for x in ln), "nothing crawls along a link")
            # 3. the drawer: what goes in and out, the abilities it is part of, its Forge ID, Replay this failure
            mill.js("window.millennium.select('BR-READ'); true")
            io = mill.js("window.millennium.io('BR-READ')")
            words = mill.js("window.millennium.detailText()")
            self.assertIn("WHAT GOES IN, WHAT COMES OUT", words.upper())
            self.assertIn(io["in"], words)
            self.assertIn(io["out"], words)
            self.assertIn("PART OF AN ABILITY", words.upper())
            self.assertIn('Browser interaction: step 2 of 6, "Inspect the page"', words)
            self.assertIn("Spider Forge ID: SP-CHROME-003", words)
            mill.js("location.hash = 'piece=sp-safe-001'; true")
            self.until(lambda: "POL-STOP" in mill.js("window.millennium.detailText()"), 10, "a Forge ID opens its piece")
            stop = mill.js("window.millennium.detailText()")
            self.assertIn("STOP stops everything", stop)
            self.assertIn("Spider Forge ID: SP-SAFE-001", stop)
            self.assertIn("Stop everything: step 1 of 5", stop)
            mill.js("location.hash = 'piece=SP-MOUSE-002'; true")
            self.until(lambda: mill.js("window.millennium.filter() === 'abilities' && document.querySelector('#abilities details.forge').open"), 10, "an ID with no piece opens the list that says why")
            # 4. your capabilities: by drag, with what they still stand on
            mill.js("location.hash = 'assembly'; true")
            self.until(lambda: mill.js("window.millennium.filter()") == "accepted", 10, "In my assembly, from its link")
            before_ids = [c["id"] for c in mill.js("window.millennium.caps()")["caps"]]
            cid = mill.js("window.millennium.capNew('Shop by myself (sample)')")
            self.assertRegex(cid, r"^cap-\d+$")
            self.assertNotIn(cid, before_ids)
            self.assertTrue(mill.js("window.millennium.capPut(%s, 'BR-OPERATE')" % json.dumps(cid)))
            # a real drag from the board: the tile hands over its id and the page shows where it can go
            drag = mill.js("""(() => { const t = document.querySelector('.tile[data-id="BR-TAB"]'); const dt = new DataTransfer();
                t.dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true }));
                const r = { id: dt.getData('application/x-spider-piece'), dragging: document.body.classList.contains('dragging') };
                const card = document.querySelector('.cap[data-cap=%s]');
                card.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
                r.over = card.classList.contains('over');
                card.querySelector('.capdrop').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
                t.dispatchEvent(new DragEvent('dragend', { dataTransfer: dt, bubbles: true }));
                r.after = document.body.classList.contains('dragging');
                return r; })()""" % json.dumps(cid))
            self.assertEqual(drag, {"id": "BR-TAB", "dragging": True, "over": True, "after": False}, drag)
            x = self.until(lambda: (lambda s: s if s and len(s["pieces"]) == 2 else None)(mill.js("window.millennium.capState(%s)" % json.dumps(cid))), 10, "the dropped piece")
            self.assertEqual([p["id"] for p in x["pieces"]], ["BR-OPERATE", "BR-TAB"])
            self.assertEqual([m["id"] for m in x["missing"]], ["AG-PLAN", "BR-CARD", "BR-CLICK", "BR-NAV", "BR-READ", "POL-APPROVE", "AI-CHAT"])
            self.assertEqual(mill.js("window.millennium.capSaid()"), 'Put BR-TAB in "Shop by myself (sample)".')
            # dropped on a piece already there: it goes just before it
            mill.js("""(() => { const dt = new DataTransfer(); dt.setData('application/x-spider-piece', 'BR-READ');
                document.querySelector('.cap[data-cap=%s] .capchip[data-id="BR-TAB"]').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); return true; })()""" % json.dumps(cid))
            self.until(lambda: [p["id"] for p in mill.js("window.millennium.capState(%s)" % json.dumps(cid))["pieces"]] == ["BR-OPERATE", "BR-READ", "BR-TAB"], 10, "put just before BR-TAB")
            card = mill.js("""(() => { const c = document.querySelector('.cap[data-cap=%s]');
                return { open: [...c.querySelectorAll('.capchip.open')].map((e) => [e.dataset.id, getComputedStyle(e).borderTopStyle]),
                  shut: [...c.querySelectorAll('.capchip:not(.open)')].map((e) => [e.dataset.id, getComputedStyle(e).borderTopStyle]),
                  ghosts: [...c.querySelectorAll('.capghost')].map((e) => e.dataset.id), words: c.querySelector('.capwords').textContent }; })()""" % json.dumps(cid))
            self.assertEqual(card["open"], [["BR-OPERATE", "dashed"]], "a piece with something it stands on missing is unfinished (dashed)")
            self.assertEqual(card["shut"], [["BR-READ", "solid"], ["BR-TAB", "solid"]])
            self.assertEqual(card["ghosts"], ["AG-PLAN", "BR-CARD", "BR-CLICK", "BR-NAV", "POL-APPROVE", "AI-CHAT"])
            self.assertEqual(card["words"], "Shop by myself (sample): 3 pieces, 2 green here. Still missing 6 pieces they stand on: AG-PLAN, BR-CARD, BR-CLICK, BR-NAV, POL-APPROVE, AI-CHAT.")
            mill.js("document.querySelector('.cap[data-cap=%s] .capghost[data-id=\"AG-PLAN\"]').click(); true" % json.dumps(cid))
            self.until(lambda: "AG-PLAN" in [p["id"] for p in mill.js("window.millennium.capState(%s)" % json.dumps(cid))["pieces"]], 10, "a missing piece, added with one click")
            acc = mill.js("window.millennium.accepted()")
            self.assertTrue({"BR-OPERATE", "BR-TAB", "BR-READ", "AG-PLAN"} <= set(acc), "putting a piece in accepts it into your assembly")
            # quick drops, one right after another, are all kept: the page never reads its own save back over a newer drop
            mill.js("(async () => { for (const id of ['BR-NAV', 'BR-CARD', 'POL-APPROVE']) await window.millennium.capPut(%s, id); return true; })()" % json.dumps(cid))
            time.sleep(0.8)       # every message those saves sent has arrived
            want = ["BR-OPERATE", "BR-READ", "BR-TAB", "AG-PLAN", "BR-NAV", "BR-CARD", "POL-APPROVE"]
            self.assertEqual([p["id"] for p in mill.js("window.millennium.capState(%s)" % json.dumps(cid))["pieces"]], want)
            stored = H.js("chrome.storage.local.get('assemblies').then((g) => g.assemblies)")
            self.assertEqual([c["pieces"] for c in stored["caps"] if c["id"] == cid], [want], "kept, for the panel and every page")
            # 5. the layout file: written to Downloads, then loaded back after your yes; Undo puts back what you had
            ver = H.b._http("/json/version")
            bp = Page(H.b, {"id": "browser", "webSocketDebuggerUrl": ver["webSocketDebuggerUrl"]})
            bp.call("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": down})
            mill.js("document.querySelector('#assemble .assave').click(); true")
            saved = self.until(lambda: [f for f in os.listdir(down) if f.startswith("spider-millennium-layout-") and f.endswith(".json")], 15, "the layout file in Downloads")
            lay = json.load(open(os.path.join(down, saved[0]), encoding="utf-8"))
            self.assertEqual((lay["kind"], lay["v"], lay["spider"]), ("spider-millennium-layout", 1, version))
            self.assertEqual([c["pieces"] for c in lay["caps"] if c["name"] == "Shop by myself (sample)"], [want])
            self.assertTrue({"BR-OPERATE", "BR-TAB"} <= set(lay["accepted"]))
            self.assertRegex(mill.js("window.millennium.capSaid()"), r"^Saved \d+ capabilit(y|ies) and \d+ accepted pieces? as spider-millennium-layout-[\d-]+\.json, in your Downloads\. It stays on this PC\.$")
            other = {"kind": "spider-millennium-layout", "v": 1, "spider": "6.6.1", "caps": [{"name": "From a file (sample)", "pieces": ["PY-RUN", "ZZ-GONE", "PY-OUT"]}],
                     "accepted": ["PY-RUN"], "notes": {"PY-RUN": "a sample note"}}
            f2 = os.path.join(down, "other-layout.json")
            with open(f2, "w", encoding="utf-8") as fh:
                json.dump(other, fh)
            mill.js("window.__asked = []; window.__confirm = window.confirm; window.confirm = (q) => { window.__asked.push(q); return true; }; true")     # your yes, recorded
            node = mill.call("Runtime.evaluate", {"expression": "document.querySelector('#layoutfile')"})["result"]["objectId"]
            mill.call("DOM.setFileInputFiles", {"files": [f2], "objectId": node})
            self.until(lambda: mill.js("window.millennium.caps().caps.map((c) => c.name).join()") == "From a file (sample)", 10, "the file's capabilities")
            asked = mill.js("window.__asked")
            self.assertEqual(len(asked), 1, "it asked before replacing your assembly")
            self.assertRegex(asked[0], r"^Replace your assembly \(\d+ capabilit(y|ies)\) with the file's \(1\)\? What you have now is kept: \"Undo the load\" puts it back\.$")
            self.assertEqual(mill.js("window.millennium.capSaid()"), 'Loaded 1 capability (2 pieces) and 1 accepted piece, saved by Spider 6.6.1. Left out 1 this Spider has no piece for: ZZ-GONE. What you had before is kept: "Undo the load" puts it back.')
            self.assertEqual(mill.js("window.millennium.accepted()"), ["PY-RUN"])
            self.assertTrue(mill.js("window.millennium.hasBefore()"))
            self.assertTrue(H.js("chrome.storage.local.get('assemblyBefore').then((g) => !!g.assemblyBefore)"))
            self.assertIn("Undo the load", mill.js("window.millennium.assembleText()"))
            # a file that is not a layout changes nothing
            r = mill.js("window.millennium.loadLayout({kind: 'other'}, true)")
            self.assertEqual((r["ok"], r["why"]), (False, 'it is not a MILLENNIUM layout (kind "other")'))
            self.assertEqual(mill.js("window.millennium.capSaid()"), 'Not loaded: it is not a MILLENNIUM layout (kind "other"). Nothing changed.')
            mill.js("[...document.querySelectorAll('#assemble button')].find((b) => b.textContent === 'Undo the load').click(); true")
            self.until(lambda: cid in [c["id"] for c in mill.js("window.millennium.caps()")["caps"]], 10, "what you had, back")
            self.assertEqual(mill.js("window.millennium.capSaid()"), "Put back what you had before the load.")
            self.assertTrue({"BR-OPERATE", "BR-TAB", "BR-READ", "AG-PLAN"} <= set(mill.js("window.millennium.accepted()")))
            self.until(lambda: not H.js("chrome.storage.local.get('assemblyBefore').then((g) => !!g.assemblyBefore)"), 10, "the kept copy, gone once used")
            # 6. a recorded failure, replayed on the pieces: each lights in turn in its result's colour, paced by its own run
            mill.js("window.millennium.setFilter('all'); window.millennium.select('BR-CLICK'); true")
            self.assertIn("▶ Replay this failure", mill.js("window.millennium.detailText()"))
            mill.call("Page.bringToFront")
            mill.js("document.querySelector('#dbody button.replaybtn').click(); true")
            first = mill.js("window.millennium.replayState()")
            self.assertTrue(mill.js("document.querySelector('#detail').classList.contains('hidden')"), "the replay plays on the whole board: the drawer closes")
            self.assertEqual([r["block"] for r in first["rows"]], ["BR-TAB", "BR-READ", "BR-CLICK"], "the run up to the failure, in its order")
            self.assertEqual(first["lit"], ["BR-TAB"], "the first piece of the run lights first")
            rs = self.until(lambda: (lambda s: s if s and s["done"] else None)(mill.js("window.millennium.replayState()")), 15, "the replay reached the failure")
            self.assertEqual(rs["tiles"], {"BR-TAB": "pass", "BR-READ": "pass", "BR-CLICK": "fail"})
            self.assertEqual(rs["lit"], ["BR-CLICK"])
            log = mill.js("window.millennium.replayLog()")
            self.assertEqual([x["block"] for x in log], ["BR-TAB", "BR-READ", "BR-CLICK"])
            g1, g2 = log[1]["at"] - log[0]["at"], log[2]["at"] - log[1]["at"]
            self.assertGreater(g2, g1, "the longer test waited longer (paced by the run's own timing)")
            self.assertLess(log[2]["at"] - log[0]["at"], 7500)
            w = rs["words"]
            self.assertIn("Replaying a recorded failure on Replay test: the Prove it run rp-sample, 3 results up to the failure (1 more came after it). Nothing runs again: these are the saved results.", w)
            self.assertRegex(w, r"The failure: 3\. FAILED BR-CLICK .+ · test \"click\" · 1\.5 s")
            self.assertIn("the click did not land (sample)", w)
            self.assertIn("What it stood on, in that same run: BR-READ passed.", w)
            self.assertIn("Next repair: ", w)
            ring = mill.js("""getComputedStyle(document.querySelector('.tile[data-id="BR-CLICK"]')).boxShadow""")
            self.assertNotEqual(ring, "none", "the failed piece wears its ring")
            mill.js("[...document.querySelectorAll('#replaybar button')].find((b) => b.textContent === 'Close the replay').click(); true")
            self.until(lambda: mill.js("window.millennium.replayState()") is None, 5, "closed")
            self.assertEqual(mill.js("document.querySelectorAll('.tile[data-replay]').length"), 0, "no mark left behind")
            # 7. One Spider: each part's folder and owner (idea 191)
            H.js("window.spiderBay.open('one'); true")
            self.until(lambda: H.js("window.spiderBay.one()"), 10, "the board")
            H.js("window.spiderBay.onePick('mc'); true")
            info = H.js("document.querySelector('#one_info').innerText")
            self.assertIn("its own folder on your PC, outside Spider (its CHECK-HP-HOST.cmd says where it runs)", info)
            self.assertIn("Mission Control's own project", info)
        finally:
            if bp:
                try:
                    bp.call("Browser.setDownloadBehavior", {"behavior": "default"})
                    bp.ws.close()
                except Exception:
                    pass
            # the lab profile's own assembly and evidence, as they were
            H.js("""chrome.storage.local.get('evidence').then((g) => { const all = g.evidence || {}; delete all['replay-test'];
                return chrome.storage.local.set({ evidence: all }); }).then(() => true)""")
            if keep is not None:
                H.js("chrome.storage.local.remove(['assembly', 'assemblies', 'assemblyBefore']).then(() => chrome.storage.local.set(%s)).then(() => true)" % json.dumps(keep))
            try:
                mill.js("if (window.__confirm) window.confirm = window.__confirm; true")
            except Exception:
                pass
            mill.close()
            shutil.rmtree(down, ignore_errors=True)

    def test_99_tampered_silk_locks_spider(self):
        H.js("""new Promise((res) => { const r = indexedDB.open('spider', 1); r.onsuccess = () => {
            const tx = r.result.transaction('silk', 'readwrite'); const st = tx.objectStore('silk');
            st.get(1).onsuccess = (e) => { const v = e.target.result; v.summary = v.summary + ' (edited)'; st.put(v); };
            tx.oncomplete = () => res(true); }; })""")
        H.p.call("Page.reload")
        time.sleep(2)
        for _ in range(40):
            try:
                if H.js("!!(window.spider && window.spider.engine)"):
                    break
            except CDPError:
                pass
            time.sleep(0.25)
        self.assertTrue(H.js("window.spider.silk.broken").startswith("BROKEN: entry 1 was edited"))
        n = H.js("window.spider.silkCount()")
        self.work("/store")
        H.go("do", "Find the price of the blue widget")
        time.sleep(2)
        self.assertFalse(H.busy())
        self.assertEqual(H.js("document.querySelector('#silkbad').classList.contains('hidden')"), False)

    @staticmethod
    def card_or_where(kind):
        """H.wait_card, saying on a time-out which page the task started on, the windows and tabs, and the end of
        what the AI was asked (the full 6.6.2 lab once saw the AI answer "Nothing to do" here)."""
        try:
            return H.wait_card(kind)
        except AssertionError as e:
            said = {}
            try:
                said["tabs"] = H.js("Promise.all([chrome.tabs.query({}), chrome.windows.getLastFocused().catch(() => null)]).then(([ts, w]) => ({"
                                    " last: w && w.id, brain: window.spider.engine.brainState, tabs: ts.map((t) => [t.id, t.windowId, t.active, (t.url || '').slice(0, 70)]) }))")
            except Exception as x:      # noqa: BLE001 (a message never fails the test itself)
                said["tabs"] = "?" + str(x)[:80]
            try:
                ai = [t for t in H.b._http("/json/list") if "/ai/" in t.get("url", "")]
                said["ai"] = [Page(H.b, t).js("document.body.innerText.slice(-900)") for t in ai[:2]]
            except Exception as x:      # noqa: BLE001
                said["ai"] = "?" + str(x)[:80]
            raise AssertionError(str(e) + "\nwhere: " + json.dumps(said, default=str)[:4000]) from None

    def test_99z_a_tampered_ledger_with_keep_working_still_works_and_still_says_so(self):
        self.assertTrue(H.js("window.spider.silk.broken || ''").startswith("BROKEN"))
        H.settings(tamperLock="warn", learn=False, replay=False)
        self.work("/store")
        H.go("do", "Find the price of the blue widget")
        self.card_or_where("approve")
        H.press("Allow + trust this task")
        st = H.wait(lambda s: s["result"] is not None, 60, "a result")
        self.assertIn("$19", st["result"]["text"])
        self.assertTrue(H.js("window.spider.silk.broken").startswith("BROKEN"))      # the break is still reported
        self.assertTrue(any("keeps working because of your setting" in l["text"] for l in H.state()["log"]))

    def test_99zz_with_the_ledger_check_off_nothing_is_checked_until_you_ask(self):
        self.assertTrue(H.js("window.spider.silk.broken || ''").startswith("BROKEN"))   # still the edited ledger from test_99
        H.settings(ledgerCheck=False, tamperLock="lock", learn=False, replay=False)
        H.p.call("Page.reload")
        time.sleep(2)
        for _ in range(40):
            try:
                if H.js("!!(window.spider && window.spider.engine)"):
                    break
            except CDPError:
                pass
            time.sleep(0.25)
        self.assertIsNone(H.js("window.spider.silk.broken"))                              # not checked, so not reported...
        self.assertTrue(H.js("window.spider.silk.unchecked"))
        self.assertIn("not checked", H.js("document.querySelector('#silkstat').textContent"))   # ...and the panel says so
        self.work("/store")
        H.go("do", "Find the price of the blue widget")                                  # Spider works (the lock is not in the way)
        self.card_or_where("approve")
        H.press("Allow + trust this task")
        st = H.wait(lambda s: s["result"] is not None, 60, "a result")
        self.assertIn("$19", st["result"]["text"])
        v = H.js("window.spider.silk.verify({ force: true })")                           # Re-verify still really checks
        self.assertFalse(v["ok"])
        self.assertTrue(v["msg"].startswith("BROKEN"))


if __name__ == "__main__":
    unittest.main()
