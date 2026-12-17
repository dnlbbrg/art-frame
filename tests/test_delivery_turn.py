"""A frame turned between portrait and landscape gets its picture again in the new shape."""

from __future__ import annotations

import asyncio
from datetime import timedelta
import io
from pathlib import Path
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store
from PIL import Image
from pytest_homeassistant.common import async_fire_time_changed
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.const import (
    FRAME_IMPORT_SOURCE,
    PRIORITY_MANUAL,
    PRIORITY_SCHEDULE,
    TURN_SETTLE_SECONDS,
)
from custom_components.artframe_studio.models import Delivery, DeliveryPhase
from custom_components.artframe_studio.runtime import ArtFrameRuntime

from .delivery_support import Env, delivery_fast_sleep  # noqa: F401
from .fakes import frame_info, pattern

P = DeliveryPhase
PORTRAIT = (1200, 1600)
LANDSCAPE = (1600, 1200)


class TurnRuntime:
    """The real setter of ArtFrameRuntime on one frame and its queue."""

    check_frame_update = ArtFrameRuntime.check_frame_update
    async_update_frame = ArtFrameRuntime.async_update_frame

    def __init__(self, env: Env) -> None:
        device_id = env.info.device_id
        self.frames = {device_id: env.info}
        self.coordinators = {device_id: env.coordinator}
        self.queues = {device_id: env.queue}
        self.syncs: dict[str, Any] = {}
        self.panel_names: dict[str, str] = {}
        self.settings_lock = asyncio.Lock()
        self.settings_store: Store[dict[str, dict[str, Any]]] = Store(
            env.hass, 1, "test_turn_frame_settings"
        )
        self.env = env
        self.device_id = device_id

    async def turn(self, mounting: int) -> None:
        """Turn the frame in the panel and in the app (the cloud turns uploads by its angle)."""
        self.env.frame.cloud_mounting = mounting
        await self.async_update_frame(self.device_id, mounting=mounting)  # type: ignore[arg-type]


async def _env(
    hass: HomeAssistant, tmp_path: Path, mock: AiohttpClientMocker, mounting: int = 0
) -> tuple[Env, TurnRuntime]:
    env = Env(hass, tmp_path, mock)
    env.info = frame_info(mounting=mounting)
    env.coordinator.frame = env.info
    env.frame.cloud_mounting = mounting
    await env.start()
    return env, TurnRuntime(env)


async def _later(env: Env, freezer: FrozenDateTimeFactory, seconds: float) -> None:
    """Let time pass, fire the timers that came due and wait for the work they start."""
    freezer.tick(timedelta(seconds=seconds))
    async_fire_time_changed(env.hass)
    await env.settle()


def _resends(env: Env) -> list[Delivery]:
    return [d for d in env.queue.history() if d.source == "turn"]


def _sizes(env: Env) -> list[tuple[int, int]]:
    return [Image.open(io.BytesIO(data)).size for data in env.frame.uploaded]


async def test_turn_to_landscape_sends_the_shown_picture_again_in_landscape(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    env, rt = await _env(hass, tmp_path, aioclient_mock)
    first = await env.send(1, fit="contain")
    await env.settle()
    assert _sizes(env) == [PORTRAIT]
    await rt.turn(90)
    assert env.queue.turn_resend() == "landscape"
    await _later(env, freezer, TURN_SETTLE_SECONDS + 1)
    [resend] = _resends(env)
    assert (resend.image_id, resend.fit, resend.priority) == (
        first.image_id,
        "contain",
        PRIORITY_SCHEDULE,
    )
    assert env.phase(resend) is P.SHOWN
    assert _sizes(env) == [PORTRAIT, LANDSCAPE]
    assert env.queue.turn_resend() is None


async def test_turn_to_portrait_sends_the_shown_picture_again_in_portrait(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    env, rt = await _env(hass, tmp_path, aioclient_mock, mounting=90)
    await env.send(1)
    await env.settle()
    assert _sizes(env) == [LANDSCAPE]
    await rt.turn(0)
    assert env.queue.turn_resend() == "portrait"
    await _later(env, freezer, TURN_SETTLE_SECONDS + 1)
    [resend] = _resends(env)
    assert env.phase(resend) is P.SHOWN
    assert _sizes(env) == [LANDSCAPE, PORTRAIT]


async def test_a_flip_by_180_degrees_sends_nothing(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    env, rt = await _env(hass, tmp_path, aioclient_mock)
    await env.send(1)
    await env.settle()
    await rt.turn(180)
    assert env.queue.turn_resend() is None
    await _later(env, freezer, TURN_SETTLE_SECONDS + 1)
    assert _resends(env) == []
    assert len(env.frame.uploaded) == 1


async def test_turning_back_before_it_settles_sends_nothing(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    env, rt = await _env(hass, tmp_path, aioclient_mock)
    await env.send(1)
    await env.settle()
    await rt.turn(90)
    await _later(env, freezer, TURN_SETTLE_SECONDS - 3)
    await rt.turn(0)
    assert env.queue.turn_resend() is None
    await _later(env, freezer, TURN_SETTLE_SECONDS + 1)
    assert _resends(env) == []
    assert len(env.frame.uploaded) == 1


async def test_several_quick_turns_send_one_picture_after_the_last(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    env, rt = await _env(hass, tmp_path, aioclient_mock)
    await env.send(1)
    await env.settle()
    for mounting in (90, 180, 270):
        await rt.turn(mounting)
        await _later(env, freezer, TURN_SETTLE_SECONDS - 3)
    assert _resends(env) == []
    await _later(env, freezer, 4)
    [resend] = _resends(env)
    assert env.phase(resend) is P.SHOWN
    assert _sizes(env) == [PORTRAIT, LANDSCAPE]


async def test_a_turn_while_the_variant_is_made_uploads_the_new_shape(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    env, rt = await _env(hass, tmp_path, aioclient_mock)
    variant = env.library.variant
    turned = False

    async def turning_variant(*args: Any, **kwargs: Any) -> tuple[str, bytes]:
        nonlocal turned
        made = await variant(*args, **kwargs)
        if not turned:
            turned = True
            await rt.turn(90)
        return made

    env.library.variant = turning_variant  # type: ignore[method-assign]
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is P.SHOWN
    assert _sizes(env) == [LANDSCAPE]
    await _later(env, freezer, TURN_SETTLE_SECONDS + 1)
    assert _resends(env) == []
    assert len(env.frame.uploaded) == 1


async def test_a_cancel_while_the_variant_is_made_again_after_a_turn_sends_nothing(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker
) -> None:
    env, rt = await _env(hass, tmp_path, aioclient_mock)
    variant = env.library.variant
    made = 0
    answers: list[tuple[P, bool]] = []

    async def turning_then_cancelled(*args: Any, **kwargs: Any) -> tuple[str, bytes]:
        nonlocal made
        result = await variant(*args, **kwargs)
        made += 1
        if made == 1:
            await rt.turn(90)
        elif made == 2:
            # The second render is the one made for the turned frame.
            [running] = [d for d in env.queue.history() if not d.phase.is_final]
            answers.append((running.phase, await env.queue.cancel(running.id)))
        return result

    env.library.variant = turning_then_cancelled  # type: ignore[method-assign]
    delivery = await env.send(1)
    await env.settle()
    assert answers == [(P.PREPARING, True)]
    done = env.get(delivery)
    assert (done.phase, done.error) == (P.CANCELLED, "cancelled")
    assert env.frame.upload_calls == 0
    await env.queue.async_unload()  # the settle timer of the turn


async def test_a_turn_after_the_upload_sends_again_when_the_delivery_ended(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    env, rt = await _env(hass, tmp_path, aioclient_mock)
    release = asyncio.Event()
    upload = env.openapi.upload

    async def held_upload(device_id: str, jpeg: bytes) -> None:
        await upload(device_id, jpeg)
        await release.wait()

    env.openapi.upload = held_upload  # type: ignore[method-assign]
    delivery = await env.send(1)
    await env.wait_phase(delivery, P.UPLOADING)
    await rt.turn(90)
    # the settle time passes while the delivery is still on its way: nothing is queued behind it
    freezer.tick(timedelta(seconds=TURN_SETTLE_SECONDS + 1))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert _resends(env) == []
    env.openapi.upload = upload  # type: ignore[method-assign]
    release.set()
    await env.settle()
    [resend] = _resends(env)
    assert env.phase(delivery) is P.SHOWN
    assert env.phase(resend) is P.SHOWN
    assert _sizes(env) == [PORTRAIT, LANDSCAPE]


async def test_a_frame_that_shows_nothing_of_ours_sends_nothing(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    env, rt = await _env(hass, tmp_path, aioclient_mock)
    await rt.turn(90)
    assert env.queue.turn_resend() is None
    await _later(env, freezer, TURN_SETTLE_SECONDS + 1)
    assert env.queue.history() == []


async def test_a_shown_picture_in_the_trash_is_not_sent_again(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    env, rt = await _env(hass, tmp_path, aioclient_mock)
    shown = await env.send(1)
    await env.settle()
    await env.library.trash(shown.image_id)
    await rt.turn(90)
    assert env.queue.turn_resend() is None
    await _later(env, freezer, TURN_SETTLE_SECONDS + 1)
    assert _resends(env) == []
    assert len(env.frame.uploaded) == 1


async def test_a_frame_copy_without_an_original_is_not_sent_again(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    env, rt = await _env(hass, tmp_path, aioclient_mock)
    copy = await env.library.add(pattern(2), title="copy", source=FRAME_IMPORT_SOURCE)
    delivery = await env.queue.submit(copy.id, priority=PRIORITY_MANUAL, source="test")
    await env.settle()
    assert env.phase(delivery) is P.SHOWN
    await rt.turn(90)
    assert env.queue.turn_resend() is None
    await _later(env, freezer, TURN_SETTLE_SECONDS + 1)
    assert _resends(env) == []
    assert len(env.frame.uploaded) == 1


async def test_a_newer_choice_cancels_a_resend_that_is_still_queued(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker
) -> None:
    env, _rt = await _env(hass, tmp_path, aioclient_mock)
    release = asyncio.Event()
    upload = env.openapi.upload

    async def held_upload(device_id: str, jpeg: bytes) -> None:
        await release.wait()
        await upload(device_id, jpeg)

    env.openapi.upload = held_upload  # type: ignore[method-assign]
    busy = await env.send(1)
    await env.wait_phase(busy, P.UPLOADING)
    image = await env.image(2)
    resend = await env.queue.submit(image.id, priority=PRIORITY_SCHEDULE, source="turn")
    chosen = await env.send(3)
    release.set()
    await env.settle()
    assert env.phase(resend) is P.CANCELLED
    assert env.get(resend).error == "superseded"
    assert env.phase(chosen) is P.SHOWN


async def test_a_turn_during_a_temporary_show_keeps_the_way_back(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    env, rt = await _env(hass, tmp_path, aioclient_mock)
    first = await env.send(1)
    await env.settle()
    temporary = await env.send(2, temporary_seconds=300)
    await env.settle()
    await rt.turn(90)
    await _later(env, freezer, TURN_SETTLE_SECONDS + 1)
    [resend] = _resends(env)
    assert (resend.image_id, env.phase(resend)) == (temporary.image_id, P.SHOWN)
    await _later(env, freezer, 301)
    restored = [d for d in env.queue.history() if d.source == "restore"]
    assert [(d.image_id, d.phase) for d in restored] == [(first.image_id, P.SHOWN)]
    assert _sizes(env)[-1] == LANDSCAPE


async def test_the_shape_of_the_shown_picture_survives_a_restart(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    env, rt = await _env(hass, tmp_path, aioclient_mock)
    await env.send(1)
    await env.settle()
    await rt.turn(90)
    # the restart drops the timer: the turn is noted again from 90, which is landscape as well
    await env.queue.async_unload()
    env.info = rt.frames[rt.device_id]
    env.build_queue()
    await env.queue.resume_after_restart()
    rt.queues[rt.device_id] = env.queue
    await rt.turn(270)
    assert env.queue.turn_resend() == "landscape"
    await _later(env, freezer, TURN_SETTLE_SECONDS + 1)
    [resend] = _resends(env)
    assert env.phase(resend) is P.SHOWN
    assert _sizes(env) == [PORTRAIT, LANDSCAPE]
