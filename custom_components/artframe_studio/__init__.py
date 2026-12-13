"""Art Frame Studio: manage SwitchBot AI Art Frames from Home Assistant.

The workers (coordinator, delivery, scheduler) and the panel backend are imported
lazily inside the setup functions, off the event loop.
"""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable, Coroutine
from dataclasses import replace
from datetime import datetime, timedelta
import logging
from pathlib import Path
from types import ModuleType
from typing import TYPE_CHECKING, Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import (
    ConfigEntryAuthFailed,
    ConfigEntryError,
    ConfigEntryNotReady,
    UnsupportedStorageVersionError,
)
from homeassistant.helpers import (
    area_registry as ar,
    config_validation as cv,
    device_registry as dr,
)
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.importlib import async_import_module
from homeassistant.helpers.storage import Store
from homeassistant.helpers.typing import ConfigType

from .api.errors import (
    ApiAuthError,
    ApiClockSkewError,
    ApiError,
)
from .api.limiter import RequestLimiter
from .api.openapi import OpenApiClient
from .app_login import _load_app_tokens, _setup_app
from .battery_history import async_backfill
from .battery_runtime import Estimate
from .battery_store import BatteryReadings
from .capabilities import capabilities_for, generation_for, status_keys
from .const import (
    CONF_APP_EMAIL,
    CONF_DAILY_SHARE,
    CONF_SECRET,
    CONF_TOKEN,
    DEFAULT_DAILY_SHARE,
    DOMAIN,
    MAX_DAILY_SHARE,
    MIN_DAILY_SHARE,
    NAME,
    STORAGE_DIR,
)
from .device_list import _list_devices, _remember_devices, cached_devices
from .entity import PLATFORMS
from .house import HouseWatcher, resolve_frame
from .library import Library
from .models import Capability, FrameInfo, log_id
from .places import Places
from .repairs import (
    async_clear_budget_exhausted,
    async_clear_library_retained,
    async_clear_store_too_new,
    async_raise_budget_exhausted,
    async_raise_clock_skew,
    async_raise_library_retained,
    async_raise_store_too_new,
)
from .runtime import (
    EDITABLE_FRAME_FIELDS,
    ArtFrameConfigEntry,
    ArtFrameRuntime,
    app_token_store,
    async_notify_changed,
    async_notify_library,
    load_frame_settings,
)
from .services import async_setup_services
from .shown import ShownSinceStore
from .sleep_repairs import _start_sleep
from .starter import async_seed_starter
from .storage import VersionedStore
from .store_removal import _async_remove_stores
from .texts import async_load_texts

if TYPE_CHECKING:
    from .sleep import SleepManager

_LOGGER = logging.getLogger(__name__)

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
# How often images past the trash retention are deleted for good.
TRASH_PURGE_INTERVAL = timedelta(days=1)

__all__ = [
    "DOMAIN",
    "async_migrate_entry",
    "async_remove_entry",
    "async_setup",
    "async_setup_entry",
    "async_unload_entry",
]


async def _lane(hass: HomeAssistant, name: str) -> ModuleType:
    """Import a module of this package on first use, off the event loop."""
    return await async_import_module(hass, f"{__package__}.{name}")


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register everything that belongs to the integration as a whole, once."""
    async_setup_services(hass)
    # Websocket commands, HTTP views, static files and the sidebar panel.
    await (await _lane(hass, "panel")).async_setup(hass)
    return True


async def _build_frames(
    openapi: OpenApiClient,
    devices: list[dict[str, Any]],
    settings: dict[str, dict[str, Any]],
    app_connected: bool,
) -> dict[str, FrameInfo]:
    frames: dict[str, FrameInfo] = {}
    for device in devices:
        device_id = str(device["deviceId"])
        device_type = str(device.get("deviceType", ""))
        keys: set[str] = set()
        if generation_for(device_type) is None:
            # Only unknown models need a live status to learn what they report.
            try:
                keys = status_keys(await openapi.status(device_id))
            except ApiAuthError:
                raise
            except ApiError as err:
                _LOGGER.debug(
                    "No status for %s while building capabilities: %s", log_id(device_id), err
                )
        frame = FrameInfo(
            device_id=device_id,
            name=str(device.get("deviceName") or device_id),
            model=device_type,
            generation=generation_for(device_type),
            firmware=None,
            capabilities=capabilities_for(device_type, None, keys, app_connected),
        )
        saved = {k: v for k, v in settings.get(device_id, {}).items() if k in EDITABLE_FRAME_FIELDS}
        frames[device_id] = replace(frame, **saved)
    return frames


def _area_name_of(hass: HomeAssistant, entry: ArtFrameConfigEntry, device_id: str) -> str | None:
    area_id = resolve_frame(hass, entry.entry_id, device_id, device_id).area_id
    area = ar.async_get(hass).async_get_area(area_id) if area_id else None
    return area.name if area else None


async def _load_frame_stores(
    hass: HomeAssistant, frames: dict[str, FrameInfo]
) -> tuple[ShownSinceStore, BatteryReadings]:
    shown = ShownSinceStore(hass)
    await shown.load(frames)
    readings = BatteryReadings(hass)
    await readings.load(frames)
    return shown, readings


async def _load_library_and_places(hass: HomeAssistant) -> tuple[Library, Places]:
    root = Path(hass.config.path(STORAGE_DIR))
    library = Library(hass, root / "library")
    places = Places(hass, root)
    await library.load()
    await async_seed_starter(hass, library)
    await places.load()
    return library, places


def _name_fallbacks(
    devices: list[dict[str, Any]], settings: dict[str, dict[str, Any]]
) -> tuple[dict[str, str], dict[str, str]]:
    """Return the SwitchBot names and the legacy panel names by device id."""
    ids = {str(d["deviceId"]) for d in devices}
    device_names = {str(d["deviceId"]): str(d.get("deviceName") or d["deviceId"]) for d in devices}
    panel_names = {i: str(v["name"]) for i, v in settings.items() if i in ids and v.get("name")}
    return device_names, panel_names


async def _start_house(
    hass: HomeAssistant, entry: ArtFrameConfigEntry, runtime: ArtFrameRuntime
) -> None:
    """Move legacy names into Home Assistant, then follow its areas, floors and labels."""
    await _migrate_panel_names(hass, entry, runtime)
    runtime.house = HouseWatcher(hass, entry.entry_id, runtime)
    await runtime.house.async_start()
    entry.async_on_unload(runtime.house.async_stop)


async def _migrate_panel_names(
    hass: HomeAssistant, entry: ArtFrameConfigEntry, runtime: ArtFrameRuntime
) -> None:
    """Move legacy panel names into Home Assistant's name_by_user, once per frame.

    An existing name_by_user is kept. The stored panel name is dropped either way, so this
    finds nothing to do on the next start.
    """
    devices = dr.async_get(hass)
    for device_id, name in list(runtime.panel_names.items()):
        device = devices.async_get_device_by_identifier((DOMAIN, device_id), entry.entry_id)
        if device is None:
            continue
        if not device.name_by_user:
            devices.async_update_device(device.id, name_by_user=name)
            _LOGGER.info("Moved the panel name of %s to Home Assistant", log_id(device_id))
        await runtime.async_drop_panel_name(device_id)


def _normal_share(value: Any) -> int:
    """Return a stored daily share as whole hundreds within the allowed range."""
    try:
        share = int(value)
    except TypeError, ValueError:
        return DEFAULT_DAILY_SHARE
    return max(MIN_DAILY_SHARE, min(MAX_DAILY_SHARE, share // 100 * 100))


async def async_migrate_entry(hass: HomeAssistant, entry: ArtFrameConfigEntry) -> bool:
    """Bring an entry of an older version to the current one; refuse a newer major.

    1.1 -> 1.2: the options flow now only takes whole hundreds between the minimum and the
    maximum share; an older entry may hold any number. The plain text app password of old
    entries is not dropped here: it is the only way to get the first app token, so the
    setup drops it once a login worked or failed for good (``_drop_legacy_password``).
    """
    if entry.version > 1:
        return False
    if entry.minor_version < 2:
        options = dict(entry.options)
        if CONF_DAILY_SHARE in options:
            options[CONF_DAILY_SHARE] = _normal_share(options[CONF_DAILY_SHARE])
        hass.config_entries.async_update_entry(entry, options=options, minor_version=2)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ArtFrameConfigEntry) -> bool:
    """Set up the entry; a store from a newer version stops it with a repair, never a crash."""
    try:
        started = await _async_setup_entry(hass, entry)
    except UnsupportedStorageVersionError as err:
        store = err.storage_key.removeprefix(f"{DOMAIN}.")
        async_raise_store_too_new(hass, store)
        raise ConfigEntryError(
            translation_domain=DOMAIN,
            translation_key="store_too_new",
            translation_placeholders={"store": store},
        ) from err
    async_clear_store_too_new(hass)
    return started


def _known_album_count(coordinators: dict[str, Any], device_id: str) -> int | None:
    """Return how many pictures the frame's own album holds, None while that is unknown."""
    coordinator = coordinators.get(device_id)
    album = coordinator.album if coordinator is not None else None
    return len(album) if album is not None else None


def _frame_stepper(
    hass: HomeAssistant, openapi: OpenApiClient, coordinators: dict[str, Any]
) -> Callable[[str], Awaitable[None]]:
    """Return the scheduler's step: the frame's own next command, then the normal status poll."""

    async def step(device_id: str) -> None:
        await openapi.next(device_id)
        await coordinators[device_id].poll()
        async_notify_changed(hass, "frames", {"device_id": device_id})

    return step


async def _async_setup_entry(hass: HomeAssistant, entry: ArtFrameConfigEntry) -> bool:
    """Build clients, stores and workers; they all live in ``entry.runtime_data``."""
    # The logbook lines are built in a callback: their words must be cached by then.
    await async_load_texts(hass)
    coordinator_mod = await _lane(hass, "coordinator")
    scheduler_mod = await _lane(hass, "scheduler")

    share = int(entry.options.get(CONF_DAILY_SHARE, DEFAULT_DAILY_SHARE))
    limiter = RequestLimiter(hass, share)
    openapi = OpenApiClient(
        async_get_clientsession(hass), entry.data[CONF_TOKEN], entry.data[CONF_SECRET], limiter
    )
    settings_store: Store[dict[str, dict[str, Any]]] = VersionedStore(
        hass, "frame_settings", atomic_writes=True
    )
    devices, from_cache = await _list_devices(
        hass, openapi, limiter, share, cached_devices(await load_frame_settings(settings_store))
    )
    app_store = app_token_store(hass)
    app_key, tokens = await _load_app_tokens(app_store, entry.options.get(CONF_APP_EMAIL))
    app, app_auth_failed = await _setup_app(hass, entry, limiter, app_store, tokens)
    try:
        frames = await _build_frames(
            openapi, devices, await load_frame_settings(settings_store), app is not None
        )
    except ApiClockSkewError as err:
        async_raise_clock_skew(hass, err.skew_minutes)
        raise ConfigEntryNotReady(str(err)) from err
    except ApiAuthError as err:
        raise ConfigEntryAuthFailed("SwitchBot rejected the token or secret") from err

    library, places = await _load_library_and_places(hass)

    coordinators: dict[str, Any] = {}
    queues: dict[str, Any] = {}

    def battery(device_id: str) -> int | None:
        coordinator = coordinators.get(device_id)
        status = coordinator.data if coordinator is not None else None
        return status.battery if status is not None else None

    def runtime_estimate(device_id: str) -> Estimate | None:
        # Without the plan: the scheduler uses this to set the plan.
        return runtime.battery_estimate(device_id, planned=False)

    shown, readings = await _load_frame_stores(hass, frames)
    for device_id, frame in frames.items():
        coordinators[device_id] = coordinator_mod.FrameCoordinator(
            hass, entry, frame, openapi, limiter, app=app, shown=shown, readings=readings
        )
    rotations_store, sleep = await _make_sleep(hass, places, frames)
    scheduler = scheduler_mod.RotationScheduler(
        hass,
        rotations_store,
        queues,
        library,
        limiter,
        places,
        sleep=sleep,
        daily_share=share,
        battery=battery,
        runtime=runtime_estimate,
        orientation=lambda device_id: (
            frames[device_id].orientation if device_id in frames else None
        ),
        step=_frame_stepper(hass, openapi, coordinators),
        album_count=lambda device_id: _known_album_count(coordinators, device_id),
        can_step=lambda device_id: (
            device_id in frames and frames[device_id].supports(Capability.NEXT_PREVIOUS)
        ),
    )
    device_names, panel_names = _name_fallbacks(devices, await load_frame_settings(settings_store))
    runtime = ArtFrameRuntime(
        limiter=limiter,
        openapi=openapi,
        app=app,
        library=library,
        places=places,
        frames=frames,
        coordinators=coordinators,
        queues=queues,
        scheduler=scheduler,
        settings_store=settings_store,
        app_store=app_store,
        app_tokens=dict(tokens),
        app_key=app_key,
        daily_share=share,
        app_auth_failed=app_auth_failed,
        app_email=entry.options.get(CONF_APP_EMAIL),
        shown=shown,
        readings=readings,
        device_names=device_names,
        panel_names=panel_names,
    )
    entry.runtime_data = runtime
    try:
        if not from_cache:
            await _remember_devices(runtime, devices)
        await asyncio.gather(*(c.async_refresh() for c in coordinators.values()))
        await _build_queues(hass, entry, runtime)
        await _load_scheduler(hass, entry, runtime)
        await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
        await _start_house(hass, entry, runtime)
        await async_backfill(hass, readings, list(frames))
        await places.ensure_defaults(list(frames.values()), lambda d: _area_name_of(hass, entry, d))
        for queue in queues.values():
            await queue.resume_after_restart()
        await _start_syncs(hass, entry, runtime)
    except BaseException:
        # A half started entry must not leave workers behind for the retry.
        await runtime.async_shutdown()
        raise
    _finish_setup(hass, entry, runtime)
    return True


def _finish_setup(
    hass: HomeAssistant, entry: ArtFrameConfigEntry, runtime: ArtFrameRuntime
) -> None:
    """Listen for option changes and usage, clear the repairs a working start answers."""
    entry.async_on_unload(entry.add_update_listener(_async_options_updated))
    async_clear_library_retained(hass)
    budget_repair = _budget_repair(hass)
    budget_repair(runtime.limiter.usage_snapshot())
    entry.async_on_unload(runtime.limiter.async_add_listener(budget_repair))
    _start_trash_purge(hass, entry, runtime.library)
    async_notify_changed(hass, "frames")


def _start_trash_purge(hass: HomeAssistant, entry: ArtFrameConfigEntry, library: Library) -> None:
    """Empty the trash of images past the retention: once now, then once a day."""

    async def purge() -> None:
        before = {i.id for i in (await library.list(None, 10**9, view="trash"))[0]}
        if not before or not await library.purge_trash():
            return
        after = {i.id for i in (await library.list(None, 10**9, view="trash"))[0]}
        _LOGGER.info("Deleted %d images that were in the trash too long", len(before - after))
        async_notify_library(hass, "deleted", sorted(before - after))
        async_notify_changed(hass, "albums")

    @callback
    def daily(_now: datetime) -> None:
        entry.async_create_task(hass, purge(), "artframe_studio trash purge")

    entry.async_create_task(hass, purge(), "artframe_studio trash purge")
    entry.async_on_unload(async_track_time_interval(hass, daily, TRASH_PURGE_INTERVAL))


def _budget_repair(hass: HomeAssistant) -> Callable[[dict[str, Any]], None]:
    """Return a usage listener that keeps the budget repair in step with the day.

    It shows while SwitchBot blocks the account or our share is used up and goes once the
    day rolls over (or the block ends).
    """

    @callback
    def follow(usage: dict[str, Any]) -> None:
        if usage.get("state") in ("blocked", "exhausted"):
            async_raise_budget_exhausted(hass, int(usage["used"]), int(usage["share"]))
        else:
            async_clear_budget_exhausted(hass)

    return follow


async def _make_sleep(
    hass: HomeAssistant, places: Places, frames: dict[str, FrameInfo]
) -> tuple[Store[dict[str, Any]], SleepManager]:
    """Return the rotation store and the sleep manager that migrates quiet hours out of it."""
    sleep_mod = await _lane(hass, "sleep")
    rotations_store: Store[dict[str, Any]] = VersionedStore(hass, "rotations", atomic_writes=True)
    sleep = sleep_mod.SleepManager(
        hass,
        VersionedStore(hass, "sleep", atomic_writes=True),
        rotations_store,
        places,
        frames.keys,
    )
    return rotations_store, sleep


async def _load_scheduler(
    hass: HomeAssistant, entry: ArtFrameConfigEntry, runtime: ArtFrameRuntime
) -> None:
    """Load sleep, then the rotations, and start the sleep repairs.

    The service device is created here, before the platforms load: every frame already names
    it as `via_device`, so frames now read "connected via Art Frame Studio" (release note).
    Sleep loads first because it migrates the old quiet hours out of the rotation store.
    """
    dr.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id,
        identifiers={(DOMAIN, entry.entry_id)},
        name=NAME,
        entry_type=dr.DeviceEntryType.SERVICE,
    )
    await runtime.scheduler.sleep.async_load()
    await runtime.scheduler.load()
    await _start_sleep(hass, entry, runtime)


async def _build_queues(
    hass: HomeAssistant, entry: ArtFrameConfigEntry, runtime: ArtFrameRuntime
) -> None:
    """Give every frame its library sync and its delivery queue (the queue backs up through it)."""
    delivery_mod = await _lane(hass, "delivery")
    sync_mod = await _lane(hass, "frame_sync")
    pacer = sync_mod.SyncPacer(hass)
    for device_id, frame in runtime.frames.items():
        coordinator = runtime.coordinators[device_id]
        sync = sync_mod.FrameSync(
            hass,
            coordinator,
            runtime.library,
            runtime.app,
            pacer,
            signed_out=runtime.app_auth_failed,
        )
        runtime.syncs[device_id] = sync
        runtime.queues[device_id] = delivery_mod.DeliveryQueue(
            hass, entry, frame, coordinator, runtime.openapi, runtime.app, runtime.library, sync
        )


async def _start_syncs(
    hass: HomeAssistant, entry: ArtFrameConfigEntry, runtime: ArtFrameRuntime
) -> None:
    """Start every frame sync, then repair and merge the frame copies of library pictures."""
    for sync in runtime.syncs.values():
        entry.async_on_unload(await sync.async_start())
    merge = (await _lane(hass, "frame_dedupe")).merge_frame_copies
    entry.async_create_background_task(
        hass, _repair_then_merge(hass, runtime, merge), f"{DOMAIN} merge frame copies"
    )


async def _repair_then_merge(
    hass: HomeAssistant, runtime: ArtFrameRuntime, merge: Callable[..., Coroutine[Any, Any, int]]
) -> None:
    """Turn the wrong frame copies first, then merge, so a wrong copy meets its right twin.

    The merge marker is only set when every frame's repair pass finished; a pass that turns
    copies later (a mounting change) merges again through ``after_turn``.
    """
    # One merge at a time: a turn pass can finish while the start merge is still running.
    gate = asyncio.Lock()

    async def merge_now() -> None:
        async with gate:
            await merge(hass, runtime.library, runtime.syncs, force=True)

    repaired = [await sync.follow_mounting() for sync in runtime.syncs.values()]
    if all(repaired):
        async with gate:
            await merge(hass, runtime.library, runtime.syncs)
    for sync in runtime.syncs.values():
        sync.after_turn = merge_now


async def _async_options_updated(hass: HomeAssistant, entry: ArtFrameConfigEntry) -> None:
    """Apply a new daily share in place; a changed app account needs a reload."""
    runtime = entry.runtime_data
    if entry.options.get(CONF_APP_EMAIL) != runtime.app_email:
        hass.config_entries.async_schedule_reload(entry.entry_id)
        return
    share = int(entry.options.get(CONF_DAILY_SHARE, DEFAULT_DAILY_SHARE))
    if share != runtime.daily_share:
        runtime.set_share(share)
        async_notify_changed(hass, "usage")


async def async_unload_entry(hass: HomeAssistant, entry: ArtFrameConfigEntry) -> bool:
    """Stop platforms first, then every worker, then flush the stores."""
    if not await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        return False
    await entry.runtime_data.async_shutdown()
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ArtFrameConfigEntry) -> None:
    """Tell the user where the kept library lives, so it can be saved or deleted."""
    # Home Assistant drops runtime_data on unload, which runs before removal, so count the
    # image sidecars on disk instead of asking the (gone) library.
    root = Path(hass.config.path(STORAGE_DIR)) / "library"
    count = await hass.async_add_executor_job(lambda: sum(1 for _ in root.glob("??/*/meta.json")))
    async_raise_library_retained(hass, hass.config.path(STORAGE_DIR), count)
    await app_token_store(hass).async_remove()
    await _async_remove_stores(hass, entry)
