"""The image event entity and the delivery sensor after a restart or a reload."""

from __future__ import annotations

from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import MockConfigEntry
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.delivery import DeliveryQueue
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import Delivery, DeliveryPhase

from .fakes import FakeFrame, FakeOpenApi
from .test_entities import (
    GEN2,
    FakeCoordinator,
    make_status,
    no_sidebar_panel,  # noqa: F401
    setup_entry,
)

DAY = datetime(2026, 12, 15, 9, 0, tzinfo=UTC)
STORE = f"{DOMAIN}.deliveries_{GEN2.device_id.lower()}"


async def test_a_restart_does_not_fire_the_image_event_for_an_old_delivery(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
) -> None:
    old = Delivery("d1", GEN2.device_id, "img1", "k", 10, DeliveryPhase.SHOWN, DAY, DAY, "manual")
    hass_storage[STORE] = {
        "version": 1,
        "key": STORE,
        "data": {"deliveries": [{"delivery": old.to_dict(), "ctx": {}}]},
    }
    queues: list[DeliveryQueue] = []

    def real_queue() -> DeliveryQueue:
        coordinator = FakeCoordinator(
            hass, MockConfigEntry(domain=DOMAIN, data={}), make_status(GEN2.device_id, 1)
        )
        coordinator.frame = GEN2  # type: ignore[attr-defined]
        queues.append(
            DeliveryQueue(
                hass,
                None,
                GEN2,
                coordinator,  # type: ignore[arg-type]
                FakeOpenApi(FakeFrame(aioclient_mock)),  # type: ignore[arg-type]
                None,
                Library(hass, tmp_path),
            )
        )
        return queues[0]

    with patch("tests.test_entities.FakeQueue", real_queue):
        await setup_entry(hass, [GEN2])
    event, sensor = "event.living_room_image", "sensor.living_room_delivery"
    assert hass.states.get(sensor).state == "unknown"  # type: ignore[union-attr]

    await queues[0].resume_after_restart()
    await hass.async_block_till_done()
    assert hass.states.get(sensor).state == "shown"  # type: ignore[union-attr]
    assert hass.states.get(event).state == "unknown"  # type: ignore[union-attr]
    await queues[0].async_unload()
