"""Every translated string must survive Home Assistant's own placeholder parser.

homeassistant.helpers.translation validates each string with string.Formatter().parse and logs
"Error while parsing localized ... string" when it raises.
ICU plural syntax with nested braces does.
"""

from __future__ import annotations

import json
from pathlib import Path
import string

import pytest

ROOT = Path(__file__).parent.parent / "custom_components" / "artframe_studio"
FILES = [ROOT / "strings.json", *sorted((ROOT / "translations").glob("*.json"))]


def _strings(node: object, path: str = ""):
    if isinstance(node, dict):
        for key, value in node.items():
            yield from _strings(value, f"{path}.{key}" if path else key)
    elif isinstance(node, str):
        yield path, node


@pytest.mark.parametrize("file", FILES, ids=lambda p: p.name)
def test_every_string_parses_with_home_assistant_formatter(file: Path) -> None:
    bad = []
    for key, value in _strings(json.loads(file.read_text(encoding="utf-8"))):
        try:
            list(string.Formatter().parse(value))
        except ValueError as err:
            bad.append(f"{key}: {err}")
    assert not bad, bad
