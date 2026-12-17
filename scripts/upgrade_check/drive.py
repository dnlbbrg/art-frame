"""The checks of scripts/upgrade-check.sh, run inside the Home Assistant image on the same network.

    python3 drive.py seed                  onboard a fresh Home Assistant, add the account, add data
    python3 drive.py verify upgraded       the new version runs on the old data, everything survived
    python3 drive.py verify refused        the old version on upgraded data refuses to start
    python3 drive.py storage <step>        before, after, freeze, unchanged: the store files
    python3 drive.py scan-log <label> [--baseline]
                                           no error or traceback from the integration in a log
    python3 drive.py cloud                 what the fake cloud was asked

/work is the script's work dir, /new the tree under test (read for its store versions). Each phase
lives in its own module: seed.py, verify.py, stores.py, logs.py, cloud.py.
"""

from __future__ import annotations

import asyncio
import sys

from cloud import cloud
from logs import scan_log
from seed import seed
from stores import storage
from verify import verify

if __name__ == "__main__":
    command, *rest = sys.argv[1:]
    if command == "seed":
        asyncio.run(seed())
    elif command == "verify":
        asyncio.run(verify(rest[0]))
    elif command == "storage":
        storage(rest[0])
    elif command == "scan-log":
        scan_log(rest[0], "--baseline" in rest)
    elif command == "cloud":
        cloud()
    else:
        sys.exit(f"unknown phase {command}")
