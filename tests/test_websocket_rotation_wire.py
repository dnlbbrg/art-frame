"""Tests for the rotation wire (spans) and the replies and events that carry it."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio.local_zone import local_zone
from custom_components.artframe_studio.models_rules import TimeRule
from custom_components.artframe_studio.wire_rotation import rotation_wire
from tests.panel_support import FakeRuntime, setup_panel

from .rules_ws_support import WED, admin_at_noon
from .test_scheduler import _make, _rotation, _unload_schedulers  # noqa: F401
from .test_websocket import call

BERLIN = ZoneInfo("Europe/Berlin")


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> FakeRuntime:
    """Return the installed fake runtime."""
    return await setup_panel(hass, tmp_path)


@pytest.fixture
async def client(hass: HomeAssistant, rt: FakeRuntime, hass_ws_client, freezer: Any) -> Any:
    return await admin_at_noon(hass, hass_ws_client, freezer)


def test_rotation_wire_carries_spans_next_start_and_ended() -> None:
    now = datetime(2026, 12, 16, 11, 0, tzinfo=dt_util.UTC)
    rotation = _rotation(rules=[TimeRule.from_dict({**WED, "weekdays": [2]})])
    wired = rotation_wire(rotation, now, BERLIN)
    # The 35 local days from Wednesday 16 December 00:00 hold five Wednesdays, as UTC instants.
    assert [s["start"] for s in wired["spans"]] == [
        "2026-12-16T13:00:00+00:00",
        "2026-12-23T13:00:00+00:00",
        "2026-12-30T13:00:00+00:00",
        "2027-01-06T13:00:00+00:00",
        "2027-01-13T13:00:00+00:00",
    ]
    assert wired["spans"][0] == {
        "start": "2026-12-16T13:00:00+00:00",
        "end": "2026-12-16T17:00:00+00:00",
        "rule_id": "wed",
        "album_id": "",
    }
    assert wired["spans_from"] == "2026-12-16"
    assert wired["next_start"] == "2026-12-16T13:00:00+00:00"
    assert wired["ended"] is False
    assert wired["rules"][0]["id"] == "wed"  # the stored fields stay
    # Nothing to plan without rules, for a switched off slideshow or once every rule is over.
    for quiet in (_rotation(), _rotation(rules=rotation.rules, enabled=False)):
        assert rotation_wire(quiet, now, BERLIN)["spans"] == []
    over = _rotation(rules=[TimeRule.from_dict({**WED, "end_date": "2026-12-15"})])
    finished = rotation_wire(over, now, BERLIN)
    assert (finished["spans"], finished["next_start"], finished["ended"]) == ([], None, True)


def test_rotation_wire_is_not_ended_when_it_runs_on_with_its_own_source_outside_its_rules() -> None:
    now = datetime(2026, 12, 17, 12, 0, tzinfo=dt_util.UTC)
    over = [TimeRule.from_dict({**WED, "end_date": "2026-12-15", "album_id": "B"})]
    held = rotation_wire(_rotation(rules=over, outside="hold"), now, BERLIN)
    assert (held["next_start"], held["ended"]) == (None, True)
    running = rotation_wire(_rotation(rules=over, outside="source"), now, BERLIN)
    assert (running["next_start"], running["ended"]) == (None, False)


async def test_upsert_reply_is_the_rotation_wire(client: Any, rt: FakeRuntime) -> None:
    album = await rt.library.create_album("A")
    rotation = {
        "id": "r1",
        "target_type": "frame",
        "target_id": "F1",
        "album_id": album.id,
        "interval_minutes": 60,
        "rules": [WED],
        "order": "shuffle",
        "enabled": True,
    }
    reply = await call(client, {"type": "artframe_studio/rotation/upsert", "rotation": rotation})
    result = reply["result"]
    assert result == rotation_wire(rt.scheduler.rotations()[0], dt_util.now(), BERLIN)
    assert result["spans"][0]["start"] == "2026-12-16T13:00:00+00:00"
    assert (result["spans_from"], result["ended"]) == ("2026-12-16", False)


async def test_bootstrap_carries_the_time_zone(client: Any, rt: FakeRuntime) -> None:
    await rt.scheduler.upsert(_rotation(rules=[TimeRule.from_dict(WED)]))
    result = (await call(client, {"type": "artframe_studio/bootstrap"}))["result"]
    assert result["time_zone"] == "Europe/Berlin"
    assert result["rotations"][0]["spans"][0]["start"] == "2026-12-16T13:00:00+00:00"
    assert result["rotations"][0]["spans_from"] == "2026-12-16"


async def test_subscribe_rotations_event_carries_the_wire(client: Any, rt: FakeRuntime) -> None:
    await client.send_json_auto_id({"type": "artframe_studio/subscribe"})
    assert (await client.receive_json())["success"]
    await rt.scheduler.upsert(_rotation(rules=[TimeRule.from_dict(WED)]))
    event = (await client.receive_json())["event"]
    assert event["type"] == "rotations"
    assert event["rotations"][0]["spans"][0]["end"] == "2026-12-16T17:00:00+00:00"
    assert event["rotations"][0]["next_start"] == "2026-12-16T13:00:00+00:00"


async def test_preview_usage_reports_peak_day_and_upper_bound(client: Any, rt: FakeRuntime) -> None:
    album = await rt.library.create_album("A")
    saturday = {**WED, "id": "sat", "weekdays": [5], "start": "00:00", "end": "00:00", "end_day": 1}
    rotation: dict[str, Any] = {
        "id": "r1",
        "target_type": "frame",
        "target_id": "F1",
        "album_id": album.id,
        "interval_minutes": 60,
        "rules": [saturday],
        "order": "shuffle",
        "enabled": True,
    }
    usage = (
        await call(client, {"type": "artframe_studio/rotation/preview_usage", "rotation": rotation})
    )["result"]
    # The busiest day is the first Saturday, 19 December; a rule alone is no upper bound.
    assert (usage["peak_day"], usage["upper_bound"]) == ("2026-12-19", False)
    held = {"kind": "entity", "entity_id": "input_boolean.guest", "state": "on"}
    with_condition = {**rotation, "conditions": [held]}
    usage = (
        await call(
            client,
            {"type": "artframe_studio/rotation/preview_usage", "rotation": with_condition},
        )
    )["result"]
    assert usage["upper_bound"] is True


# ------------------------------------------------------------------------ the scheduler push


async def test_rotations_event_is_pushed_at_local_midnight(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Not started: the test calls the tick itself, a running minute timer would add its own.
    scheduler, _queues = await _make(hass, freezer, started=False)
    pushed: list[int] = []
    scheduler.async_add_listener(lambda: pushed.append(1))

    async def tick(at: str) -> None:
        freezer.move_to(at)
        await scheduler._on_tick(dt_util.utcnow())

    # The zone is UTC: the first tick only learns the day, the same day pushes nothing.
    await tick("2026-12-14 23:58:00+00:00")
    await tick("2026-12-14 23:59:00+00:00")
    assert pushed == []
    await tick("2026-12-15 00:00:00+00:00")
    assert pushed == [1]
    await tick("2026-12-15 00:01:00+00:00")
    assert pushed == [1]


async def test_zone_change_applies_at_the_next_tick(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _queues = await _make(hass, freezer)
    rotation = _rotation(rules=[TimeRule.from_dict({**WED, "start_date": "2026-12-14"})])
    await scheduler.upsert(rotation)
    seen: list[str] = []

    def listener() -> None:
        wired = rotation_wire(rotation, dt_util.utcnow(), local_zone())
        seen.append(wired["spans"][0]["start"])

    scheduler.async_add_listener(listener)
    await scheduler._on_tick(dt_util.utcnow())  # learns the zone, pushes nothing
    await hass.config.async_set_time_zone("Europe/Berlin")
    assert seen == []  # the setting alone pushes nothing, the next tick reads it
    freezer.tick(60)
    await scheduler._on_tick(dt_util.utcnow())
    # Wednesday 14:00 is 13:00Z in Berlin; the UTC zone had it at 14:00Z.
    assert seen == ["2026-12-16T13:00:00+00:00"]


async def test_preview_usage_refuses_a_draft_beyond_the_rule_limits_for_any_user(
    hass: HomeAssistant,
    rt: FakeRuntime,
    hass_ws_client: Any,
    hass_read_only_access_token: str,
    freezer: Any,
) -> None:
    await hass.config.async_set_time_zone("Europe/Berlin")
    reader = await hass_ws_client(hass, hass_read_only_access_token)
    freezer.move_to("2026-12-16 11:00:00+00:00")
    album = await rt.library.create_album("A")
    base: dict[str, Any] = {
        "id": "r1",
        "target_type": "frame",
        "target_id": "F1",
        "album_id": album.id,
        "interval_minutes": 60,
        "order": "shuffle",
        "enabled": True,
    }

    async def preview(rules: list[dict[str, Any]]) -> dict[str, Any]:
        draft = {**base, "rules": rules}
        return await call(
            reader, {"type": "artframe_studio/rotation/preview_usage", "rotation": draft}
        )

    assert (await preview([WED]))["success"]
    far = await preview([{**WED, "start_date": "2999-01-01"}])
    assert far["success"] is False
    many = await preview([{**WED, "id": f"w{n}"} for n in range(11)])
    assert many["success"] is False
