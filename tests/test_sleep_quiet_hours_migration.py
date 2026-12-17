"""Tests for the move of old quiet hours into sleep plans."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.storage import Store
import pytest

from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.models_schedule import Rotation
from custom_components.artframe_studio.repairs import ISSUE_QUIET_WIDENED
from custom_components.artframe_studio.sleep import SleepManager
from custom_components.artframe_studio.sleep_repairs import _raise_widened

from .test_scheduler import FakePlaces
from .test_sleep import ALL_DAYS, _local, _manager, _stored


async def test_migration_creates_one_plan_per_rotation(hass: HomeAssistant) -> None:
    sleep = await _manager(
        hass,
        rotations=[
            _stored("r1", ["22:00", "07:00"]),
            _stored("r2", ["23:00", "06:00"], target="F2", enabled=False),
            _stored("r3", None, target="F3"),
        ],
    )
    plans = {p.id: p for p in sleep.plans()}
    assert sorted(plans) == ["quiet_r1", "quiet_r2"]
    first = plans["quiet_r1"]
    assert (first.origin_rotation_id, first.target_type, first.target_id) == ("r1", "frame", "F1")
    assert first.windows == [{"days": ALL_DAYS, "start": "22:00", "end": "07:00"}]
    assert first.enabled
    # A disabled rotation's quiet hours did nothing: its plan starts disabled.
    assert not plans["quiet_r2"].enabled
    assert [p.id for p in sleep.migrated] == ["quiet_r1", "quiet_r2"]


async def test_migration_skips_equal_quiet_hours(hass: HomeAssistant) -> None:
    sleep = await _manager(hass, rotations=[_stored("r1", ["07:00", "7:00"])])
    assert sleep.plans() == []
    # The frame keeps changing at 07:00 and at 03:00.
    assert not sleep.asleep("F1", _local("2026-12-14 07:00"))
    assert not sleep.asleep("F1", _local("2026-12-14 03:00"))


async def test_migration_logs_skipped_quiet_hours_without_the_rotation_id(
    hass: HomeAssistant, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level("INFO")
    # A rotation id built from a frame's own entities holds its serial, so it stays out of the log.
    rotations = [
        _stored("frame_SERIAL1", ["07:00", "7:00"]),
        _stored("frame_SERIAL2", ["25:00", "07:00"]),
    ]
    await _manager(hass, rotations=rotations)
    assert "Equal quiet hours" in caplog.text
    assert "Invalid quiet hours" in caplog.text
    assert "SERIAL" not in caplog.text


async def test_migration_runs_once(hass: HomeAssistant) -> None:
    key = "artframe_studio.sleep_rotations_once"
    first = await _manager(hass, rotations=[_stored("r1", ["22:00", "07:00"])], key=key)
    assert len(first.plans()) == 1
    store: Store[dict[str, Any]] = Store(hass, 1, key)
    await store.async_save({"rotations": [_stored("r2", ["21:00", "05:00"])]})
    # The sleep store of the first manager is only in memory here, so give the second one the
    # same stored state by reading it back through a manager on the same sleep store.
    again = SleepManager(hass, first._store, store, FakePlaces(), lambda: ["F1"])
    await again.async_load()
    assert [p.id for p in again.plans()] == ["quiet_r1"]
    assert again.migrated == []


async def test_migration_raises_widened_only_when_another_rotation_shares_a_frame(
    hass: HomeAssistant,
) -> None:
    rotations = [_stored("r1", ["22:00", "07:00"]), _stored("r2", None)]
    sleep = await _manager(hass, rotations=rotations)

    def runtime(others: list[Rotation]) -> Any:
        scheduler = SimpleNamespace(
            sleep=sleep,
            rotations=lambda: others,
            targets_of=lambda r: [r.target_id],
        )
        return SimpleNamespace(scheduler=scheduler)

    own = Rotation.from_dict(rotations[0])
    other = Rotation.from_dict(rotations[1])
    registry = ir.async_get(hass)
    _raise_widened(hass, runtime([own]), {})
    assert registry.async_get_issue(DOMAIN, ISSUE_QUIET_WIDENED) is None
    _raise_widened(hass, runtime([own, other]), {})
    issue = registry.async_get_issue(DOMAIN, ISSUE_QUIET_WIDENED)
    assert issue is not None


def test_old_rotation_with_quiet_hours_key_still_loads() -> None:
    rotation = Rotation.from_dict(_stored("r1", ["22:00", "07:00"]))
    assert rotation.id == "r1"
    assert not hasattr(rotation, "quiet_hours")
