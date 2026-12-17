"""Websocket commands for library images, trash, albums and media import."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError, Unauthorized
import probatio

from . import wire
from .const import (
    ADJUSTMENT_KEYS,
    ALBUM_NAME_MAX,
    ALBUMS_MAX,
    DESCRIPTION_MAX,
    DOMAIN,
    QUERY_MAX,
    TAG_MAX,
    TAGS_MAX,
    TITLE_MAX,
)
from .library_errors import LibraryError
from .library_upload import upload_flags
from .media_source import async_import_media
from .runtime import async_notify_changed, async_notify_library
from .websocket_common import Connection, _fields, _is_admin, _rt, _sign

MAX_PAGE = 200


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


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/library/get", probatio.Required("image_id"): str}
)
@websocket_api.async_response
async def ws_library_get(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """One picture by id, from the library or the trash (a link beyond the first page)."""
    try:
        image = _rt(hass).library.image(msg["image_id"])
    except LibraryError:
        connection.send_error(msg["id"], "not_found", "Unknown picture")
        return
    connection.send_result(msg["id"], wire.image_entry(image, _sign(hass, connection)))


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
    result = await async_import_media(
        hass,
        _rt(hass).library,
        msg["media_content_id"],
        title=msg.get("title"),
        albums=[msg["album_id"]] if msg.get("album_id") else None,
    )
    async_notify_library(hass, "upsert", [result.image.id])
    if msg.get("album_id"):
        async_notify_changed(hass, "albums")
    sign = _sign(hass, connection)
    entry = wire.image_entry(result.image, sign)
    connection.send_result(msg["id"], {**entry, **upload_flags(result, msg.get("album_id"), sign)})
