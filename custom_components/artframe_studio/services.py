"""Actions of Art Frame Studio. Registered once in ``async_setup``."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta
import random
import time
from typing import TYPE_CHECKING, Any, Literal

from homeassistant.core import HomeAssistant, ServiceCall, SupportsResponse
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError, Unauthorized
from homeassistant.helpers import (
    config_validation as cv,
    device_registry as dr,
    entity_registry as er,
    target as target_helper,
)
from homeassistant.helpers.service import async_register_admin_service

from .api.errors import ApiError
from .const import (
    DOMAIN,
    PRIORITY_AUTOMATION,
    PRIORITY_MANUAL,
)
from .decode_gate import pixel_count, run_gated
from .frame_sync import DiskFullSyncError, FrameSyncError
from .imaging import InvalidImageError, fit_intake
from .importing import async_fetch_image, intake_error
from .library import LibraryError
from .models import Capability, FrameInfo, Rotation, SleepPlan
from .repairs import async_raise_deprecated_quiet_hours
from .runtime import ArtFrameRuntime, async_notify_library
from .service_schemas import (
    DELETE_SCHEMA,
    IMPORT_SCHEMA,
    SHOW_IMAGE_SCHEMA,
    SHOW_RANDOM_SCHEMA,
    SHOW_TEMPORARILY_SCHEMA,
    SLEEP_SCHEMA,
    START_ROTATION_SCHEMA,
    TARGET_ONLY_SCHEMA,
)

if TYPE_CHECKING:
    from .sleep import Target

DELETE_BACKUP_ROUNDS = 3
DELETE_LISTING_MAX_AGE = 60.0


def _error(key: str, **placeholders: str) -> ServiceValidationError:
    return ServiceValidationError(
        translation_domain=DOMAIN,
        translation_key=key,
        translation_placeholders=placeholders or None,
    )


def _api_error(err: ApiError) -> HomeAssistantError:
    return HomeAssistantError(
        translation_domain=DOMAIN,
        translation_key="api_error",
        translation_placeholders={"error": str(err)},
    )


@dataclass
class Targets:
    """Frames a call addresses, directly and through a place."""

    direct: list[str]
    place_id: str | None
    place_members: list[str]

    @property
    def frames(self) -> list[str]:
        """Every addressed frame once, in order."""
        return list(dict.fromkeys([*self.direct, *self.place_members]))


def _runtime(hass: HomeAssistant) -> ArtFrameRuntime:
    entries = hass.config_entries.async_loaded_entries(DOMAIN)
    if not entries:
        raise _error("not_loaded")
    runtime: ArtFrameRuntime = entries[0].runtime_data
    return runtime


async def _targets(call: ServiceCall, runtime: ArtFrameRuntime) -> Targets:
    hass = call.hass
    selected = target_helper.async_extract_referenced_entity_ids(
        hass, target_helper.TargetSelection(call.data)
    )
    entity_registry = er.async_get(hass)
    device_registry = dr.async_get(hass)
    device_ids = set(selected.referenced_devices)
    for entity_id in selected.referenced | selected.indirectly_referenced:
        if (entity := entity_registry.async_get(entity_id)) and entity.device_id:
            device_ids.add(entity.device_id)
    direct: list[str] = []
    for device_id in sorted(device_ids):
        if device := device_registry.async_get(device_id):
            direct.extend(
                ident
                for domain, ident in device.identifiers
                if domain == DOMAIN and ident in runtime.frames
            )
    place_id = call.data.get("place_id")
    members: list[str] = []
    if place_id:
        place = next((p for p in await runtime.places.list() if p.id == place_id), None)
        if place is None:
            raise _error("place_not_found")
        members = [p.device_id for p in place.placements if p.device_id in runtime.frames]
    targets = Targets(direct, place_id, members)
    if not targets.frames and not place_id:
        raise _error("no_target")
    if not targets.frames:
        raise _error("place_empty")
    return targets


def _require(runtime: ArtFrameRuntime, device_ids: list[str], capability: Capability) -> None:
    """Refuse the whole call when one addressed frame cannot do it."""
    for device_id in device_ids:
        frame: FrameInfo = runtime.frames[device_id]
        if not frame.offers(capability):
            raise _error("unsupported_for_frame", frame=frame.name)


def _priority(call: ServiceCall) -> int:
    return PRIORITY_MANUAL if call.context.user_id else PRIORITY_AUTOMATION


async def _album_exists(runtime: ArtFrameRuntime, album_id: str) -> None:
    if album_id not in {a.id for a in await runtime.library.albums()}:
        raise _error("album_not_found")


async def _store(
    hass: HomeAssistant,
    runtime: ArtFrameRuntime,
    data: bytes,
    *,
    title: str | None,
    source: str,
    albums: list[str] | None = None,
) -> Any:
    """Check the bytes against the intake limits (a too large JPEG is scaled) and store them."""
    try:
        data, _ = await run_gated(hass, pixel_count(data), fit_intake, data)
        image = await runtime.library.add(data, title=title, source=source, albums=albums)
    except (InvalidImageError, LibraryError) as err:
        raise intake_error(err) or _error("invalid_image") from err
    # The panel and the library sensor follow this like an upload in the panel.
    async_notify_library(hass, "upsert", [image.id])
    return image


async def _image_id(call: ServiceCall, runtime: ArtFrameRuntime) -> str:
    if image_id := call.data.get("image_id"):
        try:
            return (await runtime.library.get(image_id)).id
        except LibraryError as err:
            raise _error("image_not_found") from err
    data = await async_fetch_image(
        call.hass,
        media_content_id=call.data.get("media_content_id"),
        url=call.data.get("url"),
    )
    return str((await _store(call.hass, runtime, data, title=None, source="service")).id)


async def _submit(
    call: ServiceCall,
    runtime: ArtFrameRuntime,
    pairs: list[tuple[str, str]],
    *,
    fit: Literal["cover", "contain"],
    temporary: timedelta | None = None,
) -> dict[str, Any]:
    deliveries = []
    for device_id, image_id in pairs:
        try:
            delivery = await runtime.queues[device_id].submit(
                image_id,
                fit=fit,
                priority=_priority(call),
                source="service",
                **({"temporary_seconds": int(temporary.total_seconds())} if temporary else {}),
            )
        except ApiError as err:
            raise _api_error(err) from err
        deliveries.append(
            {"id": delivery.id, "device_id": delivery.device_id, "phase": str(delivery.phase)}
        )
    return {"deliveries": deliveries}


async def _require_admin_for_source(call: ServiceCall) -> None:
    """Let only an admin make Home Assistant fetch a url or media source into the library.

    Like the admin only import_media: a library image (image_id) stays open to every user.
    A call without a user (automation, script) is trusted as it is for admin services.
    """
    if "image_id" in call.data or not call.context.user_id:
        return
    user = await call.hass.auth.async_get_user(call.context.user_id)
    if user is None or not user.is_admin:
        raise Unauthorized(context=call.context)


async def _show(call: ServiceCall, temporary: timedelta | None = None) -> dict[str, Any]:
    await _require_admin_for_source(call)
    runtime = _runtime(call.hass)
    targets = await _targets(call, runtime)
    _require(runtime, targets.frames, Capability.UPLOAD)
    image_id = await _image_id(call, runtime)
    pairs = [(device_id, image_id) for device_id in targets.frames]
    return await _submit(call, runtime, pairs, fit=call.data["fit"], temporary=temporary)


async def _show_image(call: ServiceCall) -> dict[str, Any]:
    return await _show(call)


async def _show_temporarily(call: ServiceCall) -> dict[str, Any]:
    return await _show(call, call.data["duration"])


async def _show_random(call: ServiceCall) -> dict[str, Any]:
    runtime = _runtime(call.hass)
    targets = await _targets(call, runtime)
    _require(runtime, targets.frames, Capability.UPLOAD)
    album = next((a for a in await runtime.library.albums() if a.id == call.data["album_id"]), None)
    if album is None:
        raise _error("album_not_found")
    live: list[str] = []
    for image_id in album.image_ids:
        try:
            image = await runtime.library.get(image_id)
        except LibraryError:
            continue
        if image.trashed_at is None:
            live.append(image_id)
    if not live:
        raise _error("album_empty")
    pairs = [(device_id, random.choice(live)) for device_id in targets.frames]
    return await _submit(call, runtime, pairs, fit=call.data["fit"])


async def _restore(call: ServiceCall) -> dict[str, Any]:
    runtime = _runtime(call.hass)
    targets = await _targets(call, runtime)
    deliveries = []
    for device_id in targets.frames:
        try:
            delivery = await runtime.queues[device_id].restore()
        except ApiError as err:
            raise _api_error(err) from err
        if delivery is not None:
            deliveries.append(
                {"id": delivery.id, "device_id": device_id, "phase": str(delivery.phase)}
            )
    return {"deliveries": deliveries}


async def _step(call: ServiceCall, direction: str) -> dict[str, Any]:
    runtime = _runtime(call.hass)
    targets = await _targets(call, runtime)
    _require(runtime, targets.frames, Capability.NEXT_PREVIOUS)
    for device_id in targets.frames:
        try:
            await getattr(runtime.openapi, direction)(device_id)
        except ApiError as err:
            raise _api_error(err) from err
    return {"frames": targets.frames}


async def _next(call: ServiceCall) -> dict[str, Any]:
    return await _step(call, "next")


async def _previous(call: ServiceCall) -> dict[str, Any]:
    return await _step(call, "previous")


async def _import_media(call: ServiceCall) -> dict[str, Any]:
    runtime = _runtime(call.hass)
    album_id = call.data.get("album_id")
    if album_id:
        await _album_exists(runtime, album_id)
    data = await async_fetch_image(
        call.hass,
        media_content_id=call.data.get("media_content_id"),
        url=call.data.get("url"),
    )
    image = await _store(
        call.hass,
        runtime,
        data,
        title=call.data.get("title"),
        source="import",
        albums=[album_id] if album_id else None,
    )
    return {"image_id": image.id, "width": image.width, "height": image.height}


async def _start_rotation(call: ServiceCall) -> dict[str, Any]:
    runtime = _runtime(call.hass)
    targets = await _targets(call, runtime)
    _require(runtime, targets.frames, Capability.UPLOAD)
    await _album_exists(runtime, call.data["album_id"])
    wanted = [("frame", device_id) for device_id in targets.direct]
    if targets.place_id:
        wanted.append(("place", targets.place_id))
    scheduler = runtime.scheduler
    before = {r.id: r for r in scheduler.rotations()}
    rotations: list[str] = []
    try:
        for target_type, target_id in wanted:
            rotation = Rotation(
                id=f"{target_type}:{target_id}",
                target_type=target_type,  # type: ignore[arg-type]
                target_id=target_id,
                album_id=call.data["album_id"],
                album_ids=[call.data["album_id"]],
                interval_minutes=call.data["interval_minutes"],
                windows=[],
                order=call.data["order"],
                enabled=True,
            )
            await scheduler.upsert(rotation)
            rotations.append(rotation.id)
    except Exception:
        # All or nothing: undo the rotations this call already stored.
        # shortcut: restoring a replaced rotation goes through the budget check again and
        # can fail when the share shrank meanwhile, upgrade to one scheduler call that
        # checks and stores all rotations together.
        for rotation_id in reversed(rotations):
            if rotation_id in before:
                await scheduler.upsert(before[rotation_id])
            else:
                await scheduler.delete(rotation_id)
        raise
    if "quiet_hours_start" in call.data:
        await _quiet_hours_as_plans(call, runtime, rotations)
    return {"rotations": rotations}


async def _quiet_hours_as_plans(
    call: ServiceCall, runtime: ArtFrameRuntime, rotation_ids: list[str]
) -> None:
    """Keep the deprecated quiet_hours fields working: they become the rotation's own plan.

    Equal times were inert before, so they create no plan and remove an existing one.
    """
    start, end = call.data["quiet_hours_start"], call.data["quiet_hours_end"]
    sleep = runtime.scheduler.sleep
    for rotation_id in rotation_ids:
        target_type, target_id = rotation_id.split(":", 1)
        plan_id = f"quiet_{rotation_id}"
        if start == end:
            await sleep.delete_plan(plan_id)
            continue
        await sleep.upsert_plan(
            SleepPlan(
                id=plan_id,
                name=None,
                origin_rotation_id=rotation_id,
                target_type=target_type,  # type: ignore[arg-type]
                target_id=target_id,
                windows=[{"days": list(range(7)), "start": start, "end": end}],
            )
        )
    async_raise_deprecated_quiet_hours(call.hass)


async def _sleep_targets(call: ServiceCall, runtime: ArtFrameRuntime) -> list[Target]:
    """Return what a sleep or wake call addresses: the whole home when it names nothing."""
    named = (*cv.TARGET_FIELDS, "place_id")
    if not any(key in call.data for key in named):
        return [("home", None)]
    targets = await _targets(call, runtime)
    wanted: list[Target] = [("frame", device_id) for device_id in targets.direct]
    if targets.place_id:
        wanted.append(("place", targets.place_id))
    return wanted


async def _sleep(call: ServiceCall) -> dict[str, Any]:
    runtime = _runtime(call.hass)
    for target in await _sleep_targets(call, runtime):
        await runtime.scheduler.sleep.add_hold(target, call.data.get("until"), "service")
    return {}


async def _wake(call: ServiceCall) -> dict[str, Any]:
    runtime = _runtime(call.hass)
    for target in await _sleep_targets(call, runtime):
        await runtime.scheduler.sleep.wake(target)
    return {}


async def _stop_rotation(call: ServiceCall) -> dict[str, Any]:
    """Pause every running rotation of the addressed frames and place, whoever made it.

    The panel, the rotation switch and start_rotation each give their rotation another id, so
    the rotations are found by target. A target without a running rotation is left as it is.
    """
    runtime = _runtime(call.hass)
    targets = await _targets(call, runtime)
    wanted = {("frame", device_id) for device_id in targets.direct}
    if targets.place_id:
        wanted.add(("place", targets.place_id))
    stopped = [
        r.id
        for r in runtime.scheduler.rotations()
        if r.runs and (r.target_type, r.target_id) in wanted
    ]
    for rotation_id in stopped:
        await runtime.scheduler.set_enabled(rotation_id, False)
    return {"rotations": stopped}


async def async_delete_backed_up(
    hass: HomeAssistant, runtime: ArtFrameRuntime, device_id: str, which: str
) -> tuple[int, int]:
    """Back up the frame's album, then delete one image once the album is fully covered.

    The album is listed again right before the delete. When it changed while the
    copies were made, the new entries are backed up too and the check repeats.
    shortcut: not serialized with a delivery of the same frame, upgrade by routing
    this through the frame's delivery queue once it exposes a guarded backup.
    """
    assert runtime.app is not None
    # The frame sync keeps the saved map, links the origin and books the download.
    sync = runtime.syncs[device_id]
    for _attempt in range(DELETE_BACKUP_ROUNDS):
        listed = await runtime.app.list_album(device_id)
        try:
            await sync.import_entries(listed, strict=True)
        except DiskFullSyncError as err:
            raise _error("disk_full") from err
        except FrameSyncError as err:
            # Without a verified local copy the delete would lose the image.
            raise _error("backup_failed") from err
        fresh = await runtime.app.list_album(device_id)
        listed_at = time.monotonic()
        if all(sync.has_entry(entry.album_id, protected=True) for entry in fresh):
            if time.monotonic() - listed_at >= DELETE_LISTING_MAX_AGE:
                continue
            return await runtime.openapi.delete(device_id, which)  # type: ignore[arg-type]
    raise _error("backup_failed")


async def _delete_from_frame(call: ServiceCall) -> dict[str, Any]:
    runtime = _runtime(call.hass)
    targets = await _targets(call, runtime)
    # Deleting is only safe when every other image on the frame has a local copy,
    # and only the app API can list them.
    if runtime.app is None:
        raise _error("delete_needs_app")
    for device_id in targets.frames:
        frame = runtime.frames[device_id]
        if not frame.supports(Capability.DELETE):
            raise _error("unsupported_for_frame", frame=frame.name)
    deleted = []
    for device_id in targets.frames:
        try:
            index, remaining = await async_delete_backed_up(
                call.hass, runtime, device_id, call.data["which"]
            )
        except ApiError as err:
            raise _api_error(err) from err
        deleted.append({"device_id": device_id, "deleted_index": index, "remaining": remaining})
    return {"deleted": deleted}


# Who may call each action; a test checks it against the registered services.
# "user_admin_source": every user with image_id, only an admin with url or media_content_id.
SERVICE_ROLES: dict[str, str] = {
    "show_image": "user_admin_source",
    "show_random": "user",
    "show_temporarily": "user_admin_source",
    "restore": "user",
    "next": "user",
    "previous": "user",
    "sleep": "user",
    "wake": "user",
    "start_rotation": "admin",
    "stop_rotation": "admin",
    "delete_from_frame": "admin",
    "import_media": "admin",
}


def async_setup_services(hass: HomeAssistant) -> None:
    """Register every action. Handlers look up the loaded entry on each call."""
    optional = SupportsResponse.OPTIONAL
    for name, handler, schema in (
        ("show_image", _show_image, SHOW_IMAGE_SCHEMA),
        ("show_random", _show_random, SHOW_RANDOM_SCHEMA),
        ("show_temporarily", _show_temporarily, SHOW_TEMPORARILY_SCHEMA),
        ("restore", _restore, TARGET_ONLY_SCHEMA),
        ("next", _next, TARGET_ONLY_SCHEMA),
        ("previous", _previous, TARGET_ONLY_SCHEMA),
    ):
        hass.services.async_register(
            DOMAIN, name, handler, schema=schema, supports_response=optional
        )
    # Putting frames to sleep and waking them is open to every user: it can only withhold changes.
    for name, handler, schema in (
        ("sleep", _sleep, SLEEP_SCHEMA),
        ("wake", _wake, TARGET_ONLY_SCHEMA),
    ):
        hass.services.async_register(
            DOMAIN, name, handler, schema=schema, supports_response=optional
        )
    # Schedules and deleting on a frame are admin territory.
    for name, handler, schema in (
        ("start_rotation", _start_rotation, START_ROTATION_SCHEMA),
        ("stop_rotation", _stop_rotation, TARGET_ONLY_SCHEMA),
        ("delete_from_frame", _delete_from_frame, DELETE_SCHEMA),
        # Importing writes files into the library from any URL or media id: admin only, like
        # the panel's import_media command.
        ("import_media", _import_media, IMPORT_SCHEMA),
    ):
        async_register_admin_service(
            hass, DOMAIN, name, handler, schema=schema, supports_response=optional
        )
