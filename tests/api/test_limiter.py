"""Tests for the account-wide request limiter."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio.api.errors import (
    ApiAuthError,
    ApiBudgetError,
    ApiLimitError,
    ApiUnavailableError,
)
from custom_components.artframe_studio.api.limiter import (
    ACCOUNT_DAILY_LIMIT,
    APP_BLOCK,
    APP_DAILY_SOFT_CAP,
    RequestLimiter,
)
from custom_components.artframe_studio.models_schedule import Rotation

from .limiter_support import set_utc


def _rotation(interval: int, enabled: bool = True) -> Rotation:
    return Rotation(
        id="r1",
        target_type="frame",
        target_id="AA0000000001",
        album_id="a1",
        interval_minutes=interval,
        order="shuffle",
        enabled=enabled,
    )


async def test_share_exhaustion_raises_budget(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=10, reserve=0)
    for _ in range(10):
        await limiter.acquire("command")
    assert limiter.used_today() == 10
    with pytest.raises(ApiBudgetError):
        await limiter.acquire("command")


async def test_reserve_is_kept_for_commands(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=10, reserve=3)
    for _ in range(7):
        await limiter.acquire("status")
    with pytest.raises(ApiBudgetError):
        await limiter.acquire("status")
    await limiter.acquire("command")


async def test_app_requests_are_not_counted(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=1, reserve=0)
    for _ in range(5):
        await limiter.acquire("app")
    assert limiter.used_today() == 0


async def test_idle_interval_tiers(hass: HomeAssistant, freezer: FrozenDateTimeFactory) -> None:
    # noon in the test time zone: the 22 minutes this test ticks never cross local midnight
    freezer.move_to(dt_util.start_of_local_day() + timedelta(hours=12))
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    assert limiter.idle_interval() == timedelta(minutes=15)
    await limiter.acquire("command")
    assert limiter.idle_interval() == timedelta(minutes=5)
    freezer.tick(timedelta(minutes=11))
    assert limiter.idle_interval() == timedelta(minutes=15)
    for _ in range(70):
        await limiter.acquire("status")
    freezer.tick(timedelta(minutes=11))
    assert limiter.used_today() == 71
    assert limiter.idle_interval() == timedelta(minutes=30)


async def test_projected_usage_for_rotations(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=5000)
    # 96 rotations a day, each status + upload + 8 confirms + 1 delete on 4 frames,
    # plus 96 idle polls of each frame.
    idle = 96 * 4
    assert limiter.base_load(4) == idle
    assert limiter.rotation_load([_rotation(15)], frames=4) == 96 * 11 * 4
    assert limiter.projected([_rotation(15)], frames=4) == idle + 96 * 11 * 4
    assert limiter.projected([_rotation(15, enabled=False)], frames=4) == idle
    assert limiter.projected([], frames=4) == idle
    assert limiter.reserve == 500


async def test_401_after_heavy_use_is_a_limit_not_reauth(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    for _ in range(85):
        await limiter.acquire("command")
    assert isinstance(await limiter.async_record_401("acct"), ApiLimitError)


async def test_401_for_a_token_that_never_worked_is_auth(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    for _ in range(5):
        err = await limiter.async_record_401("acct")
        assert isinstance(err, ApiAuthError)
    assert limiter.blocked_for() is None


async def test_401_after_success_blocks_and_success_clears(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    limiter.record_success("acct")
    err = await limiter.async_record_401("acct")
    assert isinstance(err, ApiLimitError)
    assert err.retry_after == pytest.approx(15 * 60, abs=2)
    with pytest.raises(ApiLimitError):
        await limiter.acquire("status")
    assert limiter.usage_snapshot()["state"] == "blocked"
    limiter.record_success("acct")
    await limiter.acquire("status")
    assert limiter.usage_snapshot()["state"] == "ok"


async def test_a_longer_retry_after_of_a_late_refusal_moves_the_block_end(
    hass: HomeAssistant,
) -> None:
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    assert limiter.note_upstream_refusal("429", None) == pytest.approx(15 * 60, abs=2)
    assert limiter.note_upstream_refusal("429", 60) == pytest.approx(15 * 60, abs=2)
    assert limiter.note_upstream_refusal("429", 3600) == pytest.approx(3600, abs=2)
    assert limiter.blocked_for() == pytest.approx(3600, abs=2)
    assert limiter._refusals == 1


async def test_success_sent_before_the_block_keeps_it_but_a_later_one_clears_it(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    sent = dt_util.utcnow()
    limiter.note_upstream_refusal("429", 600)
    limiter.record_success("acct", sent)
    assert limiter.blocked_for() == pytest.approx(600, abs=2)
    assert limiter._refusals == 1
    freezer.tick(timedelta(seconds=1))
    limiter.record_success("acct", dt_util.utcnow())
    assert limiter.blocked_for() is None
    assert limiter._refusals == 0


async def test_another_token_is_not_trusted(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    limiter.record_success("acct")
    assert isinstance(await limiter.async_record_401("other"), ApiAuthError)


async def test_counter_resets_at_midnight(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    await hass.config.async_set_time_zone("UTC")
    freezer.move_to("2026-12-10 23:50:00+00:00")
    limiter = RequestLimiter(hass, daily_share=10, reserve=0)
    for _ in range(10):
        await limiter.acquire("command")
    assert limiter.used_today() == 10
    freezer.move_to("2026-12-11 00:05:00+00:00")
    assert limiter.used_today() == 0
    await limiter.acquire("command")
    assert limiter.used_today() == 1


async def test_counter_persists_across_instances(hass: HomeAssistant) -> None:
    first = RequestLimiter(hass, daily_share=100, reserve=0)
    for _ in range(3):
        await first.acquire("command")
    await first.async_save()
    second = RequestLimiter(hass, daily_share=100, reserve=0)
    await second.acquire("command")
    assert second.used_today() == 4


async def test_counts_per_kind_and_device(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    await limiter.acquire("status", device_id="A")
    await limiter.acquire("status", device_id="A")
    await limiter.acquire("confirm", device_id="B")
    await limiter.acquire("command", device_id="B")
    await limiter.acquire("command")
    snap = limiter.usage_snapshot()
    assert snap["by_kind"] == {"status": 2, "command": 2, "confirm": 1}
    assert snap["used"] == 5
    assert snap["by_device"] == {"A": 2, "B": 2}
    assert snap["account_limit"] == ACCOUNT_DAILY_LIMIT == 10000


async def test_app_soft_cap_refuses_above_the_cap(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=10, reserve=0)
    for _ in range(APP_DAILY_SOFT_CAP):
        await limiter.acquire("app")
    with pytest.raises(ApiUnavailableError):
        await limiter.acquire("app")
    assert limiter.usage_snapshot()["app_calls"] == APP_DAILY_SOFT_CAP
    # OpenAPI calls are not affected by the app cap.
    await limiter.acquire("status")


async def test_app_refusal_blocks_app_calls_for_fifteen_minutes(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    limiter = RequestLimiter(hass, daily_share=10, reserve=0)
    limiter.note_app_refusal(503)
    with pytest.raises(ApiUnavailableError):
        await limiter.acquire("app")
    await limiter.acquire("status")
    freezer.tick(APP_BLOCK - timedelta(seconds=5))
    with pytest.raises(ApiUnavailableError):
        await limiter.acquire("app")
    freezer.tick(timedelta(seconds=10))
    await limiter.acquire("app")


async def test_app_calls_counted_separately_from_the_share(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=1, reserve=0)
    await limiter.acquire("command")
    for _ in range(3):
        await limiter.acquire("app")
    snap = limiter.usage_snapshot()
    assert snap["app_calls"] == 3
    assert snap["used"] == 1
    assert sum(snap["hourly"]) == 1


async def test_confirm_obeys_reserve(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=10, reserve=3)
    for _ in range(7):
        await limiter.acquire("confirm")
    with pytest.raises(ApiBudgetError):
        await limiter.acquire("confirm")
    await limiter.acquire("command")


async def test_hourly_buckets(hass: HomeAssistant, freezer: FrozenDateTimeFactory) -> None:
    await set_utc(hass, freezer, "2026-12-10 03:10:00+00:00")
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    await limiter.acquire("status")
    await limiter.acquire("status")
    freezer.move_to("2026-12-10 14:59:00+00:00")
    await limiter.acquire("command")
    hourly = limiter.usage_snapshot()["hourly"]
    assert len(hourly) == 24
    assert hourly[3] == 2
    assert hourly[14] == 1
    assert sum(hourly) == 3


async def test_midnight_roll_moves_today_into_history_keeping_seven(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    await set_utc(hass, freezer, "2026-12-01 10:00:00+00:00")
    limiter = RequestLimiter(hass, daily_share=50, reserve=0)
    for day in range(1, 10):
        freezer.move_to(f"2026-12-{day:02d} 10:00:00+00:00")
        for _ in range(day):
            await limiter.acquire("status")
    freezer.move_to("2026-12-10 00:01:00+00:00")
    snap = limiter.usage_snapshot()
    assert snap["used"] == 0
    assert snap["hourly"] == [0] * 24
    assert snap["by_device"] == {}
    assert len(snap["history"]) == 7
    assert snap["history"][-1] == {"day": "2026-12-09", "used": 9, "share": 50}
    assert snap["history"][0]["day"] == "2026-12-03"


async def test_old_stored_format_loads(hass: HomeAssistant, hass_storage: dict[str, Any]) -> None:
    today = dt_util.now().date().isoformat()
    hass_storage["artframe_studio.limiter"] = {
        "version": 1,
        "key": "artframe_studio.limiter",
        "data": {"day": today, "used": 42},
    }
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    await limiter.acquire("command")
    snap = limiter.usage_snapshot()
    assert snap["used"] == 43
    assert snap["history"] == []


async def test_new_format_persists_everything(hass: HomeAssistant) -> None:
    first = RequestLimiter(hass, daily_share=100, reserve=0)
    await first.acquire("status", device_id="A")
    await first.acquire("confirm", device_id="A")
    await first.acquire("app")
    await first.async_save()
    second = RequestLimiter(hass, daily_share=100, reserve=0)
    await second.acquire("command", device_id="B")
    snap = second.usage_snapshot()
    assert snap["by_kind"] == {"status": 1, "command": 1, "confirm": 1}
    assert snap["by_device"] == {"A": 2, "B": 1}
    assert snap["app_calls"] == 1
    assert sum(snap["hourly"]) == 3


async def test_stored_yesterday_goes_to_history(
    hass: HomeAssistant, hass_storage: dict[str, Any], freezer: FrozenDateTimeFactory
) -> None:
    await set_utc(hass, freezer, "2026-12-10 12:00:00+00:00")
    hass_storage["artframe_studio.limiter"] = {
        "version": 1,
        "key": "artframe_studio.limiter",
        "data": {"day": "2026-12-09", "used": 77},
    }
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    await limiter.acquire("command")
    snap = limiter.usage_snapshot()
    assert snap["used"] == 1
    assert snap["history"] == [{"day": "2026-12-09", "used": 77, "share": 100}]


async def test_app_calls_run_ahead_of_an_even_day(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    await set_utc(hass, freezer, "2026-12-10 01:00:00+00:00")
    limiter = RequestLimiter(hass, daily_share=100, reserve=0)
    for _ in range(40):
        await limiter.acquire("app")
    assert not limiter.app_calls_ahead()
    await limiter.acquire("app")
    assert limiter.app_calls_ahead()
    freezer.tick(timedelta(hours=1))
    assert not limiter.app_calls_ahead()
