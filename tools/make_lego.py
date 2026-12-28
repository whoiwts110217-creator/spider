"""Builds Spider's Lego map from the real code, so it can never drift from it.

  python tools/make_lego.py            writes extension/lib/lego-data.js, LEGO-MANUAL.md and (6.6.1) extension/lib/proof-data.js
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
    ("proof", "Proof", "The tests that prove each piece works, and the rules that turn results into colours. Since 6.6.1, each piece's code line by line, proving one piece again, and your checklist P00-P16 filled from evidence.",
     ["extension/lib/selftest.js", "extension/lib/checks.js", "extension/lib/blocks.js", "extension/lib/status.js", "extension/lib/proof-data.js",
      "extension/lib/proof.js", "extension/lib/checklist.js", "extension/lib/again.js",
      "helper/selftest_fixtures.py", "extension/evidence/lab.json"]),
    ("look", "The look (5.0)", "One look on every page: the colours and type, the light theme and calm mode, the Spider emblem that shows what it is doing, the step timeline, and the owner's bay with the map and key of every part. Since 6.2, Spider's web: the site Read site reads, drawn as it reads it. Since 6.3, what changed: Spider remembers each site it read (codes, never words) and rings what is new, changed or broken on the next read. Since 6.4, several readers at once, each with its own spider on the web, taking turns at the site.",
     ["extension/lib/look.js", "extension/lib/emblem.js", "extension/lib/steps.js", "extension/lib/bay.js", "extension/lib/web.js", "extension/lib/web-draw.js",
      "extension/lib/web-memory.js"]),
    ("views", "What you see", "The panel you work in, and the map, the board, the Python workbench and this Lego manual. Since 6.6.1, Proof you can hold: the checklist, every check's last proof and the HP test sheet.",
     ["extension/panel.html", "extension/panel.js", "extension/sphere.html", "extension/sphere.js", "extension/lib/graph.js",
      "extension/lib/spin.js", "extension/sphere-bridge.js", "site/index.html", "site/site.js",
      "extension/millennium.html", "extension/millennium.js", "extension/workbench.html", "extension/workbench.js",
      "extension/lego.html", "extension/lego.js", "extension/lib/lego-data.js", "extension/welcome.html", "extension/welcome.js",
      "extension/owner-proof.html", "extension/owner-proof.js"]),
]

# Files rewritten by every full test run: listed, but without a line count (it would always be stale).
VOLATILE = {"extension/evidence/lab.json"}
SELF = "extension/lib/lego-data.js"
PROOF_OUT = "extension/lib/proof-data.js"        # 6.6.1: where each piece's code is, line by line (made here too)
GENERATED = {SELF, PROOF_OUT, "extension/FILES.json", "extension/evidence/lab.json", "LEGO-MANUAL.md"}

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


# ---------------------------------------------------------------- 6.6.1: each piece's code, line by line
# A piece names its code loosely ("lib/tab.js Tab.attach", "panel.js workTab", "helper python.run", "lib/dom.js
# observe"). Each name is found in its file: a definition (function, method, class, const), a branch of a
# dispatcher (case 'observe':), a helper operation (op_python_run), a setting (key: 'x'), or failing all of
# those the first line that mentions it. Its lines and their hash go into proof-data.js: MILLENNIUM's drawer and
# the Proof page show them, and Prove it's "source" check hashes the same lines in the files Chrome loaded.

def src_file(tok):
    if tok == "helper":
        return "helper/spider_helper.py"
    for cand in (tok, "extension/" + tok, "extension/lib/" + tok):
        if os.path.isfile(os.path.join(ROOT, cand)):
            return cand
    return None


def split_src(s):
    """'lib/tab.js Tab.attach, click (real input)' -> ('extension/lib/tab.js', ['Tab.attach', 'click'])"""
    first, _, rest = s.partition(" ")
    rest = re.sub(r"\([^)]*\)", " ", rest)                    # words in brackets describe; they are not names
    names = [x.rstrip(".:") for x in re.split(r"[\s,;]+", rest)]
    return src_file(first), [x for x in names if re.fullmatch(r"[A-Za-z_$][\w$]*(?:[./][A-Za-z_$][\w$]*)*", x)]


def js_end(lines, start):
    """The last line (0-based) of the JS construct that starts on lines[start]: brackets matched, strings,
    template literals, comments and regular expressions skipped."""
    depth, seen, stack = 0, False, []
    mode = None                       # None, "'", '"', "`", "//", "/*", "re"
    prev = ""                         # the last code character outside strings (for telling / from a regex)
    for i in range(start, len(lines)):
        line = lines[i]
        j = 0
        if mode == "//":
            mode = None
        while j < len(line):
            c = line[j]
            if mode in ("'", '"'):
                if c == "\\":
                    j += 2
                    continue
                if c == mode:
                    mode = None
                j += 1
                continue
            if mode == "`":
                if c == "\\":
                    j += 2
                    continue
                if c == "`":
                    mode = None
                elif c == "$" and line[j + 1:j + 2] == "{":
                    stack.append("${")
                    depth += 1
                    mode = None
                    j += 2
                    continue
                j += 1
                continue
            if mode == "/*":
                if line[j:j + 2] == "*/":
                    mode = None
                    j += 2
                    continue
                j += 1
                continue
            if mode == "re":
                if c == "\\":
                    j += 2
                    continue
                if c == "[":
                    k = line.find("]", j + 1)
                    j = (k + 1) if k > 0 else len(line)
                    continue
                if c == "/":
                    mode = None
                j += 1
                continue
            if line[j:j + 2] == "//":
                break
            if line[j:j + 2] == "/*":
                mode = "/*"
                j += 2
                continue
            if c in "'\"`":
                mode = c
                j += 1
                continue
            if c == "/" and (prev == "" or prev in "(,=:[!&|?{};+-*%<>~^") :
                mode = "re"
                j += 1
                continue
            if c in "{[(":
                if c in "{[" and depth == 0:
                    seen = True              # the body (or a literal) itself: braces inside (...) are parameters
                depth += 1
                stack.append(c)
            elif c in "}])":
                depth -= 1
                top = stack.pop() if stack else ""
                if top == "${":
                    mode = "`"               # back inside the template literal
                    j += 1
                    continue
                if depth == 0 and seen:
                    return i
            elif c == ";" and depth == 0:
                return i
            if not c.isspace():
                prev = c
            j += 1
        if mode == "//":
            mode = None
        if depth == 0 and i > start and not seen and line.strip():
            return i
        if depth == 0 and seen:
            return i
    return len(lines) - 1


_PYTOK = {}


def py_tokens(lines):
    """(lines inside a multi-line string, {first line of a statement: its last line}), 0-based, from Python's
    own tokenizer: a string's lines are text, not indentation."""
    key = id(lines)
    if key not in _PYTOK:
        import io
        import tokenize
        inside, ends, start = set(), {}, None
        skip = (tokenize.NL, tokenize.COMMENT, tokenize.INDENT, tokenize.DEDENT, tokenize.NEWLINE, tokenize.ENCODING)
        try:
            for tok in tokenize.generate_tokens(io.StringIO("\n".join(lines) + "\n").readline):
                (sl, _sc), (el, _ec) = tok.start, tok.end
                if el > sl and tok.type not in skip:
                    inside.update(range(sl, el))            # 0-based: the lines after the token's first one
                if start is None and tok.type not in skip:
                    start = sl - 1
                if tok.type == tokenize.NEWLINE:
                    if start is not None:
                        ends[start] = el - 1
                    start = None
        except (tokenize.TokenError, SyntaxError):
            pass
        _PYTOK[key] = (inside, ends, lines)              # (lines kept so the id is not reused)
    return _PYTOK[key][:2]


def py_end(lines, start):
    inside, ends = py_tokens(lines)
    if not re.match(r"\s*(?:async\s+)?(?:def|class)\b", lines[start]):
        return ends.get(start, start)                    # an assignment: to the end of its statement
    ind = len(lines[start]) - len(lines[start].lstrip())
    last = start
    for i in range(start + 1, len(lines)):
        t = lines[i]
        if not t.strip() or i in inside:
            if t.strip():
                last = i
            continue
        if len(t) - len(t.lstrip()) <= ind:
            break
        last = i
    return last


def js_defs(lines):
    """[(name, line, indent)] for every definition in a JS file; methods also as Class.method."""
    out, cls, cls_ind = [], None, -1
    rx = [r"^\s*(?:export\s+)?(?:default\s+)?class\s+([\w$]+)",
          r"^\s*(?:export\s+)?(?:async\s+)?function\s*\*?\s*([\w$]+)\s*\(",
          r"^\s*(?:export\s+)?(?:const|let|var)\s+([\w$]+)\s*=",
          r"^\s+(?:static\s+)?(?:async\s+)?(?:get\s+|set\s+)?\*?([\w$]+)\s*\(.*\)\s*\{\s*(?://.*)?$",
          r"^\s*[\w$]+\.prototype\.([\w$]+)\s*=\s*(?:async\s+)?(?:function\b|\()",
          r"^\s+['\"]?([\w$]+)['\"]?\s*:\s*(?:async\s*)?(?:\([^)]*\)|[\w$]+)\s*=>",
          r"^\s+['\"]?([\w$]+)['\"]?\s*:\s*(?:async\s+)?function\b"]
    for i, l in enumerate(lines):
        ind = len(l) - len(l.lstrip())
        if cls and l.strip() and ind <= cls_ind and not l.strip().startswith(("}", "//", "*")):
            cls = None
        for k, r in enumerate(rx):
            m = re.match(r, l)
            if m and m.group(1) not in ("if", "for", "while", "switch", "catch", "return", "function", "else", "do"):
                out.append((m.group(1), i, ind))
                if k == 0:
                    cls, cls_ind = m.group(1), ind
                elif cls and ind > cls_ind:
                    out.append((cls + "." + m.group(1), i, ind))
                break
    return out


def py_defs(lines):
    out, cls = [], None
    for i, l in enumerate(lines):
        m = re.match(r"^class\s+(\w+)", l)
        if m:
            cls = m.group(1)
            out.append((cls, i, 0))
            continue
        m = re.match(r"^(\s*)(?:async\s+)?def\s+(\w+)", l)
        if m:
            out.append((m.group(2), i, len(m.group(1))))
            if cls and m.group(1):
                out.append((cls + "." + m.group(2), i, len(m.group(1))))
            elif not m.group(1):
                cls = None
            continue
        m = re.match(r"^([A-Za-z_]\w*)\s*=", l)
        if m:
            out.append((m.group(1), i, 0))
    return out


def case_range(lines, i, lo=0, hi=None):
    """A dispatcher branch: from its case line to the line before the next case or default at its indent."""
    hi = len(lines) - 1 if hi is None else hi
    ind = len(lines[i]) - len(lines[i].lstrip())
    if lines[i].rstrip().endswith("{"):
        return i, js_end(lines, i)
    for k in range(i + 1, hi + 1):
        t = lines[k]
        if t.strip() and len(t) - len(t.lstrip()) <= ind and re.match(r"\s*(case\b|default\b|\})", t):
            return i, k - 1
    return i, hi


def find_name(rel, lines, name):
    """(first, last, kind) of a name in a file (0-based lines), or None."""
    py = rel.endswith(".py")
    defs = py_defs(lines) if py else js_defs(lines)
    ends = py_end if py else js_end
    head, _, sub = name.partition("/")
    if "." in head and not any(n == head for n, _i, _d in defs) and not (py and rel.endswith("spider_helper.py")):
        obj, _, meth = head.rpartition(".")                    # ui.mission: the mission method of the ui object
        for n, i, _ind in defs:
            if n == obj:
                a, b = i, ends(lines, i)
                for n2, k, _d in defs:
                    if n2 == meth and a < k <= b:
                        return k, ends(lines, k), "definition"
    for n, i, _ind in sorted(defs, key=lambda d: d[2]):       # the outermost one first: a local of the same name is not it
        if n == head:
            a, b = i, ends(lines, i)
            if sub:                                            # act/click: the click branch inside act
                for k in range(a, b + 1):
                    if re.match(r"\s*case\s+'%s'\s*:" % re.escape(sub), lines[k]):
                        return case_range(lines, k, a, b) + ("branch",)
            return a, b, "definition"
    if py and rel.endswith("spider_helper.py"):
        op = "op_" + head.replace(".", "_")
        for n, i, _ind in defs:
            if n == op:
                return i, py_end(lines, i), "operation"
    if not py:
        for i, l in enumerate(lines):
            if re.match(r"\s*case\s+'%s'\s*:" % re.escape(head), l):
                return case_range(lines, i) + ("branch",)
        for i, l in enumerate(lines):                         # if (a === 'use_skill') { ... }
            if re.search(r"===\s*'%s'\s*\)\s*\{\s*(?://.*)?$" % re.escape(head), l):
                return i, js_end(lines, i), "branch"
        for i, l in enumerate(lines):
            if re.search(r"\bkey:\s*'%s'" % re.escape(head), l):
                return i, i, "setting"
    tail = head.split(".")[-1]
    for i, l in enumerate(lines):
        code = l.split("//")[0] if not py else l.split("#")[0]
        if re.search(r"(?<![\w$])%s(?![\w$])" % re.escape(tail), code):
            return i, i, "mention"
    return None


TOUCH = [("debugger", r"chrome\.debugger\b"), ("tabs", r"chrome\.tabs\b"), ("scripting", r"chrome\.scripting\b"), ("storage", r"chrome\.storage\b"),
         ("alarms", r"chrome\.alarms\b"), ("notifications", r"chrome\.notifications\b"), ("downloads", r"chrome\.downloads\b"),
         ("windows", r"chrome\.windows\b"), ("management", r"chrome\.management\b"), ("sidePanel", r"chrome\.sidePanel\b"),
         ("nativeMessaging", r"connectNative|sendNativeMessage|helper\.call\(|\.call\('[a-z]+\.[a-z_.]+'"),
         ("programs", r"\bsubprocess\b|\bos\.startfile\b"), ("winapi", r"\bctypes\b|\bwindll\b"), ("files", r"\.write_text\(|open\([^)]*['\"][wax]b?['\"]"),
         ("network", r"\burllib\.request\b|\bhttp\.server\b|\bsocket\b")]


def touches(text):
    return [k for k, r in TOUCH if re.search(r, text)]


def helper_ops(text):
    return sorted(set(re.findall(r"\.call\('([a-z]+\.[a-z_.]+)'", text)))


def lines_hash(lines, a, b):
    import hashlib
    return hashlib.sha256("\n".join(lines[a:b + 1]).encode("utf-8")).hexdigest()[:12]


def lab_tests():
    """The lab's test-to-pieces map, read from tests/test_spider2.py, and where each test is."""
    rel = "tests/test_spider2.py"
    text = read(rel)
    m = re.search(r"^LAB_BLOCKS\s*=\s*\{(.*?)^\}", text, re.S | re.M)
    pairs = re.findall(r'"(test_\w+)":\s*\[([^\]]*)\]', m.group(1)) if m else []
    lines = text.split("\n")
    out = {}
    for name, ids in pairs:
        at = next((i for i, l in enumerate(lines) if re.match(r"\s+def %s\(" % name, l)), None)
        entry = dict(test=name, file=rel)
        if at is not None:
            b = py_end(lines, at)
            entry.update({"from": at + 1, "to": b + 1, "hash": lines_hash(lines, at, b)})
        for b_ in re.findall(r'"([A-Z0-9-]+)"', ids):
            out.setdefault(b_, []).append(entry)
    return out


def proof_data(bl):
    """{SOURCE: {piece: [entries]}, CHECKS: {check: entry}, LAB: {piece: [entries]}, MISSING: [...]}"""
    cache, source, missing = {}, {}, []

    def lines_of(rel):
        if rel not in cache:
            cache[rel] = read(rel).split("\n")
        return cache[rel]

    for b in bl:
        out = []
        for s in b["src"]:
            rel, names = split_src(s)
            if not rel:
                missing.append("%s: no file for %r" % (b["id"], s))
                continue
            assert rel not in GENERATED, "%s names a generated file (%s): its lines change with every build" % (b["id"], rel)
            lines = lines_of(rel)
            if not names:
                a, z = 0, len(lines) - 1
                while z > 0 and not lines[z].strip():
                    z -= 1
                found = [("", a, z, "file")]
            else:
                found = []
                for n in names:
                    r = find_name(rel, lines, n)
                    if r is None:
                        missing.append("%s: %s has no %s" % (b["id"], rel, n))
                    else:
                        found.append((n, r[0], r[1], r[2]))
            for n, a, z, kind in found:
                text = "\n".join(lines[a:z + 1])
                e = {"file": rel, "name": n, "kind": kind, "from": a + 1, "to": z + 1, "hash": lines_hash(lines, a, z)}
                t = touches(text)
                if t:
                    e["touches"] = t
                ops = helper_ops(text)
                if ops:
                    e["ops"] = ops
                out.append(e)
        source[b["id"]] = out
    # the Prove it checks: where each one's code is
    ck = read("extension/lib/checks.js")
    st = "extension/lib/selftest.js"
    sl = lines_of(st)
    mp = dict(re.findall(r"'([\w-]+)': '(t_\w+)'", (re.search(r"const map = \{([^}]*)\}", read(st)) or [None, ""])[1]))
    checks = {}
    for cid in re.findall(r"^ {2}\{ id: '([\w-]+)', kind: '", ck, re.M):
        fn = "desktop" if cid == "desktop" else mp.get(cid, "t_" + cid)
        r = find_name(st, sl, fn)
        if r is None or r[2] != "definition":
            missing.append("check %s: no method %s in selftest.js" % (cid, fn))
            continue
        checks[cid] = {"fn": fn, "file": st, "from": r[0] + 1, "to": r[1] + 1, "hash": lines_hash(sl, r[0], r[1])}
    return dict(SOURCE=source, CHECKS=checks, LAB=lab_tests(), OWNERS=owner_items(), MISSING=missing)


# ---- 6.6.1: the owner checklist P00-P16 and the HP acceptance runs, read from IDEAS.md (the owner's ideas, each
# with its source and where it stands). An idea's state is its mark outside brackets (a mark inside brackets
# is about a part of it): done, partial, planned, hp (only the owner's HP can prove what is left) or owner.
IDEAS_MD = "IDEAS.md"
MARKS = {"\u2705": "done", "\U0001f7e1": "partial", "\U0001f51c": "planned", "\U0001f5a5": "hp", "\U0001f464": "owner"}
MARK_RE = "|".join(MARKS)


def idea_state(tail):
    bare = tail
    while True:
        cut = re.sub(r"\([^()]*\)", "", bare)
        if cut == bare:
            break
        bare = cut
    found = [MARKS[m] for m in re.findall(MARK_RE, bare)] or [MARKS[m] for m in re.findall(MARK_RE, tail)[:1]]
    assert found, "an idea without a mark: " + tail
    if "owner" in found:
        state = "owner"
    elif "hp" in found and set(found) <= {"done", "hp"}:
        state = "hp"
    else:
        state = found[0]
    ver = re.search(r"(?:%s)\s*(\d+\.[\dx]+(?:\.\d+)?)" % MARK_RE, bare)
    return state, ver.group(1) if ver else ""


def owner_items():
    """{IDEAS: {n: idea}, OWNER: {P00: [n, ...]}, HPRUNS: [n, ...], SOURCES: {code: document}, TOTALS: {state: count},
    DOCIDEAS: {code: {state: count}}}"""
    text = read(IDEAS_MD)
    table = text.split("| Code | Document |", 1)[1].split("\n\n", 1)[0]
    sources = dict(re.findall(r"^\| ([^|]+?) \| ([^|]+?) \|$", table, re.M))
    now = json.loads(read("extension/manifest.json"))["version"]
    ideas, owner, runs, totals, section = {}, {}, [], {}, ""
    # 6.6.2: each document's ideas by state, over every idea (SPHERE draws the documents); a source that is one of
    # Spider's own releases ("6.4", "Rev L", "6.5 plan (earlier)") is the "6.x, Rev L" document
    codes = sorted(sources, key=len, reverse=True)
    pats = {c: re.compile(r"(?:^|[\s,(])" + re.escape(c) + r"(?=$|[\s,);\u00a7])") for c in codes}
    own = next((c for c in codes if c.startswith("6.x")), "")
    docs = {c: {} for c in sources}
    for line in text.split("\n"):
        if line.startswith("## "):
            section = line[3:]
            continue
        m = re.match(r"^(\d+)\. (.*?)\s\*([^*]+)\*\s*(.*)$", line)
        if not m:
            continue
        n, words, src, tail = int(m.group(1)), m.group(2), m.group(3), m.group(4).strip()
        state, ver = idea_state(tail)
        totals[state] = totals.get(state, 0) + 1
        hit = [c for c in codes if pats[c].search(src)] or ([own] if own and re.match(r"^(?:\d+\.\d|Rev L)", src) else [])
        assert hit, "an idea whose source names none of the documents: %d %s" % (n, src)
        for c in hit:
            docs[c][state] = docs[c].get(state, 0) + 1
        idea = {"n": n, "t": words, "src": src, "s": state, "v": ver, "at": tail}
        if state == "partial":   # 6.6.1: "v" is when part of it came (if written); "r" when the rest is planned (its last 🔜)
            rest = re.findall(r"🔜\s*(\d+\.[\dx]+(?:\.\d+)?)", tail)
            idea["r"] = rest[-1] if rest else ""
        ps = sorted(set(re.findall(r"\bP(\d\d)\b", src)))
        for x in ps:
            owner.setdefault("P" + x, []).append(n)
        if section.startswith("Z. "):
            runs.append(n)
        if ps or section.startswith("Z. ") or ver == now:        # and what this version answers
            ideas[n] = idea
    assert sorted(owner) == ["P%02d" % i for i in range(17)], "every owner requirement P00-P16 has ideas: %s" % sorted(owner)
    assert runs, "IDEAS.md has its HP acceptance runs (section Z)"
    return dict(IDEAS=ideas, OWNER=owner, HPRUNS=runs, SOURCES=sources, TOTALS=dict(sorted(totals.items())),
                DOCIDEAS={c: dict(sorted(v.items())) for c, v in docs.items()})


def proof_js(pd):
    one = lambda v: json.dumps(v, ensure_ascii=False, separators=(", ", ": "))
    L = ["// proof-data.js -- made by tools/make_lego.py from the real code. Do not edit by hand: run",
         "// python tools/make_lego.py after changing files. Where each piece's code is (file, name, lines and the",
         "// first 12 hex digits of their SHA-256), what that code touches, which Prove it check and which lab test",
         "// prove it, and where their code is. MILLENNIUM's drawer and the Proof page show it; Prove it's \"source\"",
         "// check hashes the same lines again in the files Chrome loaded.",
         "export const SOURCE = {"]
    for k, v in pd["SOURCE"].items():
        L.append(" %s: [" % json.dumps(k))
        for e in v:
            L.append("  %s," % one(e))
        L.append(" ],")
    L.append("};")
    L.append("")
    L.append("export const CHECKS = {")
    for k, v in pd["CHECKS"].items():
        L.append(" %s: %s," % (json.dumps(k), one(v)))
    L.append("};")
    L.append("")
    L.append("export const LAB = {")
    for k, v in sorted(pd["LAB"].items()):
        L.append(" %s: [%s]," % (json.dumps(k), ", ".join(one(e) for e in v)))
    L.append("};")
    ow = pd["OWNERS"]
    L.append("")
    L.append("// 6.6.1: from IDEAS.md: the ideas behind each owner requirement P00-P16 and the HP acceptance runs (section Z),")
    L.append("// each with its source and where it stands (s: done, partial, planned, hp or owner; v: its version)")
    L.append("export const IDEAS = {")
    for n in sorted(ow["IDEAS"]):
        L.append(" %d: %s," % (n, one(ow["IDEAS"][n])))
    L.append("};")
    L.append("export const OWNER = %s;" % one(dict(sorted(ow["OWNER"].items()))))
    L.append("export const HPRUNS = %s;" % one(ow["HPRUNS"]))
    L.append("export const SOURCES = {")
    for k, v in ow["SOURCES"].items():
        L.append(" %s: %s," % (json.dumps(k), json.dumps(v, ensure_ascii=False)))
    L.append("};")
    L.append("export const TOTALS = %s;" % one(ow["TOTALS"]))
    L.append("// 6.6.2: each document's ideas by state, over all of IDEAS.md (SPHERE's documents)")
    L.append("export const DOCIDEAS = %s;" % one(ow["DOCIDEAS"]))
    return "\n".join(L) + "\n"


def build():
    groups, bl = blocks()
    files = []
    for lid, lname, ldesc, paths in LAYERS:
        for rel in paths:
            full = os.path.join(ROOT, rel)
            if not os.path.exists(full) and rel != PROOF_OUT:        # (the proof data is made below, in main)
                continue
            text = read(rel) if os.path.exists(full) else ""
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
    pd = proof_data(bl)
    if pd["MISSING"]:
        print("names that point at no code:\n  " + "\n  ".join(pd["MISSING"]))
        if "--loose" not in sys.argv:
            sys.exit(2)
    out_proof = proof_js(pd)
    for f in data["files"]:                    # this map lists its own file: count the lines it is about to have
        if f["path"] == SELF:
            f["lines"] = js(data).count("\n") + 1
            f["lines"] = js(data).count("\n") + 1
        if f["path"] == PROOF_OUT:             # and the proof data's, from what is about to be written
            f["lines"] = out_proof.count("\n") + 1
            f["role"] = role_of(PROOF_OUT, out_proof)
            f["snaps"] = []
    out_js, out_md = js(data), manual(data, groups, bl, skills)
    targets = [("extension/lib/lego-data.js", out_js), ("LEGO-MANUAL.md", out_md), (PROOF_OUT, out_proof)]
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
