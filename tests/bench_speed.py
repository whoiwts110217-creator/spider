"""Spider speed and accuracy bench (lab only).

Runs the same tasks several times with Spider's real engine, the lab's test pages and its test AI
("Planner"), and measures for each run: seconds from Go to the result, how many times Spider waited
for the AI, and whether the task really worked (checked on the page itself, not taken from Spider's
word). The AI waits use the timings Spider ships with (an answer must sit still for 3 s, checked every
second), so the numbers show Spider's own waiting; a real AI website also takes its own time to write.

    xvfb-run -a python3 -m tests.bench_speed [label] [key=value ...]

key=value pairs are Spider settings for the run (numbers and true/false are understood), for example
    python3 -m tests.bench_speed before batchSteps=1 quickFinish=false replayFinish=false
BENCH_AI=2000,20 makes the test AI behave more like a real AI website: it starts writing after 2 s
and writes a word every 20 ms (the lab default is at once, a word every 40 ms).
BENCH_WHERE=1 also prints where the seconds went (from Spider's Debug page timings).
BENCH_POLL=0.05 looks for the result every 0.05 s instead of every 0.3 s (finer times; compare only runs made the same way).
Results are printed and saved to tests/bench_results.json (one entry per label).
"""
import json
import os
import sys
import time
import urllib.request

from tests import test_spider2 as T

RUNS = int(os.environ.get("BENCH_RUNS", "3"))
# How often it looks for the result, in seconds (the lab's own wait looks every 0.3 s, so times come in 0.3 s steps;
# BENCH_POLL=0.05 measures closer; compare only runs made with the same value).
POLL = float(os.environ.get("BENCH_POLL", "0.3"))

TASKS = [
    # name, start page, task, how to check on the page that it really worked
    ("newsletter", "/shop", "Sign me up for the newsletter with bob@example.com",
     "document.getElementById('msg').textContent.includes('Thanks for subscribing, bob@example.com')"),
    ("address form", "/address", "Fill in my delivery address: Ada Lovelace, 12 Lake Road, Port Huron, ZIP 48060, and save it",
     "document.getElementById('msg').textContent === 'Address saved for Ada Lovelace: 12 Lake Road, Port Huron 48060.'"),
    ("find a price", "/store", "Find the price of the red widget", None),
]


def value(v):
    if v in ("true", "false"):
        return v == "true"
    try:
        return int(v)
    except ValueError:
        return v


def ai_waits(lines):
    return sum(1 for l in lines if "|SPIDER|RESULT|GOT fp=" in l)


def trail_after(h, n):
    return [e for e in (h.js("window.spider.debugTrail()") or []) if e.get("n", 0) > n]


def breakdown(events):
    """Where the seconds went, from the Debug page's timing events (needs logLevel=verbose)."""
    b = {}
    def add(k, ms):
        b[k] = b.get(k, 0) + (ms or 0)
    for e in events:
        d = e.get("data") or {}
        w = (e.get("source"), e.get("what"))
        if w == ("ai", "timing"):
            for k in ("look", "type", "send", "answer"):
                add("ai " + k, d.get(k))
        elif w[0] == "engine" and w[1] in ("observe", "act", "settle", "newtab", "expect", "ready"):
            add(w[1], d.get("ms"))
    return {k: round(v / 1000.0, 2) for k, v in b.items()}


def run_one(h, path, task, check, learn):
    t = h.open(path)
    try:
        n0 = len(h.silk_lines())
        e0 = max([e.get("n", 0) for e in (h.js("window.spider.debugTrail()") or [])] or [0])
        t0 = time.time()
        h.go("do", task)
        if POLL >= 0.3:
            st = h.wait(lambda s: s["result"] is not None or bool(s["waiting"]), 180, "a result")
        else:                                       # BENCH_POLL (6.5.2): look for the result more often than every 0.3 s
            end = time.time() + 180
            while True:
                st = h.state()
                if st["result"] is not None or st["waiting"] or time.time() > end:
                    break
                time.sleep(POLL)
        secs = time.time() - t0
        if st["waiting"]:
            raise AssertionError("Spider asked something during the bench: %s" % st["waiting"])
        text = st["result"]["text"]
        ok = bool(t.js(check)) if check else ("$25" in text)
        new = h.silk_lines()[n0:]
        replay = any("REPLAY skill=" in l for l in new)
        h.wait_idle(60)
        return {"secs": round(secs, 2), "ai": ai_waits(new), "ok": ok, "replayed": replay, "result": text[:120],
                "where": breakdown(trail_after(h, e0))}
    finally:
        t.close()


def main():
    label = sys.argv[1] if len(sys.argv) > 1 else "run"
    extra = dict(a.split("=", 1) for a in sys.argv[2:] if "=" in a)
    extra = {k: value(v) for k, v in extra.items()}
    h = T.Harness()
    T.H = h
    h.defaults.pop("autoAllow", None)          # the old quick switch would put ordinary steps back to "ask"
    ai = os.environ.get("BENCH_AI", "")
    if ai:
        first, word = ai.split(",")
        urllib.request.urlopen("%s/aispeed?first=%d&word=%d" % (h.base, int(first), int(word))).read()
    out = {"label": label, "settings": extra, "runs": RUNS, "ai": ai or "lab", "tasks": {}}
    try:
        base = dict(stableMs=3000, pollMs=1000, learn=False, replay=False, logLevel="verbose")   # the timings Spider ships with
        base.update({k: v for k, v in [("approve" + k, "auto") for k in (
            "Ordinary", "Send", "Money", "Delete", "Agree", "Keys", "Python", "Apps", "Desktop")]})
        for name, path, task, check in TASKS:
            rows = []
            for i in range(RUNS):
                h.reset_settings(**dict(base, **extra))
                h.wait_idle()
                rows.append(run_one(h, path, task, check, False))
            out["tasks"][name] = rows
        # the same task again with learning on: the second time Spider replays what it learned
        rows = []
        h.reset_settings(**dict(base, **dict(extra, learn=True, replay=True)))
        h.wait_idle()
        for i in range(RUNS + 1):
            rows.append(run_one(h, "/address", TASKS[1][2], TASKS[1][3], True))
        out["tasks"]["address form, learned"] = rows
    finally:
        h.close()
    print("\n== %s %s" % (label, json.dumps(extra)))
    for name, rows in out["tasks"].items():
        ok = sum(1 for r in rows if r["ok"])
        print("%-24s %s   worked %d/%d" % (name, "  ".join("%5.1fs %dAI%s" % (r["secs"], r["ai"], " R" if r["replayed"] else "") for r in rows), ok, len(rows)))
        if os.environ.get("BENCH_WHERE"):
            for r in rows:
                print("    " + "  ".join("%s %.2f" % kv for kv in sorted(r["where"].items(), key=lambda kv: -kv[1])))
    path = os.path.join(os.path.dirname(__file__), "bench_results.json")
    try:
        allr = json.load(open(path))
    except (OSError, ValueError):
        allr = {}
    allr[label] = out
    with open(path, "w") as f:
        json.dump(allr, f, indent=1)


if __name__ == "__main__":
    main()
