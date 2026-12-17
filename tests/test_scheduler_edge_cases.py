"""Single gaps and edges of the rotation scheduler."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.scheduler import (
    RotationScheduler,
)
from tests.rule_support import times, window
from tests.scheduler_combinations_support import (
    MatrixLibrary,
    MatrixPlaces,
    MatrixQueue,
    make_scheduler,
    new_store_key,
    rotation,
)

from . import test_scheduler_combinations as base
from .test_scheduler_combinations import (  # noqa: F401
    MONDAY_NOON_LOCAL,
    _b_payload,
    _berlin,
    _scheduler,
    _unload_schedulers,
    _ws,
)

# The fixture of the matrix module, reused here.
panel = base.panel

# ------------------------------------------------------------ single gaps and edges


@pytest.mark.xfail(
    strict=True, reason="deleting rotation 'a' wipes the run state of rotation 'a:b'"
)
async def test_g_sch_5_delete_keeps_state_of_prefix_sharing_id(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    await _berlin(hass)
    freezer.move_to(MONDAY_NOON_LOCAL)
    scheduler, queues, _ = await _scheduler(hass, devices=("F1", "F2"))
    await scheduler.upsert(rotation(id="a", target_id="F1"))
    await scheduler.upsert(rotation(id="a:b", target_id="F2"))
    await scheduler.tick()
    assert len(queues["F2"].submitted) == 1
    await scheduler.delete("a")
    freezer.tick(timedelta(minutes=1))
    await scheduler.tick()
    # 'a:b' ran one minute ago; its 15 min dwell still holds.
    assert len(queues["F2"].submitted) == 1


@pytest.mark.parametrize("windowed", [True, False], ids=["until-window", "until-dwell"])
async def test_g_sch_1_pause_survives_restart(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, windowed: bool
) -> None:
    """A manual send pauses the rotation until the next rule starts or its dwell is over."""
    await _berlin(hass)
    freezer.move_to(MONDAY_NOON_LOCAL)
    queues = {"F1": MatrixQueue("F1")}
    library = MatrixLibrary({"A": ["i1", "i2"]})
    places = MatrixPlaces()
    key = new_store_key()
    first = make_scheduler(hass, key, queues, library, places)
    await first.load()
    first.unload()
    spans = [window([0, 1, 2, 3, 4], "14:00", "18:00")] if windowed else []
    await first.upsert(rotation(**times(*spans)))
    freezer.tick(timedelta(minutes=1))
    queues["F1"].add_manual("m1", 2, dt_util.utcnow())
    await first.tick()
    assert queues["F1"].submitted == []
    freezer.tick(timedelta(minutes=5))
    again = make_scheduler(hass, key, queues, library, places)
    await again.load()
    again.unload()
    await again.tick()
    assert queues["F1"].submitted == []
    # Without rules the pause ends by itself once the interval after the manual picture is over.
    freezer.tick(timedelta(minutes=30))
    await again.tick()
    assert len(queues["F1"].submitted) == (0 if windowed else 1)


async def test_legacy_only_when_becomes_an_entity_condition(
    hass: HomeAssistant,
    panel: dict[str, Any],
    hass_ws_client: Any,
) -> None:
    """'Rotation: ... quiet hours, only-when (optional HA condition entity), enabled.'"""
    client = await hass_ws_client(hass)
    payload = _b_payload(
        {"id": "uuid", "target_type": "frame", "interval": 60, "windows": "none",
         "order": "shuffle", "quiet": None, "enabled": True},
        panel,
    )  # fmt: skip
    payload["only_when"] = "binary_sensor.someone_home"
    reply = await _ws(client, {"type": f"{DOMAIN}/rotation/upsert", "rotation": payload})
    assert reply["success"]
    assert reply["result"].get("conditions") == [
        {"kind": "entity", "entity_id": "binary_sensor.someone_home", "persons": [], "state": "on"}
    ]


async def test_legacy_only_when_rejects_a_non_entity_id(
    hass: HomeAssistant,
    panel: dict[str, Any],
    hass_ws_client: Any,
) -> None:
    """An only-when value that is not an entity id is refused, not stored."""
    client = await hass_ws_client(hass)
    payload = _b_payload(
        {"id": "uuid", "target_type": "frame", "interval": 60, "windows": "none",
         "order": "shuffle", "quiet": None, "enabled": True},
        panel,
    )  # fmt: skip
    payload["only_when"] = "someone home"
    reply = await _ws(client, {"type": f"{DOMAIN}/rotation/upsert", "rotation": payload})
    assert not reply["success"]
    assert reply["error"]["translation_key"] == "invalid_condition"


async def test_sequential_continues_after_trashed_last_image(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """Order 'sequential': after i2 is trashed the album order continues at i3."""
    await _berlin(hass)
    freezer.move_to(MONDAY_NOON_LOCAL)
    scheduler, queues, library = await _scheduler(hass, albums={"A": ["i1", "i2", "i3", "i4"]})
    await scheduler.upsert(rotation(order="sequential"))
    for _ in range(2):
        await scheduler.tick()
        freezer.tick(timedelta(minutes=15))
    library.trashed.add("i2")
    await scheduler.tick()
    assert [s["image_id"] for s in queues["F1"].submitted] == ["i1", "i2", "i3"]


async def test_enable_and_delete_unknown_rotation(
    hass: HomeAssistant,
    panel: dict[str, Any],
    hass_ws_client: Any,
) -> None:
    """set_enabled on a missing id refuses cleanly; delete of a missing id is a no-op."""
    scheduler: RotationScheduler = panel["rt"].scheduler
    with pytest.raises(ServiceValidationError):
        await scheduler.set_enabled("ghost", True)
    client = await hass_ws_client(hass)
    enable = await _ws(
        client, {"type": f"{DOMAIN}/rotation/enable", "rotation_id": "ghost", "enabled": True}
    )
    assert not enable["success"]
    assert enable["error"]["code"] == "home_assistant_error"
    delete = await _ws(client, {"type": f"{DOMAIN}/rotation/delete", "rotation_id": "ghost"})
    assert delete["success"]
    assert scheduler.rotations() == []
