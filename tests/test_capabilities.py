"""Capability table per model generation."""

from __future__ import annotations

import pytest

from custom_components.artframe_studio.capabilities import (
    capabilities_for,
    generation_for,
    reported_may_lag,
)
from custom_components.artframe_studio.models import Capability, Support

KEYS = {"version", "battery", "onlineStatus", "displayMode", "imageUrl"}


def test_generation_for() -> None:
    assert generation_for("AI Art Frame") == 1
    assert generation_for("AI Art Frame 2") == 2
    assert generation_for("Something Else") is None


def test_gen1() -> None:
    caps = capabilities_for("AI Art Frame", "V0.7-1.4", KEYS, True)
    assert caps[Capability.UPLOAD_JOINS_ROTATION] is Support.UNSUPPORTED
    assert caps[Capability.DISPLAY_MODE] is Support.UNSUPPORTED
    assert caps[Capability.GALLERY_TITLES] is Support.UNSUPPORTED
    assert caps[Capability.DELETE] is Support.SUPPORTED
    assert caps[Capability.UPLOAD] is Support.SUPPORTED
    assert set(caps) == set(Capability)


def test_gen2_all_supported_with_app() -> None:
    caps = capabilities_for("AI Art Frame 2", None, set(), True)
    assert set(caps.values()) == {Support.SUPPORTED}
    assert set(caps) == set(Capability)


@pytest.mark.parametrize("device_type", ["AI Art Frame", "AI Art Frame 2"])
def test_album_list_needs_app(device_type: str) -> None:
    caps = capabilities_for(device_type, None, KEYS, False)
    assert caps[Capability.ALBUM_LIST] is Support.UNSUPPORTED


def test_unknown_model_never_gets_delete() -> None:
    caps = capabilities_for("Future Frame", None, KEYS, True)
    assert caps[Capability.DELETE] is Support.UNSUPPORTED
    assert caps[Capability.UPLOAD] is Support.UNVERIFIED
    assert caps[Capability.NEXT_PREVIOUS] is Support.UNVERIFIED
    assert caps[Capability.ALBUM_LIST] is Support.SUPPORTED


def test_unknown_model_status_keys_drive_read_features() -> None:
    caps = capabilities_for("Future Frame", None, {"battery"}, False)
    assert caps[Capability.BATTERY] is Support.SUPPORTED
    assert caps[Capability.FIRMWARE] is Support.UNSUPPORTED
    assert caps[Capability.ONLINE_STATUS] is Support.UNSUPPORTED
    assert caps[Capability.ALBUM_LIST] is Support.UNSUPPORTED
    full = capabilities_for("Future Frame", None, KEYS, False)
    assert full[Capability.FIRMWARE] is Support.SUPPORTED
    assert full[Capability.ONLINE_STATUS] is Support.SUPPORTED
    assert full[Capability.DISPLAY_MODE] is Support.UNSUPPORTED


@pytest.mark.parametrize(
    ("generation", "display_mode", "may_lag"),
    [(1, 0, True), (1, None, True), (2, 0, False), (2, None, False), (2, 1, True), (None, 0, True)],
)
def test_reported_may_lag(generation: int | None, display_mode: int | None, may_lag: bool) -> None:
    # Gen 1's own slideshow changes the picture without a new imageUrl; Gen 2 only while
    # its own slideshow runs.
    assert reported_may_lag(generation, display_mode) is may_lag
