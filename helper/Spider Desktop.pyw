# Double-click this file to put Spider on your desktop (no black window opens).
# If Spider Desktop already runs, this brings its note forward instead.
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import spider_desktop  # noqa: E402

sys.exit(spider_desktop.main())
