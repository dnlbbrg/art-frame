"""Tests for the sleep, wake and quiet hours actions."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from homeassistant.core import Context, HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.util import dt as dt_util
from pytest_homeassistant.common import MockUser

from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.models_schedule import Rotation, SleepPlan
from custom_components.artframe_studio.repairs import ISSUE_QUIET_DEPRECATED
from tests.module_fakes import Spy
from tests.services_support import (
    GEN2,
    _call,
    _device,
    config_dir,
    devices_mock,
    entry,
    mock_deps,
    platforms,
    png,
    spy,
)

__all__ = ["config_dir", "devices_mock", "entry", "mock_deps", "platforms", "spy"]

# ------------------------------------------------------------------------------------ sleep


async def test_sleep_service_without_until_creates_open_hold(
    hass: HomeAssistant, entry, spy: Spy, hass_read_only_user: MockUser
) -> None:
    # Putting the home to sleep is open to every user.
    await _call(hass, "sleep", {}, context=Context(user_id=hass_read_only_user.id))
    holds = spy.scheduler.sleep.holds()
    assert [(h.target_type, h.target_id, h.until, h.source) for h in holds] == [
        ("home", None, None, "service")
    ]


async def test_sleep_service_with_place_id_targets_place(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    place = (await entry.runtime_data.places.list())[0]
    until = dt_util.utcnow() + timedelta(hours=3)
    await _call(hass, "sleep", {"place_id": place.id, "until": until.isoformat()})
    [hold] = spy.scheduler.sleep.holds()
    assert (hold.target_type, hold.target_id, hold.until) == ("place", place.id, until)


async def test_wake_service_ends_away(
    hass: HomeAssistant, entry, spy: Spy, hass_read_only_user: MockUser
) -> None:
    sleep = spy.scheduler.sleep
    await sleep.add_hold(("home", None), dt_util.utcnow() + timedelta(days=5), "away")
    await _call(hass, "wake", {}, context=Context(user_id=hass_read_only_user.id))
    assert sleep.holds() == []


async def test_start_rotation_quiet_hours_upserts_plan_and_raises_deprecation(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    album = await entry.runtime_data.library.create_album("Loop")
    data = {"device_id": _device(hass, GEN2), "album_id": album.id}
    await _call(
        hass, "start_rotation", {**data, "quiet_hours_start": "22:00", "quiet_hours_end": "07:00"}
    )
    [plan] = spy.scheduler.sleep.plans()
    assert (plan.id, plan.origin_rotation_id, plan.target_type, plan.target_id) == (
        f"quiet_frame:{GEN2}",
        f"frame:{GEN2}",
        "frame",
        GEN2,
    )
    assert plan.windows == [{"days": list(range(7)), "start": "22:00", "end": "07:00"}]
    assert ir.async_get(hass).async_get_issue(DOMAIN, ISSUE_QUIET_DEPRECATED) is not None
    # The same plan id again: the second call changes the plan, it does not add one.
    await _call(
        hass, "start_rotation", {**data, "quiet_hours_start": "23:00", "quiet_hours_end": "06:00"}
    )
    [again] = spy.scheduler.sleep.plans()
    assert (again.id, again.windows[0]["start"]) == (plan.id, "23:00")


async def test_start_rotation_after_migration_updates_same_plan_id(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    album = await entry.runtime_data.library.create_album("Loop")
    migrated = SleepPlan(
        f"quiet_frame:{GEN2}", None, f"frame:{GEN2}", "frame", GEN2, [_every_day("21:00", "05:00")]
    )
    await spy.scheduler.sleep.upsert_plan(migrated)
    await _call(
        hass,
        "start_rotation",
        {
            "device_id": _device(hass, GEN2),
            "album_id": album.id,
            "quiet_hours_start": "22:00",
            "quiet_hours_end": "07:00",
        },
    )
    [plan] = spy.scheduler.sleep.plans()
    assert (plan.id, plan.windows[0]["start"]) == (migrated.id, "22:00")


async def test_start_rotation_quiet_hours_keep_the_plan_of_a_changed_rotation(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    album = await entry.runtime_data.library.create_album("Loop")
    await spy.scheduler.upsert(
        Rotation("own", "frame", GEN2, "", 60, "shuffle", False, replaces_place=True)
    )
    await spy.scheduler.sleep.upsert_plan(
        SleepPlan(f"quiet_frame:{GEN2}", None, "own", "frame", GEN2, [_every_day("21:00", "05:00")])
    )
    await _call(
        hass,
        "start_rotation",
        {
            "device_id": _device(hass, GEN2),
            "album_id": album.id,
            "quiet_hours_start": "22:00",
            "quiet_hours_end": "07:00",
        },
    )
    [plan] = spy.scheduler.sleep.plans()
    assert (plan.id, plan.origin_rotation_id, plan.windows[0]["start"]) == (
        f"quiet_frame:{GEN2}",
        "own",
        "22:00",
    )


async def test_start_rotation_equal_quiet_hours_creates_no_plan_and_removes_existing(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    album = await entry.runtime_data.library.create_album("Loop")
    data = {"device_id": _device(hass, GEN2), "album_id": album.id}
    equal = {"quiet_hours_start": "08:00", "quiet_hours_end": "08:00"}
    await _call(hass, "start_rotation", {**data, **equal})
    assert spy.scheduler.sleep.plans() == []
    await spy.scheduler.sleep.upsert_plan(
        SleepPlan(f"quiet_frame:{GEN2}", None, None, "frame", GEN2, [_every_day("22:00", "07:00")])
    )
    await _call(hass, "start_rotation", {**data, **equal})
    assert spy.scheduler.sleep.plans() == []


async def test_start_rotation_without_quiet_hours_keeps_plans(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    album = await entry.runtime_data.library.create_album("Loop")
    plan = SleepPlan(
        f"quiet_frame:{GEN2}", None, None, "frame", GEN2, [_every_day("22:00", "07:00")]
    )
    await spy.scheduler.sleep.upsert_plan(plan)
    await _call(hass, "start_rotation", {"device_id": _device(hass, GEN2), "album_id": album.id})
    assert spy.scheduler.sleep.plans() == [plan]


async def test_manual_send_during_sleep_is_sent(
    hass: HomeAssistant, entry, spy: Spy, hass_admin_user: MockUser
) -> None:
    image = await entry.runtime_data.library.add(png(), title="t", source="upload")
    await _call(hass, "sleep", {})
    await _call(
        hass,
        "show_image",
        {"device_id": _device(hass, GEN2), "image_id": image.id},
        context=Context(user_id=hass_admin_user.id),
    )
    # Sleep only withholds the scheduler's changes; a send by hand still goes out.
    assert [s["image_id"] for s in spy.queues[GEN2].submitted] == [image.id]


def _every_day(start: str, end: str) -> dict[str, Any]:
    return {"days": list(range(7)), "start": start, "end": end}
