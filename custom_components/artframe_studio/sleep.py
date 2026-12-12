"""Sleep: frames that get no scheduled change while a plan, an away date or a hold says so.

Sleep never sends anything to SwitchBot, it only withholds the changes the scheduler would
make. Three sources put a frame to sleep and they combine
by union: a plan (weekly windows), an away hold (until a return date) and an open hold.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, replace
from datetime import date, datetime, timedelta
import itertools
import logging
from typing import TYPE_CHECKING, Any, Literal

from homeassistant.core import CALLBACK_TYPE, HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import DOMAIN
from .models import SleepHold, SleepPlan, stored_dict
from .scheduler_windows import LOOKAHEAD, _minutes, _next_minute
from .sleep_windows import sleep_window_covers, validate_window

if TYPE_CHECKING:
    from .places import Places

_LOGGER = logging.getLogger(__name__)

# The longest an away hold may run.
MAX_HOLD = timedelta(days=365)
# Skipped counts are kept this many days.
KEEP_SKIPPED_DAYS = 90

type Target = tuple[Literal["home", "place", "frame"], str | None]
type SleepKind = Literal["plan", "away", "hold"]

HOME: Target = ("home", None)
KIND_ORDER: tuple[SleepKind, ...] = ("away", "hold", "plan")


@dataclass(frozen=True, slots=True)
class SleepReason:
    """Why a frame sleeps now: every active source, and the first instant none of them holds it."""

    kinds: tuple[SleepKind, ...]
    plan_ids: tuple[str, ...]
    # None for an open hold or when the wake lies beyond the scan range.
    until: datetime | None


class SleepManager:
    """Own the sleep plans, holds and skipped counts, and answer who sleeps when."""

    def __init__(
        self,
        hass: HomeAssistant,
        store: Store[dict[str, Any]],
        rotations_store: Store[dict[str, Any]],
        places: Places,
        frames: Callable[[], Iterable[str]],
    ) -> None:
        """Wire the manager; call async_load() before the scheduler loads."""
        self._hass = hass
        self._store = store
        self._rotations_store = rotations_store
        self._places = places
        self._frames = frames
        self._plans: dict[str, SleepPlan] = {}
        self._holds: dict[str, SleepHold] = {}
        self._skipped: dict[str, dict[str, int]] = {}
        self._members: dict[str, set[str]] = {}
        self._listeners: list[CALLBACK_TYPE] = []
        self._counter = itertools.count(1)
        # Bumped on every change: caches of the scheduler and of next_wake key on it.
        self.version = 0
        self._wake_cache: dict[tuple[str, datetime, int], datetime | None] = {}
        # Plans made from old quiet hours by this start, for the "widened" repair.
        self.migrated: list[SleepPlan] = []

    # ------------------------------------------------------------ persistence

    async def async_load(self) -> None:
        """Restore plans, holds and counts; migrate old quiet hours once."""
        data = stored_dict(await self._store.async_load(), self._store.key)
        self._plans = {p["id"]: SleepPlan.from_dict(p) for p in data.get("plans", [])}
        self._holds = {h["id"]: SleepHold.from_dict(h) for h in data.get("holds", [])}
        self._skipped = {k: dict(v) for k, v in data.get("skipped", {}).items()}
        if not data.get("migrated_quiet_hours"):
            await self._migrate_quiet_hours()
        await self.refresh_members()
        self._bump()

    def _data(self) -> dict[str, Any]:
        return {
            "migrated_quiet_hours": True,
            "plans": [p.to_dict() for p in self._plans.values()],
            "holds": [h.to_dict() for h in self._holds.values()],
            "skipped": self._skipped,
        }

    async def _save(self) -> None:
        await self._store.async_save(self._data())

    async def async_flush(self) -> None:
        """Write the skipped-change counters now (before a backup and on unload)."""
        await self._save()

    async def _migrate_quiet_hours(self) -> None:
        """Turn each rotation's old quiet hours into its own plan, once.

        Equal times were inert in the old helper (never true), so they create no plan: copying
        them would turn them into 24 hours of sleep. A disabled rotation's plan starts
        disabled, because a disabled rotation's quiet hours did nothing and must not silence
        other rotations through the union.
        """
        raw = stored_dict(await self._rotations_store.async_load(), self._rotations_store.key)
        self.migrated = []
        for rotation in raw.get("rotations", []):
            quiet = rotation.get("quiet_hours")
            if not quiet:
                continue
            try:
                start, end = (_minutes(v) for v in quiet)
            except ServiceValidationError, ValueError:
                _LOGGER.info("Invalid quiet hours of rotation %s are not migrated", rotation["id"])
                continue
            if start == end:
                _LOGGER.info(
                    "Equal quiet hours %s of rotation %s were inert and are not migrated",
                    quiet[0],
                    rotation["id"],
                )
                continue
            plan = SleepPlan(
                id=f"quiet_{rotation['id']}",
                name=None,
                origin_rotation_id=rotation["id"],
                target_type=rotation["target_type"],
                target_id=rotation["target_id"],
                windows=[
                    {
                        "days": list(range(7)),
                        "start": f"{start // 60:02d}:{start % 60:02d}",
                        "end": f"{end // 60:02d}:{end % 60:02d}",
                    }
                ],
                enabled=bool(rotation.get("enabled", True)),
            )
            self._plans[plan.id] = plan
            self.migrated.append(plan)
        # Saved with the flag before anything else can change the plans.
        await self._save()

    # --------------------------------------------------------------- listeners

    def async_add_listener(self, listener: CALLBACK_TYPE) -> CALLBACK_TYPE:
        """Call the listener after any change; return the unsubscribe."""
        self._listeners.append(listener)

        def remove() -> None:
            if listener in self._listeners:
                self._listeners.remove(listener)

        return remove

    def _bump(self) -> None:
        self.version = next(self._counter)
        self._wake_cache.clear()

    def changed(self) -> None:
        """Tell the listeners that who sleeps may have changed (the scheduler calls this)."""
        self._bump()
        for listener in list(self._listeners):
            listener()

    async def refresh_members(self) -> None:
        """Read which frames sit on which place, live like the scheduler does."""
        members = {p.id: {pl.device_id for pl in p.placements} for p in await self._places.list()}
        if members != self._members:
            self._members = members
            self._bump()

    # ------------------------------------------------------------------ reads

    def plans(self) -> list[SleepPlan]:
        """Return all plans."""
        return list(self._plans.values())

    def holds(self) -> list[SleepHold]:
        """Return all holds."""
        return list(self._holds.values())

    def frames_of(self, target: Target) -> set[str]:
        """Return the frames a target reaches."""
        kind, target_id = target
        if kind == "home":
            return set(self._frames())
        if kind == "place":
            return set(self._members.get(target_id or "", ()))
        return {target_id} if target_id else set()

    def _reaches(self, target: Target, device_id: str) -> bool:
        kind, target_id = target
        if kind == "home":
            return True
        if kind == "place":
            return device_id in self._members.get(target_id or "", ())
        return target_id == device_id

    def asleep(self, device_id: str, local: datetime, *, plans_only: bool = False) -> bool:
        """Return True while any enabled source that reaches the frame is active.

        `plans_only` ignores holds and away: they end, a plan repeats (never runs checks).
        """
        return bool(self._active(device_id, local, plans_only=plans_only))

    def _active(
        self, device_id: str, local: datetime, *, plans_only: bool = False
    ) -> list[tuple[SleepKind, str | None]]:
        instant = dt_util.as_utc(local)
        active: list[tuple[SleepKind, str | None]] = []
        for hold in () if plans_only else self._holds.values():
            if self._reaches((hold.target_type, hold.target_id), device_id) and (
                hold.until is None or instant < dt_util.as_utc(hold.until)
            ):
                active.append(("away" if hold.source == "away" else "hold", None))
        for plan in self._plans.values():
            if (
                plan.enabled
                and self._reaches((plan.target_type, plan.target_id), device_id)
                and any(sleep_window_covers(w, local) for w in plan.windows)
            ):
                active.append(("plan", plan.id))
        return active

    def reason(self, device_id: str, local: datetime) -> SleepReason | None:
        """Return why the frame sleeps at `local`, None while it is awake."""
        active = self._active(device_id, local)
        if not active:
            return None
        kinds = tuple(k for k in KIND_ORDER if any(a[0] == k for a in active))
        plan_ids = tuple(p for kind, p in active if kind == "plan" and p)
        return SleepReason(kinds, plan_ids, self.next_wake(device_id, local))

    def next_wake(self, device_id: str, local: datetime) -> datetime | None:
        """Return the first minute no source holds the frame, None for an open hold.

        Scans real minutes in UTC (a wall clock step would land in the hour a DST switch
        skips). None too when the frame is awake or the wake lies beyond the scan range.
        """
        if not self.asleep(device_id, local):
            return None
        key = (device_id, local.replace(second=0, microsecond=0), self.version)
        if key in self._wake_cache:
            return self._wake_cache[key]
        wake: datetime | None = None
        if not any(
            h.until is None and self._reaches((h.target_type, h.target_id), device_id)
            for h in self._holds.values()
        ):
            # shortcut: minute scan, fine for a few plans, upgrade if profiling shows it.
            step = local.replace(second=0, microsecond=0)
            for _ in range(int(LOOKAHEAD.total_seconds() // 60)):
                step = _next_minute(step)
                if not self.asleep(device_id, step):
                    wake = step
                    break
        self._wake_cache[key] = wake
        return wake

    def skipped(self, device_id: str, days: int = 7, today: date | None = None) -> int:
        """Return the changes sleep skipped on a frame in the last `days` days, today included."""
        today = today or dt_util.now().date()
        wanted = {(today - timedelta(days=i)).isoformat() for i in range(days)}
        return sum(n for d, n in self._skipped.get(device_id, {}).items() if d in wanted)

    # ------------------------------------------------------------------ plans

    async def upsert_plan(self, plan: SleepPlan) -> SleepPlan:
        """Validate and store a plan; plans with no window are valid and inert."""
        self.validate_plan(plan)
        self._plans[plan.id] = plan
        await self._save()
        self.changed()
        return plan

    def validate_plan(self, plan: SleepPlan) -> None:
        """Raise ServiceValidationError for a plan that cannot be stored."""
        for window in plan.windows:
            validate_window(window)
        if plan.target_type == "home":
            if plan.target_id is not None:
                raise ServiceValidationError("The whole home has no target id")
        elif not plan.target_id:
            raise ServiceValidationError(f"A {plan.target_type} plan needs a target id")

    async def delete_plan(self, plan_id: str) -> None:
        """Remove a plan."""
        if self._plans.pop(plan_id, None) is not None:
            await self._save()
            self.changed()

    async def set_plan_enabled(self, plan_id: str, enabled: bool) -> SleepPlan:
        """Switch a plan on or off."""
        plan = self._plans.get(plan_id)
        if plan is None:
            raise ServiceValidationError(f"Sleep plan {plan_id} not found")
        return await self.upsert_plan(replace(plan, enabled=enabled))

    @contextmanager
    def trial(self, plan: SleepPlan) -> Iterator[None]:
        """Treat the plan as stored while the block runs, without storing anything.

        The block must not await: everything that reads sleep is synchronous, so nothing
        else can see the trial plan.
        """
        self.validate_plan(plan)
        saved = self._plans
        self._plans = {**saved, plan.id: plan}
        self._bump()
        try:
            yield
        finally:
            self._plans = saved
            self._bump()

    # ------------------------------------------------------------------ holds

    async def add_hold(
        self,
        target: Target,
        until: datetime | None,
        source: Literal["away", "switch", "service"],
    ) -> SleepHold:
        """Put a target to sleep until `until` (open without one); replaces its own kind."""
        now = dt_util.utcnow()
        if until is not None:
            until = dt_util.as_utc(until)
            if until <= now:
                raise ServiceValidationError(
                    translation_domain=DOMAIN, translation_key="sleep_until_past"
                )
            if until - now > MAX_HOLD:
                raise ServiceValidationError(
                    translation_domain=DOMAIN, translation_key="sleep_until_far"
                )
        self._holds = {
            k: h
            for k, h in self._holds.items()
            if (h.target_type, h.target_id, h.source) != (target[0], target[1], source)
        }
        hold = SleepHold(
            id=f"{next(self._counter):x}{int(now.timestamp()):x}",
            target_type=target[0],
            target_id=target[1],
            until=until,
            source=source,
            created_at=now,
        )
        self._holds[hold.id] = hold
        await self._save()
        self.changed()
        return hold

    async def remove_holds(self, target: Target, source: str | None = None) -> int:
        """Remove the holds set exactly on this target, of one source or of all."""
        gone = [
            k
            for k, h in self._holds.items()
            if (h.target_type, h.target_id) == target and source in (None, h.source)
        ]
        return await self._drop(gone)

    async def wake(self, target: Target) -> int:
        """Remove every hold that reaches any frame of the target; plans stay."""
        frames = self.frames_of(target)
        gone = [
            k
            for k, h in self._holds.items()
            if frames & self.frames_of((h.target_type, h.target_id))
        ]
        return await self._drop(gone)

    async def async_expire(self, now: datetime) -> None:
        """Remove holds whose end has passed."""
        instant = dt_util.as_utc(now)
        await self._drop(
            [k for k, h in self._holds.items() if h.until and dt_util.as_utc(h.until) <= instant]
        )

    async def _drop(self, keys: list[str]) -> int:
        if keys:
            for key in keys:
                del self._holds[key]
            await self._save()
            self.changed()
        return len(keys)

    # --------------------------------------------------------------- counters

    def record_skipped(self, device_id: str, local_date: date, count: int) -> None:
        """Add skipped changes to a frame's day; saved with a delay."""
        if count <= 0:
            return
        days = self._skipped.setdefault(device_id, {})
        key = local_date.isoformat()
        days[key] = days.get(key, 0) + count
        for old in [
            d for d in days if d < (local_date - timedelta(days=KEEP_SKIPPED_DAYS)).isoformat()
        ]:
            del days[old]
        self._store.async_delay_save(self._data, 30)
