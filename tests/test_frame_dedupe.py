"""One library entry per picture: frame copies of library pictures (frame_dedupe.py).

Synthetic block pictures only. A library picture is sent by rendering its variant; the fake frame
then shows a re-encoded copy of that variant, as the cloud does.
"""

from __future__ import annotations

import io
from pathlib import Path
from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.util import dt as dt_util
from PIL import Image
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.const import FRAME_IMPORT_SOURCE
from custom_components.artframe_studio.frame_dedupe import library_twin, merge_frame_copies
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import FrameOrigin, LibraryImage
from custom_components.artframe_studio.runtime import SIGNAL_CHANGED

from .fakes import pattern
from .frame_sync_support import (  # noqa: F401
    PKG,
    Side,
    frame_counted_fetch,
    frame_downloads,
    frame_library,
    frame_pauses,
    imports,
)
from .panel_support import png, setup_panel


def _reencoded(data: bytes, turn: int = 0) -> bytes:
    """What the cloud keeps of an upload: re-encoded, turned counter-clockwise by turn."""
    image = Image.open(io.BytesIO(data)).convert("RGB").rotate(turn, expand=True)
    out = io.BytesIO()
    image.save(out, "JPEG", quality=70)
    return out.getvalue()


async def _sent(side: Side, seed: int, title: str = "mine") -> tuple[LibraryImage, bytes]:
    """Add a library picture, render its variant for the frame, return both."""
    image = await side.library.add(pattern(seed), title=title, source="upload")
    _key, variant = await side.library.variant(image, side.info, "cover")
    return image, variant


async def _old_copy(side: Side, raw: bytes) -> str:
    """Import what the frame shows the way the sync did before twins were linked."""
    side.frame.show(raw)
    await side.coordinator.async_refresh()

    async def no_twin(*_args: Any) -> None:
        return None

    with patch(f"{PKG}.frame_sync.library_twin", no_twin):
        await side.sync.import_current()
    (copy,) = await imports(side.library)
    return copy.id


async def _merge(hass: HomeAssistant, *sides: Side) -> int:
    syncs = {s.info.device_id: s.sync for s in sides}
    return await merge_frame_copies(hass, sides[0].library, syncs)


# ------------------------------------------------------------------ identity


async def test_library_twin_finds_the_picture_by_its_variant(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    mine, variant = await _sent(side, 1)
    await _sent(side, 2, "other")
    assert await library_twin(hass, library, _reencoded(variant)) == mine.id
    assert await library_twin(hass, library, pattern(3)) is None
    assert await library_twin(hass, library, b"not a picture") is None


async def test_library_twin_is_none_when_two_pictures_look_alike(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    _one, variant = await _sent(side, 4)
    twin = await library.add(_reencoded(pattern(4)), title="again", source="upload")
    await library.variant(twin, side.info, "cover")
    assert await library_twin(hass, library, _reencoded(variant)) is None


async def test_library_twin_skips_trashed_pictures_and_frame_copies(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    mine, variant = await _sent(side, 5)
    copy = await library.add(
        _reencoded(variant), title=None, source=FRAME_IMPORT_SOURCE, protected=True
    )
    await library.variant(copy, side.info, "cover")
    assert await library_twin(hass, library, _reencoded(variant)) == mine.id
    await library.trash(mine.id)
    assert await library_twin(hass, library, _reencoded(variant)) is None


# ------------------------------------------------------------------ import path


async def test_reported_library_picture_links_the_original(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    mine, variant = await _sent(side, 6)
    key = side.frame.show(_reencoded(variant))
    await side.coordinator.async_refresh()
    await side.sync.import_current()
    rows, _ = await library.list(None, 1000)
    assert [i.id for i in rows] == [mine.id]
    linked = await library.get(mine.id)
    assert linked.source == "upload" and not linked.protected
    assert [(o.device_id, o.object_key) for o in linked.origins] == [(side.info.device_id, key)]
    assert side.sync.image_for_key(key) == mine.id
    # "Von Rahmen" holds only what a frame alone has, and the rail count agrees.
    assert await imports(library) == []
    assert await imports(library, side.info.device_id) == []
    assert side.sync.status().imported == 0


async def test_album_entry_of_library_picture_links_the_original(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    pauses: list[float],
) -> None:
    side = Side(hass, aioclient_mock, library)
    mine, variant = await _sent(side, 7)
    side.frame.add(_reencoded(variant), title="t7")
    side.frame.add(pattern(8), title="t8")
    await side.coordinator.async_refresh()
    assert side.coordinator.album is not None
    await side.sync.album_pass(side.coordinator.album)
    (only,) = await imports(library)
    assert only.title == "t8"
    assert [o.album_id for o in (await library.get(mine.id)).origins] == [
        side.coordinator.album[1].album_id
    ]
    assert side.sync.status().imported == 1


async def test_unknown_picture_still_becomes_a_protected_copy(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    await _sent(side, 9)
    side.frame.show(pattern(10))
    await side.coordinator.async_refresh()
    await side.sync.import_current()
    (copy,) = await imports(library)
    assert copy.source == FRAME_IMPORT_SOURCE and copy.protected
    assert library.count() == 2


# ------------------------------------------------------------------ migration


async def test_migration_trashes_the_matching_copy_and_moves_its_link(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    mine, variant = await _sent(side, 11)
    album = await library.create_album("Urlaub")
    copy_id = await _old_copy(side, _reencoded(variant))
    await library.set_image_albums(copy_id, [album.id])
    key = side.frame.displayed
    assert await _merge(hass, side) == 1
    copy = await library.get(copy_id)
    # In the trash with its file, never deleted: a restore brings it back.
    assert copy.trashed_at is not None
    assert (await library.original_path(copy_id)).exists()
    original = await library.get(mine.id)
    assert [o.device_id for o in original.origins] == [side.info.device_id]
    assert original.albums == [album.id]
    assert side.sync.image_for_key(key) == mine.id
    assert await imports(library) == []
    await library.restore(copy_id)
    assert (await library.get(copy_id)).trashed_at is None


async def test_migration_runs_once_and_is_idempotent(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    hass_storage: dict[str, Any],
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    _mine, variant = await _sent(side, 12)
    await _old_copy(side, _reencoded(variant))
    assert await _merge(hass, side) == 1
    assert await _merge(hass, side) == 0
    # Without the flag a second run finds nothing left to merge either.
    hass_storage.pop("artframe_studio.frame_dedupe")
    assert await _merge(hass, side) == 0
    assert library.count() == 1
    assert library.count(view="trash") == 1


async def test_migration_keeps_copies_without_a_single_match(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    _one, variant = await _sent(side, 13)
    twin = await library.add(_reencoded(pattern(13)), title="again", source="upload")
    await library.variant(twin, side.info, "cover")
    ambiguous = await _old_copy(side, _reencoded(variant))
    other = Side(hass, aioclient_mock, library, "AA0000000002", app=False)
    other.frame.next_id = 50
    lonely = await _old_copy_on(other, pattern(14))
    assert await _merge(hass, side, other) == 0
    for image_id in (ambiguous, lonely):
        image = await library.get(image_id)
        assert image.trashed_at is None and image.protected
    assert library.count(view="trash") == 0


async def _old_copy_on(side: Side, raw: bytes) -> str:
    before = {i.id for i in await imports(side.library)}
    side.frame.show(raw)
    await side.coordinator.async_refresh()
    await side.sync.import_current()
    (new,) = [i for i in await imports(side.library) if i.id not in before]
    return new.id


async def test_migration_turns_a_landscape_copy_back_for_matching(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=90, app=False)
    mine = await library.add(pattern(15, (800, 600)), title="quer", source="upload")
    _key, variant = await library.variant(mine, side.info, "cover")
    # The cloud keeps a landscape upload of a frame hung at 90 degrees turned counter-clockwise.
    copy_id = await _old_copy(side, _reencoded(variant, 90))
    stored = await library.original_bytes(copy_id)
    assert Image.open(io.BytesIO(stored)).size[0] > Image.open(io.BytesIO(stored)).size[1]
    assert await _merge(hass, side) == 1
    assert (await library.get(copy_id)).trashed_at is not None


async def test_migration_keeps_a_copy_a_delivery_holds(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    _mine, variant = await _sent(side, 16)
    copy_id = await _old_copy(side, _reencoded(variant))
    library.pin(copy_id, "delivery")
    assert await _merge(hass, side) == 0
    assert (await library.get(copy_id)).trashed_at is None
    assert side.sync.image_for_key(side.frame.displayed) == copy_id
    # Held only for a while: the next start merges it.
    library.unpin(copy_id, "delivery")
    assert await _merge(hass, side) == 1
    assert (await library.get(copy_id)).trashed_at is not None


async def test_migration_tells_the_panel_the_copy_went_to_the_trash(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    mine, variant = await _sent(side, 17)
    copy_id = await _old_copy(side, _reencoded(variant))
    signals: list[tuple[str, list[str]]] = []
    async_dispatcher_connect(
        hass,
        SIGNAL_CHANGED,
        lambda kind, detail: (
            kind == "images" and signals.append((detail["change"], detail["image_ids"]))
        ),
    )
    assert await _merge(hass, side) == 1
    await hass.async_block_till_done()
    assert ("trashed", [copy_id]) in signals
    assert ("upsert", [mine.id]) in signals
    assert not any(copy_id in ids for change, ids in signals if change != "trashed")


async def test_landscape_frame_links_its_reported_picture(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=270, app=False)
    mine = await library.add(pattern(18, (800, 600)), title="quer", source="upload")
    _key, variant = await library.variant(mine, side.info, "cover")
    side.frame.show(_reencoded(variant, -90))
    await side.coordinator.async_refresh()
    await side.sync.import_current()
    assert await imports(library) == []
    assert [o.device_id for o in (await library.get(mine.id)).origins] == [side.info.device_id]


# ------------------------------------------------------------------ data shape


async def test_websocket_lists_the_original_with_its_frame_not_in_imports(
    hass: HomeAssistant, tmp_path: Path, hass_ws_client: Any
) -> None:
    rt = await setup_panel(hass, tmp_path)
    mine = await rt.library.add(png((1, 2, 3)), title="mine", source="upload")
    await rt.library.add_origin(mine.id, FrameOrigin("F1", 7, "k", dt_util.utcnow()))
    copy = await rt.library.add(
        png((4, 5, 6)), title=None, source=FRAME_IMPORT_SOURCE, protected=True
    )
    await rt.library.add_origin(copy.id, FrameOrigin("F1", 8, "k8", dt_util.utcnow()))
    client = await hass_ws_client(hass)
    rows: dict[str, Any] = {}
    for view in ("all", "imports"):
        await client.send_json_auto_id({"type": "artframe_studio/library/list", "view": view})
        rows[view] = (await client.receive_json())["result"]
    assert [i["id"] for i in rows["imports"]["images"]] == [copy.id]
    assert rows["imports"]["total"] == 1
    entry = next(i for i in rows["all"]["images"] if i["id"] == mine.id)
    assert entry["source"] == "upload" and entry["protected"] is False
    assert [(o["device_id"], o["album_id"], o["removed_at"]) for o in entry["origins"]] == [
        ("F1", 7, None)
    ]
