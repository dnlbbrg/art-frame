"""A cloud upload that the cloud reports as failed is tried again after a pause."""

from __future__ import annotations

import asyncio
from datetime import timedelta
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory
import pytest

from custom_components.artframe_studio.api.errors import (
    ApiBudgetError,
    ApiCommandError,
    ApiUploadFailedError,
    FrameFullError,
)
from custom_components.artframe_studio.models import DeliveryPhase

from .delivery_support import Env, delivery_env, delivery_fast_sleep  # noqa: F401

S3_DOWN = ApiUploadFailedError(
    190, "code=7304 message=S3 upload failed: dithering: s3 status=503 body="
)


@pytest.fixture(name="pauses")
def recorded_pauses(freezer: FrozenDateTimeFactory):
    """Record the pauses between uploads and move the clock instead of waiting."""
    taken: list[float] = []

    async def sleep(seconds: float) -> None:
        taken.append(seconds)
        freezer.tick(timedelta(seconds=seconds))

    with patch("custom_components.artframe_studio.delivery_confirm._sleep", sleep):
        yield taken


async def test_a_failed_cloud_upload_is_tried_again_after_a_pause(
    env: Env, pauses: list[float]
) -> None:
    env.frame.upload_errors = [S3_DOWN]
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert env.frame.upload_calls == 2
    assert pauses[:1] == [15]


async def test_a_cloud_upload_that_keeps_failing_ends_the_delivery_after_three_tries(
    env: Env, pauses: list[float]
) -> None:
    env.frame.upload_errors = [S3_DOWN, S3_DOWN, S3_DOWN]
    delivery = await env.send(1)
    await env.settle()
    done = env.get(delivery)
    assert done.phase is DeliveryPhase.FAILED
    assert "7304" in (done.error or "")
    assert env.frame.upload_calls == 3
    assert pauses[:2] == [15, 45]


async def test_an_unexplained_190_is_not_tried_again(env: Env, pauses: list[float]) -> None:
    """Nobody can tell whether the picture landed, so a second upload could double it."""
    env.frame.upload_errors = [ApiCommandError(190, "internal server error")]
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.FAILED
    assert env.frame.upload_calls == 1
    assert pauses == []


async def test_a_reply_lost_on_a_retry_goes_to_confirming(env: Env, pauses: list[float]) -> None:
    env.frame.upload_errors = [S3_DOWN]
    env.frame.lose_upload_reply = True
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert env.frame.upload_calls == 2


async def test_a_full_frame_on_a_retry_is_handled_like_on_the_first_try(
    env: Env, pauses: list[float]
) -> None:
    env.frame.upload_errors = [S3_DOWN, FrameFullError("album full")]
    delivery = await env.send(1)
    await env.settle()
    done = env.get(delivery)
    assert (done.phase, done.error) == (DeliveryPhase.FAILED, "frame_full")
    assert env.frame.upload_calls == 2


async def test_a_refused_retry_ends_the_delivery_with_the_budget_error(
    env: Env, pauses: list[float]
) -> None:
    env.frame.upload_errors = [S3_DOWN, ApiBudgetError("daily share used up")]
    delivery = await env.send(1)
    await env.settle()
    done = env.get(delivery)
    assert done.phase is DeliveryPhase.FAILED
    assert "daily share used up" in (done.error or "")
    assert env.frame.upload_calls == 2


async def test_a_restart_during_the_pause_sends_the_upload_again(env: Env) -> None:
    """The cloud said nothing landed, so the resumed delivery must not wait for a picture."""
    env.frame.upload_errors = [S3_DOWN]
    paused = asyncio.Event()

    async def hang(seconds: float) -> None:
        paused.set()
        await asyncio.Event().wait()

    with patch("custom_components.artframe_studio.delivery_confirm._sleep", hang):
        delivery = await env.send(1)
        await paused.wait()
        await env.queue.async_unload()
    env.build_queue()
    await env.queue.resume_after_restart()
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert env.frame.upload_calls == 2


async def test_a_restart_during_a_retry_never_sends_it_a_third_time(env: Env) -> None:
    """Once the retry is on its way the picture may land, so a resumed delivery only confirms."""
    env.frame.upload_errors = [S3_DOWN]
    original = env.openapi.upload
    calls: list[int] = []
    sending = asyncio.Event()

    async def upload(device_id: str, jpeg: bytes) -> None:
        calls.append(1)
        if len(calls) == 2:
            sending.set()
            await asyncio.Event().wait()
        await original(device_id, jpeg)

    env.openapi.upload = upload  # type: ignore[method-assign]
    delivery = await env.send(1)
    await sending.wait()
    await env.queue.async_unload()
    env.build_queue()
    await env.queue.resume_after_restart()
    await env.settle()
    assert len(calls) == 2
    assert env.phase(delivery) is not DeliveryPhase.FAILED
