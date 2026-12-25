"""Builds Spider's Lego map from the real code, so it can never drift from it.

  python tools/make_lego.py            writes extension/lib/lego-data.js and LEGO-MANUAL.md
  python tools/make_lego.py --check    exits 1 if either is out of date (the tests use this)
  python tools/make_lego.py --html X   also writes a standalone copy of the LEGO page to X

Code bricks are the files: their job (the first line of their header), their size, what they
snap onto (imports) and what snaps onto them. Capability bricks come from lib/blocks.js
(the same pieces MILLENNIUM shows); each one says which files it lives in.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT = os.path.join(ROOT, "extension")

# The build, bottom to top. Each layer stands on the ones below it.
LAYERS = [
    ("foundation", "Foundation", "Small shared pieces everything stands on: waits that stay on time, the silk ledger, and the records Spider keeps.",
     ["extension/lib/util.js", "extension/lib/timer-worker.js", "extension/lib/silk.js", "extension/lib/records.js"]),
    ("hands", "Hands and eyes", "How Spider sees and touches a web page the way a person does: reading it, clicking, typing, scrolling. And the spider you can watch on the page while it does.",
     ["extension/lib/tab.js", "extension/lib/dom.js", "extension/lib/semantic-controls.js", "extension/lib/crawler.js"]),
    ("brains", "Brains", "Talking to your web AIs in your own browser, and turning pages and answers into one clear step at a time. Since 6.0 also Spider's own brain (no AI) and an AI program on this PC.",
     ["extension/lib/ai.js", "extension/lib/brain.js", "extension/adapters.json", "extension/lib/instinct.js", "extension/lib/local-ai.js"]),
    ("engine", "Engine", "The worker. It runs a task step by step: look, ask the AI, ask you, act, write it down, repeat.",
     ["extension/lib/engine.js", "extension/lib/engine-replay.js", "extension/lib/engine-actions.js", "extension/lib/engine-loop.js", "extension/lib/engine-research.js",
      "extension/lib/engine-crawl.js", "extension/lib/engine-swarm.js"]),
    ("learning", "Learning", "Skills it learns by doing or is given, and its guesses with their score.",
     ["extension/lib/skills.js", "extension/lib/guess.js", "extension/skills/index.json"]),
    ("own", "Runs on its own", "Schedules, page watchers and notifications. The browser wakes Spider at the right time. Since 6.0 your phone and the SPHERE website can reach it too, through your switches; since 6.1 it can tell your phone each step and send a picture of the page.",
     ["extension/lib/schedule.js", "extension/lib/notify.js", "extension/sw.js", "extension/lib/remote.js", "extension/lib/live.js"]),
    ("helper", "Helper on your PC", "A small Python program the browser starts: Python runs, files, and the Windows desktop. Spider Desktop, the note on your screen, links to it.",
     ["extension/lib/helper.js", "helper/spider_helper.py", "helper/winui.py", "helper/desktop_testwin.py", "helper/install_helper.bat",
      "helper/spider_desktop.py", "extension/lib/desktop.js"]),
    ("controls", "Your controls (4.0, 4.1)", "Every setting, limit and security check in one list, each with a switch; the rules that decide what may happen by itself; and the pages where you see and change them.",
     ["extension/lib/settings.js", "extension/lib/policy.js", "extension/lib/settings-store.js", "extension/lib/debug.js",
      "extension/settings.html", "extension/settings.js", "extension/debug.html", "extension/debug.js"]),
    ("proof", "Proof", "The tests that prove each piece works, and the rules that turn results into colours.",
     ["extension/lib/selftest.js", "extension/lib/blocks.js", "extension/lib/status.js", "helper/selftest_fixtures.py", "extension/evidence/lab.json"]),
    ("look", "The look (5.0)", "One look on every page: the colours and type, the light theme and calm mode, the Spider emblem that shows what it is doing, the step timeline, and the owner's bay with the map and key of every part. Since 6.2, Spider's web: the site Read site reads, drawn as it reads it. Since 6.3, what changed: Spider remembers each site it read (codes, never words) and rings what is new, changed or broken on the next read. Since 6.4, several readers at once, each with its own spider on the web, taking turns at the site.",
     ["extension/lib/look.js", "extension/lib/emblem.js", "extension/lib/steps.js", "extension/lib/bay.js", "extension/lib/web.js", "extension/lib/web-draw.js",
      "extension/lib/web-memory.js"]),
    ("views", "What you see", "The panel you work in, and the map, the board, the Python workbench and this Lego manual.",
     ["extension/panel.html", "extension/panel.js", "extension/sphere.html", "extension/sphere.js", "extension/lib/graph.js",
      "extension/lib/spin.js", "extension/sphere-bridge.js", "site/index.html", "site/site.js",
      "extension/millennium.html", "extension/millennium.js", "extension/workbench.html", "extension/workbench.js",
      "extension/lego.html", "extension/lego.js", "extension/lib/lego-data.js", "extension/welcome.html", "extension/welcome.js"]),
]

# Files rewritten by every full test run: listed, but without a line count (it would always be stale).
VOLATILE = {"extension/evidence/lab.json"}
SELF = "extension/lib/lego-data.js"

# One task, start to finish: which bricks it passes through.
FLOW = [
    ("You give Spider a job", "Type a task in the Spider panel. A schedule or Boba can hand one over too.", ["AG-MISSION"], ["extension/panel.js"]),
    ("It takes hold of the tab", "Spider works in a real tab of your browser, with your logins, and holds it so its clicks count as real.", ["BR-TAB"], ["extension/lib/tab.js"]),
    ("It reads the page", "The page becomes short text plus a numbered list of the buttons, links and boxes on it.", ["BR-READ", "BR-FIND"], ["extension/lib/dom.js", "extension/lib/brain.js"]),
    ("It checks what it already knows", "Same task as before? It replays the saved steps. A similar one? It guesses from them. Skills that fit are offered to the AI.", ["SKL-USE", "SKL-REPLAY", "SKL-GUESS"], ["extension/lib/skills.js", "extension/lib/guess.js"]),
    ("It thinks of ONE step", "A plain step the task names, Spider's own brain does without any AI. Otherwise your web AI (ChatGPT, Claude...) or an AI on this PC gets the page and the task and answers with one action. It can ask for a screenshot.", ["AI-OWN", "AI-CHAT", "AI-LOCAL", "AG-PLAN", "VIS-LOOK"], ["extension/lib/instinct.js", "extension/lib/ai.js", "extension/lib/local-ai.js", "extension/lib/brain.js"]),
    ("It sorts the step", "Reading, an ordinary step, sending, money, deleting, agreeing, risky keys, Python, a program, the desktop, the Clicker, or a secret.", ["POL-RISKY", "POL-SECRET", "POL-CODEGATE"], ["extension/lib/policy.js"]),
    ("Your settings decide", "For that kind of step: ask you, ask with a countdown, just do it, or refuse. As shipped, everything but reading asks and secrets are refused.", ["SET-POLICY", "SET-SITES", "SET-ABILITY"], ["extension/lib/policy.js", "extension/lib/settings.js"]),
    ("It asks you", "A card on the page and in the panel: Allow, Skip or Stop, and which setting made it ask. Nothing on the page can press it for you.", ["POL-APPROVE", "BR-CARD"], ["extension/lib/engine.js", "extension/lib/dom.js"]),
    ("It does the step like a person", "Real mouse clicks and typing in the tab (the spider on the page walks there first, so you can watch), Python through the helper, or a Windows app's buttons.", ["BR-CLICK", "BR-TYPE", "UI-CRAWL", "PY-EXEC", "DK-UIA-ACT"], ["extension/lib/tab.js", "extension/lib/crawler.js", "extension/lib/helper.js", "helper/spider_helper.py"]),
    ("It writes it down for good", "Every step goes into the silk ledger. Each line is chained to the one before, so any edit shows.", ["SK-CHAIN", "SK-TAMPER"], ["extension/lib/silk.js"]),
    ("It checks, and goes again", "Did the page really change? It loops until the job is done. A task cut off by a closed browser can resume.", ["AG-VERIFY", "AG-RECOVER"], ["extension/lib/engine.js"]),
    ("It learns", "A task that worked becomes a skill with its exact steps. Every guess is scored right or wrong.", ["SKL-LEARN", "SKL-GUESS"], ["extension/lib/skills.js", "extension/lib/guess.js"]),
    ("It proves it", "\"Prove it on this PC\" runs the real pieces against test pages; MILLENNIUM shows what passed where.", ["UI-MILL", "UI-SPHERE"], ["extension/lib/selftest.js", "extension/lib/status.js", "extension/millennium.js"]),
]


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return f.read()


def role_of(rel, text):
    """The first sentence of the file's header comment."""
    if rel.endswith(".json"):
        return {"extension/adapters.json": "How to talk to each AI site: where to type, the send button, where the answer appears.",
                "extension/skills/index.json": "The list of starter skills, their groups, and skills merged into others.",
                "extension/evidence/lab.json": "The test results from the lab that ship with this version (MILLENNIUM shows them)."}.get(rel, "")
    if rel.endswith(".html"):
        t = re.search(r"<title>([^<]*)</title>", text)
        return ("The page: " + t.group(1).strip()) if t else "A page."
    if rel.endswith(".bat"):
        return "Sets up the helper on Windows: one double-click."
    lines = [l for l in text.splitlines() if not l.startswith("#!")]
    if rel.endswith(".py") and lines and lines[0].startswith("#"):
        head = " ".join(l.lstrip("#").strip() for l in lines[:6] if l.startswith("#"))
    elif rel.endswith(".py"):
        m = re.search(r'"""(.*?)(?:"""|\n\n)', text, re.S)
        head = m.group(1) if m else ""
    else:
        head = " ".join(l.strip().lstrip("/").strip() for l in lines[:6] if l.strip().startswith("//"))
    head = re.sub(r"\s+", " ", head).strip()
    head = re.sub(r"^[\w.-]+\.(js|py)\s*--\s*", "", head)      # "x.js -- the job" -> "the job"
    m = re.match(r"(.{12,}?\.)(\s|$)", head)                      # the first full sentence
    out = (m.group(1) if m else head).rstrip(":")
    return (out[:1].upper() + out[1:])[:220] if out else ""


def imports_of(rel, text):
    here = os.path.dirname(rel)
    out = []
    if rel.endswith(".js"):
        for m in re.finditer(r"""(?:import|export)\s[^'"]*?from\s+['"](\.{1,2}/[^'"]+)['"]|import\(\s*['"](\.{1,2}/[^'"]+)['"]\s*\)""", text):
            p = m.group(1) or m.group(2)
            out.append(os.path.normpath(os.path.join(here, p)).replace("\\", "/"))
    elif rel.endswith(".py"):
        for m in re.finditer(r"^\s*(?:import|from)\s+(\w+)", text, re.M):
            cand = os.path.join(here, m.group(1) + ".py").replace("\\", "/")
            if os.path.exists(os.path.join(ROOT, cand)):
                out.append(cand)
    elif rel.endswith(".html"):
        for m in re.finditer(r"""<script[^>]+src=['"]([^'"]+)['"]""", text):
            out.append(os.path.normpath(os.path.join(here, m.group(1))).replace("\\", "/"))
    return sorted(set(o for o in out if o != rel))


def blocks():
    """The capability bricks, read straight out of lib/blocks.js."""
    text = read("extension/lib/blocks.js")
    groups = [dict(id=m.group(1), name=m.group(2), color=m.group(3))
              for m in re.finditer(r"\{ id: '([\w-]+)', name: '([^']+)', color: '(#[0-9a-f]+)' \}", text)]
    out = []
    for m in re.finditer(r"\bb\('([A-Z0-9-]+)', '([a-z]+)', ('(?:[^'\\]|\\.)*'|\"(?:[^\"\\]|\\.)*\"), ('(?:[^'\\]|\\.)*'|\"(?:[^\"\\]|\\.)*\"),\s*\[([^\]]*)\](?:,\s*\[([^\]]*)\])?", text):
        unq = lambda s: s[1:-1].replace("\\'", "'").replace('\\"', '"').replace("\\\\", "\\")
        src = [unq(x.strip()) for x in re.findall(r"'(?:[^'\\]|\\.)*'", m.group(5))]
        deps = [unq(x.strip()) for x in re.findall(r"'(?:[^'\\]|\\.)*'", m.group(6) or "")]
        out.append(dict(id=m.group(1), group=m.group(2), name=unq(m.group(3)), does=unq(m.group(4)), src=src, deps=deps))
    return groups, out


def file_of_src(s):
    f = s.split(" ")[0]
    if f.startswith("helper/"):
        return f
    if f.startswith("extension/"):
        return f
    return "extension/" + f


def build():
    groups, bl = blocks()
    files = []
    for lid, lname, ldesc, paths in LAYERS:
        for rel in paths:
            full = os.path.join(ROOT, rel)
            if not os.path.exists(full):
                continue
            text = read(rel)
            lines = 0 if rel in VOLATILE else text.count("\n") + 1      # data that every test run rewrites: no count
            files.append(dict(path=rel, name=os.path.basename(rel), layer=lid, lines=lines,
                              role=role_of(rel, text), snaps=imports_of(rel, text)))
    known = {f["path"] for f in files}
    for f in files:
        f["snaps"] = [s for s in f["snaps"] if s in known]
    for f in files:
        f["holds"] = sorted(g["path"] for g in files if f["path"] in g["snaps"])
        f["bricks"] = [b["id"] for b in bl if any(file_of_src(s) == f["path"] for s in b["src"])]
    layers = [dict(id=l[0], name=l[1], about=l[2]) for l in LAYERS]
    flow = [dict(title=t, text=x, bricks=bs, files=fs) for t, x, bs, fs in FLOW]
    ids = {b["id"] for b in bl}
    for st in flow:
        for b in st["bricks"]:
            assert b in ids, "the flow names a brick that does not exist: " + b
    skills = json.loads(read("extension/skills/index.json"))
    return dict(layers=layers, files=files, flow=flow), groups, bl, skills


def js(data):
    return ("// lego-data.js -- made by tools/make_lego.py from the real code. Do not edit by hand:\n"
            "// run  python tools/make_lego.py  after changing files.\n"
            "export const LAYERS = %s;\n\nexport const FILES = %s;\n\nexport const FLOW = %s;\n"
            % (json.dumps(data["layers"], indent=1, ensure_ascii=False),
               json.dumps(data["files"], indent=1, ensure_ascii=False),
               json.dumps(data["flow"], indent=1, ensure_ascii=False)))


def manual(data, groups, bl, skills):
    gname = {g["id"]: g["name"] for g in groups}
    by_id = {b["id"]: b for b in bl}
    users = {}
    for b in bl:
        for d in b["deps"]:
            users.setdefault(d, []).append(b["id"])
    L = ["# Spider, brick by brick", "",
         "Made by `tools/make_lego.py` from the code itself. Inside Spider, the **LEGO** button shows the same thing to click through.", "",
         "Three kinds of bricks:", "",
         "- **Code bricks** are the files. Each has one job and snaps onto the files it uses.",
         "- **Capability bricks** are the %d things Spider can do. MILLENNIUM colours them by proof." % len(bl),
         "- **Skill bricks** are procedures Spider learned or was given. They snap onto each other with `uses:`.", "",
         "## One task, start to finish", ""]
    for i, st in enumerate(data["flow"], 1):
        L.append("%d. **%s.** %s  \n   Bricks: %s. Files: %s." % (i, st["title"], st["text"],
                 ", ".join("%s (%s)" % (b, by_id[b]["name"]) for b in st["bricks"]), ", ".join("`%s`" % f for f in st["files"])))
    L += ["", "## What it is made of (bottom to top)", ""]
    for layer in data["layers"]:
        fs = [f for f in data["files"] if f["layer"] == layer["id"]]
        if not fs:
            continue
        L += ["### %s" % layer["name"], "", layer["about"], ""]
        for f in fs:
            L.append("- `%s` (%s): %s" % (f["path"], ("%d lines" % f["lines"]) if f["lines"] else "data", f["role"]))
            if f["snaps"]:
                L.append("  - snaps onto: %s" % ", ".join("`%s`" % os.path.basename(s) for s in f["snaps"]))
            if f["bricks"]:
                L.append("  - capabilities: %s" % ", ".join(f["bricks"]))
        L.append("")
    L += ["## What it can do (%d capability bricks)" % len(bl), ""]
    for g in groups:
        bs = [b for b in bl if b["group"] == g["id"]]
        if not bs:
            continue
        L += ["### %s" % g["name"], ""]
        for b in bs:
            line = "- **%s %s**: %s" % (b["id"], b["name"], b["does"])
            if b["deps"]:
                line += " *Snaps onto:* %s." % ", ".join(b["deps"])
            if users.get(b["id"]):
                line += " *Holds up:* %s." % ", ".join(users[b["id"]])
            L.append(line)
        L.append("")
    L += ["## Skill bricks that ship with Spider", ""]
    for cat, icon in skills.get("categories", []):
        L.append("### %s %s" % (icon, cat))
        L.append("")
        for k in skills["skills"]:
            t = read("extension/skills/%s/SKILL.md" % k)
            if ("category: %s" % cat) not in t:
                continue
            d = re.search(r"^description: (.*)$", t, re.M).group(1)
            u = re.search(r"^uses: (.*)$", t, re.M)
            L.append("- **%s**: %s%s" % (k, d, (" *Snaps onto:* %s." % u.group(1)) if u else ""))
        L.append("")
    return "\n".join(L).rstrip() + "\n"


def standalone(data, groups, bl, skills):
    sk = []
    for k in skills["skills"]:
        t = read("extension/skills/%s/SKILL.md" % k)
        g = lambda key: (re.search(r"^%s: (.*)$" % key, t, re.M) or [None, ""])[1]
        sk.append(dict(key=k, name=k, description=g("description"), category=g("category"),
                       snaps=[x.strip() for x in g("uses").split(",") if x.strip()], kind="bundled"))
    lab = json.loads(read("extension/evidence/lab.json"))
    payload = dict(data, groups=groups, blocks=bl, skills=sk, categories=skills.get("categories", []),
                   lab=dict(env=lab["env"], version=lab["version"], records=lab["records"]))
    css = read("extension/views.css") + "\n" + read("extension/lego.css")
    page = read("extension/lego.html")
    page = page.replace('<link rel="stylesheet" href="views.css">', "").replace('<link rel="stylesheet" href="lego.css">', "<style>\n%s\n</style>" % css)
    page = page.replace('<script type="module" src="lego.js"></script>',
                        "<script>window.LEGO_DATA = %s;</script>\n<script type=\"module\">\n%s\n</script>"
                        % (json.dumps(payload, ensure_ascii=False).replace("</", "<\\/"), read("extension/lego.js")))
    return page.replace("<!doctype html>", "<!DOCTYPE html>", 1)


def main():
    data, groups, bl, skills = build()
    for f in data["files"]:                    # this map lists its own file: count the lines it is about to have
        if f["path"] == SELF:
            f["lines"] = js(data).count("\n") + 1
            f["lines"] = js(data).count("\n") + 1
    out_js, out_md = js(data), manual(data, groups, bl, skills)
    targets = [("extension/lib/lego-data.js", out_js), ("LEGO-MANUAL.md", out_md)]
    if "--check" in sys.argv:
        stale = [p for p, t in targets if not os.path.exists(os.path.join(ROOT, p)) or read(p) != t]
        print("out of date: " + ", ".join(stale) if stale else "the Lego map matches the code")
        sys.exit(1 if stale else 0)
    for p, t in targets:
        with open(os.path.join(ROOT, p), "w", encoding="utf-8", newline="\n") as f:
            f.write(t)
    if "--html" in sys.argv:
        dest = sys.argv[sys.argv.index("--html") + 1]
        with open(dest, "w", encoding="utf-8") as f:
            f.write(standalone(data, groups, bl, skills))
    print("%d code bricks in %d layers, %d capability bricks, %d flow steps" % (len(data["files"]), len(data["layers"]), len(bl), len(data["flow"])))


if __name__ == "__main__":
    main()
