# silk.py -- SPIDER / O.S.S. M0: SILK, the ledger.
# Ported from Boba's M0 (2026-11-16). Same line format, so old ledgers
# keep verifying:   SILK|seq|timestamp|actor|kind|summary|prev|hash
#
# Additions in the merged build:
#   - an OS-level write lock, so two Spider windows can't interleave lines
#   - a verified-prefix cache, so appends stay fast on a 4 GB HP after
#     months of entries (a full verify still runs when the file changed
#     behind our back, and on every `spider silk verify`)
#   - clean(): turns any text into a legal one-line summary
#
# Fail-closed rule is unchanged: a broken chain refuses all new entries.

import hashlib
import os
from datetime import datetime

from .lock import FileLock

GENESIS = "0" * 64
KINDS = ("INTENT", "RESULT", "DECISION", "NOTE", "SYSTEM")


class SilkError(Exception):
    pass


class SilkBrokenError(SilkError):
    pass


class SilkValueError(SilkError):
    pass


def _now():
    return datetime.now().astimezone().isoformat(timespec="seconds")


def _hash(seq, timestamp, actor, kind, summary, prev):
    text = "|".join([str(seq), timestamp, actor, kind, summary, prev])
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def clean(text, limit=400):
    """Make any text a legal summary: one line, no pipes, bounded length."""
    text = " ".join(str(text).replace("|", "/").split())
    if len(text) > limit:
        text = text[: limit - 3] + "..."
    return text or "-"


def _check_fields(actor, kind, summary):
    for name, value in (("actor", actor), ("kind", kind), ("summary", summary)):
        if not isinstance(value, str) or not value.strip():
            raise SilkValueError("%s must be non-empty text" % name)
        if "|" in value or "\n" in value or "\r" in value:
            raise SilkValueError("%s may not contain '|' or line breaks" % name)
    if kind not in KINDS:
        raise SilkValueError("kind must be one of: %s" % ", ".join(KINDS))


class Silk:
    def __init__(self, path):
        self.path = path
        self._cache = None  # (size, mtime_ns, count, last_hash)

    # ---------------- reading ----------------
    def entries(self):
        out = []
        try:
            f = open(self.path, "r", encoding="utf-8")
        except FileNotFoundError:
            return out
        with f:
            for n, raw in enumerate(f, start=1):
                line = raw.rstrip("\r\n")
                if line == "":
                    continue
                parts = line.split("|")
                if len(parts) != 8 or parts[0] != "SILK":
                    out.append({"bad": "line %d is not a valid silk line" % n, "raw": line})
                    continue
                try:
                    seq = int(parts[1])
                except ValueError:
                    out.append({"bad": "line %d has a damaged entry number" % n, "raw": line})
                    continue
                out.append({"line": n, "seq": seq, "timestamp": parts[2],
                            "actor": parts[3], "kind": parts[4],
                            "summary": parts[5], "prev": parts[6], "hash": parts[7]})
        return out

    def _stat(self):
        try:
            st = os.stat(self.path)
            return st.st_size, st.st_mtime_ns
        except FileNotFoundError:
            return 0, 0

    def verify(self):
        entries = self.entries()
        if not entries:
            self._cache = (0, 0, 0, GENESIS)
            return True, "OK: ledger is empty (or does not exist yet)"
        prev = GENESIS
        expected = 1
        for e in entries:
            if "bad" in e:
                self._cache = None
                return False, "BROKEN: %s" % e["bad"]
            if e["seq"] != expected:
                self._cache = None
                return False, ("BROKEN at line %d: expected entry number %d, found %d"
                               % (e["line"], expected, e["seq"]))
            if e["prev"] != prev:
                self._cache = None
                return False, ("BROKEN at line %d: it points at a code that is not "
                               "the previous line's code" % e["line"])
            if e["hash"] != _hash(e["seq"], e["timestamp"], e["actor"], e["kind"],
                                  e["summary"], e["prev"]):
                self._cache = None
                return False, ("BROKEN at line %d: its own code does not match its "
                               "contents (someone edited it)" % e["line"])
            prev = e["hash"]
            expected += 1
        size, mtime = self._stat()
        self._cache = (size, mtime, len(entries), prev)
        return True, "OK: %d entries, chain intact, latest code %s" % (len(entries), prev)

    def today(self):
        today = datetime.now().astimezone().strftime("%Y-%m-%d")
        return self.format([e for e in self.entries()
                            if "bad" not in e and e["timestamp"].startswith(today)])

    @staticmethod
    def format(entries):
        lines = []
        for e in entries:
            lines.append("%4d  %s  %-8s %-8s %s" % (
                e["seq"], e["timestamp"][11:16], e["actor"], e["kind"], e["summary"]))
        return "\n".join(lines)

    def head(self):
        entries = self.entries()
        if not entries or "bad" in entries[-1]:
            return None
        return entries[-1]["hash"]

    # ---------------- writing ----------------
    def append(self, actor, kind, summary):
        _check_fields(actor, kind, summary)
        with FileLock(self.path + ".lock"):
            size, mtime = self._stat()
            if not (self._cache and self._cache[0] == size and self._cache[1] == mtime):
                ok, message = self.verify()
                if not ok:
                    raise SilkBrokenError(message)
            _, _, count, prev = self._cache
            seq = count + 1
            ts = _now()
            code = _hash(seq, ts, actor, kind, summary, prev)
            with open(self.path, "a", encoding="utf-8") as f:
                f.write("SILK|%d|%s|%s|%s|%s|%s|%s\n" % (seq, ts, actor, kind, summary, prev, code))
                f.flush()
                try:
                    os.fsync(f.fileno())
                except OSError:
                    pass
            size, mtime = self._stat()
            self._cache = (size, mtime, seq, code)
        return {"seq": seq, "timestamp": ts, "actor": actor, "kind": kind,
                "summary": summary, "prev": prev, "hash": code}
