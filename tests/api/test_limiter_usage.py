"""Tests for the limiter's usage snapshot, projection and listeners."""

from __future__ import annotations

from datetime import timedelta
import threading
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import async_fire_time_changed

from custom_components.artframe_studio.api.limiter import RequestLimiter

from .limiter_support import set_utc


async def test_projection_uses_day_average_in_first_hour(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    await set_utc(hass, freezer, "2026-12-10 00:00:00+00:00")
    limiter = RequestLimiter(hass, daily_share=10000, reserve=0)
    freezer.move_to("2026-12-10 00:30:00+00:00")
    for _ in range(10):
        await limiter.acquire("status")
    # 10 calls in 30 minutes = 20 per hour, 23.5 hours left.
    assert limiter.usage_snapshot()["projected_until_midnight"] == 10 + 470


async def test_projection_uses_rate_of_last_hour(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    await set_utc(hass, freezer, "2026-12-10 00:00:00+00:00")
    limiter = RequestLimiter(hass, daily_share=10000, reserve=0)
    freezer.move_to("2026-12-10 08:00:00+00:00")
    for _ in range(100):
        await limiter.acquire("status")
    freezer.move_to("2026-12-10 12:00:00+00:00")
    for _ in range(30):
        await limiter.acquire("status")
    freezer.move_to("2026-12-10 12:30:00+00:00")
    # 30 calls inside the last hour = 30 per hour, 11.5 hours left.
    assert limiter.usage_snapshot()["projected_until_midnight"] == 130 + 345


async def test_state_thresholds(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=100, reserve=10)
    for _ in range(84):
        await limiter.acquire("command")
    assert limiter.usage_snapshot()["state"] == "ok"
    await limiter.acquire("command")
    assert limiter.usage_snapshot()["state"] == "warning"
    for _ in range(5):
        await limiter.acquire("command")
    assert limiter.usage_snapshot()["state"] == "exhausted"


async def test_snapshot_shape_tier_and_reset(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    await set_utc(hass, freezer, "2026-12-10 15:00:00+00:00")
    limiter = RequestLimiter(hass, daily_share=100, reserve=5)
    assert limiter.usage_snapshot()["last_request_at"] is None
    assert limiter.usage_snapshot()["poll_tier"] == "calm"
    await limiter.acquire("command")
    snap = limiter.usage_snapshot()
    assert set(snap) == {
        "day", "share", "reserve", "account_limit", "used", "by_kind", "app_calls", "hourly",
        "by_device", "history", "projected_until_midnight", "poll_interval_seconds",
        "poll_tier", "resets_at", "state", "blocked_until", "last_request_at",
    }  # fmt: skip
    assert snap["poll_tier"] == "active"
    assert snap["poll_interval_seconds"] == 300
    assert snap["resets_at"] == "2026-12-11T00:00:00+00:00"
    assert snap["last_request_at"] == "2026-12-10T15:00:00+00:00"
    assert isinstance(snap["projected_until_midnight"], int)


async def test_listener_is_throttled_with_trailing_call(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    seen: list[int] = []
    limiter.async_add_listener(lambda snap: seen.append(snap["used"]))
    for _ in range(20):
        await limiter.acquire("status")
    assert seen == [1]
    freezer.tick(timedelta(seconds=1))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert seen == [1, 20]
    # Quiet afterwards: nothing more is delivered.
    freezer.tick(timedelta(seconds=5))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert seen == [1, 20]


async def test_trailing_call_runs_in_the_event_loop(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Listeners write entity state and websocket messages, both only allowed in the loop.
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    threads: list[int] = []
    limiter.async_add_listener(lambda _snap: threads.append(threading.get_ident()))
    await limiter.acquire("status")
    await limiter.acquire("status")
    freezer.tick(timedelta(seconds=1))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert threads == [hass.loop_thread_id] * 2


async def test_unsubscribe_stops_calls(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    seen: list[int] = []
    remove = limiter.async_add_listener(lambda snap: seen.append(snap["used"]))
    await limiter.acquire("status")
    remove()
    remove()
    limiter.set_share(50)
    assert seen == [1]


async def test_day_roll_notifies_immediately(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    await set_utc(hass, freezer, "2026-12-10 23:59:00+00:00")
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    await limiter.acquire("status")
    seen: list[dict[str, Any]] = []
    limiter.async_add_listener(seen.append)
    freezer.move_to("2026-12-11 00:00:01+00:00")
    assert limiter.used_today() == 0
    assert len(seen) == 1
    assert seen[0]["used"] == 0
    assert seen[0]["history"][-1]["used"] == 1


async def test_set_share_notifies(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    seen: list[int] = []
    limiter.async_add_listener(lambda snap: seen.append(snap["share"]))
    limiter.set_share(250)
    assert seen == [250]
    assert limiter.usage_snapshot()["share"] == 250
