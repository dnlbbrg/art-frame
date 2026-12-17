"""A delivery that confirms after a restart is compared with the bytes it sent.

An update can change how a variant is rendered (the processing version). The picture the
frame shows is the uploaded one, so a render made now must not stand in for it.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from freezegun.api import FrozenDateTimeFactory

from custom_components.artframe_studio.models import DeliveryPhase

from .delivery_support import (
    Env,
    delivery_env,  # noqa: F401
    delivery_fast_sleep,  # noqa: F401
)
from .fakes import pattern
from .test_delivery_timing import _gen2_unconfirmed
from .test_delivery_wake import ACTIVE_POLLS, _gen1, _parked


def _render_differently(env: Env) -> list[str]:
    """Make every new render give other bytes than what was sent. Return the images asked for."""
    made: list[str] = []

    async def other_render(image: Any, *_args: Any) -> tuple[str, bytes]:
        made.append(image.id)
        return "new-processing-key", pattern(4242, (1200, 1600))

    env.library.variant = other_render  # type: ignore[method-assign]
    return made


async def test_a_confirmation_resumed_after_a_restart_compares_with_what_was_sent(
    env: Env,
) -> None:
    _gen1(env, app=True)
    env.frame.upload_delay_polls = 3 * ACTIVE_POLLS
    delivery = await env.send(1)
    await _parked(env)
    await env.queue.async_unload()
    made = _render_differently(env)
    env.build_queue(app=True)
    await env.queue.resume_after_restart()
    await _parked(env)
    env.frame.pending[0][0] = 1  # the frame wakes and fetches the sent picture
    await env.coordinator.async_refresh()
    await env.wait_phase(delivery, DeliveryPhase.SHOWN)
    await env.settle()
    assert made == []
    assert env.frame.upload_calls == 1


async def test_a_sent_variant_that_is_gone_is_made_again_for_the_comparison(env: Env) -> None:
    _gen1(env, app=True)
    env.frame.upload_delay_polls = 3 * ACTIVE_POLLS
    delivery = await env.send(1)
    await _parked(env)
    await env.queue.async_unload()
    for kept in env.library.variants_dir(delivery.image_id).glob("*.jpg"):
        kept.unlink()
    env.build_queue(app=True)
    await env.queue.resume_after_restart()
    await _parked(env)
    env.frame.pending[0][0] = 1
    await env.coordinator.async_refresh()
    await env.wait_phase(delivery, DeliveryPhase.SHOWN)
    await env.settle()
    assert env.frame.upload_calls == 1


async def test_a_late_look_compares_with_what_was_sent(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    delivery = await _gen2_unconfirmed(env, freezer)
    made = _render_differently(env)
    freezer.tick(timedelta(minutes=20))
    env.frame.show(env.frame.uploaded[-1])
    await env.coordinator.async_refresh()
    await env.wait_phase(delivery, DeliveryPhase.SHOWN)
    await env.settle()
    assert made == []
    await env.queue.async_unload()
