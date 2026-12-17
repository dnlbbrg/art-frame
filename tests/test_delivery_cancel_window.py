"""A cancel answered True stops the picture, also while the worker reads it for the frame.

The worker picks a delivery without changing its stored phase, so it stays queued while the
picture is read (and, for a temporary show, the previous picture is copied).
"""

from __future__ import annotations

import asyncio

import pytest

from custom_components.artframe_studio.const import PRIORITY_SCHEDULE
from custom_components.artframe_studio.models import Delivery, DeliveryPhase

from .delivery_support import (
    Env,
    delivery_env,  # noqa: F401
    delivery_fast_sleep,  # noqa: F401
)

P = DeliveryPhase


async def _hold_worker_reading(env: Env) -> tuple[asyncio.Event, asyncio.Event]:
    """Hold the worker's read of the picture (the second one: the submit made the first).

    Return (opened to let it go on, set once the worker is held).
    """
    release, held = asyncio.Event(), asyncio.Event()
    read = env.library.get
    calls = 0

    async def get(image_id: str) -> object:
        nonlocal calls
        calls += 1
        if calls == 2:
            held.set()
            await release.wait()
        return await read(image_id)

    env.library.get = get  # type: ignore[method-assign]
    return release, held


@pytest.mark.parametrize("reason", ["cancelled", "asleep"])
async def test_a_cancel_while_the_worker_reads_the_picture_stops_the_delivery(
    env: Env, reason: str
) -> None:
    release, held = await _hold_worker_reading(env)
    delivery = await env.send(1)
    await held.wait()
    assert env.phase(delivery) is P.QUEUED
    assert await env.queue.cancel(delivery.id, error=reason) is True
    release.set()
    await env.settle()
    done = env.get(delivery)
    assert (done.phase, done.error) == (P.CANCELLED, reason)
    assert (env.frame.upload_calls, env.queue.current()) == (0, None)


async def test_a_newer_schedule_pick_that_replaces_the_one_being_read_leaves_it_cancelled(
    env: Env,
) -> None:
    release, held = await _hold_worker_reading(env)
    first = await env.send(1, priority=PRIORITY_SCHEDULE, source="schedule")
    await held.wait()
    second = await env.send(2, priority=PRIORITY_SCHEDULE, source="schedule")
    assert env.phase(first) is P.CANCELLED
    release.set()
    await env.settle()
    assert (env.get(first).phase, env.get(first).error) == (P.CANCELLED, "superseded")
    assert env.phase(second) is P.SHOWN
    assert env.frame.upload_calls == 1


async def test_a_cancel_of_a_waiting_delivery_still_ends_it_at_once(env: Env) -> None:
    release, held = await _hold_worker_reading(env)
    first = await env.send(1)
    await held.wait()
    waiting: Delivery = await env.send(2)
    assert await env.queue.cancel(waiting.id, error="asleep") is True
    assert (env.get(waiting).phase, env.get(waiting).error) == (P.CANCELLED, "asleep")
    release.set()
    await env.settle()
    assert env.phase(first) is P.SHOWN
