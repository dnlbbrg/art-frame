"""start_rotation changes the rotation a frame or place already has."""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
import pytest

from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.models_schedule import Rotation
from custom_components.artframe_studio.scheduler import RotationScheduler
from tests.module_fakes import Spy
from tests.rule_support import entity_condition, times, window
from tests.scheduler_combinations_support import rotation
from tests.services_support import (
    GEN1,
    GEN2,
    _call,
    _device,
    config_dir,
    devices_mock,
    entry,
    mock_deps,
    platforms,
    spy,
)
from tests.test_scheduler_combinations import panel

__all__ = ["config_dir", "devices_mock", "entry", "mock_deps", "panel", "platforms", "spy"]


async def _rotate(hass: HomeAssistant, entry, **extra: Any) -> dict[str, Any]:
    album = await entry.runtime_data.library.create_album("Loop")
    data = {"device_id": _device(hass, GEN2), "album_id": album.id, **extra}
    return await _call(hass, "start_rotation", data)


async def test_start_rotation_changes_the_own_setting_of_a_frame(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    own = Rotation(
        id="own",
        target_type="frame",
        target_id=GEN2,
        album_id="old",
        interval_minutes=60,
        **times(window([0], "08:00", "09:00", "w")),
        order="shuffle",
        enabled=False,
        name="Evening",
        conditions=entity_condition("input_boolean.home"),
        replaces_place=True,
    )
    await spy.scheduler.upsert(own)
    result = await _rotate(hass, entry, interval_minutes=30)
    [stored] = spy.scheduler.upserted
    assert result == {"rotations": ["own"]}
    assert (stored.enabled, stored.replaces_place, stored.interval_minutes, stored.rules) == (
        True,
        True,
        30,
        [],
    )
    assert (stored.name, stored.conditions) == ("Evening", entity_condition("input_boolean.home"))
    assert stored.album_id != "old" and stored.album_ids == [stored.album_id]


async def test_start_rotation_changes_the_rotation_of_the_switch(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    await spy.scheduler.upsert(Rotation(f"frame_{GEN2}", "frame", GEN2, "", 60, "shuffle", False))
    result = await _rotate(hass, entry)
    [stored] = spy.scheduler.upserted
    assert (result, stored.id, stored.enabled) == (
        {"rotations": [f"frame_{GEN2}"]},
        stored.id,
        True,
    )


async def test_start_rotation_changes_the_rotation_of_a_place(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    album = await entry.runtime_data.library.create_album("Loop")
    place = (await entry.runtime_data.places.list())[0]
    await spy.scheduler.upsert(Rotation("from-panel", "place", place.id, "", 60, "shuffle", False))
    result = await _call(hass, "start_rotation", {"place_id": place.id, "album_id": album.id})
    [stored] = spy.scheduler.upserted
    assert (result, stored.enabled, stored.album_id) == (
        {"rotations": ["from-panel"]},
        True,
        album.id,
    )


async def test_start_rotation_restores_changed_rotations_when_a_later_target_fails(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    album = await entry.runtime_data.library.create_album("Loop")
    mine = Rotation("own", "frame", GEN2, "", 60, "shuffle", False, replaces_place=True)
    await spy.scheduler.upsert(mine)
    upsert = spy.scheduler.upsert

    async def refuse_gen1(rotation: Rotation) -> Rotation:
        if rotation.target_id == GEN1:
            raise ServiceValidationError("budget")
        return await upsert(rotation)

    spy.scheduler.upsert = refuse_gen1  # type: ignore[method-assign]
    devices = [_device(hass, GEN2), _device(hass, GEN1)]
    with pytest.raises(ServiceValidationError):
        await _call(hass, "start_rotation", {"device_id": devices, "album_id": album.id})
    assert spy.scheduler.upserted == [mine]


async def test_start_rotation_accepts_a_slideshow_of_two_days(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    await _rotate(hass, entry, interval_minutes=2880)
    assert spy.scheduler.upserted[0].interval_minutes == 2880


async def test_start_rotation_after_stop_drives_a_frame_with_an_own_setting(
    hass: HomeAssistant, panel: dict[str, Any]
) -> None:
    scheduler: RotationScheduler = panel["rt"].scheduler
    own = rotation(id="own", album_id=panel["album"], replaces_place=True, name="Evening")
    await scheduler.upsert(own)
    device = {"device_id": panel["devices"]["F1"]}
    await hass.services.async_call(DOMAIN, "stop_rotation", device, blocking=True)
    result = await hass.services.async_call(
        DOMAIN,
        "start_rotation",
        {**device, "album_id": panel["album"], "interval_minutes": 30},
        blocking=True,
        return_response=True,
    )
    assert result == {"rotations": ["own"]}
    [running] = scheduler.rotations()
    assert (running.runs, running.replaces_place, running.name) == (True, True, "Evening")
    assert scheduler.targets_of(running) == ["F1"]
