"""The shuffle guard against the real delivery queue: a hand send counts as the frame's picture."""

from __future__ import annotations

from datetime import datetime
import random
from typing import Any

from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from custom_components.artframe_studio.api.limiter import RequestLimiter
from custom_components.artframe_studio.const import PRIORITY_MANUAL
from custom_components.artframe_studio.models import DeliveryPhase
from custom_components.artframe_studio.scheduler import RotationScheduler

from .delivery_support import Env, delivery_env, delivery_fast_sleep  # noqa: F401
from .sleep_support import make_sleep
from .test_scheduler import FakePlaces, _created, _rotation, _unload_schedulers  # noqa: F401


async def _rig(env: Env, count: int) -> tuple[RotationScheduler, list[str], str]:
    """Return a scheduler on the env queue, the ids of an album of `count` pictures, its id."""
    ids = [(await env.image(seed)).id for seed in range(count)]
    album = await env.library.create_album("A")
    for image_id in ids:
        await env.library.set_image_albums(image_id, [album.id])
    queues = {env.info.device_id: env.queue}
    store: Store[dict[str, Any]] = Store(env.hass, 1, "artframe_studio.queue_guard_test")
    places = FakePlaces()
    scheduler = RotationScheduler(
        env.hass,
        store,
        queues,  # type: ignore[arg-type]
        env.library,
        RequestLimiter(env.hass, 5000),
        places,  # type: ignore[arg-type]
        sleep=make_sleep(env.hass, store, places, queues),
        rng=random.SystemRandom(),
    )
    await scheduler.load()
    _created.append(scheduler)
    return scheduler, ids, album.id


async def test_hand_sent_picture_is_not_picked_next(env: Env) -> None:
    scheduler, ids, album = await _rig(env, 4)
    device = env.info.device_id
    rotation = _rotation(album_id=album, target_id=device)
    for n in range(8):
        hand = ids[n % 4]
        await _hand_send(env, hand)
        assert await scheduler._pick(rotation, _now(), device) != hand


async def test_pool_of_two_with_both_avoided_never_picks_the_delivered_one(env: Env) -> None:
    scheduler, ids, album = await _rig(env, 2)
    device = env.info.device_id
    rotation = _rotation(album_id=album, target_id=device)
    for n in range(8):
        # The scheduler last chose one picture, a hand send then put the other one on the frame.
        scheduler._shown[device] = ids[n % 2]
        hand = ids[(n + 1) % 2]
        await _hand_send(env, hand)
        assert await scheduler._pick(rotation, _now(), device) != hand


async def test_sequential_skips_the_picture_a_hand_send_put_on_the_frame(env: Env) -> None:
    scheduler, ids, album = await _rig(env, 3)
    device = env.info.device_id
    rotation = _rotation(album_id=album, target_id=device, order="sequential")
    first = await scheduler._pick(rotation, _now(), device)
    assert first == ids[0]
    await _hand_send(env, ids[1])
    assert await scheduler._pick(rotation, _now(), device) == ids[2]


def _now() -> datetime:
    return dt_util.utcnow()


async def _hand_send(env: Env, image_id: str) -> None:
    """Send a picture by hand through the real queue and wait until the frame shows it."""
    delivery = await env.queue.submit(image_id, priority=PRIORITY_MANUAL, source="panel")
    await env.wait_phase(delivery, DeliveryPhase.SHOWN)
