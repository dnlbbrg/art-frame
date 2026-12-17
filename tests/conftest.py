"""Shared fixtures."""

from __future__ import annotations

from collections.abc import Iterator
import hashlib
import json
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, patch

import pytest

from custom_components.artframe_studio import frame_dedupe, imaging_compare

FIXTURES = Path(__file__).parent / "fixtures"


def load_fixture(name: str) -> Any:
    """Load a JSON fixture captured from the real APIs (anonymized)."""
    return json.loads((FIXTURES / name).read_text())


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations: None) -> None:
    """Enable loading custom integrations in every test."""


@pytest.fixture(autouse=True)
def no_starter_pictures(request: pytest.FixtureRequest) -> Iterator[None]:
    """Set the integration up without the starter pictures, so each test's library is its own.

    tests/test_starter.py seeds on purpose and keeps the real seeding.
    """
    if request.module.__name__.endswith("test_starter"):
        yield
        return
    with patch("custom_components.artframe_studio.async_seed_starter", AsyncMock()):
        yield


@pytest.fixture(autouse=True)
def no_frame_waits() -> Iterator[None]:
    """Never wait in real time for a frame to let go of a picture."""
    with patch("custom_components.artframe_studio.frame_delete._pause", AsyncMock()):
        yield


_LOOKS: dict[bytes, imaging_compare.Look] = {}


@pytest.fixture
def memoised_cloud_hash() -> Iterator[None]:
    """Look at each distinct picture once: the delivery walks compare the same few pictures again.

    ``look`` is a pure function of the bytes, so the memo returns exactly what it computes.
    Resizing to 1200 x 1600 for every comparison was most of the time of the delivery products.
    """
    real = imaging_compare.look

    def memo(data: bytes) -> imaging_compare.Look:
        key = hashlib.sha256(data).digest()
        if key not in _LOOKS:
            _LOOKS[key] = real(data)
        return _LOOKS[key]

    with (
        patch.object(imaging_compare, "look", memo),
        patch.object(frame_dedupe, "look", memo),
    ):
        yield
