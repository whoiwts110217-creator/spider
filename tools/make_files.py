"""Writes the list of every file a Spider release ships, with a short fingerprint of each (6.6).

  python tools/make_files.py            writes extension/FILES.json
  python tools/make_files.py --check    exits 1 if FILES.json does not match the files (the tests use this)

Spider's "Who am I" (the Debug page, and the self-test "files") reads FILES.json and checks each file
Chrome really loaded against it, so a half-updated or edited folder is named file by file instead of
hiding behind a version badge. The helper checks its own files against the same list.

A fingerprint is the first 16 hex digits of the file's SHA-256. Text files are read with Windows line
ends turned into plain ones first, so a copy that git or an editor changed only in its line ends still
matches. Left out: FILES.json itself, the lab's evidence (written after the run), and the helper's
files that its install or Settings make on each PC (its browser registration, its start script and its
list of extra Spider IDs): they are never shipped, so listing one would make every PC look "mixed". In
a git checkout, any file git ignores is left out too, and named. Run it after the last edit, with
make_lego.py, before the lab run and the release commit.
"""
import hashlib
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT = os.path.join(ROOT, "extension")
HELPER = os.path.join(ROOT, "helper")
OUT = os.path.join(EXT, "FILES.json")

TEXT = {".js", ".mjs", ".css", ".html", ".json", ".md", ".txt", ".py", ".pyw", ".svg", ".bat", ".sh", ".csv", ".xml"}
SKIP_EXT = {"FILES.json"}
SKIP_EXT_DIRS = {"evidence"}
SKIP_HELPER = {"com.cavemanfocus.spider.json", "allowed_extra_ids.json", "spider_helper.bat", "spider_helper.sh"}   # made on each PC
HELPER_KINDS = {".py", ".pyw", ".bat", ".sh"}


def fingerprint(path):
    with open(path, "rb") as f:
        b = f.read()
    if os.path.splitext(path)[1].lower() in TEXT:
        b = b.replace(b"\r\n", b"\n")
    return hashlib.sha256(b).hexdigest()[:16]


def ext_files():
    out = {}
    for d, dirs, files in os.walk(EXT):
        rel_d = os.path.relpath(d, EXT).replace(os.sep, "/")
        dirs[:] = sorted(x for x in dirs if not (rel_d == "." and x in SKIP_EXT_DIRS) and x != "__pycache__")
        for name in sorted(files):
            rel = (name if rel_d == "." else rel_d + "/" + name)
            if rel in SKIP_EXT or name.startswith("."):
                continue
            out[rel] = fingerprint(os.path.join(d, name))
    return dict(sorted(out.items()))


def helper_files():
    out = {}
    for name in sorted(os.listdir(HELPER)):
        p = os.path.join(HELPER, name)
        if os.path.isfile(p) and os.path.splitext(name)[1].lower() in HELPER_KINDS and name not in SKIP_HELPER:
            out[name] = fingerprint(p)
    return out


def ignored_by_git(paths):
    """The paths (relative to the repository) that git ignores: made on this PC, never shipped. None outside a checkout."""
    if not paths or not os.path.isdir(os.path.join(ROOT, ".git")):
        return set()
    try:
        r = subprocess.run(["git", "check-ignore", "--stdin"], cwd=ROOT, input="\n".join(paths), capture_output=True, text=True, timeout=30)
    except (OSError, subprocess.SubprocessError):
        return set()
    return {ln.strip() for ln in r.stdout.splitlines() if ln.strip()}


def version_of(path, pattern):
    with open(path, encoding="utf-8") as f:
        m = re.search(pattern, f.read(), re.M)
    return m.group(1) if m else ""


def build():
    with open(os.path.join(EXT, "manifest.json"), encoding="utf-8") as f:
        spider = json.load(f)["version"]
    helper = version_of(os.path.join(HELPER, "spider_helper.py"), r'^VERSION = "([^"]+)"')
    ext, hlp = ext_files(), helper_files()
    ign = ignored_by_git(["extension/" + p for p in ext] + ["helper/" + n for n in hlp])
    if ign:
        print("left out, because git ignores them (made on this PC, never shipped): %s" % ", ".join(sorted(ign)), file=sys.stderr)
        ext = {p: v for p, v in ext.items() if "extension/" + p not in ign}
        hlp = {n: v for n, v in hlp.items() if "helper/" + n not in ign}
    return {
        "about": "Every file Spider %s ships, with the first 16 hex digits of its SHA-256 (Windows line ends read as plain ones "
                 "in text files). Made by tools/make_files.py; read by Who am I (the Debug page) and the self-test \"files\"." % spider,
        "spider": spider,
        "helper": helper,
        "count": len(ext),
        "files": ext,
        "helperFiles": hlp,
    }


def text_of(d):
    return json.dumps(d, indent=1, ensure_ascii=False) + "\n"


def main(argv):
    d = build()
    want = text_of(d)
    if "--check" in argv:
        try:
            with open(OUT, encoding="utf-8") as f:
                have = f.read()
        except OSError:
            have = ""
        if have.replace("\r\n", "\n") != want:
            old = {}
            try:
                old = json.loads(have)
            except ValueError:
                pass
            diff = [k for k in sorted(set(d["files"]) | set(old.get("files", {}))) if d["files"].get(k) != old.get("files", {}).get(k)]
            diff += ["helper/" + k for k in sorted(set(d["helperFiles"]) | set(old.get("helperFiles", {})))
                     if d["helperFiles"].get(k) != old.get("helperFiles", {}).get(k)]
            print("FILES.json is out of date (run python tools/make_files.py): %s" % (", ".join(diff[:12]) or "versions or layout"))
            return 1
        print("FILES.json matches the files (%d in the extension, %d of the helper)" % (d["count"], len(d["helperFiles"])))
        return 0
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write(want)
    print("wrote extension/FILES.json: %d files in the extension, %d of the helper (Spider %s, helper %s)"
          % (d["count"], len(d["helperFiles"]), d["spider"], d["helper"]))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
