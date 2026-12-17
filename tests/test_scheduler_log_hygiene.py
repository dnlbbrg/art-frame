"""Tests that the scheduler's warnings keep a frame's serial out of the log.

Seen failing first: with the rotation id back in the warning (it holds the serial) the test failed.
"""

from __future__ import annotations

from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio.models import log_id

from .test_scheduler import _make, _rotation, _unload_schedulers  # noqa: F401


async def test_a_refused_queue_warning_names_the_frame_by_hash_and_leaves_the_rotation_id_out(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, caplog: pytest.LogCaptureFixture
) -> None:
    scheduler, queues = await _make(hass, freezer)

    async def refuse(*args: Any, **kwargs: Any) -> None:
        raise HomeAssistantError("queue closed")

    queues["F1"].submit = refuse  # type: ignore[method-assign]
    # The id a frame's own rotation entities build holds the device id, the frame's serial.
    await scheduler.upsert(_rotation(id="frame_F1"))
    await scheduler._on_tick(dt_util.now())
    assert f"could not queue an image for {log_id('F1')}: queue closed" in caplog.text
    assert "frame_F1" not in caplog.text
