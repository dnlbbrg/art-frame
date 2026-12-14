"""A frame hung at 90 or 270 degrees stores every upload turned: ours must still be recognised."""

from __future__ import annotations

from pathlib import Path

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.const import PRIORITY_MANUAL
from custom_components.artframe_studio.imaging import upright
from custom_components.artframe_studio.models import DeliveryPhase

from .delivery_support import Env, delivery_fast_sleep  # noqa: F401
from .fakes import cloud_copy, frame_info, pattern

MOUNTINGS = [0, 90, 180, 270]


async def _env(
    hass: HomeAssistant, tmp_path: Path, mock: AiohttpClientMocker, mounting: int
) -> Env:
    env = Env(hass, tmp_path, mock)
    env.info = frame_info(mounting=mounting)
    env.coordinator.frame = env.info
    env.frame.cloud_mounting = mounting
    await env.start()
    return env


def _landscape(seed: int) -> bytes:
    return pattern(seed, (800, 600))


@pytest.mark.parametrize("mounting", MOUNTINGS)
async def test_turned_upload_is_confirmed_as_shown(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker, mounting: int
) -> None:
    env = await _env(hass, tmp_path, aioclient_mock, mounting)
    env.frame.upload_delay_polls = 2
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    # The coordinator dates the picture once it is ours, not never.
    assert env.coordinator.data.reported.shown_since is not None


@pytest.mark.parametrize("mounting", MOUNTINGS)
async def test_turned_landscape_upload_is_confirmed_as_shown(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker, mounting: int
) -> None:
    env = await _env(hass, tmp_path, aioclient_mock, mounting)
    image = await env.library.add(_landscape(7), title="land", source="test")
    delivery = await env.queue.submit(image.id, priority=PRIORITY_MANUAL, source="test")
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert env.coordinator.data.reported.shown_since is not None


@pytest.mark.parametrize("mounting", MOUNTINGS)
async def test_turned_picture_already_shown_is_skipped(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
    mounting: int,
) -> None:
    env = await _env(hass, tmp_path, aioclient_mock, mounting)
    image = await env.image(1)
    _, variant = await env.library.variant(image, env.info, "cover")
    env.frame.show(cloud_copy(variant, mounting))
    env.poll_during_prepare(freezer)
    delivery = await env.queue.submit(image.id, priority=PRIORITY_MANUAL, source="test")
    await env.settle()
    done = env.get(delivery)
    assert done.phase is DeliveryPhase.SHOWN
    assert done.timings["skipped"] == 1
    assert env.frame.upload_calls == 0


@pytest.mark.parametrize("mounting", MOUNTINGS)
async def test_other_picture_on_turned_frame_is_replaced(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker, mounting: int
) -> None:
    env = await _env(hass, tmp_path, aioclient_mock, mounting)
    env.frame.show_other_on_upload = True
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.REPLACED


@pytest.mark.parametrize("mounting", MOUNTINGS)
async def test_frame_copy_of_turned_upload_links_to_the_delivery(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker, mounting: int
) -> None:
    env = await _env(hass, tmp_path, aioclient_mock, mounting)
    delivery = await env.send(1)
    await env.settle()
    raw = cloud_copy(env.frame.uploaded[-1], mounting)
    turned = await hass.async_add_executor_job(upright, raw, mounting)
    assert await env.queue.delivered_image_for(turned) == env.get(delivery).image_id
    other = cloud_copy(pattern(9), mounting)
    other_turned = await hass.async_add_executor_job(upright, other, mounting)
    assert await env.queue.delivered_image_for(other_turned) is None
