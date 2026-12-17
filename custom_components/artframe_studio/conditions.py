"""The "only when" conditions of a slideshow: who is home and which switches are on.

The engine reads Home Assistant's states and holds nothing but the moment every counted person
began to be away, so a restart neither ends nor restarts the 15 minutes. Whether a slideshow runs
is asked on demand (`holds`); the state listeners only notice when that answer changes, to wake
the scheduler (and the panel) at once instead of at the next minute.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import datetime
import logging
from typing import Any

from homeassistant.const import (
    EVENT_HOMEASSISTANT_STARTED,
    STATE_UNAVAILABLE,
    STATE_UNKNOWN,
)
from homeassistant.core import CALLBACK_TYPE, CoreState, Event, HomeAssistant, State, callback
from homeassistant.helpers.event import (
    async_track_point_in_utc_time,
    async_track_state_change_event,
)
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import AWAY_AFTER
from .models_schedule import Condition, Rotation
from .serializable import Serializable
from .store_data import stored_dict

_LOGGER = logging.getLogger(__name__)

# A person in one of these states counts as home: a broken tracker never stops a frame.
HOME_LIKE = ("home", STATE_UNKNOWN, STATE_UNAVAILABLE)


@dataclass(frozen=True, slots=True)
class ConditionStatus(Serializable):
    """How one condition of a rotation stands; `index` is its place in the rotation's list."""

    index: int
    holds: bool
    # The entity is not in Home Assistant's state machine although Home Assistant has started.
    broken: bool = False
    # Presence only: the names of the counted persons that are home now.
    detail: list[str] | None = None


@dataclass(frozen=True, slots=True)
class RotationStatus(Serializable):
    """Whether the conditions of a rotation let it run now, and each condition's part in it."""

    holds: bool
    conditions: list[ConditionStatus] = field(default_factory=list)


def selection_key(persons: Iterable[str]) -> str:
    """Return the key of a person selection: "*" for every person, else the sorted ids."""
    return ",".join(sorted(set(persons))) or "*"


class ConditionEngine:
    """Answer whether the conditions of a rotation hold, and tell when that changes."""

    def __init__(
        self,
        hass: HomeAssistant,
        store: Store[dict[str, Any]],
        on_change: Callable[[set[str]], None],
    ) -> None:
        """Wire the engine; call `async_load` before `watch`.

        `on_change` gets the ids of the rotations whose conditions began to hold.
        """
        self._hass = hass
        self._store = store
        self.on_change = on_change
        # Called when a kept person selection (nobody home) began or ended to be away.
        self.on_presence: Callable[[], None] = lambda: None
        self._away_seen: dict[str, bool] = {}
        # Selection key to the instant every counted person had been away since.
        self._away_since: dict[str, datetime] = {}
        # Home Assistant has started: before that a missing entity is not yet known, not broken.
        self._started = False
        self._watched: list[Rotation] = []
        # The person selections whose away period is kept, by selection key.
        self._sets: dict[str, list[str]] = {}
        self._extra: dict[str, list[str]] = {}
        self._seen: dict[str, RotationStatus] = {}
        self._listeners: list[CALLBACK_TYPE] = []
        self._unsub_start: CALLBACK_TYPE | None = None
        self._unsub_states: CALLBACK_TYPE | None = None
        self._timers: dict[str, CALLBACK_TYPE] = {}

    async def async_load(self) -> None:
        """Read the stored away periods; begin to evaluate once Home Assistant has started."""
        data = stored_dict(await self._store.async_load(), self._store.key)
        for key, value in stored_dict(data.get("away_since"), self._store.key).items():
            try:
                self._away_since[key] = dt_util.as_utc(datetime.fromisoformat(value))
            except TypeError, ValueError:
                _LOGGER.warning("Ignoring the stored away time %r of %s", value, key)
        if self._hass.state is CoreState.running:
            self._started = True
        else:
            self._unsub_start = self._hass.bus.async_listen_once(
                EVENT_HOMEASSISTANT_STARTED, self._on_started
            )

    @callback
    def _on_started(self, _event: Event) -> None:
        # Home Assistant dropped this once listener itself: unload must not remove it again.
        self._unsub_start = None
        self._started = True
        self._refresh()

    def async_add_listener(self, listener: CALLBACK_TYPE) -> CALLBACK_TYPE:
        """Call the listener whenever any watched rotation's status changed; return the remove."""
        self._listeners.append(listener)

        def remove() -> None:
            if listener in self._listeners:
                self._listeners.remove(listener)

        return remove

    def unload(self) -> None:
        """Stop listening to states and cancel the away timers."""
        self._drop_state_listener()
        if self._unsub_start is not None:
            self._unsub_start()
            self._unsub_start = None
        for cancel in self._timers.values():
            cancel()
        self._timers.clear()
        self._listeners.clear()

    # ----------------------------------------------------------------- watching

    def watch(
        self, rotations: Iterable[Rotation], presence_sets: Iterable[list[str]] | None = None
    ) -> None:
        """Listen for the entities of every running rotation with conditions, and for persons.

        `presence_sets` are further person selections whose away time is kept (the nobody home
        pause of the sleep manager); None keeps the ones of the last call.
        """
        self._watched = [r for r in rotations if r.runs and r.conditions]
        if presence_sets is not None:
            self._extra = {selection_key(p): list(p) for p in presence_sets}
        self._sets = {
            **self._extra,
            **{
                selection_key(c.persons): c.persons
                for r in self._watched
                for c in r.conditions
                if c.kind == "presence" and c.state == "away"
            },
        }
        self._drop_state_listener()
        ids = {c.entity_id for r in self._watched for c in r.conditions if c.entity_id}
        # shortcut: a person created after this call is noticed at the next one, upgrade to a
        # domain listener if a new person must count at once.
        ids.update(self._hass.states.async_entity_ids("person"))
        if ids:
            self._unsub_states = async_track_state_change_event(
                self._hass, sorted(ids), self._on_state
            )
        self._sync_away()
        self._seen = {r.id: self.status(r) for r in self._watched}
        self._away_seen = self._kept_away()

    def watch_presence(self, presence_sets: Iterable[list[str]]) -> None:
        """Keep the away time of further person selections; the watched rotations stay."""
        self.watch(self._watched, presence_sets)

    def _kept_away(self) -> dict[str, bool]:
        return {key: self.presence_away(persons) for key, persons in self._extra.items()}

    def _drop_state_listener(self) -> None:
        if self._unsub_states is not None:
            self._unsub_states()
            self._unsub_states = None

    @callback
    def _on_state(self, _event: Event[Any]) -> None:
        self._refresh()

    def _refresh(self) -> None:
        """Evaluate again: update the away periods, tell the listeners, wake the scheduler."""
        self._sync_away()
        now = {r.id: self.status(r) for r in self._watched}
        became = {i for i, s in now.items() if s.holds and self._seen.get(i, s).holds is False}
        changed = now != self._seen
        self._seen = now
        if changed:
            for listener in list(self._listeners):
                listener()
        if (away := self._kept_away()) != self._away_seen:
            self._away_seen = away
            self.on_presence()
        if became:
            self.on_change(became)

    # ------------------------------------------------------------------ persons

    def _counted(self, persons: list[str]) -> list[State]:
        """Return the states of the persons that count: the selected ones that still exist.

        Without a selection, or when none of the selected persons is left, every person counts.
        """
        chosen = [s for p in persons if (s := self._hass.states.get(p)) is not None]
        return chosen or self._hass.states.async_all("person")

    def _home(self, persons: list[str]) -> bool:
        counted = self._counted(persons)
        return not counted or any(s.state in HOME_LIKE for s in counted)

    def presence_away(self, persons: list[str]) -> bool:
        """Return True when every counted person has been away for 15 minutes without a break."""
        since = self._away_since.get(selection_key(persons))
        return (
            self._started
            and since is not None
            and not self._home(persons)
            and dt_util.utcnow() - since >= AWAY_AFTER
        )

    def away_since(self, persons: list[str]) -> datetime | None:
        """Return when every counted person of a selection began to be away, else None."""
        return self._away_since.get(selection_key(persons))

    def _sync_away(self) -> None:
        """Start or end the away period of each watched selection, and time the 15 minutes."""
        if not self._started:
            return
        now = dt_util.utcnow()
        before = dict(self._away_since)
        for key, persons in self._sets.items():
            if self._home(persons):
                self._away_since.pop(key, None)
            else:
                self._away_since.setdefault(key, now)
        for key in set(self._away_since) - self._sets.keys():
            del self._away_since[key]
        for key in set(self._timers) - self._away_since.keys():
            self._timers.pop(key)()
        for key, since in self._away_since.items():
            if key not in self._timers and since + AWAY_AFTER > now:
                self._timers[key] = async_track_point_in_utc_time(
                    self._hass, self._on_timer(key), since + AWAY_AFTER
                )
        if before != self._away_since:
            self._hass.async_create_task(
                self._store.async_save(
                    {"away_since": {k: v.isoformat() for k, v in self._away_since.items()}}
                ),
                eager_start=True,
            )

    def _on_timer(self, key: str) -> Callable[[datetime], None]:
        @callback
        def fired(_now: datetime) -> None:
            self._timers.pop(key, None)
            self._refresh()

        return fired

    # ------------------------------------------------------------------- status

    def holds(self, rotation: Rotation) -> bool:
        """Return True when every condition of the rotation holds (its rules are not looked at)."""
        return self.status(rotation).holds

    def status(self, rotation: Rotation) -> RotationStatus:
        """Return how the conditions of a rotation stand now; one that does not run holds none."""
        if not rotation.runs:
            return RotationStatus(holds=False)
        conditions = [self._condition(i, c) for i, c in enumerate(rotation.conditions)]
        return RotationStatus(holds=all(c.holds for c in conditions), conditions=conditions)

    def _condition(self, index: int, condition: Condition) -> ConditionStatus:
        if condition.kind == "presence":
            counted = self._counted(condition.persons)
            at_home = sorted(
                s.name for s in counted if s.state == "home"
            )  # the names read "Alex", not an id
            holds = (
                self._home(condition.persons)
                if condition.state == "home"
                else self.presence_away(condition.persons)
            )
            return ConditionStatus(index, holds, detail=at_home)
        state = self._hass.states.get(condition.entity_id or "")
        if state is None:
            return ConditionStatus(index, holds=False, broken=self._started)
        return ConditionStatus(index, holds=state.state == condition.state)
