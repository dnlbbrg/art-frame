"""The delivery queue never writes over a store it could not read."""

from __future__ import annotations

import copy
from typing import Any

from homeassistant.exceptions import UnsupportedStorageVersionError
import pytest

from custom_components.artframe_studio.const import DOMAIN

from .delivery_support import (
    Env,
    delivery_env,  # noqa: F401
    delivery_fast_sleep,  # noqa: F401
)


@pytest.mark.parametrize(
    "newer", ["deliveries_aa0000000001", "frame_sync_aa0000000001", "frame_sync_downloads"]
)
async def test_unload_after_a_failed_load_keeps_the_stored_deliveries(
    env: Env, hass_storage: dict[str, Any], newer: str
) -> None:
    stored = {
        "version": 1,
        "minor_version": 1,
        "key": f"{DOMAIN}.deliveries_aa0000000001",
        "data": {"deliveries": [], "shown_image_id": "img-1", "restore": None},
    }
    hass_storage[stored["key"]] = copy.deepcopy(stored)
    hass_storage[f"{DOMAIN}.{newer}"] = {**stored, "key": f"{DOMAIN}.{newer}", "version": 2}
    before = copy.deepcopy(hass_storage)
    with pytest.raises(UnsupportedStorageVersionError):
        await env.queue.resume_after_restart()
    await env.queue.async_unload()
    assert hass_storage == before
