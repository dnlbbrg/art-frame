"""Websocket API of the panel.

Commands and payloads follow ``frontend/src/api/contract.ts`` (``CommandMap``); the test
``test_contract`` checks that every command listed there has a handler here.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import replace
import itertools
from typing import Any
import uuid

from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback, valid_entity_id
from homeassistant.exceptions import ServiceValidationError, Unauthorized
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.loader import async_get_integration
from homeassistant.util.hass_dict import HassKey
import probatio

from . import house, wire
from .api.errors import ApiError
from .api.limiter import RequestLimiter
from .api.limiter_budget import calls_per_change
from .const import (
    ADJUSTMENT_KEYS,
    ALBUM_NAME_MAX,
    ALBUMS_MAX,
    BACKGROUND_NAME_MAX,
    CONF_DAILY_SHARE,
    DESCRIPTION_MAX,
    DOMAIN,
    FRAME_ALBUM_LIMIT,
    LIMITS,
    MAX_DAILY_SHARE,
    MAX_TEMPORARY_SECONDS,
    MIN_DAILY_SHARE,
    PLACE_NAME_MAX,
    PRIORITY_MANUAL,
    QUERY_MAX,
    SHARE_STEP,
    TAG_MAX,
    TAGS_MAX,
    TITLE_MAX,
)
from .frame_specs import ALL_SIZE_CLASSES, FRAME_COLORS
from .http import async_album_entries
from .imaging_recipe import ASPECTS, TONE_KEYS
from .library import EditConflictError, LibraryError
from .media_source import async_import_media
from .models import (
    MOUNTINGS,
    AlbumEntry,
    Capability,
    Delivery,
    FrameInfo,
    Placement,
    Rotation,
    normalized,
)
from .runtime import (
    SIGNAL_CHANGED,
    ArtFrameRuntime,
    async_find_runtime,
    async_is_starting,
    async_notify_changed,
    async_notify_library,
)
from .websocket_battery import PRESET_INTERVALS, _battery_rows, ws_battery_runtime
from .websocket_common import (
    Connection,
    _fields,
    _Handler,
    _is_admin,
    _require_frame,
    _require_place,
    _rt,
    _sign,
)
from .websocket_roles import ROLES
from .websocket_sleep import (
    ws_sleep_away,
    ws_sleep_entity_ids,
    ws_sleep_plan_delete,
    ws_sleep_plan_enable,
    ws_sleep_plan_preview,
    ws_sleep_plan_upsert,
    ws_sleep_wake,
)

DATA_COMMANDS: HassKey[bool] = HassKey(f"{DOMAIN}_panel_commands")
COLOR = probatio.Match(r"^(blur|black|white|#[0-9a-fA-F]{6})\Z")
MAX_PAGE = 200
FRAME_COMMANDS = ("next", "previous", "restore", "resume_schedule", "recheck")
# Answered while the config entry is still setting up. An error sent by the handler itself is not
# logged by Home Assistant, unlike a raised HomeAssistantError (logged at ERROR); the panel retries.
ERR_NOT_READY = "not_ready"


async def _system(
    hass: HomeAssistant, rt: ArtFrameRuntime, sign: wire.Signer, admin: bool
) -> dict[str, Any]:
    integration = await async_get_integration(hass, DOMAIN)
    usage, counts = await rt.library.usage_detail()
    system: dict[str, Any] = {
        "version": str(integration.version or ""),
        "docs_url": integration.documentation,
        "issues_url": integration.issue_tracker,
        "storage": {
            "total": sum(usage.values()),
            "originals": usage["original"],
            "variants": usage["variant"],
            "thumbs": usage["thumb"],
            "trash": usage["trash"],
            # Free disk space is not part of the library, so it stays out of the total.
            "free": await hass.async_add_executor_job(rt.library.free_bytes),
            "path": str(rt.library.root),
            "counts": {
                "originals": counts["original"],
                "variants": counts["variant"],
                "thumbs": counts["thumb"],
                "trash": counts["trash"],
            },
        },
    }
    if admin:
        albums = await rt.library.albums()
        system["zip_url"] = f"{wire.BASE}/album"
        system["zip_urls"] = {a.id: sign(f"{wire.BASE}/album/{a.id}.zip") for a in albums}
    return system


def _entry_of(hass: HomeAssistant, rt: ArtFrameRuntime) -> ConfigEntry:
    """Return the loaded config entry that owns ``rt``."""
    return next(
        e
        for e in hass.config_entries.async_loaded_entries(DOMAIN)
        if getattr(e, "runtime_data", None) is rt
    )


def _empty_usage() -> dict[str, Any]:
    return {"used_today": 0, "share": 0, "reserve": 0, "projected": None}


# ------------------------------------------------------------------ read


@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/bootstrap"})
@websocket_api.async_response
async def ws_bootstrap(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Everything the panel needs to render its first screen."""
    admin = _is_admin(connection)
    rt = async_find_runtime(hass)
    if rt is None:
        entries = hass.config_entries.async_entries(DOMAIN)
        connection.send_result(
            msg["id"],
            {
                "configured": False,
                "entry_id": entries[0].entry_id if entries else None,
                "is_admin": admin,
                "app_auth_failed": False,
                "app_connection": "none",
                "frames": [],
                "places": [],
                "albums": [],
                "backgrounds": [],
                "rotations": [],
                "deliveries": [],
                "usage": _empty_usage(),
                "frame_sync": {},
                "home": {"floors": [], "areas": [], "labels": []},
                "sleep": {"plans": [], "holds": [], "frames": []},
                "limits": dict(LIMITS),
            },
        )
        return
    sign = _sign(hass, connection)
    connection.send_result(
        msg["id"],
        {
            "configured": True,
            "entry_id": _entry_of(hass, rt).entry_id,
            "is_admin": admin,
            "app_auth_failed": admin and rt.app_auth_failed,
            "app_connection": rt.app_connection if admin else "none",
            "frames": [wire.frame_entry(rt, d, sign) for d in rt.frames],
            "places": [p.to_dict() for p in await rt.places.list()],
            "albums": [rt.library.live_album(a).to_dict() for a in await rt.library.albums()],
            "backgrounds": wire.background_entries(rt, sign),
            "rotations": [r.to_dict() for r in rt.scheduler.rotations()],
            "deliveries": wire.deliveries(rt, sign),
            "usage": wire.usage(rt),
            "frame_sync": wire.frame_syncs(rt),
            "home": rt.home,
            "sleep": wire.sleep_state(rt),
            "limits": dict(LIMITS),
            "system": await _system(hass, rt, sign, admin),
        },
    )


def _images(rt: ArtFrameRuntime, detail: dict[str, Any], sign: wire.Signer) -> list[dict[str, Any]]:
    ids: list[str] = detail["image_ids"]
    if detail["change"] == "deleted":
        # Gone for good: the panel only needs the ids to drop them.
        return [{"id": image_id} for image_id in ids]
    images = []
    for image_id in ids:
        try:
            images.append(wire.image_entry(rt.library.image(image_id), sign))
        except LibraryError:
            continue
    return images


# PLR0917: private helper of ws_subscribe; it gets the subscription's closures in one fixed order.
async def _push_collection(  # noqa: PLR0917
    rt: ArtFrameRuntime,
    send: Callable[[dict[str, Any]], None],
    send_frame: Callable[[str], None],
    sign: wire.Signer,
    admin: bool,
    kind: str,
    detail: dict[str, Any] | None,
) -> None:
    """Send the LiveEvent for a SIGNAL_CHANGED; rotations come from the scheduler listener."""
    match kind:
        case "images" if detail:
            send(
                {"type": "library", "change": detail["change"], "images": _images(rt, detail, sign)}
            )
            if detail["change"] in ("trashed", "restored", "deleted"):
                # The per-frame counts of "Von Rahmen" only count pictures outside the trash.
                for device_id, sync in rt.syncs.items():
                    send(
                        {
                            "type": "frame_sync",
                            "device_id": device_id,
                            "status": wire.frame_sync_entry(sync),
                        }
                    )
        case "albums":
            live = [rt.library.live_album(a) for a in await rt.library.albums()]
            send({"type": "albums", "albums": [a.to_dict() for a in live]})
        case "places":
            send({"type": "places", "places": [p.to_dict() for p in await rt.places.list()]})
        case "frames":
            for device_id in [detail["device_id"]] if detail else list(rt.frames):
                send_frame(device_id)
        case "usage":
            send({"type": "usage", "usage": wire.usage(rt)})
        case "frame_sync" if detail and detail.get("device_id") in rt.syncs:
            device_id = detail["device_id"]
            status = wire.frame_sync_entry(rt.syncs[device_id])
            send({"type": "frame_sync", "device_id": device_id, "status": status})
            # The frame's current picture may now link to its library copy.
            send_frame(device_id)
        case "home":
            send({"type": "home", "home": rt.home})
            for device_id in (detail or {}).get("changed", []):
                send_frame(device_id)
        case "app_auth" if admin:
            send({"type": "app_auth", "failed": rt.app_auth_failed})
            send({"type": "app_connection", "state": rt.app_connection})


@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/subscribe"})
@callback
def ws_subscribe(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Push LiveEvents: frames, deliveries, library, albums, places, rotations, usage."""
    rt = _rt(hass)
    msg_id = msg["id"]
    sign = _sign(hass, connection)
    admin = _is_admin(connection)

    def send(event: dict[str, Any]) -> None:
        connection.send_message(websocket_api.event_message(msg_id, event))

    # Fingerprint of the last frame entry sent per frame on this connection: an entry that
    # differs only in its fresh URL signatures is not sent again.
    sent_frames: dict[str, str] = {}

    def send_frame(device_id: str) -> None:
        if device_id not in rt.frames:
            return
        entry = wire.frame_entry(rt, device_id, sign)
        fingerprint = wire.unsigned_fingerprint(entry)
        if sent_frames.get(device_id) == fingerprint:
            return
        sent_frames[device_id] = fingerprint
        send({"type": "frame", "entry": entry})

    @callback
    def delivery(item: Delivery) -> None:
        send({"type": "delivery", "delivery": wire.delivery_entry(rt, item, sign)})
        # Current image, temporary show and confirmation stats follow the delivery.
        send_frame(item.device_id)

    def status_listener(device_id: str) -> Callable[[], None]:
        @callback
        def listener() -> None:
            send_frame(device_id)

        return listener

    @callback
    def rotations_changed() -> None:
        send({"type": "rotations", "rotations": [r.to_dict() for r in rt.scheduler.rotations()]})
        for device_id in rt.frames:
            send_frame(device_id)
        # The sleep figures count planned changes and name schedules that never run,
        # so they follow the rotations.
        send({"type": "sleep", "sleep": wire.sleep_state(rt)})

    @callback
    def sleep_changed() -> None:
        send({"type": "sleep", "sleep": wire.sleep_state(rt)})

    @callback
    def usage_changed(snapshot: dict[str, Any]) -> None:
        send({"type": "usage", "usage": wire.usage(rt, snapshot)})

    @callback
    def changed(kind: str, detail: dict[str, Any] | None = None) -> None:
        hass.async_create_task(
            _push_collection(rt, send, send_frame, sign, admin, kind, detail), eager_start=True
        )

    unsubs = [
        async_dispatcher_connect(hass, SIGNAL_CHANGED, changed),
        rt.scheduler.async_add_listener(rotations_changed),
        rt.scheduler.sleep.async_add_listener(sleep_changed),
        rt.limiter.async_add_listener(usage_changed),
        *(c.async_add_listener(status_listener(d)) for d, c in rt.coordinators.items()),
        *(q.async_add_listener(delivery) for q in rt.queues.values()),
    ]

    @callback
    def unsubscribe() -> None:
        for unsub in unsubs:
            unsub()

    connection.subscriptions[msg_id] = unsubscribe
    connection.send_result(msg_id)


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/library/list",
        probatio.Optional("cursor"): probatio.Any(str, None),
        probatio.Optional("limit", default=60): probatio.All(
            int, probatio.Range(min=1, max=MAX_PAGE)
        ),
        probatio.Optional("album"): probatio.Any(str, None),
        probatio.Optional("query"): probatio.Any(
            probatio.All(str, probatio.Length(max=QUERY_MAX)), None
        ),
        probatio.Optional("view", default="all"): probatio.In(["all", "imports", "trash"]),
        probatio.Optional("frame"): probatio.Any(str, None),
    }
)
@websocket_api.async_response
async def ws_library_list(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """One page of the library, newest first, with the total of matching images.

    ``frame`` (only with the imports view) keeps the pictures found on that frame.
    """
    rt = _rt(hass)
    library = rt.library
    album, query, view, frame = msg.get("album"), msg.get("query"), msg["view"], msg.get("frame")
    if frame is not None and view != "imports":
        connection.send_error(msg["id"], "invalid_format", "frame needs the imports view")
        return
    names = {device_id: info.name for device_id, info in rt.frames.items()}
    images, cursor = await library.list(
        msg.get("cursor"),
        msg["limit"],
        album=album,
        query=query,
        view=view,
        frame=frame,
        frame_names=names,
    )
    sign = _sign(hass, connection)
    connection.send_result(
        msg["id"],
        {
            "images": [wire.image_entry(i, sign) for i in images],
            "next_cursor": cursor,
            "total": library.count(album, query, view, frame, names),
        },
    )


# ---------------------------------------------------------------- library


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/library/update",
        probatio.Required("image_id"): str,
        probatio.Optional("title"): probatio.Any(
            probatio.All(str, probatio.Length(max=TITLE_MAX)), None
        ),
        probatio.Optional("description"): probatio.Any(
            probatio.All(str, probatio.Length(max=DESCRIPTION_MAX)), None
        ),
        probatio.Optional("albums"): probatio.All([str], probatio.Length(max=ALBUMS_MAX)),
        probatio.Optional("tags"): probatio.All(
            [probatio.All(str, probatio.Length(max=TAG_MAX))], probatio.Length(max=TAGS_MAX)
        ),
        probatio.Optional("protected"): bool,
        probatio.Optional("focal"): probatio.All(
            [probatio.Coerce(float)], probatio.Length(min=2, max=2)
        ),
        probatio.Optional("adjustments"): {probatio.In(ADJUSTMENT_KEYS): probatio.Coerce(float)},
    }
)
@websocket_api.async_response
async def ws_library_update(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Edit metadata, albums, focal point and adjustments. ``protected`` needs admin."""
    rt = _rt(hass)
    fields = _fields(msg, "image_id")
    if "protected" in fields and not _is_admin(connection):
        raise Unauthorized
    albums = fields.pop("albums", None)
    image_id = msg["image_id"]
    if albums is not None:
        known = {a.id for a in await rt.library.albums()}
        if set(albums) - known:
            raise ServiceValidationError(translation_domain=DOMAIN, translation_key="unknown_album")
        await rt.library.set_image_albums(image_id, albums)
        async_notify_changed(hass, "albums")
    image = await rt.library.update(image_id, **fields) if fields else rt.library.image(image_id)
    async_notify_library(hass, "upsert", [image_id])
    connection.send_result(msg["id"], wire.image_entry(image, _sign(hass, connection)))


# Recipe v2 of the Bildstudio: typed, range checked, no unknown keys.
_TONE = probatio.All(probatio.Coerce(int), probatio.Range(min=-100, max=100))
_UNIT = probatio.All(probatio.Coerce(float), probatio.Range(min=0, max=1))
RECIPE_SCHEMA = probatio.Schema(
    {
        probatio.Optional("v"): 2,
        probatio.Optional("rev"): int,
        probatio.Optional("updated"): str,
        probatio.Optional("updated_by"): str,
        probatio.Required("geometry"): {
            probatio.Required("rot90"): probatio.In([0, 1, 2, 3]),
            probatio.Required("flip_h"): bool,
            probatio.Required("flip_v"): bool,
            probatio.Required("straighten"): probatio.All(
                probatio.Coerce(float), probatio.Range(min=-45, max=45)
            ),
            probatio.Required("perspective"): {
                probatio.Required("v"): _TONE,
                probatio.Required("h"): _TONE,
            },
        },
        probatio.Required("tone"): {
            **{probatio.Required(k): _TONE for k in TONE_KEYS if k != "sharpness"},
            probatio.Required("sharpness"): probatio.All(
                probatio.Coerce(int), probatio.Range(min=0, max=100)
            ),
            probatio.Required("helper"): probatio.Any(
                None,
                {
                    probatio.Required("kind"): probatio.In(["balance", "punch"]),
                    probatio.Required("amount"): probatio.All(
                        probatio.Coerce(int), probatio.Range(min=0, max=100)
                    ),
                    probatio.Required("black"): _UNIT,
                    probatio.Required("white"): _UNIT,
                    probatio.Required("gamma"): probatio.All(
                        probatio.Coerce(float), probatio.Range(min=0.2, max=5)
                    ),
                },
            ),
        },
        probatio.Required("focal_o"): probatio.All([_UNIT], probatio.Length(min=2, max=2)),
        probatio.Required("crops"): {
            probatio.In(list(ASPECTS)): {
                probatio.Required("cx"): _UNIT,
                probatio.Required("cy"): _UNIT,
                probatio.Required("size"): probatio.All(
                    probatio.Coerce(float), probatio.Range(min=0.001, max=1)
                ),
                probatio.Required("ar"): probatio.In(["frame", "original", "free"]),
                probatio.Optional("ratio"): probatio.All(
                    probatio.Coerce(float), probatio.Range(min=0.2, max=5)
                ),
                probatio.Required("made_for"): probatio.In(["portrait", "landscape"]),
            }
        },
        probatio.Required("finish"): {
            probatio.Required("fit"): probatio.In(["cover", "contain"]),
            probatio.Optional("background"): probatio.In(
                ["blur", "white", "black", "red", "yellow", "blue", "green"]
            ),
            probatio.Required("mat"): probatio.Any(
                None,
                {
                    probatio.Required("percent"): probatio.All(
                        probatio.Coerce(int), probatio.Range(min=0, max=20)
                    ),
                    probatio.Required("color"): probatio.In(
                        ["white", "black", "red", "yellow", "blue", "green"]
                    ),
                },
            ),
        },
    }
)


async def _edit_reply(hass: HomeAssistant, image: Any) -> dict[str, Any]:
    edit = image.edit or {}
    reply = {"recipe": image.edit, "rev": int(edit.get("rev", 0)), "updated_by_name": None}
    if edit.get("updated_by"):
        user = await hass.auth.async_get_user(edit["updated_by"])
        reply["updated_by_name"] = user.name if user else None
    return reply


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/library/get_edit", probatio.Required("image_id"): str}
)
@websocket_api.async_response
async def ws_library_get_edit(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Return the image's Bildstudio recipe (None when it was never edited) and its revision."""
    image = _rt(hass).library.image(msg["image_id"])
    connection.send_result(msg["id"], await _edit_reply(hass, image))


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/library/save_edit",
        probatio.Required("image_id"): str,
        probatio.Required("recipe"): RECIPE_SCHEMA,
        probatio.Optional("base_rev"): probatio.Any(int, None),
    }
)
@websocket_api.async_response
async def ws_library_save_edit(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Store a recipe; ``edit_conflict`` when someone saved since ``base_rev``."""
    try:
        image = await _rt(hass).library.save_edit(
            msg["image_id"],
            msg["recipe"],
            msg.get("base_rev"),
            connection.user.id if connection.user else None,
        )
    except EditConflictError as err:
        connection.send_error(msg["id"], "edit_conflict", str(err))
        return
    async_notify_library(hass, "upsert", [image.id])
    connection.send_result(msg["id"], await _edit_reply(hass, image))


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/library/clear_edit", probatio.Required("image_id"): str}
)
@websocket_api.async_response
async def ws_library_clear_edit(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Remove the recipe: the image is sent as the original again."""
    image = await _rt(hass).library.clear_edit(msg["image_id"])
    async_notify_library(hass, "upsert", [image.id])
    connection.send_result(msg["id"], await _edit_reply(hass, image))


async def _each(ids: list[str], action: Callable[[str], Any]) -> list[str]:
    """Run action per id; return the ids it worked for (protected or pinned are skipped)."""
    done: list[str] = []
    for image_id in ids:
        try:
            await action(image_id)
        except LibraryError:
            continue
        done.append(image_id)
    return done


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/library/trash", probatio.Required("image_ids"): [str]}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_library_trash(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Move images to the trash. Pinned and protected non-frame images stay where they are."""
    trashed = await _each(msg["image_ids"], _rt(hass).library.trash)
    async_notify_library(hass, "trashed", trashed)
    async_notify_changed(hass, "albums")
    connection.send_result(msg["id"], {"trashed": trashed})


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/library/restore", probatio.Required("image_ids"): [str]}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_library_restore(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Take images out of the trash."""
    restored = await _each(msg["image_ids"], _rt(hass).library.restore)
    async_notify_library(hass, "restored", restored)
    async_notify_changed(hass, "albums")
    connection.send_result(msg["id"], {"restored": restored})


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/library/purge",
        probatio.Required("image_ids"): probatio.Any("all", [str]),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_library_purge(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Delete images in the trash for good (all of it, or the given ones)."""
    library = _rt(hass).library
    if msg["image_ids"] == "all":
        # Emptying keeps protected copies: they go one by one, after their own confirmation.
        wanted = [
            i.id for i in (await library.list(None, 10**9, view="trash"))[0] if not i.protected
        ]
    else:
        wanted = list(msg["image_ids"])
    before = {i.id for i in (await library.list(None, 10**9, view="trash"))[0]}
    purged = await library.purge_trash(image_ids=wanted)
    after = {i.id for i in (await library.list(None, 10**9, view="trash"))[0]}
    async_notify_library(hass, "deleted", sorted(before - after))
    async_notify_changed(hass, "albums")
    connection.send_result(msg["id"], {"purged": purged})


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/album/create",
        probatio.Required("name"): probatio.All(str, probatio.Length(min=1, max=ALBUM_NAME_MAX)),
        probatio.Optional("image_ids"): [str],
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_album_create(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Create an album, optionally with images."""
    library = _rt(hass).library
    album = await library.create_album(msg["name"])
    if image_ids := msg.get("image_ids"):
        try:
            album = await library.set_album_images(album.id, image_ids)
        except LibraryError:
            await library.delete_album(album.id)
            raise
        async_notify_library(hass, "upsert", image_ids)
    async_notify_changed(hass, "albums")
    connection.send_result(msg["id"], library.live_album(album).to_dict())


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/album/update",
        probatio.Required("album_id"): str,
        probatio.Optional("name"): probatio.All(str, probatio.Length(min=1, max=ALBUM_NAME_MAX)),
        probatio.Optional("image_ids"): [str],
        probatio.Optional("cover_image_id"): probatio.Any(str, None),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_album_update(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Rename an album, replace its images or pick its cover."""
    library = _rt(hass).library
    album_id = msg["album_id"]
    album = None
    if "name" in msg:
        album = await library.rename_album(album_id, msg["name"])
    if "image_ids" in msg:
        before = set(
            library.live_album(
                next(a for a in await library.albums() if a.id == album_id)
            ).image_ids
        )
        album = await library.set_album_images(album_id, msg["image_ids"])
        async_notify_library(hass, "upsert", sorted(before ^ set(msg["image_ids"])))
    if "cover_image_id" in msg:
        album = await library.set_album_cover(album_id, msg["cover_image_id"])
    if album is None:
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="nothing_to_update")
    async_notify_changed(hass, "albums")
    connection.send_result(msg["id"], library.live_album(album).to_dict())


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/album/delete",
        probatio.Required("album_id"): str,
        probatio.Optional("with_images", default=False): bool,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_album_delete(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Delete an album; with_images moves images found in no other album to the trash."""
    library = _rt(hass).library
    members = next((a.image_ids for a in await library.albums() if a.id == msg["album_id"]), [])
    trashed = await library.delete_album(msg["album_id"], with_images=msg["with_images"])
    async_notify_changed(hass, "albums")
    async_notify_library(hass, "upsert", [i for i in members if i not in trashed])
    async_notify_library(hass, "trashed", trashed)
    connection.send_result(msg["id"], {})


# ------------------------------------------------------------ deliveries


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/send",
        probatio.Required("image_ids"): probatio.All(
            [str], probatio.Length(min=1, max=FRAME_ALBUM_LIMIT)
        ),
        probatio.Required("targets"): probatio.All([str], probatio.Length(min=1)),
        probatio.Optional("fit", default="cover"): probatio.In(["cover", "contain"]),
        probatio.Optional("temporary_seconds"): probatio.Any(
            None, probatio.All(int, probatio.Range(min=10, max=MAX_TEMPORARY_SECONDS))
        ),
    }
)
@websocket_api.async_response
async def ws_send(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Queue every image for every target frame, validating all of it first."""
    rt = _rt(hass)
    targets = list(dict.fromkeys(msg["targets"]))
    for device_id in targets:
        frame = _require_frame(rt, device_id)
        if device_id not in rt.queues or not frame.offers(Capability.UPLOAD):
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key="cannot_receive",
                translation_placeholders={"frame": frame.name},
            )
    for image_id in msg["image_ids"]:
        try:
            await rt.library.get(image_id)
        except LibraryError as err:
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="image_not_found"
            ) from err
    deliveries = [
        await rt.queues[device_id].submit(
            image_id,
            fit=msg["fit"],
            priority=PRIORITY_MANUAL,
            source="panel",
            temporary_seconds=msg.get("temporary_seconds"),
        )
        for image_id, device_id in itertools.product(msg["image_ids"], targets)
    ]
    sign = _sign(hass, connection)
    connection.send_result(
        msg["id"], {"deliveries": [wire.delivery_entry(rt, d, sign) for d in deliveries]}
    )


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/delivery/cancel", probatio.Required("delivery_id"): str}
)
@websocket_api.async_response
async def ws_delivery_cancel(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Cancel a delivery that has not started uploading."""
    rt = _rt(hass)
    for queue in rt.queues.values():
        if any(d.id == msg["delivery_id"] for d in queue.history()):
            connection.send_result(msg["id"], {"cancelled": await queue.cancel(msg["delivery_id"])})
            return
    connection.send_result(msg["id"], {"cancelled": False})


# ----------------------------------------------------------------- frames


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/frame/command",
        probatio.Required("device_id"): str,
        probatio.Required("command"): probatio.In(FRAME_COMMANDS),
    }
)
@websocket_api.async_response
async def ws_frame_command(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Next or previous image, restore a temporary show, end a schedule pause, or poll once."""
    rt = _rt(hass)
    device_id = msg["device_id"]
    frame = _require_frame(rt, device_id)
    command = msg["command"]
    try:
        if command in ("next", "previous"):
            if not frame.offers(Capability.NEXT_PREVIOUS):
                raise ServiceValidationError(
                    translation_domain=DOMAIN,
                    translation_key="cannot_change_itself",
                    translation_placeholders={"frame": frame.name},
                )
            await (rt.openapi.next if command == "next" else rt.openapi.previous)(device_id)
            await rt.coordinators[device_id].poll()
        elif command == "restore":
            await rt.queues[device_id].restore()
        elif command == "resume_schedule":
            if not _is_admin(connection):
                raise Unauthorized
            await rt.scheduler.resume_frame(device_id)
        else:
            await rt.coordinators[device_id].poll()
    except ApiError as err:
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="api_error",
            translation_placeholders={"error": str(err)},
        ) from err
    async_notify_changed(hass, "frames", {"device_id": device_id})
    connection.send_result(msg["id"], {})


# Frame settings that change the frame's outer size as it hangs on a wall.
_SHAPE_FIELDS = {"mounting", "orientation", "size_class", "frame_color"}


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/frame/update",
        probatio.Required("device_id"): str,
        probatio.Optional("name"): probatio.All(str, probatio.Length(max=64)),
        probatio.Optional("area_id"): probatio.Any(str, None),
        probatio.Optional("mounting"): probatio.In(MOUNTINGS),
        probatio.Optional("orientation"): probatio.In(["portrait", "landscape"]),
        probatio.Optional("mat_percent"): probatio.All(
            probatio.Coerce(float), probatio.Range(min=0, max=30)
        ),
        probatio.Optional("contain_background"): COLOR,
        probatio.Optional("size_class"): probatio.In(ALL_SIZE_CLASSES),
        probatio.Optional("frame_color"): probatio.In(FRAME_COLORS),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_frame_update(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Change name, room, mounting or orientation, mat, contain background, size or colour.

    The name and the room are Home Assistant's (``name_by_user`` and the device area); an empty
    name clears ``name_by_user``.
    """
    rt = _rt(hass)
    device_id = msg["device_id"]
    _require_frame(rt, device_id)
    fields = _fields(msg, "device_id")
    if not fields:
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="nothing_to_update")
    in_ha = {k: fields.pop(k) for k in ("name", "area_id") if k in fields}
    # All or nothing: every field is checked before the first write, and the writes below run
    # up to the first await without a suspension point, so no reader sees half an update.
    fields = rt.check_frame_update(device_id, fields)
    if in_ha:
        if rt.house is None:
            raise ServiceValidationError(translation_domain=DOMAIN, translation_key="not_loaded")
        house.async_write_device(
            hass,
            rt.house.entry_id,
            device_id,
            name=in_ha.get("name"),
            area_id=in_ha.get("area_id"),
            set_name="name" in in_ha,
            set_area="area_id" in in_ha,
        )
        if "name" in in_ha:
            rt.panel_names.pop(device_id, None)
        rt.house.refresh()
    if fields:
        await rt.async_update_frame(device_id, **fields)
    if "name" in in_ha:
        await rt.async_drop_panel_name(device_id)
    if fields.keys() & _SHAPE_FIELDS:
        # the frame keeps its centre on every wall at its new size and moves off a neighbour
        await rt.places.refit(rt.frames.values())
        async_notify_changed(hass, "places")
    async_notify_changed(hass, "frames", {"device_id": msg["device_id"]})
    connection.send_result(
        msg["id"], wire.frame_entry(rt, msg["device_id"], _sign(hass, connection))
    )


ALBUM_WIRE_FIELDS = (
    "album_id",
    "image_index",
    "angle",
    "on_frame",
    "title",
    "description",
    "created_by_api",
)


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/frame/album",
        probatio.Required("device_id"): str,
        probatio.Optional("fresh", default=True): bool,
    }
)
@websocket_api.async_response
async def ws_frame_album(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Return the frame's own album with thumbnails proxied through Home Assistant.

    With fresh=False (the panel signing its links anew) the album the coordinator already
    holds is signed again, so no app request goes out.
    """
    rt = _rt(hass)
    device_id = msg["device_id"]
    _require_frame(rt, device_id)
    coordinator = rt.coordinators[device_id]
    if not msg["fresh"] and coordinator.album is not None:
        entries = coordinator.album
    else:
        entries = await async_album_entries(hass, rt, device_id, fresh=msg["fresh"])
        coordinator.set_album(entries)
    sign = _sign(hass, connection)
    sync = rt.syncs.get(device_id)

    def copy_of(entry: AlbumEntry) -> dict[str, Any]:
        copy = sync.library_copy(entry.album_id) if sync is not None else None
        return {"image_id": copy[0] if copy else None, "in_trash": bool(copy and copy[1])}

    # An explicit list: the vendor's presigned links (thumb_url, main_url) carry the account
    # id and a signature and never leave Home Assistant; the thumbnail goes through the proxy.
    result = [
        {
            **{field: getattr(entry, field) for field in ALBUM_WIRE_FIELDS},
            **copy_of(entry),
            "proxied_thumb_url": sign(
                f"{wire.BASE}/frame/{device_id}/album/{entry.image_index}/thumb"
            ),
        }
        for entry in entries
    ]
    connection.send_result(msg["id"], {"entries": result, "capacity": FRAME_ALBUM_LIMIT})


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/frame/delete",
        probatio.Required("device_id"): str,
        probatio.Optional("which", default="oldest"): probatio.In(["oldest", "newest", "random"]),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_frame_delete(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Delete one image on the frame after its whole album is backed up to the library."""
    # PLC0415: services loads at setup; importing it here at module level cycles via panel.
    from .services import async_delete_backed_up  # noqa: PLC0415

    rt = _rt(hass)
    frame = _require_frame(rt, msg["device_id"])
    if rt.app is None:
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="delete_needs_app")
    if not frame.supports(Capability.DELETE):
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="unsupported_for_frame",
            translation_placeholders={"frame": frame.name},
        )
    try:
        index, remaining = await async_delete_backed_up(hass, rt, msg["device_id"], msg["which"])
    except ApiError as err:
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="api_error",
            translation_placeholders={"error": str(err)},
        ) from err
    async_notify_changed(hass, "frames", {"device_id": msg["device_id"]})
    connection.send_result(msg["id"], {"deleted_index": index, "remaining": remaining})


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/frame_sync/retry",
        probatio.Optional("device_id"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_frame_sync_retry(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Copy the frames' pictures again now, after a failure or a reached cap."""
    rt = _rt(hass)
    device_id = msg.get("device_id")
    if device_id is not None:
        _require_frame(rt, device_id)
    for key, sync in rt.syncs.items():
        if device_id is None or key == device_id:
            await sync.retry()
    connection.send_result(msg["id"], {"frame_sync": wire.frame_syncs(rt)})


# ----------------------------------------------------------------- places

_PLACEMENT = probatio.Schema(
    {
        probatio.Required("device_id"): str,
        probatio.Required("x"): probatio.Coerce(float),
        probatio.Required("y"): probatio.Coerce(float),
        probatio.Required("width"): probatio.Coerce(float),
        probatio.Optional("rotation", default=0): probatio.In(MOUNTINGS),
    }
)


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/place/create",
        probatio.Required("name"): probatio.All(str, probatio.Length(min=1, max=PLACE_NAME_MAX)),
        probatio.Required("background_id"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_place_create(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Create a place."""
    place = await _rt(hass).places.create(msg["name"], msg["background_id"])
    async_notify_changed(hass, "places")
    connection.send_result(msg["id"], place.to_dict())


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/place/update",
        probatio.Required("place_id"): str,
        probatio.Optional("name"): probatio.All(str, probatio.Length(min=1, max=PLACE_NAME_MAX)),
        probatio.Optional("background_id"): str,
        probatio.Optional("order"): int,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_place_update(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Rename a place, change its background or order."""
    rt = _rt(hass)
    await rt.places.update(msg["place_id"], **_fields(msg, "place_id"))
    if "background_id" in msg:
        # a shipped photo brings its own width: the frames are redrawn on it
        await rt.places.refit(rt.frames.values())
    place = next(p for p in await rt.places.list() if p.id == msg["place_id"])
    async_notify_changed(hass, "places")
    connection.send_result(msg["id"], place.to_dict())


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/place/delete", probatio.Required("place_id"): str}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_place_delete(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Delete a place."""
    await _rt(hass).places.delete(msg["place_id"])
    async_notify_changed(hass, "places")
    connection.send_result(msg["id"], {})


_FRACTION = probatio.All(probatio.Coerce(float), probatio.Range(min=0, max=1))
_BOX = probatio.Schema(
    {
        probatio.Required("x"): _FRACTION,
        probatio.Required("y"): _FRACTION,
        probatio.Required("w"): _FRACTION,
        probatio.Required("h"): _FRACTION,
    }
)
_MEASURE = probatio.Schema(
    {
        probatio.Required("x1"): _FRACTION,
        probatio.Required("y1"): _FRACTION,
        probatio.Required("x2"): _FRACTION,
        probatio.Required("y2"): _FRACTION,
        probatio.Required("mm"): probatio.All(
            probatio.Coerce(float), probatio.Range(min=1, max=100_000)
        ),
    }
)


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/background/update",
        probatio.Required("background_id"): str,
        probatio.Optional("name"): probatio.All(
            str, probatio.Length(min=1, max=BACKGROUND_NAME_MAX)
        ),
        probatio.Optional("crop"): _BOX,
        probatio.Optional("measure"): probatio.Any(None, _MEASURE),
        probatio.Optional("free_area"): probatio.Any(None, _BOX),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_background_update(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Rename an own wall photo, crop it, measure it or mark its free wall."""
    rt = _rt(hass)
    await rt.places.update_background(msg["background_id"], **_fields(msg, "background_id"))
    # a new scale or free wall moves the frames of the places on it
    await rt.places.refit(rt.frames.values())
    async_notify_changed(hass, "places")
    sign = _sign(hass, connection)
    entry = next(b for b in wire.background_entries(rt, sign) if b["id"] == msg["background_id"])
    connection.send_result(msg["id"], {"background": entry})


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/background/delete",
        probatio.Required("background_id"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_background_delete(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Delete an own wall photo; the places on it move to the default shipped photo."""
    rt = _rt(hass)
    moved = await rt.places.delete_background(msg["background_id"])
    await rt.places.refit(rt.frames.values())
    async_notify_changed(hass, "places")
    connection.send_result(
        msg["id"], {"moved": moved, "places": [p.to_dict() for p in await rt.places.list()]}
    )


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/place/placements",
        probatio.Required("place_id"): str,
        probatio.Required("placements"): [_PLACEMENT],
        # one metre of frame on a ten metre photo at most: a bound, not a measurement
        probatio.Optional("wall_width_mm"): probatio.All(
            probatio.Coerce(float), probatio.Range(min=100, max=100000)
        ),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_place_placements(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Replace the frame placements of a place."""
    rt = _rt(hass)
    for item in msg["placements"]:
        _require_frame(rt, item["device_id"])
    ids = {item["device_id"] for item in msg["placements"]}
    places = await rt.places.list()
    if any(p.id == msg["place_id"] and p.default_name for p in places) and ids != set(rt.frames):
        # The overview always shows every frame, none leaves or joins by hand
        raise ServiceValidationError(
            translation_domain=DOMAIN, translation_key="overview_holds_all"
        )
    place = await rt.places.set_placements(
        msg["place_id"],
        [Placement.from_dict(p) for p in msg["placements"]],
        msg.get("wall_width_mm"),
    )
    async_notify_changed(hass, "places")
    connection.send_result(msg["id"], place.to_dict())


# -------------------------------------------------------------- rotations


async def _validated_rotation(rt: ArtFrameRuntime, data: dict[str, Any]) -> Rotation:
    data = {**data, "id": data.get("id") or uuid.uuid4().hex}
    try:
        rotation = normalized(Rotation.from_dict(data))
    except (KeyError, TypeError, ValueError) as err:
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="invalid_rotation",
            translation_placeholders={"error": str(err)},
        ) from err
    if rotation.order not in ("shuffle", "sequential"):
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="invalid_rotation_order",
            translation_placeholders={"order": str(rotation.order)},
        )
    if rotation.mode not in ("rotate", "static"):
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="invalid_rotation_mode",
            translation_placeholders={"mode": str(rotation.mode)},
        )
    if rotation.source not in ("albums", "library", "frame"):
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="invalid_rotation_source",
            translation_placeholders={"source": str(rotation.source)},
        )
    if rotation.target_type == "frame":
        frame = _require_frame(rt, rotation.target_id)
    elif rotation.target_type == "place":
        frame = None
        await _require_place(rt, rotation.target_id)
    else:
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="unknown_target_type",
            translation_placeholders={"target_type": str(rotation.target_type)},
        )
    await _validate_source(rt, rotation, frame)
    if rotation.only_when is not None and not valid_entity_id(rotation.only_when):
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="invalid_only_when",
            translation_placeholders={"entity": rotation.only_when},
        )
    return rotation


async def _validate_source(
    rt: ArtFrameRuntime, rotation: Rotation, frame: FrameInfo | None
) -> None:
    """Refuse a source the rotation cannot draw from; a static one may keep a deleted album."""
    if rotation.source == "frame":
        if frame is None:
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="frame_source_needs_frame"
            )
        if not frame.supports(Capability.NEXT_PREVIOUS):
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key="frame_source_unsupported",
                translation_placeholders={"frame": frame.name},
            )
        if rotation.order != "sequential":
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="frame_source_in_order"
            )
    if rotation.source != "albums" or rotation.mode == "static":
        return
    if not rotation.album_ids:
        raise ServiceValidationError(
            translation_domain=DOMAIN, translation_key="source_needs_album"
        )
    known = {a.id for a in await rt.library.albums()}
    if any(album_id not in known for album_id in rotation.album_ids):
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="unknown_album")


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/rotation/upsert", probatio.Required("rotation"): dict}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_rotation_upsert(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Create or replace a rotation; the scheduler rejects budget overruns."""
    rt = _rt(hass)
    saved = await rt.scheduler.upsert(await _validated_rotation(rt, msg["rotation"]))
    connection.send_result(msg["id"], saved.to_dict())


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/rotation/delete", probatio.Required("rotation_id"): str}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_rotation_delete(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Delete a rotation."""
    await _rt(hass).scheduler.delete(msg["rotation_id"])
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/rotation/enable",
        probatio.Required("rotation_id"): str,
        probatio.Required("enabled"): bool,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_rotation_enable(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Switch a rotation on or off and return it."""
    scheduler = _rt(hass).scheduler
    await scheduler.set_enabled(msg["rotation_id"], msg["enabled"])
    saved = next(r for r in scheduler.rotations() if r.id == msg["rotation_id"])
    connection.send_result(msg["id"], saved.to_dict())


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/rotation/preview_usage",
        probatio.Required("rotation"): dict,
    }
)
@websocket_api.async_response
async def ws_rotation_preview_usage(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Projected daily API calls with this rotation added or replaced."""
    rt = _rt(hass)
    rotation = await _validated_rotation(rt, msg["rotation"])
    load = await rt.scheduler.preview(rotation)
    targets = [d for d in rt.scheduler.targets_of(rotation) if d in rt.frames]
    battery = {
        device_id: rows
        for device_id in rt.scheduler.targets_of(rotation)
        if device_id in rt.frames and (rows := _battery_rows(rt, rotation, device_id))
    }
    connection.send_result(
        msg["id"],
        {
            "projected": load["projected"],
            "base_load": load["base_load"],
            "limit": load["limit"],
            "share": rt.daily_share,
            "battery": battery,
            "calls_per_change": 0 if rotation.mode == "static" else calls_per_change(rotation),
            "per_interval": await _per_interval(rt, rotation, targets),
        },
    )


async def _per_interval(
    rt: ArtFrameRuntime, rotation: Rotation, targets: list[str]
) -> list[dict[str, Any]]:
    """Return what every preset interval (and the draft's own) would mean for this rotation.

    Requests are the upper bound of the limiter, the changes a day count windows, sleep plans
    and the battery dwell. A static draft has no cost to compare.
    """
    if rotation.mode == "static":
        return []
    scheduler = rt.scheduler
    rows = []
    for minutes in sorted({*PRESET_INTERVALS, rotation.interval_minutes}):
        # A draft that is switched off still shows what it would cost once on.
        at = replace(rotation, interval_minutes=minutes, enabled=True)
        load = await scheduler.preview(at)
        rows.append(
            {
                "minutes": minutes,
                "changes_per_day": {d: scheduler.changes_per_day(at, d) for d in targets},
                "requests_per_day": RequestLimiter.rotation_load([at], len(targets)),
                "projected": load["projected"],
                "fits": load["projected"] <= load["limit"],
                "dwell_minutes": {
                    d: int(scheduler.dwell_of(at, d).total_seconds() // 60) for d in targets
                },
            }
        )
    return rows


def _whole_hundreds(value: int) -> int:
    """Refuse a share off the whole hundreds, as the options flow does."""
    if value % SHARE_STEP:
        raise probatio.Invalid(f"value must be a multiple of {SHARE_STEP}")
    return value


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/usage/set_share",
        probatio.Required("share"): probatio.All(
            int, probatio.Range(min=MIN_DAILY_SHARE, max=MAX_DAILY_SHARE), _whole_hundreds
        ),
    }
)
@websocket_api.require_admin
@callback
def ws_usage_set_share(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Store a new daily share in the entry options and apply it in place, without a reload.

    The bounds are the options flow's. The options listener sees the share already applied
    and does nothing more, so the panel and the options dialog end in the same state.
    """
    rt = _rt(hass)
    share = int(msg["share"])
    entry = _entry_of(hass, rt)
    hass.config_entries.async_update_entry(
        entry, options={**entry.options, CONF_DAILY_SHARE: share}
    )
    if share != rt.daily_share:
        rt.set_share(share)
        async_notify_changed(hass, "usage")
    connection.send_result(msg["id"], wire.usage(rt))


# ----------------------------------------------------------------- import


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/import_media",
        probatio.Required("media_content_id"): str,
        probatio.Optional("title"): probatio.Any(str, None),
        probatio.Optional("album_id"): probatio.Any(str, None),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_import_media(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Copy an image from the media browser into the library."""
    image, scaled = await async_import_media(
        hass,
        _rt(hass).library,
        msg["media_content_id"],
        title=msg.get("title"),
        albums=[msg["album_id"]] if msg.get("album_id") else None,
    )
    async_notify_library(hass, "upsert", [image.id])
    entry = wire.image_entry(image, _sign(hass, connection))
    connection.send_result(msg["id"], {**entry, **({"scaled": list(scaled)} if scaled else {})})


COMMANDS: tuple[_Handler, ...] = (
    ws_bootstrap,
    ws_subscribe,
    ws_library_list,
    ws_library_update,
    ws_library_get_edit,
    ws_library_save_edit,
    ws_library_clear_edit,
    ws_library_trash,
    ws_library_restore,
    ws_library_purge,
    ws_album_create,
    ws_album_update,
    ws_album_delete,
    ws_send,
    ws_delivery_cancel,
    ws_frame_command,
    ws_frame_update,
    ws_frame_album,
    ws_frame_delete,
    ws_frame_sync_retry,
    ws_place_create,
    ws_place_update,
    ws_place_delete,
    ws_place_placements,
    ws_background_update,
    ws_background_delete,
    ws_rotation_upsert,
    ws_rotation_delete,
    ws_rotation_enable,
    ws_rotation_preview_usage,
    ws_usage_set_share,
    ws_battery_runtime,
    ws_sleep_plan_upsert,
    ws_sleep_plan_preview,
    ws_sleep_plan_delete,
    ws_sleep_plan_enable,
    ws_sleep_away,
    ws_sleep_wake,
    ws_sleep_entity_ids,
    ws_import_media,
)


def command_names() -> list[str]:
    """Return the message types of all registered commands."""
    return [handler._ws_command for handler in COMMANDS]  # type: ignore[attr-defined]


def _when_ready(handler: _Handler) -> _Handler:
    """Answer ``not_ready`` instead of running ``handler`` while the entry is still starting."""

    @callback
    def guarded(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
        if async_is_starting(hass):
            connection.send_error(msg["id"], ERR_NOT_READY, "Art Frame Studio is starting")
            return
        handler(hass, connection, msg)

    return guarded


def async_register_commands(hass: HomeAssistant) -> None:
    """Register all commands once per Home Assistant run."""
    if hass.data.get(DATA_COMMANDS):
        return
    hass.data[DATA_COMMANDS] = True
    for command in COMMANDS:
        websocket_api.async_register_command(
            hass,
            command._ws_command,  # type: ignore[attr-defined]
            _when_ready(command),
            command._ws_schema,  # type: ignore[attr-defined]
        )


__all__ = ["ROLES", "async_register_commands", "command_names"]
