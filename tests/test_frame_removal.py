"""A frame missing from the account's list keeps its settings; removing its device takes them."""

from __future__ import annotations

from datetime import timedelta
from types import SimpleNamespace

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.artframe_studio import async_remove_config_entry_device
from custom_components.artframe_studio.const import DOMAIN

from .test_scheduler import _make, _night, _rotation, _unload_schedulers  # noqa: F401


def _device(identifier: str) -> SimpleNamespace:
    return SimpleNamespace(identifiers={(DOMAIN, identifier)})


async def test_a_frame_the_account_does_not_list_counts_no_load_and_keeps_its_slideshow(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """The slideshow stays but drives nothing and reserves no daily request budget.

    Seen failing: with `_targets` returning the unlisted frame the projection adds the 1056
    daily requests of a 15 minute slideshow and the slideshow is driven.
    """
    scheduler, _queues = await _make(hass, freezer, devices=("F1",))
    idle = (await scheduler.preview(_rotation(id="listed", enabled=False)))["projected"]
    ghost = _rotation(id="ghost", target_id="GONE")
    assert (await scheduler.preview(ghost))["projected"] == idle
    await scheduler.upsert(ghost)
    assert [r.id for r in scheduler.rotations()] == ["ghost"]
    assert scheduler.targets_of(ghost) == []
    listed = _rotation(id="listed")
    assert scheduler.targets_of(listed) == ["F1"]
    assert (await scheduler.preview(listed))["projected"] > idle


async def test_deleting_the_device_of_a_frame_takes_its_settings_and_nothing_else(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """Slideshows, sleep times, holds and nobody home entries go with the removed device.

    Seen failing: without drop_frame_targets in async_remove_config_entry_device every one of
    them is still there after the device is gone.
    """
    scheduler, _queues = await _make(hass, freezer, devices=("F1",))
    sleep = scheduler.sleep
    await scheduler.upsert(_rotation(id="mine", target_id="F1"))
    await scheduler.upsert(_rotation(id="ghost", target_id="GONE"))
    await sleep.upsert_plan(_night(id="n-ghost", target_type="frame", target_id="GONE"))
    await sleep.upsert_plan(_night(id="n-mine", target_type="frame", target_id="F1"))
    until = dt_util.utcnow() + timedelta(days=3)
    await sleep.add_hold(("frame", "GONE"), until, "away")
    await sleep.add_hold(("frame", "F1"), until, "away")
    await sleep.set_nobody_home(["F1", "GONE"], ["person.kim"])
    await sleep.keep_picture("GONE", "img", "fill")
    runtime = SimpleNamespace(scheduler=scheduler, frames={"F1": object()})
    entry = SimpleNamespace(entry_id="entry", runtime_data=runtime)

    # Still listed: nothing goes, the device stays.
    assert not await async_remove_config_entry_device(hass, entry, _device("F1"))  # type: ignore[arg-type]
    assert len(scheduler.rotations()) == 2
    assert await async_remove_config_entry_device(hass, entry, _device("GONE"))  # type: ignore[arg-type]

    assert [r.id for r in scheduler.rotations()] == ["mine"]
    assert [p.id for p in sleep.plans()] == ["n-mine"]
    assert [(h.target_type, h.target_id) for h in sleep.holds()] == [("frame", "F1")]
    assert sleep.nobody_home()[0] == ["F1"]
    assert await sleep.take_kept("GONE") is None
