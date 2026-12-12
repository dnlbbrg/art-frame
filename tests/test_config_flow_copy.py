"""Tests for the config flow copy files (A1 to A5b, H7, H8, J1)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from custom_components.artframe_studio.const import DOMAIN

# ------------------------------------------------------------ empty state copy (A1 to A5b, H7, H8)


def _copy(name: str) -> dict[str, Any]:
    path = Path(__file__).parent.parent / "custom_components" / DOMAIN / name
    return json.loads(path.read_text(encoding="utf-8"))  # type: ignore[no-any-return]


COPY_FILES = ["strings.json", "translations/en.json", "translations/de.json"]


@pytest.mark.parametrize("name", COPY_FILES)
def test_a1_no_frames_step_has_title_and_numbered_causes(name: str) -> None:
    step = _copy(name)["config"]["step"]["no_frames"]
    assert set(step["menu_options"]) == {"rescan", "finish"}
    assert "\n1. " in step["description"] and "\n3. " in step["description"]
    assert "{other_devices}" in step["description"]
    expected = (
        "Kein Rahmen in deinem Konto" if name.endswith("de.json") else "No frame in your account"
    )
    assert step["title"] == expected


@pytest.mark.parametrize("name", COPY_FILES)
@pytest.mark.parametrize(
    "key",
    [
        "invalid_auth",
        "clock_skew",
        "cannot_connect",
        "app_two_factor",
        "app_incomplete",
        "share_out_of_range",
        "rate_limited",
    ],
)
def test_config_errors_a2_to_a5b_h8_start_with_a_headline_sentence(name: str, key: str) -> None:
    text = _copy(name)["config"]["error"][key]
    headline, _, body = text.partition(". ")
    assert headline and body
    assert "\u2014" not in text and "\u2013" not in text
    if key == "clock_skew":
        assert "{skew_minutes}" in headline


@pytest.mark.parametrize("name", COPY_FILES)
def test_h7_options_share_error_names_the_range(name: str) -> None:
    text = _copy(name)["options"]["error"]["share_out_of_range"]
    assert "9\u202f500" in text and "10\u202f000" in text
    assert text == _copy(name)["config"]["error"]["share_out_of_range"]


@pytest.mark.parametrize("name", COPY_FILES)
def test_two_factor_copy_is_the_same_headline_in_every_step(name: str) -> None:
    data = _copy(name)
    heads = {
        data["config"]["error"]["app_two_factor"].partition(". ")[0],
        data["options"]["error"]["app_two_factor"].partition(". ")[0],
        data["issues"]["app_auth_failed"]["fix_flow"]["error"]["app_two_factor"].partition(". ")[0],
    }
    assert len(heads) == 1


@pytest.mark.parametrize("name", COPY_FILES)
def test_j1_library_retained_has_count_and_path_placeholders(name: str) -> None:
    issue = _copy(name)["issues"]["library_retained_after_removal"]
    assert "{count" in issue["description"] and "{path}" in issue["description"]
