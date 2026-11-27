# lock.py -- a real OS file lock (released automatically if Spider crashes).
# Windows: msvcrt.locking.  Linux/Mac: fcntl.flock.  Stdlib only.

import os
import time

try:
    import msvcrt  # Windows
except ImportError:
    msvcrt = None
    import fcntl


class LockBusy(Exception):
    pass


class FileLock:
    def __init__(self, path, timeout=10.0):
        self.path = path
        self.timeout = timeout
        self.f = None

    def _try(self):
        if msvcrt:
            self.f.seek(0)
            msvcrt.locking(self.f.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            fcntl.flock(self.f.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)

    def acquire(self):
        self.f = open(self.path, "a+")
        deadline = time.time() + self.timeout
        while True:
            try:
                self._try()
                return self
            except OSError:
                if time.time() >= deadline:
                    self.f.close()
                    self.f = None
                    raise LockBusy("another Spider is holding %s" % self.path)
                time.sleep(0.05)

    def release(self):
        if not self.f:
            return
        try:
            if msvcrt:
                self.f.seek(0)
                msvcrt.locking(self.f.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(self.f.fileno(), fcntl.LOCK_UN)
        finally:
            self.f.close()
            self.f = None

    def __enter__(self):
        return self.acquire()

    def __exit__(self, *a):
        self.release()
