"""The store files on disk: their versions, and that a refused start leaves them be."""

from __future__ import annotations

import hashlib
import importlib
import json
from pathlib import Path
import sys
from typing import Any

from ha_client import DOMAIN
from paths import STATE, STORE_DIR, WORK
from report import check, finish


def store_files() -> dict[str, dict[str, Any]]:
    """Return version and hash of every store file of the integration."""
    files = {}
    for path in sorted(STORE_DIR.glob(f"{DOMAIN}.*")):
        raw = path.read_bytes()
        stored = json.loads(raw)
        files[path.name.removeprefix(f"{DOMAIN}.")] = {
            "version": [stored["version"], stored.get("minor_version", 1)],
            "sha256": hashlib.sha256(raw).hexdigest(),
        }
    return files


def library_hash(root: str) -> str:
    """One hash over the names and bytes of everything below the library folder."""
    digest = hashlib.sha256()
    for path in sorted(Path(root.replace("/config", str(WORK / "config"), 1)).rglob("*")):
        if path.is_file():
            digest.update(str(path).encode())
            digest.update(path.read_bytes())
    return digest.hexdigest()


def check_rotations_migrated() -> None:
    """Check that the windows and the entity of 0.1.7 became rules and conditions."""
    stored = json.loads((STORE_DIR / f"{DOMAIN}.rotations").read_text())["data"]["rotations"]
    by_id = {r["id"]: r for r in stored}
    rules = [
        (r.get("repeat"), r.get("weekdays"), r.get("start"), r.get("end"))
        for r in by_id["slideshow1"].get("rules", [])
    ]
    check(
        rules == [("weekly", [0, 1, 2, 3, 4], "08:00", "22:00")],
        f"the window of the first slideshow is a weekly rule on weekdays, 08:00 to 22:00 ({rules})",
    )
    conditions = [
        (c.get("kind"), c.get("entity_id"), c.get("state"))
        for c in by_id["slideshow2"].get("conditions", [])
    ]
    check(
        conditions == [("entity", "binary_sensor.guest_mode", "on")],
        f"the only_when entity of the second slideshow is an entity condition ({conditions})",
    )


def storage(step: str) -> None:
    """Record or check the store files: before, after, freeze or unchanged."""
    files = store_files()
    (WORK / f"storage-{step}.json").write_text(json.dumps(files, indent=2))
    if step == "before":
        for name, info in files.items():
            print(f"    {name}: {info['version'][0]}.{info['version'][1]}")
        check(len(files) > 5, f"0.1.7 wrote {len(files)} store files")
    elif step == "after":
        sys.path.insert(0, "/new")
        version_of = importlib.import_module("custom_components.artframe_studio.storage").version_of

        before = json.loads((WORK / "storage-before.json").read_text())
        for name, info in sorted(files.items()):
            target = list(version_of(name))
            old = before.get(name, {}).get("version")
            note = (
                "new file"
                if old is None
                else f"{old[0]}.{old[1]} -> {info['version'][0]}.{info['version'][1]}"
            )
            check(
                info["version"] == target,
                f"store {name}: {note} (current is {target[0]}.{target[1]})",
            )
        check(not set(before) - set(files), "no store file of 0.1.7 is gone")
        check_rotations_migrated()
    elif step == "freeze":
        library = json.loads(STATE.read_text())["library_path"]
        (WORK / "frozen.json").write_text(
            json.dumps({"files": files, "library": library_hash(library)})
        )
    elif step == "unchanged":
        frozen = json.loads((WORK / "frozen.json").read_text())
        library = json.loads(STATE.read_text())["library_path"]
        check(files == frozen["files"], f"all {len(files)} store files are byte for byte unchanged")
        check(library_hash(library) == frozen["library"], "the library folder is unchanged")
    finish()
