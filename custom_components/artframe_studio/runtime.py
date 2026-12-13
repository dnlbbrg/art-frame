"""Runtime of one loaded config entry, kept in ``entry.runtime_data``.

One dataclass carries everything a loaded entry owns: the API clients, the request
limiter, the library, places, the per-frame coordinators and delivery queues and the
rotation scheduler. Setup (``__init__``), the panel backend (websocket, http, media
source), entities, services and diagnostics all read this one shape.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from dataclasses import dataclass, field, replace
import inspect
import logging
from typing import TYPE_CHECKING, Any, Literal

from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.core import CoreState, HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .api.app import AppClient, token_key
from .api.errors import ApiAuthError, ApiError
from .api.limiter import RequestLimiter
from .api.openapi import OpenApiClient
from .battery_runtime import Estimate, estimate, generation
from .const import DEFAULT_DAILY_SHARE, DOMAIN
from .frame_specs import SIZE_CLASSES, colors_for, generation_of
from .models import MOUNTINGS, FrameInfo, Orientation, log_id, mounting_for, stored_dict
from .storage import VersionedStore

if TYPE_CHECKING:
    from .battery_store import BatteryReadings
    from .coordinator import FrameCoordinator
    from .delivery import DeliveryQueue
    from .frame_sync import FrameSync
    from .house import HouseWatcher, Resolved
    from .library import Library
    from .places import Places
    from .scheduler import RotationScheduler
    from .shown import ShownSinceStore

_LOGGER = logging.getLogger(__name__)

EDITABLE_FRAME_FIELDS = (
    "name",
    "mounting",
    "mat_percent",
    "contain_background",
    "size_class",
    "frame_color",
)

# Dispatcher signal: the panel backend and the services send SIGNAL_CHANGED(kind, detail)
# after a change of a collection, websocket subscribers push it to the panel. Detail for
# "images" is {"change": upsert|trashed|restored|deleted, "image_ids": [...]}, for
# "frames" optionally {"device_id": ...}; otherwise None.
SIGNAL_CHANGED = f"{DOMAIN}_changed"

# "frame_sync" carries {"device_id": ...}: that frame's copying into the library changed.
# "home" carries {"changed": [device_id, ...]}: floors, areas or labels changed, and these frames'
# name, room or labels with them.
ChangeKind = Literal[
    "images", "albums", "places", "frames", "rotations", "usage", "app_auth", "frame_sync", "home"
]
LibraryChange = Literal["upsert", "trashed", "restored", "deleted"]


def battery_generation(frame: FrameInfo) -> str | None:
    """Return "gen1" or "gen2" for the vendor battery figure, None for an unknown model."""
    return generation(frame.model) or (f"gen{frame.generation}" if frame.generation else None)


@dataclass(frozen=True, slots=True)
class FrameHandle:
    """The parts of one frame, read live from the runtime (settings may change)."""

    runtime: ArtFrameRuntime
    device_id: str

    @property
    def frame(self) -> FrameInfo:
        """Return the frame's current facts and settings."""
        return self.runtime.frames[self.device_id]

    @property
    def coordinator(self) -> FrameCoordinator:
        """Return the frame's status coordinator."""
        return self.runtime.coordinators[self.device_id]

    @property
    def queue(self) -> DeliveryQueue:
        """Return the frame's delivery queue."""
        return self.runtime.queues[self.device_id]


@dataclass
class ArtFrameRuntime:
    """Clients, stores and workers of a loaded entry."""

    limiter: RequestLimiter
    openapi: OpenApiClient
    app: AppClient | None
    library: Library
    places: Places
    frames: dict[str, FrameInfo]
    coordinators: dict[str, FrameCoordinator]
    queues: dict[str, DeliveryQueue]
    scheduler: RotationScheduler
    settings_store: Store[dict[str, dict[str, Any]]]
    app_store: Store[dict[str, Any]]
    app_tokens: dict[str, Any] = field(default_factory=dict)
    # Key of the app account in the token store (a hash of the email), "" without an account.
    app_key: str = ""
    daily_share: int = DEFAULT_DAILY_SHARE
    # The app login was rejected (repair issue app_auth_failed); albums stay off.
    app_auth_failed: bool = False
    # App email the client was built with (a change needs a reload).
    app_email: str | None = None
    # When each frame's reported image began; saved with a delay like the limiter.
    shown: ShownSinceStore | None = None
    # Battery levels and refresh counts per frame, the input of the runtime forecast.
    readings: BatteryReadings | None = None
    # Per frame: keeps protected library copies of the frame's pictures.
    syncs: dict[str, FrameSync] = field(default_factory=dict)
    # The SwitchBot name per frame and the legacy panel name (frame_settings), the fallbacks
    # of the display name that Home Assistant's name_by_user overrides.
    device_names: dict[str, str] = field(default_factory=dict)
    panel_names: dict[str, str] = field(default_factory=dict)
    # Floors, areas and used labels in HA order, kept current by the house watcher.
    home: dict[str, Any] = field(default_factory=lambda: {"floors": [], "areas": [], "labels": []})
    house: HouseWatcher | None = None
    # Serialises the load, change and save of settings_store: without it a second update that
    # loads while the first one writes saves the old file back and drops the first change.
    settings_lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    _frame_listeners: list[Callable[[FrameHandle], None]] = field(default_factory=list)

    # ------------------------------------------------------------------ frames

    def handles(self) -> list[FrameHandle]:
        """Return a handle per frame."""
        return [FrameHandle(self, device_id) for device_id in self.frames]

    def async_add_frame_listener(
        self, listener: Callable[[FrameHandle], None]
    ) -> Callable[[], None]:
        """Call the listener for each frame added after setup; return the unsubscribe."""
        self._frame_listeners.append(listener)

        def remove() -> None:
            if listener in self._frame_listeners:
                self._frame_listeners.remove(listener)

        return remove

    def check_frame_update(self, device_id: str, fields: dict[str, Any]) -> dict[str, Any]:
        """Validate a settings change without applying it; return the fields to write.

        ``orientation`` ("portrait" or "landscape") is accepted as a shorthand that
        turns the mounting by 90 degrees and keeps an upside-down hang.
        """
        frame = self.frames.get(device_id)
        if frame is None:
            raise ServiceValidationError(translation_domain=DOMAIN, translation_key="unknown_frame")
        fields = dict(fields)
        orientation: Orientation | None = fields.pop("orientation", None)
        if orientation is not None:
            if orientation not in ("portrait", "landscape"):
                raise ServiceValidationError(
                    translation_domain=DOMAIN, translation_key="invalid_mounting"
                )
            fields.setdefault("mounting", mounting_for(orientation, frame.mounting))
        unknown = set(fields) - set(EDITABLE_FRAME_FIELDS)
        if unknown:
            raise ValueError(f"Not editable: {sorted(unknown)}")
        if "mounting" in fields and fields["mounting"] not in MOUNTINGS:
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="invalid_mounting"
            )
        gen = generation_of(frame)
        model = frame.model or "this frame"
        if "size_class" in fields and fields["size_class"] not in SIZE_CLASSES[gen]:
            raise ServiceValidationError(
                f"size_class {fields['size_class']} does not exist for {model}"
            )
        if "frame_color" in fields and fields["frame_color"] not in colors_for(gen):
            raise ServiceValidationError(
                f"frame_color {fields['frame_color']} does not exist for {model}"
            )
        return fields

    async def async_update_frame(self, device_id: str, **fields: Any) -> FrameInfo:
        """Change a frame's user settings and persist them, all fields or none.

        Validation and the in-memory swap run without a suspension point, so no reader sees
        half of an update; the store write is serialised so concurrent updates never lose one.
        """
        fields = self.check_frame_update(device_id, fields)
        turned = "mounting" in fields and fields["mounting"] != self.frames[device_id].mounting
        if "name" in fields:
            self.panel_names[device_id] = fields["name"]
        updated = replace(self.frames[device_id], **fields)
        self.frames[device_id] = updated
        # The workers keep their own reference; the next variant must use the new settings.
        for worker in (self.coordinators.get(device_id), self.queues.get(device_id)):
            if worker is not None:
                worker.frame = updated
        async with self.settings_lock:
            stored = await load_frame_settings(self.settings_store)
            stored[device_id] = {**stored.get(device_id, {}), **fields}
            await self.settings_store.async_save(stored)
        if turned and (sync := self.syncs.get(device_id)) is not None:
            sync.schedule_follow_mounting()
        return updated

    def apply_house(self, resolved: dict[str, Resolved]) -> list[str]:
        """Give the frames their resolved name, room and labels; return the ids that changed."""
        changed: list[str] = []
        for device_id, item in resolved.items():
            frame = self.frames.get(device_id)
            if frame is None:
                continue
            updated = replace(
                frame,
                name=item.name,
                name_source=item.name_source,
                area_id=item.area_id,
                label_ids=item.label_ids,
            )
            if updated == frame:
                continue
            changed.append(device_id)
            self.frames[device_id] = updated
            for worker in (self.coordinators.get(device_id), self.queues.get(device_id)):
                if worker is not None:
                    worker.frame = updated
        return changed

    async def async_drop_panel_name(self, device_id: str) -> None:
        """Forget the legacy panel name: the name now lives in Home Assistant."""
        self.panel_names.pop(device_id, None)
        async with self.settings_lock:
            stored = await load_frame_settings(self.settings_store)
            if "name" in stored.get(device_id, {}):
                stored[device_id] = {k: v for k, v in stored[device_id].items() if k != "name"}
                await self.settings_store.async_save(stored)

    # ----------------------------------------------------------------- battery

    def battery_estimate(self, device_id: str, *, planned: bool = True) -> Estimate | None:
        """Forecast how long a frame's battery lasts, None without stored readings.

        ``planned`` adds the refresh rate the scheduler runs; the scheduler itself asks
        without it, because it uses the answer to set that rate.
        """
        frame = self.frames.get(device_id)
        if self.readings is None or frame is None:
            return None
        samples = self.readings.readings(device_id)
        plan = self.scheduler.planned_per_day(device_id) if planned else 0.0
        # shortcut: refresh counts only exist since the store started, so recorder rows
        # (no `until`) switch the observed rate off, upgrade when the store holds 120 days.
        counted = all(s.until is not None for s in samples)
        return estimate(
            samples,
            dt_util.utcnow(),
            refreshes=self.readings.refreshes(device_id) if counted else None,
            planned_refreshes_per_day=plan or None,
            gen=battery_generation(frame),
            last_reading_at=self.readings.last_poll(device_id),
        )

    # ------------------------------------------------------------------ budget

    def set_share(self, share: int) -> None:
        """Apply a new daily request share (options flow) without a reload."""
        self.daily_share = share
        self.limiter.set_share(share)
        self.scheduler.set_share(share)

    @property
    def app_connection(self) -> Literal["none", "ok", "needs_login"]:
        """Panel view of the app account: none set, working, or waiting for a new login."""
        if not self.app_email:
            return "none"
        return "needs_login" if self.app_auth_failed else "ok"

    # ---------------------------------------------------------------- lifecycle

    async def async_flush(self) -> None:
        """Write everything that is saved with a delay (used before a backup and on unload)."""
        await self.limiter.async_save()
        if self.shown is not None:
            await self.shown.async_flush()
        if self.readings is not None:
            await self.readings.async_flush()
        if self.app_tokens and self.app_key:
            await self.app_store.async_save({self.app_key: self.app_tokens})
        # Counters saved with a delay: the sleep manager's skipped changes and the
        # frame-sync download tally (one pacer shared by every frame).
        flushes: list[Callable[[], Any]] = []
        sleep = getattr(self.scheduler, "sleep", None)
        if sleep is not None and hasattr(sleep, "async_flush"):
            flushes.append(sleep.async_flush)
        pacers = {id(p): p for s in self.syncs.values() if (p := getattr(s, "pacer", None))}
        flushes += [p.async_flush for p in pacers.values() if hasattr(p, "async_flush")]
        for flush in flushes:
            await flush()

    async def async_shutdown(self) -> None:
        """Stop every worker, scheduler first so nothing new is queued, then flush."""
        stops: list[tuple[Any, Callable[[], Any]]] = [(self.scheduler, self.scheduler.unload)]
        stops += [(queue, queue.async_unload) for queue in self.queues.values()]
        stops += [(c, c.async_shutdown) for c in self.coordinators.values()]
        for worker, stop in stops:
            try:
                result = stop()
                if inspect.isawaitable(result):
                    await result
            except Exception:
                # One stuck worker must not leave the others running after an unload.
                _LOGGER.exception("Stopping %s failed", type(worker).__name__)
        await self.async_flush()


type ArtFrameConfigEntry = ConfigEntry[ArtFrameRuntime]


def async_get_runtime(hass: HomeAssistant) -> ArtFrameRuntime:
    """Return the runtime of the loaded config entry.

    shortcut: uses the first loaded entry, one SwitchBot account per HA instance,
    upgrade when several accounts must share one panel.
    """
    for entry in hass.config_entries.async_loaded_entries(DOMAIN):
        runtime: ArtFrameRuntime | None = getattr(entry, "runtime_data", None)
        if runtime is not None:
            return runtime
    raise ServiceValidationError(translation_domain=DOMAIN, translation_key="not_loaded")


# An enabled entry in one of these states is on its way to LOADED (setup, reload, setup retry).
_STARTING = frozenset(
    {
        ConfigEntryState.SETUP_IN_PROGRESS,
        ConfigEntryState.SETUP_RETRY,
        ConfigEntryState.UNLOAD_IN_PROGRESS,
    }
)


def async_is_starting(hass: HomeAssistant) -> bool:
    """Return True while no runtime exists yet but an enabled entry is still being set up.

    NOT_LOADED only counts until Home Assistant runs: after that it stays so for good when a
    dependency failed, and the panel must say "not set up" instead of waiting.
    """
    if async_find_runtime(hass) is not None:
        return False
    return any(
        entry.disabled_by is None
        and (
            entry.state in _STARTING
            or (entry.state is ConfigEntryState.NOT_LOADED and hass.state is not CoreState.running)
        )
        for entry in hass.config_entries.async_entries(DOMAIN)
    )


def async_find_runtime(hass: HomeAssistant) -> ArtFrameRuntime | None:
    """Return the runtime of the loaded entry, or None when nothing is set up."""
    try:
        return async_get_runtime(hass)
    except ServiceValidationError:
        return None


def async_notify_changed(
    hass: HomeAssistant, kind: ChangeKind, detail: dict[str, Any] | None = None
) -> None:
    """Tell panel subscribers (and entities) that a collection changed."""
    async_dispatcher_send(hass, SIGNAL_CHANGED, kind, detail)


def async_notify_library(hass: HomeAssistant, change: LibraryChange, image_ids: list[str]) -> None:
    """Tell panel subscribers which library images changed and how."""
    if image_ids:
        async_notify_changed(hass, "images", {"change": change, "image_ids": list(image_ids)})


async def load_frame_settings(store: Store[dict[str, dict[str, Any]]]) -> dict[str, dict[str, Any]]:
    """Return the saved settings by device id; a frame entry that is not an object is dropped."""
    data = stored_dict(await store.async_load(), store.key)
    return {k: v for k, v in data.items() if isinstance(v, dict)}


def app_token_store(hass: HomeAssistant) -> Store[dict[str, Any]]:
    """Return the token store: ``{account key: token data}``, region inside the token data."""
    return VersionedStore(hass, "app_tokens", atomic_writes=True, private=True)


async def _async_login(
    hass: HomeAssistant, email: str, password: str
) -> tuple[AppClient, dict[str, Any]]:
    """Log in once and return the client with its token data; nothing is stored here."""
    # App calls are not counted, so a throwaway limiter is enough here.
    limiter = RequestLimiter(hass, DEFAULT_DAILY_SHARE)
    tokens: dict[str, Any] = {}

    def keep(new: dict[str, Any]) -> None:
        tokens.clear()
        tokens.update(new)

    client = AppClient(async_get_clientsession(hass), email, password, limiter, on_tokens=keep)
    await client.login()
    return client, tokens


async def async_app_login(hass: HomeAssistant, email: str, password: str) -> dict[str, Any]:
    """Log in with the app account and return only its token data (the password goes nowhere).

    The caller stores the tokens with ``async_save_app_tokens`` once the user confirmed.
    Raises the API errors of ``AppClient.login``.
    """
    _client, tokens = await _async_login(hass, email, password)
    return tokens


async def async_save_app_tokens(hass: HomeAssistant, email: str, tokens: dict[str, Any]) -> None:
    """Make these tokens the only ones at rest, replacing every other account's.

    A loaded runtime owns the token file (its delayed save and its flush on unload), so the
    new tokens go through it; otherwise the unload would write the old ones back.
    """
    key = token_key(email)
    for entry in hass.config_entries.async_loaded_entries(DOMAIN):
        runtime: ArtFrameRuntime | None = getattr(entry, "runtime_data", None)
        if runtime is not None:
            runtime.app_key = key
            runtime.app_tokens.clear()
            runtime.app_tokens.update(tokens)
            await runtime.app_store.async_save({key: dict(tokens)})
            return
    await app_token_store(hass).async_save({key: dict(tokens)})


async def async_remove_app_tokens(hass: HomeAssistant) -> None:
    """Delete the token file, also a delayed save the loaded runtime still holds."""
    for entry in hass.config_entries.async_loaded_entries(DOMAIN):
        runtime: ArtFrameRuntime | None = getattr(entry, "runtime_data", None)
        if runtime is not None:
            runtime.app_tokens.clear()
            runtime.app_key = ""  # a superseded client's refresh is dropped from now on
            # Store.async_remove only cancels the timer of its own instance.
            await runtime.app_store.async_remove()
            return
    await app_token_store(hass).async_remove()


async def async_read_albums(
    hass: HomeAssistant, email: str, password: str, device_ids: list[str]
) -> tuple[dict[str, int | None], dict[str, Any]]:
    """Log in with the app account, count the images on each frame, return counts and tokens.

    Raises the API errors of ``AppClient.login``; a frame whose album cannot be read
    maps to None.
    """
    client, tokens = await _async_login(hass, email, password)
    counts: dict[str, int | None] = {}
    for device_id in device_ids:
        try:
            counts[device_id] = sum(1 for e in await client.list_album(device_id) if e.on_frame)
        except ApiAuthError:
            raise
        except ApiError as err:
            _LOGGER.debug("Album of %s not readable during setup: %s", log_id(device_id), err)
            counts[device_id] = None
    return counts, tokens
