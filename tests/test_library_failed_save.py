"""A change that cannot be written leaves the library as the user saw it before."""

from __future__ import annotations

from dataclasses import replace
import errno
import io
import json
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from PIL import Image
import pytest

from custom_components.artframe_studio.const import FRAME_IMPORT_SOURCE
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import FrameOrigin


def picture(shade: int) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (40, 30), (shade, shade, shade)).save(out, "PNG")
    return out.getvalue()


def disk_full(*_args: Any, **_kwargs: Any) -> None:
    raise OSError(errno.ENOSPC, "No space left on device")


@pytest.fixture
async def lib(hass: HomeAssistant, tmp_path: Path) -> Library:
    library = Library(hass, tmp_path / "library")
    await library.load()
    return library


async def test_an_edit_that_could_not_be_written_can_be_saved_again_with_the_same_revision(
    lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    image = await lib.add(picture(10), title=None, source="u")
    first = await lib.save_edit(image.id, {"crop": 1}, None)
    assert first.edit is not None
    with monkeypatch.context() as broken:
        broken.setattr(lib, "_write_sidecar", disk_full)
        with pytest.raises(OSError, match="No space"):
            await lib.save_edit(image.id, {"crop": 2}, first.edit["rev"])
    assert (await lib.get(image.id)).edit == first.edit
    again = await lib.save_edit(image.id, {"crop": 2}, first.edit["rev"])
    assert again.edit is not None
    assert again.edit["rev"] == first.edit["rev"] + 1


async def test_a_title_that_could_not_be_written_is_not_kept_in_memory(
    lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    image = await lib.add(picture(10), title="Old", source="u")
    monkeypatch.setattr(lib, "_write_sidecar", disk_full)
    with pytest.raises(OSError, match="No space"):
        await lib.update(image.id, title="New")
    with pytest.raises(OSError, match="No space"):
        await lib.trash(image.id)
    assert (await lib.get(image.id)).title == "Old"
    assert (await lib.get(image.id)).trashed_at is None


async def test_a_failed_album_change_puts_back_the_sidecars_it_already_wrote(
    lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    album = await lib.create_album("Walk")
    image = await lib.add(picture(10), title=None, source="u")
    # the sidecar is written first, then albums.json fails
    monkeypatch.setattr(lib, "_write_album_sidecar", disk_full)
    with pytest.raises(OSError, match="No space"):
        await lib.set_image_albums(image.id, [album.id])
    assert (await lib.get(image.id)).albums == []
    assert (await lib.albums())[0].image_ids == []
    sidecar = json.loads((lib._dir(image.id) / "meta.json").read_text())
    assert sidecar["albums"] == []


async def test_a_picture_that_could_not_be_added_leaves_no_folder_behind(
    lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(lib, "_write_album_sidecar", disk_full)
    with pytest.raises(OSError, match="No space"):
        await lib.add(picture(10), title=None, source="u")
    assert await lib.live_images() == []
    assert not any(lib.root.glob("??/*"))
    monkeypatch.undo()
    assert (await lib.add(picture(10), title=None, source="u")).id


async def test_a_deleted_album_that_could_not_be_saved_is_still_there(
    lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    album = await lib.create_album("Walk")
    image = await lib.add(picture(10), title=None, source="u", albums=[album.id])
    monkeypatch.setattr(lib, "_write_album_sidecar", disk_full)
    with pytest.raises(OSError, match="No space"):
        await lib.delete_album(album.id)
    assert [a.id for a in await lib.albums()] == [album.id]
    assert (await lib.get(image.id)).albums == [album.id]


async def test_a_mounting_that_could_not_be_recorded_is_recorded_by_the_next_try(
    lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    origin = FrameOrigin("AA0000000001", 7, None, dt_util.utcnow())
    image = await lib.add(picture(10), title=None, source=FRAME_IMPORT_SOURCE, origin=origin)
    portrait = replace(image, width=30, height=40)  # a portrait copy is taken as stored at 0
    lib._images[image.id] = portrait
    with monkeypatch.context() as broken:
        broken.setattr(lib, "_write_sidecar", disk_full)
        with pytest.raises(OSError, match="No space"):
            await lib.record_legacy_mountings(origin.device_id, 90)
    assert [o.mounting for o in lib.image(image.id).origins] == [None]
    assert await lib.record_legacy_mountings(origin.device_id, 90) == [image.id]
    assert [o.mounting for o in lib.image(image.id).origins] == [0]


async def test_the_seeded_marker_that_could_not_be_written_is_not_kept_in_memory(
    lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    with monkeypatch.context() as broken:
        broken.setattr(lib, "_save_index", disk_full)
        with pytest.raises(OSError, match="No space"):
            await lib.mark_seeded()
    assert lib.seeded is False
    await lib.mark_seeded()
    assert lib.seeded is True
