"""Shared fixtures."""

from __future__ import annotations

from collections.abc import Iterator
import json
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, patch

import pytest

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
