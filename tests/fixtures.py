# The fake internet now lives with the helper, so "Prove it on this PC" can
# serve the very same pages on your PC. The lab tests import it from there.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "helper"))

from selftest_fixtures import *            # noqa: F401,F403,E402
from selftest_fixtures import ADAPTERS, Server, adapters_for   # noqa: F401,E402
