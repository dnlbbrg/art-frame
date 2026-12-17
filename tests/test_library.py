"""Tests for the library store."""

from __future__ import annotations

from datetime import timedelta
import errno
import io
from pathlib import Path
import sys
import types
from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
from PIL import Image
import pytest

from custom_components.artframe_studio import library_io
from custom_components.artframe_studio.const import FRAME_IMPORT_SOURCE
from custom_components.artframe_studio.imaging_variant import variant_geometry
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.library_errors import LibraryError
from custom_components.artframe_studio.models import (
    Capability,
    FrameInfo,
    FrameOrigin,
    LibraryImage,
    Support,
)


def png(color: tuple[int, int, int], size: tuple[int, int] = (40, 30)) -> bytes:
    """Return a small PNG."""
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, "PNG")
    return out.getvalue()


@pytest.fixture
async def lib(hass: HomeAssistant, tmp_path: Path) -> Library:
    """Return a loaded library."""
    library = Library(hass, tmp_path / "library")
    await library.load()
    return library


def frame(mounting: int = 0) -> FrameInfo:
    """Return a frame."""
    return FrameInfo(
        "AA01", "Frame", "AI Art Frame", 2, None, {Capability.UPLOAD: Support.SUPPORTED}, mounting
    )


async def test_add_dedupes_by_sha(lib: Library) -> None:
    """Same bytes return the existing image and merge albums."""
    a1 = await lib.create_album("One")
    a2 = await lib.create_album("Two")
    first = await lib.add(png((1, 2, 3)), title="x", source="upload", albums=[a1.id])
    second = await lib.add(png((1, 2, 3)), title="y", source="upload", albums=[a2.id])
    assert second.id == first.id
    assert sorted(second.albums) == sorted([a1.id, a2.id])
    items, _ = await lib.list(None)
    assert len(items) == 1
    assert (first.width, first.height) == (40, 30)


async def test_pagination_cursor_stable(lib: Library) -> None:
    """Paging yields every image once, even when one is added in between."""
    ids = [(await lib.add(png((i, 0, 0)), title=str(i), source="u")).id for i in range(5)]
    page1, cursor = await lib.list(None, limit=2)
    await lib.add(png((0, 9, 0)), title="late", source="u")
    page2, cursor2 = await lib.list(cursor, limit=2)
    page3, cursor3 = await lib.list(cursor2, limit=2)
    seen = [i.id for i in page1 + page2 + page3]
    assert seen == ids[::-1]
    assert cursor3 is None


async def test_trash_refuses_pinned_and_protected(lib: Library) -> None:
    """Pinned and protected images stay; force overrides protection only."""
    pinned = await lib.add(png((1, 1, 1)), title=None, source="u")
    prot = await lib.add(png((2, 2, 2)), title=None, source="u", protected=True)
    lib.pin(pinned.id, "delivery-1")
    with pytest.raises(LibraryError):
        await lib.trash(pinned.id)
    with pytest.raises(LibraryError):
        await lib.trash(prot.id)
    await lib.trash(prot.id, force=True)
    lib.unpin(pinned.id, "delivery-1")
    await lib.trash(pinned.id)
    assert (await lib.list(None))[0] == []
    await lib.restore(pinned.id)
    assert [i.id for i in (await lib.list(None))[0]] == [pinned.id]


async def test_a_protected_frame_copy_goes_to_the_trash_and_comes_back(lib: Library) -> None:
    """The library's copy of a frame picture is movable (restorable), unlike a protected upload."""
    copy = await lib.add(png((6, 6, 6)), title=None, source=FRAME_IMPORT_SOURCE, protected=True)
    await lib.trash(copy.id)
    assert (await lib.get(copy.id)).trashed_at is not None
    await lib.restore(copy.id)
    assert [i.id for i in (await lib.list(None))[0]] == [copy.id]
    assert (await lib.get(copy.id)).protected


async def test_purge_by_age_keeps_a_protected_copy_but_an_explicit_purge_removes_it(
    lib: Library, freezer: Any
) -> None:
    copy = await lib.add(png((6, 6, 6)), title=None, source=FRAME_IMPORT_SOURCE, protected=True)
    plain = await lib.add(png((7, 7, 7)), title=None, source="u")
    await lib.trash(copy.id)
    await lib.trash(plain.id)
    freezer.tick(timedelta(days=40))
    assert await lib.purge_trash() == 1
    assert (await lib.get(copy.id)).trashed_at is not None
    assert await lib.purge_trash(image_ids=[copy.id]) == 1
    with pytest.raises(LibraryError):
        await lib.get(copy.id)


async def test_usage_detail_counts_pictures_and_files(lib: Library) -> None:
    """Settings names how many pictures and files each storage part holds."""
    sizes, counts = await lib.usage_detail()
    assert counts == {"original": 0, "variant": 0, "thumb": 0, "trash": 0}
    assert sizes == {"original": 0, "variant": 0, "thumb": 0, "trash": 0}
    kept = await lib.add(png((4, 4, 4)), title=None, source="u")
    gone = await lib.add(png((5, 5, 5)), title=None, source="u")
    await lib.trash(gone.id)
    sizes, counts = await lib.usage_detail()
    root = lib.root
    folder = next(root.glob(f"??/{kept.id}"))
    thumbs = [p for p in folder.rglob("*") if p.name in ("thumb.webp", "display.webp")]
    assert counts["original"] == 1
    assert counts["trash"] == 1
    assert counts["thumb"] == len(thumbs) > 0
    assert counts["variant"] == 0
    # the sizes are the ones usage() reports, so the total and the parts stay one story
    assert sizes == await lib.usage()
    assert sizes["trash"] > 0


async def test_live_images_are_oldest_first_without_the_trash(lib: Library, freezer: Any) -> None:
    """The library as a rotation source: every picture outside the trash, oldest first."""
    old = await lib.add(png((1, 1, 1)), title=None, source="u")
    freezer.tick(timedelta(hours=1))
    gone = await lib.add(png((2, 2, 2)), title=None, source="u")
    freezer.tick(timedelta(hours=1))
    new = await lib.add(png((3, 3, 3)), title=None, source="u")
    await lib.trash(gone.id)
    assert [i.id for i in await lib.live_images()] == [old.id, new.id]
    await lib.restore(gone.id)
    assert [i.id for i in await lib.live_images()] == [old.id, gone.id, new.id]


async def test_purge_after_30_days(lib: Library, freezer: Any) -> None:
    """Trashed images are deleted from disk only after the retention."""
    image = await lib.add(png((3, 3, 3)), title=None, source="u")
    await lib.trash(image.id)
    freezer.tick(timedelta(days=29))
    assert await lib.purge_trash() == 0
    freezer.tick(timedelta(days=2))
    assert await lib.purge_trash() == 1
    with pytest.raises(LibraryError):
        await lib.get(image.id)
    assert not lib._dir(image.id).exists()


async def test_meta_sidecar_survives_index_loss(
    hass: HomeAssistant, lib: Library, tmp_path: Path
) -> None:
    """Without the index, images and album links come back from sidecars."""
    album = await lib.create_album("Keep")
    image = await lib.add(png((4, 4, 4)), title="t", source="u", albums=[album.id])
    await lib.update(image.id, tags=["a"])
    fresh = Library(hass, tmp_path / "library")
    fresh._store = type(fresh._store)(
        hass, "library_index", key="artframe_studio.other_index", atomic_writes=True
    )
    await fresh.load()
    got = await fresh.get(image.id)
    assert got.tags == ["a"]
    assert [a.id for a in await fresh.albums()] == [album.id]
    assert (await fresh.albums())[0].name == "Keep"
    assert (await fresh.albums())[0].image_ids == [image.id]
    again = await fresh.add(png((4, 4, 4)), title=None, source="u")
    assert again.id == image.id


async def test_variant_cached_by_key(lib: Library, monkeypatch: pytest.MonkeyPatch) -> None:
    """The second variant request reads the file instead of rendering."""
    image = await lib.add(png((5, 5, 5)), title=None, source="u")
    calls: list[int] = []

    def fake_prepare(*args: Any) -> bytes:
        calls.append(1)
        return b"jpegbytes"

    def fake_key(sha: str, target: Any, mounting: int, *rest: Any) -> str:
        return f"{sha[:8]}-{target[0]}-{mounting}"

    fake = types.ModuleType("custom_components.artframe_studio.imaging_variant")
    fake.prepare_variant = fake_prepare  # type: ignore[attr-defined]
    fake.variant_key = fake_key  # type: ignore[attr-defined]
    fake.variant_geometry = variant_geometry  # type: ignore[attr-defined]
    monkeypatch.setitem(sys.modules, fake.__name__, fake)
    k1, d1 = await lib.variant(image, frame(), "cover")
    k2, d2 = await lib.variant(image, frame(), "cover")
    k3, _ = await lib.variant(image, frame(90), "cover")
    assert (k1, d1) == (k2, d2)
    assert len(calls) == 2
    assert k3 != k1
    assert (await lib.usage())["variant"] == 2 * len(b"jpegbytes")


async def test_disk_full_leaves_no_partial_files(lib: Library, tmp_path: Path) -> None:
    """ENOSPC during add leaves neither files nor index entries."""
    with (
        patch.object(library_io.os, "fsync", side_effect=OSError(errno.ENOSPC, "full")),
        pytest.raises(OSError, match="full"),
    ):
        await lib.add(png((6, 6, 6)), title=None, source="u")
    assert [p for p in (tmp_path / "library").glob("??/*")] == []
    assert (await lib.list(None))[0] == []
    ok = await lib.add(png((6, 6, 6)), title=None, source="u")
    assert ok.id


async def test_orphan_directory_adopted_and_incomplete_removed(
    hass: HomeAssistant, lib: Library, tmp_path: Path
) -> None:
    """A crash between storing an image and saving the index loses nothing."""
    first = await lib.add(png((7, 7, 7)), title=None, source="u")
    orphan = await lib.add(png((8, 8, 8)), title=None, source="u")
    await lib._store.async_save({"images": {first.id: {}}, "albums": []})
    partial = tmp_path / "library" / "ab" / ("ab" + "0" * 30)
    (partial / "variants").mkdir(parents=True)
    fresh = Library(hass, tmp_path / "library")
    await fresh.load()
    assert {i.id for i in (await fresh.list(None))[0]} == {first.id, orphan.id}
    assert not partial.exists()


@pytest.mark.parametrize(
    ("mounting", "size"),
    [(0, (1200, 1600)), (180, (1200, 1600)), (90, (1600, 1200)), (270, (1600, 1200))],
)
async def test_variant_size_follows_orientation(
    lib: Library, mounting: int, size: tuple[int, int]
) -> None:
    """Portrait frames get 1200x1600, landscape frames 1600x1200 (the cloud turns it)."""
    image = await lib.add(png((9, 9, 9)), title=None, source="u")
    _, data = await lib.variant(image, frame(mounting), "cover")
    with Image.open(io.BytesIO(data)) as out:
        assert out.size == size


async def test_landscape_variant_is_sent_upright_at_90_and_270(lib: Library) -> None:
    """Landscape uploads go out upright at 270 and at 90: the cloud turns them by the mounting.

    A half turn at 90 stood every picture on its head on a Gen 1 frame hung at 90.
    """
    source = Image.new("RGB", (1600, 1200), (255, 255, 255))
    source.paste((255, 0, 0), (0, 0, 800, 1200))  # left half red
    buf = io.BytesIO()
    source.save(buf, "PNG")
    image = await lib.add(buf.getvalue(), title=None, source="u")
    for mounting, left_is_red in ((270, True), (90, True)):
        _, data = await lib.variant(image, frame(mounting), "cover")
        with Image.open(io.BytesIO(data)) as out:
            red, green, _blue = out.convert("RGB").getpixel((100, 600))
            assert (red > 200 and green < 80) is left_is_red, mounting


async def test_save_edit_counts_revisions_and_refuses_stale_saves(lib: Library) -> None:
    """Every save increments rev; a save from an older rev is an edit conflict."""
    from custom_components.artframe_studio.library_errors import EditConflictError  # noqa: PLC0415

    image = await lib.add(png((9, 9, 9)), title=None, source="u")
    recipe: dict[str, Any] = {"geometry": {"rot90": 1}}
    first = await lib.save_edit(image.id, recipe, 0)
    assert first.edit is not None
    assert first.edit["rev"] == 1
    assert (await lib.save_edit(image.id, recipe, 1)).edit["rev"] == 2  # type: ignore[index]
    with pytest.raises(EditConflictError):
        await lib.save_edit(image.id, recipe, 1)
    reloaded = Library(lib._hass, lib.root)
    await reloaded.load()
    assert reloaded.image(image.id).edit["rev"] == 2  # type: ignore[index]
    assert (await lib.clear_edit(image.id)).edit is None


async def test_variant_follows_the_edit_of_its_aspect(lib: Library) -> None:
    """A recipe changes the portrait variant; a landscape-only crop leaves it cached."""
    image = await lib.add(png((9, 9, 9), (400, 300)), title=None, source="u")
    plain, _ = await lib.variant(image, frame(), "cover")
    base = {
        "geometry": {
            "rot90": 1,
            "flip_h": False,
            "flip_v": False,
            "straighten": 0,
            "perspective": {"v": 0, "h": 0},
        },
        "tone": {
            k: 0
            for k in (
                "exposure",
                "contrast",
                "highlights",
                "shadows",
                "saturation",
                "warmth",
                "sharpness",
            )
        }
        | {"helper": None},
        "focal_o": [0.5, 0.5],
        "crops": {},
        "finish": {"fit": "cover", "mat": None},
    }
    edited = await lib.save_edit(image.id, base, None)
    turned, data = await lib.variant(edited, frame(), "cover")
    assert turned != plain
    with Image.open(io.BytesIO(data)) as out:
        assert out.size == (1200, 1600)
    landscape_crop = {"cx": 0.5, "cy": 0.5, "size": 0.5, "ar": "frame", "made_for": "landscape"}
    again = await lib.save_edit(image.id, base | {"crops": {"4:3": landscape_crop}}, None)
    assert (await lib.variant(again, frame(), "cover"))[0] == turned
    assert (await lib.variant(again, frame(270), "cover"))[0] != (
        await lib.variant(edited, frame(270), "cover")
    )[0]


def _origin(device_id: str, album_id: int | None = None, key: str | None = "k") -> FrameOrigin:
    from homeassistant.util import dt as dt_util  # noqa: PLC0415

    return FrameOrigin(device_id, album_id, key, dt_util.utcnow())


async def test_add_merges_origin_on_same_bytes(lib: Library) -> None:
    data = png((9, 9, 9))
    first = await lib.add(data, title=None, source="frame_import", origin=_origin("F1"))
    again = await lib.add(data, title=None, source="frame_import", origin=_origin("F1"))
    other = await lib.add(data, title=None, source="frame_import", origin=_origin("F2", 7))
    assert first.id == again.id == other.id
    assert [(o.device_id, o.album_id) for o in other.origins] == [("F1", None), ("F2", 7)]


async def test_list_and_count_filter_by_frame(lib: Library) -> None:
    await lib.add(png((1, 1, 1)), title="mine", source="upload")
    one = await lib.add(png((2, 2, 2)), title=None, source="frame_import", origin=_origin("F1"))
    # A delivered picture keeps its upload source and its frame link, but is no frame import.
    shown = await lib.add(png((3, 3, 3)), title="shown", source="upload")
    await lib.add_origin(shown.id, _origin("F2", key="k2"))
    rows, _ = await lib.list(None, view="imports", frame="F2")
    assert rows == []
    assert lib.count(view="imports", frame="F1") == 1
    assert lib.count(view="imports") == 1
    assert lib.count() == 3
    assert [i.id for i in (await lib.list(None, view="imports"))[0]] == [one.id]


async def test_old_sidecar_loads_without_origins() -> None:
    raw = {
        "id": "ab12",
        "sha256": "0" * 64,
        "title": None,
        "description": None,
        "albums": [],
        "tags": [],
        "source": "upload",
        "protected": False,
        "width": 1,
        "height": 1,
        "focal": [0.5, 0.5],
        "adjustments": {},
        "created_at": "2026-12-01T10:00:00+00:00",
    }
    image = LibraryImage.from_dict(raw)
    assert image.origins == []
    back = LibraryImage.from_dict({**raw, "origins": [_origin("F1", 3).to_dict()]})
    assert back.origins[0].album_id == 3


async def test_trashed_members_stay_stored_but_not_live(lib: Library) -> None:
    """The panel sees live members only; a restore and a panel save keep the trashed ones."""
    album = await lib.create_album("Coast")
    one = await lib.add(png((1, 1, 1)), title="a", source="u", albums=[album.id])
    two = await lib.add(png((2, 2, 2)), title="b", source="u", albums=[album.id])
    await lib.set_album_cover(album.id, one.id)
    await lib.trash(one.id)
    stored = (await lib.albums())[0]
    assert stored.image_ids == [one.id, two.id]
    live = lib.live_album(stored)
    assert live.image_ids == [two.id]
    assert live.cover_image_id == two.id
    # The panel saves with the ids it knows: the trashed member is not dropped.
    await lib.set_album_images(album.id, [two.id])
    assert (await lib.albums())[0].image_ids == [two.id, one.id]
    await lib.restore(one.id)
    assert lib.live_album((await lib.albums())[0]).image_ids == [two.id, one.id]
    await lib.trash(one.id)
    await lib.trash(two.id)
    assert lib.live_album((await lib.albums())[0]).image_ids == []
