"""Rotation scheduler: shuffles albums onto frames within windows, sleep and the budget."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import replace
from datetime import datetime, timedelta
import logging
import random
from typing import TYPE_CHECKING, Any

from homeassistant.const import STATE_ON
from homeassistant.core import CALLBACK_TYPE, HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .api.errors import ApiError
from .battery_runtime import (
    BASE_MIN_DWELL as MIN_DWELL,
    LOW_BATTERY,
    Estimate,
    min_dwell,
)
from .const import (
    DEFAULT_DAILY_SHARE,
    DOMAIN,
    EVENT_SLEEP_ENDED,
    EVENT_SLEEP_STARTED,
    PRIORITY_SCHEDULE,
)
from .models import (
    DeliveryPhase,
    LibraryImage,
    Orientation,
    Rotation,
    log_id,
    normalized,
    stored_dict,
)
from .scheduler_planning import PlanningMixin
from .scheduler_windows import (  # noqa: F401
    LOOKAHEAD,
    SOURCE,
    TICK_INTERVAL,
    AlbumSource,
    DeliveryQueueLike,
    _in_span,
    _minutes,
    _next_minute,
    fits_orientation,
    preferred_pool,
    validate,
    window_album,
    window_source,
)

if TYPE_CHECKING:
    from .places import Places
    from .sleep import SleepManager

_LOGGER = logging.getLogger(__name__)


class RotationScheduler(PlanningMixin):
    """Own all rotations of the account and feed the per-frame delivery queues."""

    # PLR0917: built in one place (setup) with named collaborators.
    def __init__(  # noqa: PLR0917
        self,
        hass: HomeAssistant,
        rotations_store: Store[dict[str, Any]],
        queues: dict[str, DeliveryQueueLike],
        library: AlbumSource,
        limiter: Any,
        places: Places,
        *,
        sleep: SleepManager,
        daily_share: int = DEFAULT_DAILY_SHARE,
        battery: Callable[[str], int | None] | None = None,
        runtime: Callable[[str], Estimate | None] | None = None,
        orientation: Callable[[str], Orientation | None] | None = None,
        rng: random.Random | None = None,
        step: Callable[[str], Awaitable[None]] | None = None,
        album_count: Callable[[str], int | None] | None = None,
        can_step: Callable[[str], bool] | None = None,
    ) -> None:
        """Wire the scheduler; call load() to restore rotations and start ticking."""
        self._hass = hass
        self._store = rotations_store
        self._queues = queues
        self._library = library
        self._limiter = limiter
        self._places = places
        self._sleep = sleep
        self._share = daily_share
        self._battery = battery or (lambda _device_id: None)
        # The forecast made without a plan: the battery dwell reads it.
        self._runtime = runtime or (lambda _device_id: None)
        # How a frame hangs now: a shuffle prefers pictures that hang the same way.
        self._orientation = orientation or (lambda _device_id: None)
        # OS entropy: a shuffle must not be predictable or fall into a seeded generator's habits.
        self._rng = rng or random.SystemRandom()
        # The frame's own next command (no upload), the pictures it holds (None when unknown)
        # and whether it can step at all.
        self._step_frame = step
        self._album_count = album_count or (lambda _device_id: None)
        self._can_step = can_step or (lambda _device_id: False)
        self._rotations: dict[str, Rotation] = {}
        self._played: dict[str, list[str]] = {}
        # Frame to the picture a rotation last chose for it (the queue adds hand sends).
        self._shown: dict[str, str] = {}
        self._last_run: dict[str, datetime] = {}
        self._paused: dict[str, datetime | None] = {}
        self._seen_manual: dict[str, datetime] = {}
        self._started = dt_util.utcnow()
        self._members: dict[str, list[str]] = {}
        # Sleep state per frame: when the sleep began, the wake minute and who claimed it.
        self._slept: dict[str, datetime] = {}
        self._wake: dict[str, tuple[datetime, dict[str, int]]] = {}
        self._woke: dict[str, datetime] = {}
        self._wake_sent: dict[str, set[str]] = {}
        # Rotation:frame to (delivery id, last run before it): a queued one is undone on sleep.
        self._pending: dict[str, tuple[str, datetime | None]] = {}
        # Counting caches, valid while the rotations, places and sleep stay as they were.
        self._rot_version = 0
        self._plan_cache: dict[tuple[Any, ...], int] = {}
        self._dead_cache: dict[tuple[str, str, int, int], bool] = {}
        self._own_cache: tuple[int, frozenset[str]] | None = None
        self._allowed_cache: dict[tuple[Any, ...], list[int]] = {}
        self._unsub: CALLBACK_TYPE | None = None
        self._listeners: list[CALLBACK_TYPE] = []

    @property
    def sleep(self) -> SleepManager:
        """Return the sleep manager this scheduler gates on."""
        return self._sleep

    # ------------------------------------------------------------ persistence

    async def load(self) -> None:
        """Restore rotations and run state, then start the minute tick."""
        data = stored_dict(await self._store.async_load(), self._store.key)
        self._rotations = {
            r["id"]: normalized(Rotation.from_dict(r)) for r in data.get("rotations", [])
        }
        self._played = {k: list(v) for k, v in data.get("played", {}).items()}
        # Older versions keyed the guard rotation:frame; fold those to the frame.
        self._shown = {k.rsplit(":", 1)[-1]: str(v) for k, v in data.get("shown", {}).items()}
        self._last_run = {k: datetime.fromisoformat(v) for k, v in data.get("last_run", {}).items()}
        # Older versions stored an open pause (no end) that nothing cleared: drop those.
        self._paused = {
            k: datetime.fromisoformat(v) for k, v in data.get("paused", {}).items() if v
        }
        self._started = dt_util.utcnow()
        await self._refresh_members()
        if self._unsub is None:
            self._unsub = async_track_time_interval(self._hass, self._on_tick, TICK_INTERVAL)

    def unload(self) -> None:
        """Stop ticking."""
        if self._unsub is not None:
            self._unsub()
            self._unsub = None

    async def _save(self) -> None:
        await self._store.async_save(
            {
                "rotations": [r.to_dict() for r in self._rotations.values()],
                "played": self._played,
                "shown": self._shown,
                "last_run": {k: v.isoformat() for k, v in self._last_run.items()},
                "paused": {k: v.isoformat() if v else None for k, v in self._paused.items()},
            }
        )

    async def _refresh_members(self) -> None:
        members = {p.id: [pl.device_id for pl in p.placements] for p in await self._places.list()}
        if members != self._members:
            self._members = members
            self._rot_version += 1
        await self._sleep.refresh_members()

    # ------------------------------------------------------------- public API

    def rotations(self) -> list[Rotation]:
        """Return all rotations."""
        return list(self._rotations.values())

    def rotation_for_frame(self, device_id: str) -> Rotation | None:
        """Return the rotation that targets exactly this frame (the entities edit it).

        The frame's own setting comes first, else the first frame rotation.
        """
        mine = [
            r
            for r in self._rotations.values()
            if r.target_type == "frame" and r.target_id == device_id
        ]
        return next((r for r in mine if r.replaces_place), mine[0] if mine else None)

    def async_add_listener(self, listener: CALLBACK_TYPE) -> CALLBACK_TYPE:
        """Call the listener after any rotation changed; return the unsubscribe."""
        self._listeners.append(listener)

        def remove() -> None:
            if listener in self._listeners:
                self._listeners.remove(listener)

        return remove

    def _changed(self) -> None:
        self._rot_version += 1
        for listener in list(self._listeners):
            listener()

    def set_share(self, share: int) -> None:
        """Use a new daily share for the budget check of later changes."""
        self._share = share

    async def upsert(self, rotation: Rotation) -> Rotation:
        """Validate, store and return a rotation; refuse it when it would exceed the budget."""
        validate(rotation)
        await self._refresh_members()
        candidate = {**self._rotations, rotation.id: rotation}
        # An own setting decides alone: it replaces every other rotation of that frame in this
        # very step, so the budget check sees the final state and no second one can exist.
        replaced = [
            r.id
            for r in self._rotations.values()
            if rotation.replaces_place
            and r.id != rotation.id
            and r.target_type == "frame"
            and r.target_id == rotation.target_id
        ]
        for rotation_id in replaced:
            del candidate[rotation_id]
        load = self._projection(candidate)
        if load["projected"] > load["limit"]:
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key="budget_exceeded",
                translation_placeholders={
                    "projected": str(load["projected"]),
                    "limit": str(load["limit"]),
                },
            )
        self._rotations = candidate
        # Enabling, editing or creating a rotation ends the pause a manual send put on its frames.
        if rotation.runs:
            for device_id in self._targets(rotation):
                self._paused.pop(device_id, None)
        for rotation_id in replaced:
            self._forget_run_state(rotation_id)
        await self._save()
        self._changed()
        return rotation

    def _forget_run_state(self, rotation_id: str) -> None:
        prefix = f"{rotation_id}:"
        self._last_run = {k: v for k, v in self._last_run.items() if not k.startswith(prefix)}
        self._played = {k: v for k, v in self._played.items() if not k.startswith(prefix)}

    def _projection(self, rotations: dict[str, Rotation]) -> dict[str, int]:
        """Estimate a day with these rotations: idle polls of every frame plus each rotation.

        The limit is the share minus the reserve kept for manual commands.
        """
        base = self._limiter.base_load(len(self._queues))
        # A wall rotation skips the frames that have an own setting, in this very candidate.
        own = self._own_frames(rotations)
        steps = sum(
            self._limiter.rotation_load([r], len(self._targets(r, own))) for r in rotations.values()
        )
        return {
            "projected": base + steps,
            "base_load": base,
            "limit": self._share - self._limiter.reserve,
        }

    async def preview(self, rotation: Rotation) -> dict[str, int]:
        """Return the day estimate with ``rotation`` added or replaced, without storing it."""
        await self._refresh_members()
        return self._projection({**self._rotations, rotation.id: rotation})

    async def delete(self, rotation_id: str) -> None:
        """Remove a rotation and its run state."""
        self._rotations.pop(rotation_id, None)
        self._forget_run_state(rotation_id)
        await self._save()
        self._changed()

    async def set_enabled(self, rotation_id: str, enabled: bool) -> None:
        """Switch a rotation on or off; enabling re-checks the budget."""
        rotation = self._rotations.get(rotation_id)
        if rotation is None:
            raise ServiceValidationError(f"Rotation {rotation_id} not found")
        await self.upsert(replace(rotation, enabled=enabled))

    async def pause_frame(self, device_id: str, until: datetime | None) -> None:
        """Pause rotations on a frame until `until`, or until resume_frame when None."""
        self._paused[device_id] = until
        await self._save()

    async def resume_frame(self, device_id: str) -> None:
        """End a pause."""
        if self._paused.pop(device_id, False) is not False:
            await self._save()

    def paused_until(self, device_id: str, now: datetime | None = None) -> datetime | None:
        """Return when a running pause of a frame ends, None when it is not paused."""
        until = self._paused.get(device_id)
        if until is None or dt_util.as_utc(until) <= dt_util.as_utc(now or dt_util.now()):
            return None
        return until

    async def manual_takeover(self, device_id: str, now: datetime | None = None) -> None:
        """Pause a frame after a manual send; the pause always ends by itself.

        It ends when the next window of a rotation opens, at the next wake of a sleeping frame,
        or, for a rotation without windows, when its interval after the manual picture is over.
        A frame no rotation drives is not paused.
        """
        now = dt_util.as_local(now or dt_util.now())
        wake = self._sleep.next_wake(device_id, now)
        starts: list[datetime] = []
        for r in self._rotations.values():
            if not r.runs or device_id not in self._targets(r):
                continue
            if r.windows:
                if (nxt := self._next_window_start(r, now)) is not None:
                    starts.append(nxt)
                if wake is not None:
                    starts.append(wake)
            else:
                due = now + self._dwell(r, device_id)
                starts.append(max(due, wake) if wake is not None else due)
        if starts:
            await self.pause_frame(device_id, min(starts))

    def next_runs(self) -> dict[str, datetime]:
        """Return the earliest next run per running rotation."""
        now = dt_util.as_local(dt_util.now())
        runs: dict[str, datetime] = {}
        for rotation in self._rotations.values():
            if not rotation.runs:
                continue
            times = [t for d in self._targets(rotation) if (t := self._next_run(rotation, d, now))]
            if times:
                runs[rotation.id] = min(times)
        return runs

    def next_run_for_frame(self, device_id: str) -> tuple[datetime, Rotation] | None:
        """Return the next image change a rotation plans for a frame, and that rotation."""
        now = dt_util.as_local(dt_util.now())
        best: tuple[datetime, Rotation] | None = None
        for rotation in self._rotations.values():
            if not rotation.runs or device_id not in self._targets(rotation):
                continue
            at = self._next_run(rotation, device_id, now)
            if at is not None and (best is None or at < best[0]):
                best = (at, rotation)
        return best

    # ---------------------------------------------------------------- helpers

    def _own_frames(self, rotations: dict[str, Rotation] | None = None) -> frozenset[str]:
        """Return the frames that have an own setting (a frame rotation that replaces its walls).

        Enabled or not, static or not: a paused own setting still decides alone.
        """
        if rotations is not None and rotations is not self._rotations:
            return frozenset(r.target_id for r in rotations.values() if r.replaces_place)
        if self._own_cache is None or self._own_cache[0] != self._rot_version:
            own = frozenset(r.target_id for r in self._rotations.values() if r.replaces_place)
            self._own_cache = (self._rot_version, own)
        return self._own_cache[1]

    def _targets(self, rotation: Rotation, own: frozenset[str] | None = None) -> list[str]:
        skip = self._own_frames() if own is None else own
        if rotation.target_type == "frame":
            # A frame with an own setting is driven by that one alone (e.g. a legacy rotation
            # that came in through an entity or service stays inert).
            if rotation.target_id in skip and not rotation.replaces_place:
                return []
            return [rotation.target_id]
        return [d for d in self._members.get(rotation.target_id, []) if d not in skip]

    def _dwell(self, rotation: Rotation, device_id: str) -> timedelta:
        battery = self._battery(device_id)
        factor = 2 if battery is not None and battery < LOW_BATTERY else 1
        dwell = max(timedelta(minutes=rotation.interval_minutes), MIN_DWELL * factor)
        est = self._runtime(device_id)
        if est is None:
            return dwell
        # The configured rate, never the throttled one: the dwell would feed back into itself.
        configured = 1440 / rotation.interval_minutes
        return max(dwell, min_dwell(est, battery, configured))

    def targets_of(self, rotation: Rotation) -> list[str]:
        """Return the frames a rotation drives."""
        return self._targets(rotation)

    def dwell_of(self, rotation: Rotation, device_id: str) -> timedelta:
        """Return the least time between two image changes of a frame under a rotation."""
        return self._dwell(rotation, device_id)

    def _next_window_start(self, rotation: Rotation, now: datetime) -> datetime | None:
        """Return the next minute a window of the rotation opens."""
        step = now.replace(second=0, microsecond=0)
        previous = window_source(rotation, step) is not None
        for _ in range(int(LOOKAHEAD.total_seconds() // 60)):
            step = _next_minute(step)
            active = window_source(rotation, step) is not None
            if active and not previous:
                return step
            previous = active
        return None

    def _allowed(self, rotation: Rotation, now: datetime) -> bool:
        return window_source(rotation, now) is not None

    def _next_run(self, rotation: Rotation, device_id: str, now: datetime) -> datetime | None:
        # Arithmetic and comparisons run in UTC: aware datetimes sharing one zone subtract and
        # compare by wall clock, which is off by an hour across a DST switch.
        last = self._last_run.get(f"{rotation.id}:{device_id}")
        at = dt_util.as_utc(now)
        if last is not None:
            at = max(at, dt_util.as_utc(last) + self._dwell(rotation, device_id))
        if device_id in self._paused:
            until = self._paused[device_id]
            if until is None:
                return None
            at = max(at, dt_util.as_utc(until))
        at = at.replace(second=0, microsecond=0)
        # shortcut: minute scan, fine for a few rotations, upgrade if profiling shows it.
        for _ in range(int(LOOKAHEAD.total_seconds() // 60)):
            local = dt_util.as_local(at)
            if self._allowed(rotation, local) and not self._sleep.asleep(device_id, local):
                return local
            at += timedelta(minutes=1)
        return None

    async def _on_tick(self, now: datetime) -> None:
        await self.tick(now)

    # ------------------------------------------------------------------- tick

    async def tick(self, now: datetime | None = None) -> None:
        """Submit the next image to every frame whose rotation is due."""
        now = dt_util.as_local(now or dt_util.now())
        await self._refresh_members()
        await self._sleep.async_expire(now)
        rotations = sorted((r for r in self._rotations.values() if r.runs), key=lambda r: r.id)
        # Spot manual sends first, also outside windows, so the pause starts at the send.
        for rotation in rotations:
            for device_id in self._targets(rotation):
                if (queue := self._queues.get(device_id)) is not None:
                    await self._detect_manual(device_id, queue)
        await self._track_sleep(now, rotations)
        for rotation in rotations:
            if not self._allowed(rotation, now) or not self._condition_met(rotation):
                continue
            for device_id in self._targets(rotation):
                await self._run(rotation, device_id, now)
        self._finish_wakes(now)

    async def _track_sleep(self, now: datetime, rotations: list[Rotation]) -> None:
        """Notice frames that fell asleep or woke at this tick."""
        changed = False
        for device_id in self._queues:
            asleep = self._sleep.asleep(device_id, now)
            since = self._slept.get(device_id)
            if asleep and since is None:
                self._slept[device_id] = now
                changed = True
                await self._cancel_queued(device_id, now)
                reason = self._sleep.reason(device_id, now)
                self._hass.bus.async_fire(
                    EVENT_SLEEP_STARTED,
                    {
                        "device_id": device_id,
                        "reasons": list(reason.kinds) if reason else [],
                        "until": reason.until.isoformat() if reason and reason.until else None,
                    },
                )
            elif not asleep and since is not None:
                del self._slept[device_id]
                changed = True
                grid = {
                    r.id: self._grid_slots(r, device_id, since, now)
                    for r in rotations
                    if device_id in self._targets(r) and not self.never_runs(r, device_id)
                }
                self._wake[device_id] = (since, grid)
                self._woke[device_id] = now.replace(second=0, microsecond=0)
                self._wake_sent[device_id] = set()
        if changed:
            self._sleep.changed()

    async def _cancel_queued(self, device_id: str, now: datetime) -> None:
        """Undo the scheduled changes that still wait in the queue when the frame falls asleep.

        An upload already running finishes. The cancelled change gives its dwell back and
        counts as skipped.
        """
        queue = self._queues[device_id]
        queued = {d.id for d in queue.history() if d.phase is DeliveryPhase.QUEUED}
        for key, (delivery_id, previous) in list(self._pending.items()):
            if not key.endswith(f":{device_id}") or delivery_id not in queued:
                continue
            if await queue.cancel(delivery_id, error="asleep"):
                del self._pending[key]
                if previous is None:
                    self._last_run.pop(key, None)
                else:
                    self._last_run[key] = previous
                self._sleep.record_skipped(device_id, now.date(), 1)
                await self._save()

    def _grid_slots(
        self, rotation: Rotation, device_id: str, start: datetime, end: datetime
    ) -> int:
        """Count the slots of the uninterrupted grid `last + k * dwell` in [start, end].

        Only slots inside the rotation's windows count, and none while the frame is paused or
        the only-when entity is off.
        """
        if device_id in self._paused or not self._condition_met(rotation):
            return 0
        dwell = self._dwell(rotation, device_id)
        last = self._last_run.get(f"{rotation.id}:{device_id}")
        anchor = dt_util.as_utc(last if last is not None else start).replace(
            second=0, microsecond=0
        )
        first = dt_util.as_utc(start).replace(second=0, microsecond=0)
        stop = dt_util.as_utc(end).replace(second=0, microsecond=0)
        # The grid begins one dwell after the last run, or at the start without one.
        k = max(1 if last is not None else 0, -((anchor - first) // dwell))
        count = 0
        slot = anchor + dwell * k
        while slot <= stop:
            if window_source(rotation, dt_util.as_local(slot)) is not None:
                count += 1
            slot += dwell
        return count

    def _finish_wakes(self, now: datetime) -> None:
        """Count what each frame that woke at this tick skipped, and tell the world."""
        for device_id, (since, grid) in list(self._wake.items()):
            sent = self._wake_sent.pop(device_id, set())
            skipped = sum(
                max(0, n - (1 if rotation_id in sent else 0)) for rotation_id, n in grid.items()
            )
            self._sleep.record_skipped(device_id, now.date(), skipped)
            self._hass.bus.async_fire(
                EVENT_SLEEP_ENDED,
                {
                    "device_id": device_id,
                    "slept_from": dt_util.as_utc(since).isoformat(),
                    "skipped": skipped,
                    "wake_change": bool(sent),
                },
            )
            del self._wake[device_id]

    def _condition_met(self, rotation: Rotation) -> bool:
        """Return True without an only-when entity, else only while its state is "on".

        Off, unknown, unavailable or a missing entity hold the rotation; the first tick after
        the entity turns on runs it again (its dwell still applies).
        """
        if rotation.only_when is None:
            return True
        state = self._hass.states.get(rotation.only_when)
        return state is not None and state.state == STATE_ON

    async def _detect_manual(self, device_id: str, queue: DeliveryQueueLike) -> None:
        """Pause the frame when a non-schedule delivery appeared since we last looked."""
        deliveries = [d for d in [queue.current(), *queue.history()] if d is not None]
        manual = [d.created_at for d in deliveries if d.source != SOURCE]
        if manual and max(manual) > self._seen_manual.get(device_id, self._started):
            self._seen_manual[device_id] = max(manual)
            await self.manual_takeover(device_id, max(manual))

    async def _due(
        self, rotation: Rotation, device_id: str, now: datetime, queue: DeliveryQueueLike
    ) -> bool:
        """Return True when nothing holds the rotation back on this frame now.

        Not while the frame is paused, asleep (`_last_run` stays, so the dwell is over once
        awake) or inside its dwell, and for a step not while it cannot step.
        """
        if device_id in self._paused:
            until = self._paused[device_id]
            if until is None or dt_util.as_utc(now) < dt_util.as_utc(until):
                return False
            await self.resume_frame(device_id)
        if self._sleep.asleep(device_id, now):
            return False
        last = self._last_run.get(f"{rotation.id}:{device_id}")
        # Elapsed time in UTC: a same-zone subtraction would use wall clock across DST.
        if last is not None and dt_util.as_utc(now) - dt_util.as_utc(last) < self._dwell(
            rotation, device_id
        ):
            return False
        if rotation.source == "frame":
            return window_source(rotation, now) is not None and self._can_step_now(device_id, queue)
        return True

    async def _run(self, rotation: Rotation, device_id: str, now: datetime) -> None:
        queue = self._queues.get(device_id)
        if queue is None or not await self._due(rotation, device_id, now, queue):
            return
        key = f"{rotation.id}:{device_id}"
        stepping = rotation.source == "frame"
        image_id = None if stepping else await self._pick(rotation, now, device_id)
        if image_id is None and not stepping:
            return
        minute = now.replace(second=0, microsecond=0)
        previous = self._last_run.get(key)
        # One change per frame at wake: the first rotation claims it, the rest restart their dwell.
        at_wake = self._woke.get(device_id) == minute and device_id in self._wake_sent
        if at_wake and self._wake_sent[device_id]:
            self._last_run[key] = now
            await self._save()
            return
        # A failed submit or step still counts as a run so a budget problem is not retried
        # every minute.
        self._last_run[key] = now
        await self._save()
        if stepping:
            if await self._step(device_id) and at_wake:
                self._wake_sent[device_id].add(rotation.id)
            return
        assert image_id is not None
        try:
            delivery = await queue.submit(image_id, priority=PRIORITY_SCHEDULE, source=SOURCE)
            self._pending[key] = (delivery.id, previous)
            if at_wake:
                self._wake_sent[device_id].add(rotation.id)
        except HomeAssistantError as err:
            _LOGGER.warning(
                "Rotation %s could not queue an image for %s: %s",
                rotation.id,
                log_id(device_id),
                err,
            )

    def _can_step_now(self, device_id: str, queue: DeliveryQueueLike) -> bool:
        """Return True when the frame can step to its next picture now.

        Not while a delivery is in flight (a step never races an upload, the next tick
        retries), not when the frame's pictures are known to be fewer than two, not
        without the next command.
        """
        if self._step_frame is None or not self._can_step(device_id):
            return False
        if queue.current() is not None:
            return False
        count = self._album_count(device_id)
        return count is None or count >= 2

    async def _step(self, device_id: str) -> bool:
        """Send the frame's next command; return False (after a warning) when it failed."""
        assert self._step_frame is not None
        try:
            await self._step_frame(device_id)
        except (HomeAssistantError, ApiError) as err:
            _LOGGER.warning(
                "Rotation could not step %s to its next picture: %s", log_id(device_id), err
            )
            return False
        return True

    async def _pool(
        self, rotation: Rotation, now: datetime, device_id: str
    ) -> tuple[str, list[str], dict[str, LibraryImage]] | None:
        """Return (played key, album order, live images) of what the rotation draws from now.

        The order holds every picture id of the source in play order, trashed or missing ones
        included, so an in-order walk keeps its place when the last shown one is gone. The
        images are the live ones only. None outside the windows and when nothing is left.
        """
        active = window_source(rotation, now)
        if active is None:
            return None
        kind, album_ids = active
        images: dict[str, LibraryImage] = {}
        if kind == "library":
            order = []
            for image in await self._library.live_images():
                images[image.id] = image
                order.append(image.id)
            key = f"{rotation.id}:library"
        else:
            by_id = {a.id: a for a in await self._library.albums()}
            order = list(
                dict.fromkeys(i for a in album_ids if a in by_id for i in by_id[a].image_ids)
            )
            for image_id in order:
                try:
                    image = await self._library.get(image_id)
                except HomeAssistantError:
                    continue
                if image.trashed_at is None:
                    images[image_id] = image
            # One album keeps the key an older version used, so a round continues.
            single = len(album_ids) == 1
            key = f"{rotation.id}:{album_ids[0] if single else 'albums'}"
        return (key, order, images) if images else None

    def _delivered(self, device_id: str) -> str | None:
        """Return the picture the frame's newest delivery put on it (None when unknown)."""
        queue = self._queues.get(device_id)
        if queue is None:
            return None
        sent = [
            d
            for d in [queue.current(), *queue.history()]
            if d is not None
            and d.phase
            not in (DeliveryPhase.FAILED, DeliveryPhase.CANCELLED, DeliveryPhase.EXPIRED)
        ]
        return max(sent, key=lambda d: d.created_at).image_id if sent else None

    async def _pick(self, rotation: Rotation, now: datetime, device_id: str) -> str | None:
        pool = await self._pool(rotation, now, device_id)
        if pool is None:
            return None
        key, order, images = pool
        ids = [i for i in order if i in images]
        delivered = self._delivered(device_id)
        # What the frame shows now: the newest delivery, else the last pick for it.
        on_frame = delivered or self._shown.get(device_id)
        if rotation.order == "sequential":
            # The owner's own order wins over the frame's orientation.
            # Locate the last shown image in the full order, so a trashed or missing
            # image keeps its position and the walk continues after it.
            history = self._played.get(key) or []
            chosen = ids[0]
            if history and (last := history[-1]) in order:
                start = order.index(last)
                chosen = next(
                    (
                        order[(start + step) % len(order)]
                        for step in range(1, len(order) + 1)
                        if order[(start + step) % len(order)] in images
                        # A hand send or another rotation may have put the next one there already.
                        and (len(ids) < 2 or order[(start + step) % len(order)] != on_frame)
                    ),
                    ids[0],
                )
            self._played[key] = [chosen]
            self._shown[device_id] = chosen
            return chosen
        orientation = self._orientation(device_id)
        if orientation is not None:
            fitting = preferred_pool(
                [(i, images[i].width, images[i].height) for i in ids], orientation
            )
            if len(fitting) < len(ids):
                # A round over the fitting pictures: the other orientation keeps its own round.
                ids = fitting
                key = f"{key}:{orientation}"
        played = [i for i in self._played.get(key, []) if i in ids]
        remaining = [i for i in ids if i not in played]
        # The round's last picture and the picture this frame got last stay out of the next draw.
        # The round is shared by every frame of a wall, so the second guard is per frame and holds
        # across rounds, orientation rounds and pool changes.
        # Whatever put the picture there counts: another rotation or a hand send shows in the queue.
        shown = {self._shown.get(device_id), delivered}
        avoid = set(shown)
        if not remaining:
            # Source exhausted: a new round that does not open with the last one's picture.
            avoid.add(played[-1] if played else None)
            remaining = ids
            played = []
        candidates = [i for i in remaining if i not in avoid]
        if not candidates:
            # Only avoided pictures are left: an early repeat of another one (left out of the
            # round's list) beats a direct repeat. Then only what the frame shows is excluded.
            # A pool of one repeats.
            candidates = (
                [i for i in ids if i not in shown] or [i for i in ids if i != on_frame] or ids
            )
        chosen = self._rng.choice(candidates)
        self._played[key] = [*played, chosen] if chosen not in played else played
        self._shown[device_id] = chosen
        return chosen
