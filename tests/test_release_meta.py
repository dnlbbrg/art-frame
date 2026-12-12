"""Release metadata: one version, a valid hacs.json, one repository URL in the manifest."""

from __future__ import annotations

import json
from pathlib import Path
import tomllib

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = json.loads((ROOT / "custom_components/artframe_studio/manifest.json").read_text())

# Keys HACS reads from hacs.json (https://hacs.xyz/docs/publish/start/#hacsjson).
HACS_KEYS = {
    "name",
    "content_in_root",
    "zip_release",
    "filename",
    "hide_default_branch",
    "country",
    "homeassistant",
    "hacs",
    "persistent_directory",
    "render_readme",
}


def test_one_version_in_manifest_pyproject_and_package() -> None:
    pyproject = tomllib.loads((ROOT / "pyproject.toml").read_text())["project"]["version"]
    package = json.loads((ROOT / "frontend/package.json").read_text())["version"]
    assert MANIFEST["version"] == pyproject == package


def test_hacs_json_has_only_known_keys_and_a_name() -> None:
    hacs = json.loads((ROOT / "hacs.json").read_text())
    assert set(hacs) <= HACS_KEYS, set(hacs) - HACS_KEYS
    assert hacs["name"] == MANIFEST["name"]
    year, month, *_ = (int(part) for part in hacs["homeassistant"].split("."))
    assert year >= 2024
    assert 1 <= month <= 12


def test_documentation_and_issue_tracker_share_one_repository() -> None:
    repo = MANIFEST["documentation"].rstrip("/")
    assert repo.startswith("https://github.com/")
    assert MANIFEST["issue_tracker"] == f"{repo}/issues"
    assert MANIFEST["codeowners"] == [f"@{repo.split('/')[3]}"]
