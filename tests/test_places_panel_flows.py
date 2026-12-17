"""Wall: the place flows the panel drives, on the backend side."""

from __future__ import annotations

from dataclasses import replace
import io
from pathlib import Path

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from PIL import Image
import pytest

from custom_components.artframe_studio.frame_specs import outer_mm
from custom_components.artframe_studio.models_places import Placement
from custom_components.artframe_studio.places import OWN_PHOTO_MM, PLAIN_BACKGROUND, Places
from tests.fakes import frame_info


async def _places(hass: HomeAssistant, tmp_path: Path) -> Places:
    places = Places(hass, tmp_path)
    await places.load()
    return places


def _photo() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (1600, 1000), "white").save(buf, "JPEG")
    return buf.getvalue()


async def test_reorder_and_delete_survive_a_reload(hass: HomeAssistant, tmp_path: Path) -> None:
    """The order dialog swaps two neighbours' orders; deleting one keeps the others in order."""
    places = await _places(hass, tmp_path)
    a = await places.create("Flur", "wand-sideboard")
    b = await places.create("Büro", "wand-akustik")
    c = await places.create("Küche", "wand-regal")
    # one step up for Büro: the panel's reorderPlan sends the two swapped orders
    await places.update(b.id, order=a.order)
    await places.update(a.id, order=b.order)
    assert [p.name for p in await places.list()] == ["Büro", "Flur", "Küche"]
    await places.delete(a.id)
    reloaded = await _places(hass, tmp_path)
    assert [p.id for p in await reloaded.list()] == [b.id, c.id]
    with pytest.raises(ServiceValidationError):
        await reloaded.delete(a.id)


async def test_an_existing_place_moves_onto_an_own_photo(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    """The background sheet puts an uploaded own photo behind the shown place.

    An own photo has no width of its own, so the wall keeps its scale.
    """
    places = await _places(hass, tmp_path)
    place = await places.create("Flur", "wand-sideboard")
    shipped_mm = places.wall_mm(place)
    assert shipped_mm
    own = await places.add_background(_photo(), "Eigenes Wandfoto")
    moved = await places.update(place.id, background_id=own)
    assert moved.background_id == own
    assert moved.wall_width_set is False
    # an own photo has no width of its own: the wall keeps the scale it had
    assert places.wall_mm(moved) == pytest.approx(shipped_mm)
    entry = next(b for b in places.backgrounds() if b["id"] == own)
    assert entry["shipped"] is False
    assert places.background_path(own).is_file()


async def test_a_place_can_hang_on_the_plain_wall(hass: HomeAssistant, tmp_path: Path) -> None:
    """The plain wall ("Ohne Foto"): created on it or switched to it.

    The plain wall is no listed background and has no file; an unknown id stays an error.
    """
    places = await _places(hass, tmp_path)
    plain = await places.create("Flur", PLAIN_BACKGROUND)
    assert plain.background_id == PLAIN_BACKGROUND
    # a scale from the start, so the panel shows the width control on the empty plain wall
    assert plain.wall_width_mm == OWN_PHOTO_MM
    other = await places.create("Büro", "wand-sideboard")
    shipped_mm = places.wall_mm(other)
    moved = await places.update(other.id, background_id=PLAIN_BACKGROUND)
    assert moved.background_id == PLAIN_BACKGROUND
    # a wall that had a photo keeps its width when it turns plain
    assert places.wall_mm(moved) == pytest.approx(shipped_mm)
    assert PLAIN_BACKGROUND not in [b["id"] for b in places.backgrounds()]
    with pytest.raises(ServiceValidationError):
        places.background_path(PLAIN_BACKGROUND)
    with pytest.raises(ServiceValidationError):
        await places.create("Keller", "no-such-wall")
    reloaded = await _places(hass, tmp_path)
    assert {p.name: p.background_id for p in await reloaded.list()} == {
        "Flur": PLAIN_BACKGROUND,
        "Büro": PLAIN_BACKGROUND,
    }
    # refitting after a reload changes nothing on plain walls that have their width
    saved = [p.to_dict() for p in await reloaded.list()]
    await reloaded.refit([])
    assert [p.to_dict() for p in await reloaded.list()] == saved


async def test_a_new_wall_on_an_own_photo_has_a_width(hass: HomeAssistant, tmp_path: Path) -> None:
    """An own photo nobody measured is OWN_PHOTO_MM wide: the panel shows its width field."""
    places = await _places(hass, tmp_path)
    own = await places.add_background(_photo(), "Eigenes Wandfoto")
    place = await places.create("Keller", own)
    assert place.wall_width_mm == OWN_PHOTO_MM
    assert places.wall_mm(place) == OWN_PHOTO_MM


async def test_refit_draws_frames_on_a_plain_wall_without_a_width_at_real_size(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    """A plain wall whose stored width is missing (it was an own photo nobody measured) is 3 m wide.

    Refit draws every frame at its real size on that scale, keeping its centre, and a second run
    changes nothing.
    """
    places = await _places(hass, tmp_path)
    own = await places.add_background(_photo(), "Eigenes Wandfoto")
    place = await places.create("Flur", own)
    # a new wall always has a width now; one stored before that had none
    places._places[place.id] = replace(place, wall_width_mm=None)
    frames = [
        frame_info(device_id="F1"),
        frame_info(device_id="F2", model="AI Art Frame", generation=1),
    ]
    loose = [
        Placement("F1", x=0.2, y=0.3, width=0.2),
        Placement("F2", x=0.6, y=0.3, width=0.2),
    ]
    await places.set_placements(place.id, loose)
    await places.update(place.id, background_id=PLAIN_BACKGROUND)
    await places.refit(frames)
    (after,) = await places.list()
    assert after.wall_width_mm == OWN_PHOTO_MM
    for frame, before, now in zip(frames, loose, after.placements, strict=True):
        w, h = outer_mm(frame)
        assert now.width == pytest.approx(w / OWN_PHOTO_MM, abs=1e-4)
        old_h = before.width * 1.5 * h / w
        new_h = now.width * 1.5 * h / w
        assert now.x + now.width / 2 == pytest.approx(before.x + before.width / 2, abs=1e-3)
        assert now.y + new_h / 2 == pytest.approx(before.y + old_h / 2, abs=1e-3)
    saved = [p.to_dict() for p in await places.list()]
    await places.refit(frames)
    assert [p.to_dict() for p in await places.list()] == saved
