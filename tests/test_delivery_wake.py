"""Tests for a delivery to a frame that fetches an uploaded picture only when it wakes."""

from __future__ import annotations

from dataclasses import replace
from datetime import timedelta
import time
from types import SimpleNamespace
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory
from homeassistant.util import dt as dt_util

from custom_components.artframe_studio import wire
from custom_components.artframe_studio.capabilities import capabilities_for
from custom_components.artframe_studio.const import (
    CONFIRM_DEADLINE_SECONDS,
    WAKE_WAIT_CAP_SECONDS,
)
from custom_components.artframe_studio.models import Capability, DeliveryPhase, Support

from .delivery_support import (
    Env,
    delivery_env,  # noqa: F401
    delivery_fast_sleep,  # noqa: F401
)
from .fakes import frame_info, pattern

DELIVERY = "custom_components.artframe_studio.delivery"
ACTIVE_POLLS = 8


def _gen1(env: Env, *, app: bool = False) -> None:
    env.info = frame_info(
        generation=1,
        model="AI Art Frame",
        capabilities=capabilities_for("AI Art Frame", "V0.7-1.4", set(), app),
    )
    env.build_queue(app=app)


async def _parked(env: Env) -> None:
    """Wait until the delivery has used up its active polls and listens for a refresh."""
    for _ in range(500):
        if env.coordinator._listeners:
            return
        await env.hass.async_add_executor_job(time.sleep, 0.01)
    raise AssertionError("the delivery never parked")


def _ticking_wait(freezer: FrozenDateTimeFactory, waits: list[float]):
    """A _wait_refresh that lets the whole wait pass at once, with no refresh."""

    async def wait(_refreshed: object, seconds: float) -> bool:
        waits.append(seconds)
        freezer.tick(timedelta(seconds=seconds))
        return False

    return wait


def test_only_a_frame_without_rotation_join_and_display_mode_fetches_on_wake() -> None:
    gen1 = capabilities_for("AI Art Frame", None, set(), False)
    gen2 = capabilities_for("AI Art Frame 2", None, set(), False)
    unknown = capabilities_for("Other Frame", None, set(), False)
    assert frame_info(capabilities=gen1).fetches_on_wake
    assert not frame_info(capabilities=gen2).fetches_on_wake
    assert not frame_info(capabilities=unknown).fetches_on_wake
    odd = {**gen1, Capability.UPLOAD: Support.UNVERIFIED}
    assert not replace(frame_info(), capabilities=odd).fetches_on_wake


def test_the_wire_sends_the_wake_and_its_cap_only_for_a_frame_that_fetches_on_wake() -> None:
    gen1 = frame_info(capabilities=capabilities_for("AI Art Frame", None, set(), False))
    runtime = SimpleNamespace(
        coordinators={gen1.device_id: SimpleNamespace(wake_rhythm=lambda: None)}
    )
    assert wire._wake(runtime, gen1) == {  # type: ignore[arg-type]
        "last_at": None,
        "every_s": None,
        "cap_s": WAKE_WAIT_CAP_SECONDS,
    }
    assert wire._wake(runtime, frame_info()) is None  # type: ignore[arg-type]


async def test_sleeping_frame_waits_past_the_confirm_deadline_and_confirms_on_a_refresh(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    _gen1(env)
    env.frame.upload_delay_polls = ACTIVE_POLLS + 1
    delivery = await env.send(1)
    await _parked(env)
    assert env.phase(delivery) is DeliveryPhase.CONFIRMING
    calls = env.frame.status_calls
    freezer.tick(timedelta(seconds=CONFIRM_DEADLINE_SECONDS + 60))
    # nothing polls while it waits
    assert env.frame.status_calls == calls
    await env.coordinator.async_refresh()
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    # the only status read after the active window is the coordinator's own refresh
    assert env.frame.status_calls == calls + 1
    assert env.frame.status_kinds[-1] == "status"
    assert not env.coordinator._listeners


async def test_without_a_rhythm_a_stuck_delivery_ends_unconfirmed_after_the_cap(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    _gen1(env)
    env.frame.display_on_upload = False
    waits: list[float] = []
    with patch(f"{DELIVERY}._wait_refresh", _ticking_wait(freezer, waits)):
        delivery = await env.send(1)
        await env.settle()
    assert env.phase(delivery) is DeliveryPhase.UNCONFIRMED
    assert len(waits) == 1
    assert WAKE_WAIT_CAP_SECONDS - 600 < waits[0] <= WAKE_WAIT_CAP_SECONDS
    # the active polls and the last look at the end of the wait
    assert env.frame.status_calls == 1 + ACTIVE_POLLS + 1


async def test_a_wake_rhythm_ends_the_wait_after_the_next_wake_and_one_rhythm(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    _gen1(env)
    env.frame.display_on_upload = False
    waits: list[float] = []
    last = dt_util.utcnow() - timedelta(minutes=5)
    with (
        patch.object(env.coordinator, "wake_rhythm", lambda: (last, 900)),
        patch(f"{DELIVERY}._wait_refresh", _ticking_wait(freezer, waits)),
    ):
        delivery = await env.send(1)
        await env.settle()
    assert env.phase(delivery) is DeliveryPhase.UNCONFIRMED
    # the next wake is 10 min after confirming began, one rhythm (15 min) later it gives up
    assert 1500 - 300 < waits[0] <= 1500


async def test_a_newer_delivery_ends_the_wait_of_the_parked_one(env: Env) -> None:
    _gen1(env)
    env.frame.display_on_upload = False
    first = await env.send(1)
    await _parked(env)
    await env.send(2)
    await env.wait_phase(first, DeliveryPhase.UNCONFIRMED)
    await env.queue.async_unload()


async def test_a_key_that_lags_is_unconfirmed_landed_never_replaced(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    """Gen 1 keeps reporting the old key: nothing new was seen, so it cannot be 'replaced'."""
    env.frame.show(pattern(50))
    await env.coordinator.async_refresh()
    _gen1(env, app=True)
    env.frame.display_on_upload = False
    waits: list[float] = []
    with patch(f"{DELIVERY}._wait_refresh", _ticking_wait(freezer, waits)):
        delivery = await env.send(1)
        await env.settle()
    done = env.get(delivery)
    assert (done.phase, done.error) == (DeliveryPhase.UNCONFIRMED, "landed")


# ---- a Gen 1 frame hung at 90 degrees (the cloud turns every upload by it)


def _gen1_at_90(env: Env, *, app: bool = False) -> None:
    env.info = replace(
        frame_info(
            generation=1,
            model="AI Art Frame",
            capabilities=capabilities_for("AI Art Frame", "V0.7-1.4", set(), app),
        ),
        mounting=90,
    )
    env.coordinator.frame = env.info
    env.frame.cloud_mounting = 90
    env.build_queue(app=app)


async def test_gen1_at_mounting_90_parks_and_confirms_on_a_refresh(env: Env) -> None:
    _gen1_at_90(env)
    env.frame.upload_delay_polls = ACTIVE_POLLS + 1
    delivery = await env.send(1)
    await _parked(env)
    assert env.phase(delivery) is DeliveryPhase.CONFIRMING
    await env.coordinator.async_refresh()
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN


async def test_gen1_at_mounting_90_that_only_landed_is_unconfirmed_landed(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    _gen1_at_90(env, app=True)
    env.frame.display_on_upload = False
    waits: list[float] = []
    with patch(f"{DELIVERY}._wait_refresh", _ticking_wait(freezer, waits)):
        delivery = await env.send(1)
        await env.settle()
    done = env.get(delivery)
    assert (done.phase, done.error) == (DeliveryPhase.UNCONFIRMED, "landed")
    assert env.frame.cloud_mounting == 90


async def test_gen1_at_mounting_90_resumes_a_parked_delivery_after_a_restart(
    env: Env,
) -> None:
    _gen1_at_90(env, app=True)
    # the picture shows later than both active windows, so the resume parks again
    env.frame.upload_delay_polls = 3 * ACTIVE_POLLS
    delivery = await env.send(1)
    await _parked(env)
    await env.queue.async_unload()
    env.build_queue(app=True)
    await env.queue.resume_after_restart()
    await _parked(env)
    env.frame.pending[0][0] = 1  # the frame wakes and fetches it
    await env.coordinator.async_refresh()
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert env.frame.upload_calls == 1
