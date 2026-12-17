"""Account-wide request limiter for the SwitchBot OpenAPI day budget."""

from __future__ import annotations

from collections import deque
from collections.abc import Callable
from datetime import date, datetime, timedelta
import logging
from typing import Any, Literal

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from ..const import BUDGET_RESERVE
from ..models_schedule import Rotation
from ..storage import VersionedStore
from ..store_data import stored_dict
from .errors import (
    ApiAuthError,
    ApiBudgetError,
    ApiError,
    ApiLimitError,
    ApiUnavailableError,
)
from .limiter_budget import (  # noqa: F401
    ACCOUNT_DAILY_LIMIT,
    ACTIVE_WINDOW,
    APP_BLOCK,
    APP_DAILY_SOFT_CAP,
    BLOCK_BUFFER,
    CALLS_PER_ROTATION,
    CALLS_PER_STEP,
    COUNTED_KINDS,
    HEAVY_FRACTION,
    HISTORY_DAYS,
    IDLE_POLLS_PER_FRAME,
    INTERVAL_ACTIVE,
    INTERVAL_CALM,
    INTERVAL_TIGHT,
    NOTIFY_INTERVAL,
    REFUSAL_STEPS,
    SAVE_DELAY,
    TIGHT_FRACTION,
    TRUSTED_FOR,
    LoadEstimates,
    calls_per_change,
    changes_upper_bound,
)
from .limiter_usage import build_usage_snapshot, read_block_state, stored_state

_LOGGER = logging.getLogger(__name__)

Kind = Literal["status", "command", "confirm", "app"]


class RequestLimiter(LoadEstimates):
    """Count OpenAPI calls per local day and refuse them once our share is used."""

    def __init__(
        self, hass: HomeAssistant, daily_share: int, reserve: int = BUDGET_RESERVE
    ) -> None:
        """Set up the counter; it is loaded from storage on first use."""
        self._hass = hass
        self._share = daily_share
        self._reserve = reserve
        self._store: Store[dict[str, Any]] = VersionedStore(hass, "limiter")
        self._loaded = False
        self._day: date | None = None
        self._by_kind = dict.fromkeys(COUNTED_KINDS, 0)
        self._app_calls = 0
        self._hourly = [0] * 24
        self._by_device: dict[str, int] = {}
        self._history: list[dict[str, Any]] = []
        self._last_request_at: datetime | None = None
        self._recent: deque[datetime] = deque()
        self._tracking_since = dt_util.utcnow()
        self._last_activity: datetime | None = None
        # Token fingerprint -> when a call with it last succeeded (persisted).
        self._successes: dict[str, datetime] = {}
        self._run_successes: set[str] = set()
        self._first_401_at: datetime | None = None
        self._blocked_until: datetime | None = None
        self._refusals = 0
        self._blocked_at: datetime | None = None
        self._app_blocked_until: datetime | None = None
        # The share the running integration saved today; a throwaway limiter (config flow)
        # judges "heavy use" against it, not against its own account-wide share.
        self._saved_share: int | None = None
        self._listeners: list[Callable[[dict[str, Any]], None]] = []
        self._last_emit: datetime | None = None
        self._timer: Callable[[], None] | None = None

    @property
    def _used(self) -> int:
        return sum(self._by_kind.values())

    def _reset_day(self) -> None:
        self._by_kind = dict.fromkeys(COUNTED_KINDS, 0)
        self._app_calls = 0
        self._hourly = [0] * 24
        self._by_device = {}
        self._recent.clear()

    async def _load(self) -> None:
        if self._loaded:
            return
        self._loaded = True
        data = stored_dict(await self._store.async_load(), self._store.key)
        if not data:
            return
        today = dt_util.now().date().isoformat()
        self._history = list(data.get("history", []))
        if data.get("day") == today:
            self._day = dt_util.now().date()
            # A total-only day of an old version is migrated by the store (storage.py).
            by_kind = data.get("by_kind")
            if isinstance(by_kind, dict):
                for kind in COUNTED_KINDS:
                    self._by_kind[kind] = int(by_kind.get(kind, 0))
            self._app_calls = int(data.get("app_calls", 0))
            self._saved_share = int(data.get("share", self._share))
            self._hourly = [int(n) for n in data.get("hourly", self._hourly)]
            self._by_device = {str(k): int(v) for k, v in data.get("by_device", {}).items()}
            last = data.get("last_request_at")
            self._last_request_at = dt_util.parse_datetime(last) if last else None
        elif data.get("day"):
            self._history.append(
                {
                    "day": data["day"],
                    "used": int(data.get("used", 0)),
                    "share": int(data.get("share", self._share)),
                }
            )
        self._history = self._history[-HISTORY_DAYS:]
        self._load_block(data)

    def _load_block(self, data: dict[str, Any]) -> None:
        """Read the success stamps and an upstream block; they survive the day roll."""
        read_block_state(self, data)

    def _roll(self) -> None:
        today = dt_util.now().date()
        if self._day == today:
            return
        previous = self._day
        self._day = today
        if previous is None:
            return
        self._history.append(
            {"day": previous.isoformat(), "used": self._used, "share": self._share}
        )
        self._history = self._history[-HISTORY_DAYS:]
        self._reset_day()
        self._notify(force=True)

    def _data(self) -> dict[str, Any]:
        return stored_state(self)

    async def async_save(self) -> None:
        """Write the counter to storage now."""
        await self._store.async_save(self._data())

    def _check_app(self) -> None:
        """Refuse an app API call above the soft cap or during a local app block."""
        if self._app_calls >= APP_DAILY_SOFT_CAP:
            raise ApiUnavailableError(
                f"app API soft cap of {APP_DAILY_SOFT_CAP} calls reached today"
            )
        if self._app_blocked_until is not None and dt_util.utcnow() < self._app_blocked_until:
            raise ApiUnavailableError("app API refused earlier, waiting before the next call")

    def note_app_refusal(self, status: int) -> None:
        """Block the app API locally for ``APP_BLOCK`` after a 429 or 5xx answer."""
        self._app_blocked_until = dt_util.utcnow() + APP_BLOCK
        _LOGGER.info("SwitchBot app API answered %s, pausing it for %s", status, APP_BLOCK)

    async def acquire(self, kind: Kind, device_id: str | None = None) -> None:
        """Count one call or raise ApiBudgetError when the share is used up.

        Status and confirm reads stop early to keep the reserve for commands. App
        API calls never count against the share; they have their own soft cap
        (``APP_DAILY_SOFT_CAP``) and a short local block after a 429 or 5xx, both
        raised as ApiUnavailableError.
        """
        await self._load()
        self._roll()
        now = dt_util.now()
        if kind != "app" and (wait := self.blocked_for()) is not None:
            raise ApiLimitError(wait, "SwitchBot blocked the account earlier", "blocked")
        if kind == "app":
            self._check_app()
            self._app_calls += 1
        else:
            limit = self._share - (self._reserve if kind != "command" else 0)
            if self._used >= limit:
                raise ApiBudgetError(f"daily share of {self._share} requests used ({self._used})")
            self._by_kind[kind] += 1
            self._hourly[now.hour] += 1
            self._recent.append(dt_util.utcnow())
            if device_id is not None:
                self._by_device[device_id] = self._by_device.get(device_id, 0) + 1
            if kind == "command":
                self._last_activity = dt_util.utcnow()
        self._last_request_at = now
        self._store.async_delay_save(self._data, SAVE_DELAY)
        self._notify()

    def async_add_listener(self, listener: Callable[[dict[str, Any]], None]) -> Callable[[], None]:
        """Call the listener with the usage snapshot after requests; return unsubscribe."""
        self._listeners.append(listener)

        def remove() -> None:
            if listener in self._listeners:
                self._listeners.remove(listener)

        return remove

    def set_share(self, new_share: int) -> None:
        """Change the daily share (options flow) and tell the listeners."""
        self._share = new_share
        self._notify(force=True)

    def _notify(self, force: bool = False) -> None:
        """Send the snapshot at most once a second; a trailing call delivers the last value."""
        if not self._listeners:
            return
        now = dt_util.utcnow()
        if force:
            self._emit()
            return
        if self._timer is not None:
            return
        wait = NOTIFY_INTERVAL - (now - self._last_emit) if self._last_emit else timedelta(0)
        if wait <= timedelta(0):
            self._emit()
        else:
            self._timer = async_call_later(self._hass, wait, self._trailing)

    @callback
    def _trailing(self, _now: datetime) -> None:
        # A callback: without it async_call_later runs this in a worker thread, and the
        # listeners (entity state, websocket) must run in the event loop.
        self._timer = None
        self._emit()

    def _emit(self) -> None:
        if self._timer is not None:
            self._timer()
            self._timer = None
        self._last_emit = dt_util.utcnow()
        snapshot = self.usage_snapshot()
        for listener in list(self._listeners):
            try:
                listener(snapshot)
            except Exception:
                _LOGGER.exception("Usage listener failed")

    def usage_snapshot(
        self,
        rotations: list[Rotation] | None = None,
        frames: int = 0,
    ) -> dict[str, Any]:
        """Return the usage object the panel shows.

        shortcut: rotations and frames are accepted for the caller's convenience but
        the projection uses the observed rate only, wire them in if a forecast of
        planned rotations is wanted.
        """
        return build_usage_snapshot(self)

    def record_success(self, account: str | None = None, sent_at: datetime | None = None) -> None:
        """Note an accepted call: the token works, any upstream block is over.

        A call sent before the running block began says nothing about the block: it only
        refreshes the success stamp (``sent_at`` is when the call went out).
        """
        if account is not None:
            self._run_successes.add(account)
            self._successes[account] = dt_util.utcnow()
        if (
            sent_at is not None
            and self._blocked_at is not None
            and sent_at <= self._blocked_at
            and self.blocked_for() is not None
        ):
            self._store.async_delay_save(self._data, SAVE_DELAY)
            return
        changed = self._blocked_until is not None or self._first_401_at is not None
        self._first_401_at = None
        self._blocked_until = None
        self._refusals = 0
        if account is not None or changed:
            self._store.async_delay_save(self._data, SAVE_DELAY)
        if changed:
            self._notify(force=True)

    def token_trusted(self, account: str | None) -> bool:
        """Return True when this token worked in this run or within ``TRUSTED_FOR``.

        Heavy use today counts as well: the calls behind it were accepted.
        """
        share = min(self._share, self._saved_share or self._share)
        if account is not None:
            if account in self._run_successes:
                return True
            last = self._successes.get(account)
            if last is not None and dt_util.utcnow() - last <= TRUSTED_FOR:
                return True
        return self.used_today() > share * HEAVY_FRACTION

    def block_window_end(self, since: datetime) -> datetime:
        """Return when a 401 that started at ``since`` can no longer be the day limit."""
        local = dt_util.as_local(since)
        return dt_util.start_of_local_day(local.date() + timedelta(days=1)) + BLOCK_BUFFER

    async def async_record_401(self, account: str | None = None) -> ApiError:
        """Decide what a 401 means and return the error to raise.

        SwitchBot answers 401 at the account limit too. For a token that worked recently
        the 401 blocks the account until the limit resets (an ``ApiLimitError``); a 401 that
        outlives that window, or one for a token that never worked, is a real auth error.
        """
        await self._load()
        now = dt_util.utcnow()
        if not self.token_trusted(account):
            return ApiAuthError("SwitchBot rejected the token or signature")
        if self._first_401_at is None:
            self._first_401_at = now
        elif now >= self.block_window_end(self._first_401_at):
            return ApiAuthError("SwitchBot still rejects the token after the limit reset")
        return ApiLimitError(self.note_upstream_refusal("401", None))

    def note_upstream_refusal(self, kind: str, retry_after: float | None) -> float:
        """Block requests locally after SwitchBot refused the account; return the wait in s.

        The wait is the Retry-After header when given, else 15 min, 1 h, then until local
        midnight plus a buffer. Status, confirm and command calls are refused until then.
        """
        now = dt_util.utcnow()
        if (left := self.blocked_for()) is not None and self._blocked_until is not None:
            # Sent before the block began (acquire refuses new calls): not a new refusal, so
            # the ladder stays put; only a longer Retry-After moves the end.
            if (
                retry_after is not None
                and now + timedelta(seconds=retry_after) > self._blocked_until
            ):
                self._blocked_until = now + timedelta(seconds=retry_after)
                self._store.async_delay_save(self._data, SAVE_DELAY)
                self._notify(force=True)
                return retry_after
            return left
        self._refusals += 1
        if retry_after is not None and retry_after > 0:
            until = now + timedelta(seconds=retry_after)
        elif self._refusals <= len(REFUSAL_STEPS):
            until = now + REFUSAL_STEPS[self._refusals - 1]
        else:
            until = self.block_window_end(self._first_401_at or now)
        self._blocked_until = until
        self._blocked_at = now
        _LOGGER.warning(
            "SwitchBot refused the account (%s), no requests until %s", kind, until.isoformat()
        )
        self._store.async_delay_save(self._data, SAVE_DELAY)
        self._notify(force=True)
        return (until - now).total_seconds()

    def blocked_for(self) -> float | None:
        """Return the seconds left of an upstream block, None when not blocked."""
        if self._blocked_until is None:
            return None
        left = (self._blocked_until - dt_util.utcnow()).total_seconds()
        return left if left > 0 else None

    def heavy_use(self) -> bool:
        """Return True when today's calls are past the heavy share of the budget."""
        return self.used_today() > self._share * HEAVY_FRACTION

    def used_today(self) -> int:
        """Return the calls counted since local midnight."""
        self._roll()
        return self._used

    @property
    def reserve(self) -> int:
        """Calls of the share kept back for commands."""
        return self._reserve

    def idle_interval(self) -> timedelta:
        """Return how often idle frames should be polled right now."""
        if self.used_today() > self._share * TIGHT_FRACTION:
            return INTERVAL_TIGHT
        if (
            self._last_activity is not None
            and dt_util.utcnow() - self._last_activity <= ACTIVE_WINDOW
        ):
            return INTERVAL_ACTIVE
        return INTERVAL_CALM
