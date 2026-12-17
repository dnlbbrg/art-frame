"""The tidy_library action: check, apply and stop, answered with the tidy's status."""

from __future__ import annotations

import asyncio

from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import Unauthorized
import pytest
from pytest_homeassistant.common import MockUser

from custom_components.artframe_studio.const import TIDY_VERSION

from .services_support import _call, config_dir, devices_mock, entry, mock_deps, platforms, spy
from .tidy_support import fat, legacy

__all__ = ["config_dir", "devices_mock", "entry", "mock_deps", "platforms", "spy"]


async def _finish(tidy) -> None:
    if tidy._task is not None:
        await asyncio.wait({tidy._task})


async def test_service_check_apply_stop_with_response(hass: HomeAssistant, entry) -> None:
    library = entry.runtime_data.library
    tidy = entry.runtime_data.tidy
    assert tidy is not None
    image = await legacy(library, fat(1))

    started = await _call(hass, "tidy_library", {"action": "check"})
    assert (started["state"], started["pending"]) == ("checking", 1)
    await _finish(tidy)
    checked = await _call(hass, "tidy_library", {"action": "stop"})  # nothing runs: unchanged
    assert (checked["state"], checked["plan"]["summary"]["smaller"]) == ("checked", 1)
    assert library.image(image.id).sha256 == image.sha256

    assert (await _call(hass, "tidy_library", {"action": "apply"}))["state"] == "running"
    await _finish(tidy)
    done = await _call(hass, "tidy_library", {"action": "stop"})
    assert (done["state"], done["pending"], done["result"]["smaller"]) == ("done", 0, 1)
    assert (
        library.image(image.id).tidy == TIDY_VERSION
        and library.image(image.id).sha256 != image.sha256
    )

    gate, release = asyncio.Event(), asyncio.Event()
    real = tidy._look_apply

    async def slow(image_id: str) -> None:
        gate.set()
        await release.wait()
        await real(image_id)

    await legacy(library, fat(2))
    tidy._look_apply = slow
    await _call(hass, "tidy_library", {"action": "apply"})
    await gate.wait()
    stopping = asyncio.create_task(_call(hass, "tidy_library", {"action": "stop"}))
    await asyncio.sleep(0)
    release.set()
    assert (await stopping)["state"] == "paused"


async def test_service_needs_an_admin(
    hass: HomeAssistant, entry, hass_read_only_user: MockUser
) -> None:
    for action in ("check", "apply", "stop"):
        with pytest.raises(Unauthorized):
            await _call(
                hass,
                "tidy_library",
                {"action": action},
                context=Context(user_id=hass_read_only_user.id),
            )
    assert entry.runtime_data.tidy.status(lambda path: path)["state"] == "idle"
