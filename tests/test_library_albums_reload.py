"""Albums after a lost index or a crash between the sidecars and the index."""

from __future__ import annotations

from dataclasses import replace
import io
from pathlib import Path

from homeassistant.core import HomeAssistant
from PIL import Image
import pytest

from custom_components.artframe_studio.library import Library


def picture(shade: int) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (40, 30), (shade, shade, shade)).save(out, "PNG")
    return out.getvalue()


@pytest.fixture
async def lib(hass: HomeAssistant, tmp_path: Path) -> Library:
    library = Library(hass, tmp_path / "library")
    await library.load()
    return library


async def reopen(hass: HomeAssistant, tmp_path: Path, *, lose_index: bool = False) -> Library:
    """Return a library loaded from what is on disk, with the index store lost or kept."""
    fresh = Library(hass, tmp_path / "library")
    if lose_index:
        fresh._store = type(fresh._store)(
            hass, "library_index", key="artframe_studio.other_index", atomic_writes=True
        )
    await fresh.load()
    return fresh


async def test_album_order_cover_and_empty_albums_survive_the_loss_of_the_index(
    hass: HomeAssistant, lib: Library, tmp_path: Path
) -> None:
    album = await lib.create_album("Walk")
    empty = await lib.create_album("Later")
    first = await lib.add(picture(10), title=None, source="u", albums=[album.id])
    second = await lib.add(picture(20), title=None, source="u", albums=[album.id])
    third = await lib.add(picture(30), title=None, source="u", albums=[album.id])
    await lib.set_album_images(album.id, [third.id, first.id, second.id])
    await lib.set_album_cover(album.id, second.id)
    fresh = await reopen(hass, tmp_path, lose_index=True)
    albums = {a.id: a for a in await fresh.albums()}
    assert albums[album.id].image_ids == [third.id, first.id, second.id]
    assert albums[album.id].cover_image_id == second.id
    assert albums[empty.id].name == "Later"
    assert albums[empty.id].image_ids == []
    # saved again, so the next start no longer depends on the lost index
    saved = await fresh._store.async_load()
    assert {a["id"]: a["image_ids"] for a in saved["albums"]} == {
        album.id: [third.id, first.id, second.id],
        empty.id: [],
    }


async def test_a_picture_taken_out_of_an_album_stays_out_after_a_crash_before_the_index(
    hass: HomeAssistant, lib: Library, tmp_path: Path
) -> None:
    album = await lib.create_album("Walk")
    kept = await lib.add(picture(10), title=None, source="u", albums=[album.id])
    gone = await lib.add(picture(20), title=None, source="u", albums=[album.id])
    # the crash: the sidecar says "not in the album", the index and albums.json still list it
    await lib._hass.async_add_executor_job(lib._write_sidecar, replace(gone, albums=[]))
    fresh = await reopen(hass, tmp_path)
    (loaded,) = await fresh.albums()
    assert loaded.image_ids == [kept.id]
    listed, _ = await fresh.list(None, album=album.id)
    assert [i.id for i in listed] == [i.id for i in (kept,)]
    # repaired for good: the saved index agrees now
    saved = await fresh._store.async_load()
    assert saved["albums"][0]["image_ids"] == [kept.id]


async def test_album_names_read_now_follow_create_rename_and_delete(lib: Library) -> None:
    """A callback reads the names without awaiting, so the repair text names a new album.

    Seen failing: without Library.album_names the repairs have no synchronous read of the names.
    """
    album = await lib.create_album("Kim")
    assert lib.album_names() == {album.id: "Kim"}
    await lib.rename_album(album.id, "Kim und Max")
    assert lib.album_names() == {album.id: "Kim und Max"}
    await lib.delete_album(album.id)
    assert lib.album_names() == {}
