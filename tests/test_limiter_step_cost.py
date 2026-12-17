"""The projected cost of a step on the frame's own pictures is what a day really sends.

A step sends the next command and, right after it, one status poll. The command opens the
active window, so the coordinator then polls at the short interval until the window is over.
The simulation reschedules the way the coordinator does: after every poll, explicit or
regular, the next regular one is due one limiter interval later.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
import pytest

from custom_components.artframe_studio.api.limiter import RequestLimiter

from .test_scheduler import _rotation


async def _calls_of_a_day(hass: HomeAssistant, freezer: FrozenDateTimeFactory, every: int) -> int:
    await hass.config.async_set_time_zone("UTC")
    midnight = datetime(2026, 12, 14, tzinfo=UTC)
    freezer.move_to(midnight)
    limiter = RequestLimiter(hass, 5000)
    next_step, next_regular = midnight, None
    while True:
        due = [t for t in (next_step, next_regular) if t is not None]
        now = min(due)
        if now >= midnight + timedelta(days=1):
            return limiter.used_today()
        freezer.move_to(now)
        if now == next_step:
            await limiter.acquire("command")
            next_step += timedelta(minutes=every)
            now += timedelta(seconds=1)
            freezer.move_to(now)
        await limiter.acquire("status")
        next_regular = now + limiter.idle_interval()


@pytest.mark.parametrize("every", [15, 30, 60, 120])
async def test_a_day_of_steps_costs_what_the_budget_projects(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, every: int
) -> None:
    sent = await _calls_of_a_day(hass, freezer, every)
    limiter = RequestLimiter(hass, 5000)
    rotation = _rotation(source="frame", interval_minutes=every)
    assert sent == limiter.projected([rotation], 1)
