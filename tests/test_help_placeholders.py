"""Every {help_*} placeholder in the config-flow strings has a link in both languages."""

from __future__ import annotations

import json
from pathlib import Path
import re

import pytest

from custom_components.artframe_studio.help_links import help_placeholders

_ROOT = Path(__file__).resolve().parents[1] / "custom_components" / "artframe_studio"
_FILES = [
    _ROOT / "strings.json",
    _ROOT / "translations" / "de.json",
    _ROOT / "translations" / "en.json",
]


def _used(path: Path) -> set[str]:
    text = json.dumps(json.loads(path.read_text("utf-8")))
    return set(re.findall(r"\{(help_[a-z0-9_]+)\}", text))


@pytest.mark.parametrize("path", _FILES, ids=lambda p: p.name)
@pytest.mark.parametrize("language", ["de", "en"])
def test_every_help_placeholder_has_a_link(path: Path, language: str) -> None:
    used = _used(path)
    assert used, f"{path.name} uses no help placeholder"
    missing = used - help_placeholders(language).keys()
    assert not missing, f"{path.name}: no {language} link for {sorted(missing)}"
