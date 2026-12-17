"""Tests for custom backgrounds and own wall photos."""

from __future__ import annotations

import errno
import io
from pathlib import Path
from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from PIL import Image
import pytest

from custom_components.artframe_studio import places_photos
from custom_components.artframe_studio.library_errors import DiskFullError
from custom_components.artframe_studio.models_places import Placement
from tests.sizes_support import _free
from tests.test_places import (
    SIDEBOARD,
    _assert_hangs_well,
    _assert_on_free_wall,
    _frame,
    _frame_box,
    _inside,
    _places,
    _stored,
)


async def test_custom_background_validated(hass: HomeAssistant, tmp_path: Path) -> None:
    places = await _places(hass, tmp_path)
    with pytest.raises(ServiceValidationError):
        await places.add_background(b"not an image", "Bad")
    buf = io.BytesIO()
    Image.new("RGB", (3000, 2000), "white").save(buf, "PNG")
    background_id = await places.add_background(buf.getvalue(), "Mein Flur")
    saved = tmp_path / "backgrounds" / f"{background_id}.jpg"
    assert Image.open(saved).width == 2400
    custom = [b for b in places.backgrounds() if b["id"] == background_id]
    assert custom[0]["shipped"] is False
    assert custom[0]["name"]["de"] == "Mein Flur"
    place = await places.create("Flur", background_id)
    assert place.background_id == background_id
    with pytest.raises(ServiceValidationError):
        await places.create("X", "nope")


def _jpeg(size: tuple[int, int], exif: Image.Exif | None = None) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, "white").save(buf, "JPEG", exif=exif or Image.Exif())
    return buf.getvalue()


async def test_an_own_photo_stands_upright_without_location(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    """A phone photo turned by EXIF is stored upright, and no metadata (GPS) is kept."""
    exif = Image.Exif()
    exif[0x0112] = 6  # rotated: the stored pixels are landscape, the photo is portrait
    exif[0x8825] = {2: (52.0, 31.0, 0.0)}  # GPSLatitude
    places = await _places(hass, tmp_path)
    background_id = await places.add_background(_jpeg((1200, 800), exif), "Flur")
    with Image.open(tmp_path / "backgrounds" / f"{background_id}.orig.jpg") as original:
        assert original.size == (800, 1200)
        assert not original.getexif()
    with Image.open(tmp_path / "backgrounds" / f"{background_id}.jpg") as shown:
        assert not shown.getexif()
        # the default crop is the largest centred 3 : 2 part
        assert shown.width / shown.height == pytest.approx(1.5, abs=0.01)
    (entry,) = [b for b in places.backgrounds() if b["id"] == background_id]
    assert entry["crop"] == {"x": 0.0, "y": 0.2778, "w": 1.0, "h": 0.4444}
    assert entry["width_mm"] is None
    assert entry["original_url"].endswith("&original=1")


async def test_an_own_photo_is_renamed_cropped_measured_and_marked(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    places = await _places(hass, tmp_path)
    background_id = await places.add_background(_jpeg((3000, 2000)), "Flur")
    place = await places.create("Flur", background_id)
    frame = _frame("F1", 2)
    await places.set_placements(place.id, [Placement("F1", x=0.4, y=0.3, width=0.1)], 2670.0)
    assert (await places.list())[0].wall_width_set is True

    await places.update_background(background_id, name="Diele")
    await places.update_background(background_id, crop={"x": 0.1, "y": 0.1, "w": 0.6, "h": 0.6})
    with Image.open(tmp_path / "backgrounds" / f"{background_id}.jpg") as shown:
        assert shown.size == (1440, 960)
    # a line across half the photo is 150 cm long: the wall is 3 m wide
    line = {"x1": 0.25, "y1": 0.5, "x2": 0.75, "y2": 0.5, "mm": 1500}
    await places.update_background(background_id, measure=line)
    await places.update_background(
        background_id, free_area={"x": 0.1, "y": 0.05, "w": 0.8, "h": 0.5}
    )
    (entry,) = [b for b in places.backgrounds() if b["id"] == background_id]
    assert entry["name"] == {"de": "Diele", "en": "Diele"}
    assert entry["width_mm"] == 3000
    assert entry["free_areas"] == [{"x": 0.1, "y": 0.05, "w": 0.8, "h": 0.5}]
    assert entry["url"].endswith("?v=2")
    # the measured scale wins over the one set by hand, and the frame moves onto the free wall
    await places.refit([frame])
    (after,) = await places.list()
    assert places.wall_mm(after) == 3000
    assert after.placements[0].width == pytest.approx(267 / 3000, abs=1e-4)
    box = _frame_box(after.placements[0], frame)
    assert _inside(box, (0.1, 0.05, 0.9, 0.55))

    # everything survives a restart
    again = await _places(hass, tmp_path)
    (stored,) = [b for b in again.backgrounds() if b["id"] == background_id]
    assert stored == entry

    # a vertical line counts in photo widths: half the height is a third of the width
    tall = {"x1": 0.5, "y1": 0.25, "x2": 0.5, "y2": 0.75, "mm": 1000}
    await again.update_background(background_id, measure=tall)
    assert next(b for b in again.backgrounds() if b["id"] == background_id)["width_mm"] == 3000

    for bad in (
        {"name": "  "},
        {"crop": {"x": 0.5, "y": 0.5, "w": 0.01, "h": 0.5}},
        {"measure": {"x1": 0.5, "y1": 0.5, "x2": 0.505, "y2": 0.5, "mm": 100}},
        {"measure": {"x1": 0.0, "y1": 0.5, "x2": 1.0, "y2": 0.5, "mm": 100}},
        {"free_area": {"x": 0.1}},
        {"order": 2},
    ):
        with pytest.raises(ServiceValidationError):
            await again.update_background(background_id, **bad)
    # clearing the measure and the free wall is allowed
    await again.update_background(background_id, measure=None, free_area=None)
    cleared = next(b for b in again.backgrounds() if b["id"] == background_id)
    assert (cleared["width_mm"], cleared["free_areas"]) == (None, [])


async def test_a_shipped_photo_is_read_only(hass: HomeAssistant, tmp_path: Path) -> None:
    places = await _places(hass, tmp_path)
    with pytest.raises(ServiceValidationError):
        await places.update_background("wand-regal", name="Mine")
    with pytest.raises(ServiceValidationError):
        await places.delete_background("wand-regal")
    with pytest.raises(ServiceValidationError):
        await places.replace_background("wand-regal", _jpeg((300, 200)))
    with pytest.raises(ServiceValidationError):
        await places.update_background("nope", name="Mine")


async def test_replacing_an_own_photo_starts_its_crop_and_scale_over(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    places = await _places(hass, tmp_path)
    background_id = await places.add_background(_jpeg((3000, 2000)), "Flur")
    line = {"x1": 0.0, "y1": 0.5, "x2": 1.0, "y2": 0.5, "mm": 3500}
    await places.update_background(background_id, measure=line)
    await places.replace_background(background_id, _jpeg((2000, 2000)))
    (entry,) = [b for b in places.backgrounds() if b["id"] == background_id]
    assert (entry["width_mm"], entry["measure"], entry["name"]["de"]) == (None, None, "Flur")
    assert entry["crop"] == {"x": 0.0, "y": 0.1667, "w": 1.0, "h": 0.6667}
    with Image.open(tmp_path / "backgrounds" / f"{background_id}.orig.jpg") as original:
        assert original.size == (2000, 2000)
    with pytest.raises(ServiceValidationError):
        await places.replace_background(background_id, b"not an image")


async def test_deleting_an_own_photo_moves_its_places_to_the_default_wall(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    places = await _places(hass, tmp_path)
    background_id = await places.add_background(_jpeg((3000, 2000)), "Flur")
    other = await places.add_background(_jpeg((3000, 2000)), "Bad")
    on_it = await places.create("Flur", background_id)
    elsewhere = await places.create("Bad", other)
    frame = _frame("F1", 2)
    await places.set_placements(on_it.id, [Placement("F1", x=0.45, y=0.2, width=0.1)], 2670.0)
    moved = await places.delete_background(background_id)
    assert moved == [on_it.id]
    await places.refit([frame])
    by_id = {p.id: p for p in await places.list()}
    fallback = by_id[on_it.id]
    assert fallback.background_id == "wand-sideboard"
    assert places.wall_mm(fallback) == SIDEBOARD
    # the frame left the mirror for free wall, at its real size on the shipped photo
    _assert_hangs_well(fallback.placements, [frame], SIDEBOARD)
    _assert_on_free_wall(fallback.placements, [frame], "wand-sideboard")
    assert by_id[elsewhere.id].background_id == other
    assert not (tmp_path / "backgrounds" / f"{background_id}.jpg").exists()
    assert not (tmp_path / "backgrounds" / f"{background_id}.orig.jpg").exists()
    again = await _places(hass, tmp_path)
    assert [b["id"] for b in again.backgrounds() if not b["shipped"]] == [other]


async def test_an_own_photo_stored_as_a_bare_name_still_loads_and_crops(
    hass: HomeAssistant, hass_storage: dict[str, Any], tmp_path: Path
) -> None:
    """Own photos stored before editing existed: a name only and no original file."""
    hass_storage["artframe_studio.places"] = _stored([], {"custom-old": "Flur"})
    folder = tmp_path / "backgrounds"
    folder.mkdir()
    (folder / "custom-old.jpg").write_bytes(_jpeg((1500, 1000)))
    places = await _places(hass, tmp_path)
    (entry,) = [b for b in places.backgrounds() if not b["shipped"]]
    assert (entry["name"]["de"], entry["crop"], entry["width_mm"]) == ("Flur", None, None)
    assert places.original_path("custom-old") == folder / "custom-old.jpg"
    await places.update_background("custom-old", crop={"x": 0.0, "y": 0.0, "w": 0.5, "h": 0.5})
    assert places.original_path("custom-old") == folder / "custom-old.orig.jpg"
    with Image.open(folder / "custom-old.orig.jpg") as original:
        assert original.size == (1500, 1000)
    with Image.open(folder / "custom-old.jpg") as shown:
        assert shown.size == (750, 500)


def _fail_writing(name: str, error: OSError):
    """A ``write_atomic`` that raises ``error`` for the file called ``name`` and writes the rest."""
    real = places_photos.write_atomic

    def write(path: Path, data: bytes) -> None:
        if path.name == name:
            raise error
        real(path, data)

    return patch.object(places_photos, "write_atomic", write)


async def test_a_full_disk_while_replacing_a_photo_keeps_the_old_photo(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    places = await _places(hass, tmp_path)
    background_id = await places.add_background(_jpeg((3000, 2000)), "Flur")
    folder = tmp_path / "backgrounds"
    before = {
        n: (folder / n).read_bytes() for n in (f"{background_id}.orig.jpg", f"{background_id}.jpg")
    }
    entries = places.backgrounds()
    full = OSError(errno.ENOSPC, "No space left on device")
    for failing in (f"{background_id}.orig.jpg", f"{background_id}.jpg"):
        with _fail_writing(failing, full), pytest.raises(DiskFullError):
            await places.replace_background(background_id, _jpeg((2000, 2000)))
        assert {n: (folder / n).read_bytes() for n in before} == before
        assert places.backgrounds() == entries
    assert sorted(p.name for p in folder.iterdir()) == sorted(before)


async def test_a_failed_upload_of_a_new_photo_leaves_no_file(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    places = await _places(hass, tmp_path)
    full = OSError(errno.ENOSPC, "No space left on device")
    folder = tmp_path / "backgrounds"
    with (
        patch.object(places_photos, "write_atomic", side_effect=full),
        pytest.raises(DiskFullError),
    ):
        await places.add_background(_jpeg((3000, 2000)), "Flur")
    # the crop fails after the original was written: the original goes again
    real = places_photos.write_atomic

    def write(path: Path, data: bytes) -> None:
        if not path.name.endswith(".orig.jpg"):
            raise full
        real(path, data)

    with patch.object(places_photos, "write_atomic", write), pytest.raises(DiskFullError):
        await places.add_background(_jpeg((3000, 2000)), "Flur")
    assert not list(folder.iterdir())
    assert all(b["shipped"] for b in places.backgrounds())


async def test_a_wall_photo_keeps_a_reserve_of_free_disk_space(
    hass: HomeAssistant, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    places = await _places(hass, tmp_path)
    _free(monkeypatch, 0)
    with pytest.raises(DiskFullError):
        await places.add_background(_jpeg((300, 200)), "Flur")
    assert not list((tmp_path / "backgrounds").iterdir())


async def test_a_failed_crop_leaves_the_name_measure_and_free_wall_as_they_were(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    places = await _places(hass, tmp_path)
    background_id = await places.add_background(_jpeg((3000, 2000)), "Flur")
    entries = places.backgrounds()
    line = {"x1": 0.25, "y1": 0.5, "x2": 0.75, "y2": 0.5, "mm": 1500}
    full = OSError(errno.ENOSPC, "No space left on device")
    with _fail_writing(f"{background_id}.jpg", full), pytest.raises(DiskFullError):
        await places.update_background(
            background_id,
            name="Diele",
            measure=line,
            free_area={"x": 0.1, "y": 0.05, "w": 0.8, "h": 0.5},
            crop={"x": 0.1, "y": 0.1, "w": 0.6, "h": 0.6},
        )
    assert places.backgrounds() == entries


async def test_the_places_are_stored_with_a_flushed_write(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    places = await _places(hass, tmp_path)
    # shortcut: reads the store's file io, the test storage replaces the write itself; upgrade
    # when Home Assistant changes that attribute
    assert places._store._io._atomic_writes is True


async def test_a_transparent_png_background_is_flattened_onto_white(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    """Transparent pixels (hiding red) must not turn the wall photo black or red."""
    image = Image.new("RGBA", (300, 200), (255, 0, 0, 0))
    image.paste((0, 0, 0, 255), (100, 60, 200, 140))
    buf = io.BytesIO()
    image.save(buf, "PNG")
    places = await _places(hass, tmp_path)
    background_id = await places.add_background(buf.getvalue(), "Flur")
    with Image.open(tmp_path / "backgrounds" / f"{background_id}.jpg") as saved:
        rgb = saved.convert("RGB")
    assert min(rgb.getpixel((5, 5))) > 250  # type: ignore[arg-type]
    assert max(rgb.getpixel((150, 100))) < 10  # type: ignore[arg-type]
