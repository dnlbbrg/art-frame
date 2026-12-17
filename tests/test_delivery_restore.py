"""The way back after a temporary show: overlapping shows, fit, source, failure and reload."""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory
from homeassistant.exceptions import ServiceValidationError
import pytest
from pytest_homeassistant.common import async_fire_time_changed

from custom_components.artframe_studio.api.errors import ApiCommandError, ApiLimitError
from custom_components.artframe_studio.const import (
    FRAME_IMPORT_SOURCE,
    PRIORITY_AUTOMATION,
    PRIORITY_SCHEDULE,
    RESTORE_RECHECK_SECONDS,
    RESTORE_RETRIES,
    RESTORE_RETRY_SECONDS,
)
from custom_components.artframe_studio.frame_sync_copy import FrameSyncError
from custom_components.artframe_studio.models import Delivery, DeliveryPhase

from .delivery_support import (
    Env,
    delivery_env,  # noqa: F401
    delivery_fast_sleep,  # noqa: F401
)
from .fakes import pattern

P = DeliveryPhase
SLEEP = "custom_components.artframe_studio.delivery_confirm._sleep"


async def _later(env: Env, freezer: FrozenDateTimeFactory, seconds: float) -> None:
    """Let time pass, fire the timers that came due and wait for the work they start."""
    freezer.tick(timedelta(seconds=seconds))
    async_fire_time_changed(env.hass)
    await env.settle()


def _restores(env: Env) -> list[Delivery]:
    return [d for d in env.queue.history() if d.source == "restore"]


class Gate:
    """Holds the next upload or the first confirmation wait of a delivery until opened."""

    def __init__(self, env: Env, freezer: FrozenDateTimeFactory, where: str) -> None:
        self.event = asyncio.Event()
        upload = env.openapi.upload

        async def held_upload(device_id: str, jpeg: bytes) -> None:
            await self.event.wait()
            await upload(device_id, jpeg)

        async def held_sleep(seconds: float) -> None:
            await self.event.wait()
            freezer.tick(timedelta(seconds=seconds))

        if where == "upload":
            env.openapi.upload = held_upload  # type: ignore[method-assign]
        self.sleep = patch(SLEEP, held_sleep)

    def __enter__(self) -> Gate:
        self.sleep.start()
        return self

    def __exit__(self, *_: Any) -> None:
        self.sleep.stop()

    async def wait_held(self, env: Env, delivery: Delivery, where: str) -> None:
        await env.wait_phase(delivery, P.UPLOADING if where == "upload" else P.CONFIRMING)


async def _shown_then_temporary(env: Env, seconds: int = 60) -> Delivery:
    """Show a picture, then a temporary one over it. Return the first one."""
    first = await env.send(1)
    await env.settle()
    await env.send(2, temporary_seconds=seconds)
    await env.settle()
    return first


@pytest.mark.parametrize("where", ["upload", "confirm"])
async def test_second_temporary_show_near_the_end_of_the_first_keeps_the_original(
    env: Env, freezer: FrozenDateTimeFactory, where: str
) -> None:
    first = await _shown_then_temporary(env)
    with Gate(env, freezer, where) as gate:
        third = await env.send(3, temporary_seconds=300)
        await gate.wait_held(env, third, where)
        if where == "confirm":
            await env.coordinator.poll()  # the frame already shows the third picture
        freezer.tick(timedelta(seconds=61))
        async_fire_time_changed(env.hass)
        await env.hass.async_block_till_done()
        gate.event.set()
        await env.settle()
    assert env.phase(third) is P.SHOWN
    assert _restores(env) == []
    assert env.queue.temporary() is not None
    await _later(env, freezer, 301)
    restored = _restores(env)
    assert [(d.image_id, d.phase) for d in restored] == [(first.image_id, P.SHOWN)]


@pytest.mark.parametrize(
    ("outcome", "restored"), [("failed", True), ("unconfirmed", True), ("replaced", False)]
)
async def test_second_temporary_show_that_does_not_land_still_ends_with_the_original(
    env: Env, freezer: FrozenDateTimeFactory, outcome: str, restored: bool
) -> None:
    first = await _shown_then_temporary(env)
    with Gate(env, freezer, "upload") as gate:
        third = await env.send(3, temporary_seconds=300)
        await gate.wait_held(env, third, "upload")
        freezer.tick(timedelta(seconds=61))
        async_fire_time_changed(env.hass)
        await env.hass.async_block_till_done()
        if outcome == "failed":
            env.frame.upload_error = ApiCommandError(500, "refused")
        elif outcome == "unconfirmed":
            env.frame.upload_delay_polls = 99
        else:
            env.frame.show_other_on_upload = True
        gate.event.set()
        await env.settle()
    assert env.phase(third) is {"failed": P.FAILED, "unconfirmed": P.UNCONFIRMED}.get(
        outcome, P.REPLACED
    )
    env.frame.upload_error = None
    env.frame.upload_delay_polls = 0
    if outcome == "unconfirmed":
        env.frame.displayed = env.frame.album[0]["key"]  # it did show up in the end
    await _later(env, freezer, 1)
    assert [(d.image_id, d.phase) for d in _restores(env)] == (
        [(first.image_id, P.SHOWN)] if restored else []
    )


async def test_second_temporary_show_that_expires_still_ends_with_the_original(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    first = await _shown_then_temporary(env)
    with Gate(env, freezer, "upload") as gate:
        blocker = await env.send(4, priority=PRIORITY_SCHEDULE, source="schedule")
        await gate.wait_held(env, blocker, "upload")
        third = await env.send(3, temporary_seconds=300, priority=PRIORITY_AUTOMATION)
        freezer.tick(timedelta(seconds=61))
        async_fire_time_changed(env.hass)
        await env.hass.async_block_till_done()
        assert env.phase(third) is P.QUEUED
        env.queue._deliveries[third.id] = _aged(env.queue._deliveries[third.id])
        await env.queue._expire_stale()
        assert env.phase(third) is P.EXPIRED
        async_fire_time_changed(env.hass)
        gate.event.set()
        await env.settle()
    assert [(d.image_id, d.phase) for d in _restores(env)] == [(first.image_id, P.SHOWN)]


def _aged(delivery: Delivery) -> Delivery:
    from dataclasses import replace  # noqa: PLC0415

    return replace(delivery, created_at=delivery.created_at - timedelta(hours=1))


@pytest.mark.parametrize("restart", [False, True])
async def test_restore_brings_the_picture_back_with_the_fit_it_was_sent_with(
    env: Env, freezer: FrozenDateTimeFactory, restart: bool
) -> None:
    base = await env.send(1, fit="contain")
    await env.settle()
    await env.send(2, temporary_seconds=60)
    await env.settle()
    if restart:
        await env.queue.async_unload()
        env.build_queue()
        await env.queue.resume_after_restart()
    await _later(env, freezer, 61)
    done = _restores(env)[-1]
    assert (done.image_id, done.fit, done.phase) == (base.image_id, "contain", P.SHOWN)


async def test_restore_goes_back_to_the_picture_the_frame_showed_not_the_last_one_sent(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    sent = await env.send(1)
    await env.settle()
    env.frame.show(pattern(777))  # chosen in the SwitchBot app since
    await env.coordinator.async_refresh()
    await env.send(2, temporary_seconds=60)
    await env.settle()
    await _later(env, freezer, 61)
    (done,) = _restores(env)
    assert done.phase is P.SHOWN
    assert done.image_id != sent.image_id
    assert (await env.library.get(done.image_id)).source == FRAME_IMPORT_SOURCE


async def test_temporary_show_goes_on_when_the_picture_on_the_frame_cannot_be_kept(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    sent = await env.send(1)
    await env.settle()
    env.frame.show(pattern(777))
    await env.coordinator.async_refresh()
    with patch.object(env.queue.sync, "import_current", side_effect=FrameSyncError("no copy")):
        temp = await env.send(2, temporary_seconds=60)
        await env.settle()
    assert env.phase(temp) is P.SHOWN
    await _later(env, freezer, 61)
    assert [d.image_id for d in _restores(env)] == [sent.image_id]


async def test_a_temporary_show_on_a_fresh_install_restores_the_picture_of_the_app(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    env.frame.show(pattern(777))
    await env.coordinator.async_refresh()
    await env.send(2, temporary_seconds=60)
    await env.settle()
    assert env.queue.temporary() is not None
    await _later(env, freezer, 61)
    (done,) = _restores(env)
    assert done.phase is P.SHOWN
    assert (await env.library.get(done.image_id)).source == FRAME_IMPORT_SOURCE


async def test_restart_while_the_temporary_show_confirms_keeps_the_picture_to_restore(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    sent = await env.send(1)
    await env.settle()
    env.frame.show(pattern(777))
    await env.coordinator.async_refresh()
    with Gate(env, freezer, "confirm") as gate:
        temp = await env.send(2, temporary_seconds=60)
        await gate.wait_held(env, temp, "confirm")
        await env.queue.async_unload()
        gate.event.set()
    env.build_queue()
    await env.queue.resume_after_restart()
    await env.settle()
    assert env.phase(temp) is P.SHOWN
    await _later(env, freezer, 61)
    (done,) = _restores(env)
    assert done.image_id != sent.image_id


async def test_failed_restore_is_tried_again_and_then_given_up(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    first = await _shown_then_temporary(env)
    env.frame.upload_error = ApiLimitError(900)
    await _later(env, freezer, 61)
    assert [d.phase for d in _restores(env)] == [P.FAILED]
    assert env.queue.temporary() is None  # no restore button while a try is waiting
    # The cloud asked for a longer wait than the usual one.
    await _later(env, freezer, RESTORE_RETRY_SECONDS + 1)
    assert len(_restores(env)) == 1
    env.frame.upload_error = None
    await _later(env, freezer, 900)
    assert [(d.image_id, d.phase) for d in _restores(env)][-1] == (first.image_id, P.SHOWN)
    assert await env.queue.restore() is None


async def test_a_restore_that_keeps_failing_stops_after_a_few_tries(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    await _shown_then_temporary(env)
    env.frame.upload_error = ApiCommandError(500, "refused")
    await _later(env, freezer, 61)
    for _ in range(RESTORE_RETRIES):
        await _later(env, freezer, RESTORE_RETRY_SECONDS + 1)
    assert len(_restores(env)) == RESTORE_RETRIES + 1
    await _later(env, freezer, RESTORE_RETRY_SECONDS + 1)
    assert len(_restores(env)) == RESTORE_RETRIES + 1
    assert await env.queue.restore() is None


async def test_back_now_pressed_twice_sends_one_restore(env: Env) -> None:
    await _shown_then_temporary(env)
    one = await env.queue.restore()
    two = await env.queue.restore()
    assert one is not None
    assert two is not None
    assert one.id == two.id
    await env.settle()
    assert len(_restores(env)) == 1
    assert env.queue.temporary() is None


@pytest.mark.parametrize("gone", ["trashed", "deleted"])
async def test_restore_of_a_picture_that_left_the_library_says_so_and_ends_the_show(
    env: Env, gone: str
) -> None:
    first = await _shown_then_temporary(env)
    await env.library.trash(first.image_id)
    if gone == "deleted":
        await env.library.purge_trash(image_ids=[first.image_id])
    with pytest.raises(ServiceValidationError) as err:
        await env.queue.restore()
    assert err.value.translation_key == (
        "image_in_trash" if gone == "trashed" else "image_not_found"
    )
    assert env.queue.temporary() is None
    assert await env.queue.restore() is None


async def test_other_content_reported_twice_in_a_row_ends_the_restore(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    await _shown_then_temporary(env)
    env.frame.show(pattern(777))  # changed in the SwitchBot app
    uploads = env.frame.upload_calls
    await _later(env, freezer, 61)
    assert env.queue.temporary() is not None  # one report may be a stray one
    await _later(env, freezer, RESTORE_RECHECK_SECONDS + 1)
    assert env.frame.upload_calls == uploads
    assert env.queue.temporary() is None
    assert await env.queue.restore() is None


async def test_a_stray_report_at_the_end_of_the_show_does_not_cancel_the_restore(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    first = await _shown_then_temporary(env)
    shown = env.frame.displayed
    env.frame.show(pattern(777))  # one report of another album picture
    await _later(env, freezer, 61)
    assert _restores(env) == []
    env.frame.displayed = shown
    await _later(env, freezer, RESTORE_RECHECK_SECONDS + 1)
    assert [(d.image_id, d.phase) for d in _restores(env)] == [(first.image_id, P.SHOWN)]


async def test_unload_while_the_restore_waits_for_its_poll_leaves_one_restore_to_the_next_queue(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    await _shown_then_temporary(env)
    poll = env.coordinator.poll
    entered = asyncio.Event()
    release = asyncio.Event()

    async def held_poll(**kwargs: Any) -> Any:
        if not entered.is_set():
            entered.set()
            await release.wait()
        return await poll(**kwargs)

    env.coordinator.poll = held_poll  # type: ignore[method-assign]
    uploads = env.frame.upload_calls
    freezer.tick(timedelta(seconds=61))
    async_fire_time_changed(env.hass)
    await asyncio.wait_for(entered.wait(), 5)
    await env.queue.async_unload()
    env.build_queue()
    await env.queue.resume_after_restart()
    release.set()
    await env.settle()
    async_fire_time_changed(env.hass)
    await env.settle()
    assert env.frame.upload_calls == uploads + 1
    assert [d.phase for d in _restores(env)] == [P.SHOWN]


async def test_submit_on_an_unloaded_queue_is_refused(env: Env) -> None:
    image = await env.image(1)
    await env.queue.async_unload()
    with pytest.raises(ServiceValidationError) as err:
        await env.queue.submit(image.id, priority=PRIORITY_AUTOMATION, source="test")
    assert err.value.translation_key == "not_loaded"
    assert env.queue._worker is None
