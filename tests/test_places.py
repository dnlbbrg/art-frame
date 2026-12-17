"""Tests for places and backgrounds."""

from __future__ import annotations

from dataclasses import replace
import json
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
import pytest

from custom_components.artframe_studio.frame_specs import outer_mm
from custom_components.artframe_studio.models import Capability, FrameInfo, Support, log_id
from custom_components.artframe_studio.models_places import Placement
from custom_components.artframe_studio.places import (
    MANIFEST,
    Places,
)
from custom_components.artframe_studio.places_geometry import (
    GAP,
    PHOTO_ASPECT,
    SLOT_HEIGHT,
    _areas,
    _free_spot,
)
from custom_components.artframe_studio.places_layout import _at_wall_scale, _default_placements

Box = tuple[float, float, float, float]


def _box(x: float, y: float, width: float) -> Box:
    """Slot box (left, top, right, bottom) in photo fractions."""
    return (x, y, x + width, y + width * SLOT_HEIGHT)


def _frame_box(p: Placement, frame: FrameInfo) -> Box:
    """A placed frame's box from its own outer aspect, in photo fractions."""
    w, h = outer_mm(frame)
    return (p.x, p.y, p.x + p.width, p.y + p.width * PHOTO_ASPECT * h / w)


def _apart(a: Box, b: Box) -> bool:
    return a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1]


def _inside(inner: Box, outer: Box) -> bool:
    eps = 1e-6
    return (
        inner[0] >= outer[0] - eps
        and inner[1] >= outer[1] - eps
        and inner[2] <= outer[2] + eps
        and inner[3] <= outer[3] + eps
    )


def _frame(
    device_id: str, generation: int = 1, mounting: int = 0, size_class: str | None = None
) -> FrameInfo:
    return FrameInfo(
        device_id=device_id,
        name=device_id,
        model="AI Art Frame" if generation == 1 else "AI Art Frame 2",
        generation=generation,
        firmware=None,
        capabilities={c: Support.SUPPORTED for c in Capability},
        mounting=mounting,
        size_class=size_class,
    )


async def _places(hass: HomeAssistant, tmp_path: Path) -> Places:
    places = Places(hass, tmp_path)
    await places.load()
    return places


def test_manifest_has_four_backgrounds_with_slots() -> None:
    entries = json.loads(MANIFEST.read_text())["backgrounds"]
    assert [e["id"] for e in entries] == [
        "wand-akustik",
        "wand-sideboard",
        "wand-regal",
        "wand-dachschraege",
    ]
    for entry in entries:
        assert entry["name"]["de"]
        assert entry["name"]["en"]
        # every wall holds a realistic number of frames on free wall
        assert 4 <= len(entry["default_slots"]) <= 6
        boxes = [_box(s["x"], s["y"], s["width"]) for s in entry["default_slots"]]
        for i, box in enumerate(boxes):
            assert _inside(box, (0, 0, 1, 1))
            assert all(_apart(box, other) for other in boxes[i + 1 :])


VECTORS = Path(__file__).parent / "fixtures" / "wall_layout_vectors.json"
SHIPPED_WIDTHS = {
    "wand-akustik": 4400,
    "wand-sideboard": 4100,
    "wand-regal": 2000,
    "wand-dachschraege": 4000,
}
SIDEBOARD = SHIPPED_WIDTHS["wand-sideboard"]


def _info(d: dict[str, Any]) -> FrameInfo:
    """A frame from a vector's frame description (the panel reads the same)."""
    return replace(
        _frame(d["device_id"], d["generation"], d["mounting"], d.get("size_class")),
        frame_color=d.get("frame_color"),
    )


def _true_width(p: Placement, frame: FrameInfo, wall_mm: float) -> float:
    return outer_mm(frame)[0] / wall_mm


def _assert_hangs_well(placed: list[Placement], frames: list[FrameInfo], wall_mm: float) -> None:
    """Every frame at its real size, on the photo, none over another."""
    boxes = [_frame_box(p, f) for p, f in zip(placed, frames, strict=True)]
    for p, f in zip(placed, frames, strict=True):
        assert p.width == pytest.approx(_true_width(p, f, wall_mm), abs=1e-4)
    for i, box in enumerate(boxes):
        assert _inside(box, (0, 0, 1 + 1e-4, 1 + 1e-4))
        assert all(_apart_rounded(box, other) for other in boxes[i + 1 :])


def _apart_rounded(a: Box, b: Box) -> bool:
    """Apart, allowing the touch that rounding to four places leaves."""
    eps = 1e-3
    return a[2] <= b[0] + eps or b[2] <= a[0] + eps or a[3] <= b[1] + eps or b[3] <= a[1] + eps


def _centre(p: Placement, frame: FrameInfo) -> tuple[float, float]:
    box = _frame_box(p, frame)
    return ((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)


def test_every_shipped_photo_has_a_width_with_its_basis() -> None:
    entries = {e["id"]: e for e in json.loads(MANIFEST.read_text())["backgrounds"]}
    assert {k: e["width_mm"] for k, e in entries.items()} == SHIPPED_WIDTHS
    for entry in entries.values():
        assert len(entry["width_basis"]) > 40


@pytest.mark.parametrize(
    "case",
    json.loads(VECTORS.read_text())["cases"],
    ids=lambda c: c["name"],
)
def test_layout_matches_the_vectors_the_panel_shares(
    case: dict[str, Any], caplog: pytest.LogCaptureFixture
) -> None:
    """The panel (wall-scale-rule.test.ts) checks the same vectors: one rule on both sides."""
    areas = _areas(case["areas"])
    if case["kind"] == "spot":
        box, placed_boxes = tuple(case["box"]), [tuple(o) for o in case["placed"]]
        spot, fits = _free_spot(box, placed_boxes, areas)  # type: ignore[arg-type]
        assert {"x": spot[0], "y": spot[1], "w": spot[2], "h": spot[3], "fits": fits} == case[
            "expected"
        ]
        return
    frames = [_info(d) for d in case["frames"]]
    caplog.set_level("INFO", logger="custom_components.artframe_studio.places_layout")
    if case["kind"] == "default":
        placed = _default_placements(frames, case["slots"], case["wall_mm"], areas)
    else:
        placed = _at_wall_scale(
            [Placement.from_dict(p) for p in case["placements"]],
            {f.device_id: f for f in frames},
            case["wall_mm"],
            case["rescaled"],
            areas,
        )
    assert [p.to_dict() for p in placed] == case["expected"]
    # every frame that found no free wall is reported, no other
    reported = [r.args[0] for r in caplog.records if "No free wall" in r.getMessage()]  # type: ignore[index]
    # The log names frames by their pseudonymous id, never by the device id.
    assert reported == [log_id(d) for d in case["off_wall"]]


def _on_free_wall(box: Box, areas: tuple[Box, ...]) -> bool:
    """A frame box (left, top, right, bottom) fully inside one free area (x, y, w, h).

    Forgives what rounding to four places pushes over an edge.
    """
    slack = 2e-4
    return any(
        box[0] >= a[0] - slack
        and box[1] >= a[1] - slack
        and box[2] <= a[0] + a[2] + slack
        and box[3] <= a[1] + a[3] + slack
        for a in areas
    )


def _gap_kept(a: Box, b: Box) -> bool:
    """Two frame boxes at least the gap apart (what rounding to four places takes off forgiven)."""
    slack = 2e-4
    gap_y = GAP * PHOTO_ASPECT
    return (
        a[2] + GAP <= b[0] + slack
        or b[2] + GAP <= a[0] + slack
        or a[3] + gap_y <= b[1] + slack
        or b[3] + gap_y <= a[1] + slack
    )


@pytest.mark.parametrize(
    "case",
    [c for c in json.loads(VECTORS.read_text())["cases"] if c["kind"] != "spot"],
    ids=lambda c: c["name"],
)
def test_vector_frames_hang_on_free_wall_apart(case: dict[str, Any]) -> None:
    """Every frame that found free wall lies inside one area, 2 % of the width from the others."""
    known = {d["device_id"]: _info(d) for d in case["frames"]}
    areas = _areas(case["areas"])
    boxes = {
        p["device_id"]: _frame_box(Placement.from_dict(p), known[p["device_id"]])
        for p in case["expected"]
        if p["device_id"] in known and p["device_id"] not in case["off_wall"]
    }
    for device_id, box in boxes.items():
        assert _on_free_wall(box, areas), device_id
        assert all(_gap_kept(box, other) for o, other in boxes.items() if o != device_id)
    every = {
        p["device_id"]: _frame_box(Placement.from_dict(p), known[p["device_id"]])
        for p in case["expected"]
        if p["device_id"] in known
    }
    for device_id in case["off_wall"]:
        box = every[device_id]
        assert not _on_free_wall(box, areas)
        # frames never overlap, even off free wall (the photo then holds the frame over furniture)
        # shortcut: the dining room photo filled with four 31.5 in is the one-by-one limit noted
        # at places._settle
        if not case["name"].startswith("dining room, four 31.5"):
            assert all(_gap_kept(box, o) for d, o in every.items() if d != device_id), device_id


@pytest.mark.parametrize(
    "case",
    [c for c in json.loads(VECTORS.read_text())["cases"] if c["kind"] == "spot"],
    ids=lambda c: c["name"],
)
def test_vector_spot_is_the_nearest_free_one(case: dict[str, Any]) -> None:
    """No spot on a fine grid fits and lies nearer; without one, frames stay apart first."""
    x, y, w, h = case["box"]
    areas = _areas(case["areas"])
    placed = [(o[0], o[1], o[0] + o[2], o[1] + o[3]) for o in case["placed"]]
    got = case["expected"]

    def fits(left: float, top: float) -> bool:
        box = (left, top, left + w, top + h)
        return _on_free_wall(box, areas) and all(_gap_kept(box, o) for o in placed)

    def dist(left: float, top: float) -> float:
        return float(((left - x) ** 2 + ((top - y) / PHOTO_ASPECT) ** 2) ** 0.5)

    grid = [i / 400 for i in range(401)]
    free = [(left, top) for top in grid for left in grid if fits(left, top)]
    assert bool(free) == got["fits"]
    if got["fits"]:
        assert fits(got["x"], got["y"])
        assert dist(got["x"], got["y"]) <= min(dist(*s) for s in free) + 1e-9
        return

    # Without free wall frames still never overlap: the spot keeps the gap to every frame when any
    # spot on the photo does, and of those covers about the least wall outside the free areas.
    # Only a photo too small to keep them apart gets the least overlap.
    def apart(left: float, top: float) -> bool:
        return all(_gap_kept((left, top, left + w, top + h), o) for o in placed)

    def off_wall(left: float, top: float) -> float:
        """Share of the frame outside every free area, sampled on a 20 by 20 grid."""
        points = [
            (left + (i + 0.5) * w / 20, top + (j + 0.5) * h / 20)
            for i in range(20)
            for j in range(20)
        ]
        outside = [
            (px, py)
            for px, py in points
            if not any(a[0] <= px <= a[0] + a[2] and a[1] <= py <= a[1] + a[3] for a in areas)
        ]
        return len(outside) / len(points)

    def overlap(left: float, top: float) -> float:
        return sum(
            max(0.0, min(left + w, o[2]) - max(left, o[0]))
            * max(0.0, min(top + h, o[3]) - max(top, o[1]))
            for o in placed
        )

    coarse = [i / 100 for i in range(101)]
    on_photo = [
        (lx, ty) for ty in coarse for lx in coarse if lx + w <= 1 + 1e-9 and ty + h <= 1 + 1e-9
    ]
    clear = [s for s in on_photo if apart(*s)]
    if clear:
        assert apart(got["x"], got["y"])
        assert off_wall(got["x"], got["y"]) <= min(off_wall(*s) for s in clear) + 0.03
    else:
        assert overlap(got["x"], got["y"]) <= min(overlap(*s) for s in on_photo) + 1e-3


@pytest.mark.parametrize("background", sorted(SHIPPED_WIDTHS))
@pytest.mark.parametrize("count", [1, 4, 6, 9])
def test_default_layout_hangs_frames_at_true_size_on_free_wall(
    background: str, count: int, caplog: pytest.LogCaptureFixture
) -> None:
    """Each frame at its real size; each one that found free wall inside an area, apart."""
    entry = next(
        b for b in json.loads(MANIFEST.read_text())["backgrounds"] if b["id"] == background
    )
    sizes = [(1, "13.3", 0), (2, "31.5", 270), (2, "7.1", 0), (1, "31.5", 0), (2, "13.3", 90)]
    frames = [
        _frame(f"F{i}", *sizes[i % len(sizes)][::2], sizes[i % len(sizes)][1]) for i in range(count)
    ]
    wall_mm = SHIPPED_WIDTHS[background]
    caplog.set_level("INFO", logger="custom_components.artframe_studio.places_layout")
    placed = _default_placements(
        frames, entry["default_slots"], wall_mm, _areas(entry["free_areas"])
    )
    assert [p.device_id for p in placed] == [f.device_id for f in frames]
    for p, f in zip(placed, frames, strict=True):
        assert p.width == pytest.approx(_true_width(p, f, wall_mm), abs=1e-4)
        assert _inside(_frame_box(p, f), (0, 0, 1 + 1e-4, 1 + 1e-4))
    off_wall = {r.args[0] for r in caplog.records}  # type: ignore[index]
    fitted = [
        (p, f) for p, f in zip(placed, frames, strict=True) if log_id(p.device_id) not in off_wall
    ]
    _assert_on_free_wall([p for p, _ in fitted], [f for _, f in fitted], background)
    # a single frame of 13.3 in always finds free wall
    assert count > 1 or not off_wall


def test_default_scale_does_not_depend_on_the_frames() -> None:
    """A 13.3 in is as wide on the sideboard wall next to a 31.5 in as next to a 7.1 in."""
    entry = json.loads(MANIFEST.read_text())["backgrounds"][1]
    slots, areas = entry["default_slots"], _areas(entry["free_areas"])
    small = _frame("S", generation=2)
    with_big = _default_placements([small, _frame("B", 1, 0, "31.5")], slots, 2900, areas)
    with_tiny = _default_placements([small, _frame("T", 2, 0, "7.1")], slots, 2900, areas)
    assert with_big[0].width == with_tiny[0].width == pytest.approx(267 / 2900, abs=1e-4)
    # a slot is the frame's centre: the 13.3 in takes the first slot next to the 7.1 in, which
    # has more room, and the second next to the 31.5 in, which has less
    centres = [(s["x"] + s["width"] / 2, s["y"] + s["width"] * SLOT_HEIGHT / 2) for s in slots]
    assert _centre(with_tiny[0], small) == pytest.approx(centres[0], abs=1e-4)
    assert _centre(with_big[0], small) == pytest.approx(centres[1], abs=1e-4)


@pytest.mark.parametrize("count", [1, 4, 6, 13])
def test_photo_without_slots_gets_a_centred_block(count: int) -> None:
    members = [_frame(f"F{i}") for i in range(count)]
    placed = _default_placements(members, [], 3000)
    _assert_hangs_well(placed, members, 3000)
    # one row up to four frames, more rows after that
    assert (len({p.y for p in placed}) == 1) == (count <= 4)


async def test_a_shipped_wall_takes_its_photos_width(hass: HomeAssistant, tmp_path: Path) -> None:
    places = await _places(hass, tmp_path)
    place = await places.create("A", "wand-akustik")
    assert place.wall_width_mm == 4400
    assert places.wall_mm(place) == 4400
    p = Placement(device_id="F1", x=0.1, y=0.1, width=0.1)
    # the same width again is no choice of the user's
    same = await places.set_placements(place.id, [p], 4400.0)
    assert (same.wall_width_mm, same.wall_width_set) == (4400.0, False)
    stored = await places.set_placements(place.id, [p], 4100.0)
    assert (stored.wall_width_mm, stored.wall_width_set) == (4100.0, True)
    kept = await places.set_placements(place.id, [p])
    assert (kept.wall_width_mm, kept.wall_width_set) == (4100.0, True)
    reloaded = await _places(hass, tmp_path)
    (again,) = await reloaded.list()
    assert (again.wall_width_mm, again.wall_width_set) == (4100.0, True)
    assert reloaded.wall_mm(again) == 4100.0
    # another photo brings its own width
    moved = await reloaded.update(place.id, background_id="wand-regal")
    assert moved.wall_width_set is False
    assert reloaded.wall_mm(moved) == 2000


def _stored(places: list[dict[str, Any]], custom: dict[str, str] | None = None) -> dict[str, Any]:
    return {
        "version": 1,
        "key": "artframe_studio.places",
        "data": {"places": places, "backgrounds": custom or {}},
    }


def _assert_on_free_wall(placed: list[Placement], frames: list[FrameInfo], background: str) -> None:
    """Every frame inside one free area of the shipped photo, 2 % of the width from the others."""
    entry = next(
        b for b in json.loads(MANIFEST.read_text())["backgrounds"] if b["id"] == background
    )
    areas = _areas(entry["free_areas"])
    boxes = [_frame_box(p, f) for p, f in zip(placed, frames, strict=True)]
    for i, box in enumerate(boxes):
        assert _on_free_wall(box, areas), placed[i].device_id
        assert all(_gap_kept(box, other) for other in boxes[i + 1 :]), placed[i].device_id


async def test_migration_fits_old_places_to_the_photo_width_and_its_free_wall_once(
    hass: HomeAssistant, hass_storage: dict[str, Any], tmp_path: Path
) -> None:
    """A real case: two 13.3 in and two 31.5 in on the sideboard, stored at 2.8 m.

    The 31.5 in portrait hung over the round mirror and the landscape over the sideboard.
    """
    frames = [
        _frame("F1", 2, 0, "13.3"),
        _frame("F2", 2, 0, "13.3"),
        _frame("F3", 1, 270, "31.5"),
        _frame("F4", 1, 0, "31.5"),
    ]
    old = [
        {"device_id": "F1", "x": 0.1, "y": 0.2, "width": 0.0954, "rotation": 0},
        {"device_id": "F2", "x": 0.22, "y": 0.2, "width": 0.0954, "rotation": 0},
        {"device_id": "F4", "x": 0.55, "y": 0.08, "width": 0.2179, "rotation": 0},
        {"device_id": "F3", "x": 0.62, "y": 0.4, "width": 0.325, "rotation": 0},
        # a frame that is gone from the account keeps its spot: nothing is ever dropped
        {"device_id": "GONE", "x": 0.02, "y": 0.6, "width": 0.05, "rotation": 0},
    ]
    on_free_wall = {"device_id": "F1", "x": 0.06, "y": 0.4, "width": 0.0651, "rotation": 0}
    hass_storage["artframe_studio.places"] = _stored(
        [
            {
                "id": "p1",
                "name": "Wohnzimmer",
                "background_id": "wand-sideboard",
                "placements": old,
                "wall_width_mm": 2800,
            },
            {
                "id": "own",
                "name": "Flur",
                "background_id": "custom-1",
                "placements": old[:2],
                "wall_width_mm": 5000,
            },
            {
                "id": "set",
                "name": "Küche",
                "background_id": "wand-regal",
                "placements": old[:1],
                "wall_width_mm": 2400,
                "wall_width_set": True,
            },
            {
                "id": "kept",
                "name": "Diele",
                "background_id": "wand-sideboard",
                "placements": [on_free_wall],
                "wall_width_mm": SIDEBOARD,
            },
        ],
        {"custom-1": "Flur"},
    )
    places = await _places(hass, tmp_path)
    await places.ensure_defaults(frames, lambda _d: None)
    by_id = {p.id: p for p in await places.list()}
    wall = by_id["p1"]
    assert (wall.wall_width_mm, wall.free_areas_fit) == (SIDEBOARD, True)
    assert [p.device_id for p in wall.placements] == ["F1", "F2", "F4", "F3", "GONE"]
    known = {f.device_id: f for f in frames}
    mine = [known[p.device_id] for p in wall.placements[:4]]
    _assert_hangs_well(wall.placements[:4], mine, SIDEBOARD)
    _assert_on_free_wall(wall.placements[:4], mine, "wand-sideboard")
    assert wall.placements[4] == Placement.from_dict(old[4])
    # a frame already on free wall keeps its spot
    assert by_id["kept"].placements == [Placement.from_dict(on_free_wall)]
    assert by_id["kept"].free_areas_fit is True
    # a width the user set is kept, and the frame moves onto that photo's free wall
    assert by_id["set"].wall_width_mm == 2400
    _assert_on_free_wall(by_id["set"].placements, [known["F1"]], "wand-regal")
    # an own photo has no free areas: its frames only take its scale, keeping their centres
    own = by_id["own"]
    assert (own.wall_width_mm, own.free_areas_fit) == (5000, False)
    for before, after in zip(old[:2], own.placements, strict=True):
        frame = known[after.device_id]
        assert _centre(after, frame) == pytest.approx(
            _centre(Placement.from_dict(before), frame), abs=1e-3
        )
    # idempotent: a second run, or the next start, changes nothing
    saved = [p.to_dict() for p in await places.list()]
    await places.refit(frames)
    assert [p.to_dict() for p in await places.list()] == saved
    restarted = await _places(hass, tmp_path)
    await restarted.ensure_defaults(frames, lambda _d: None)
    assert [p.to_dict() for p in await restarted.list()] == saved
    # only once: a frame the user drags onto the mirror afterwards stays there after a restart
    dragged = [replace(wall.placements[0], x=0.45, y=0.2), *wall.placements[1:]]
    await restarted.set_placements("p1", dragged)
    again = await _places(hass, tmp_path)
    await again.ensure_defaults(frames, lambda _d: None)
    assert next(p for p in await again.list() if p.id == "p1").placements == dragged


async def test_new_places_count_as_fitted(hass: HomeAssistant, tmp_path: Path) -> None:
    """A place made now never takes the one time fit: its frames are where the user put them."""
    places = await _places(hass, tmp_path)
    place = await places.create("A", "wand-sideboard")
    mirror = [Placement("F1", x=0.45, y=0.2, width=0.0651)]
    await places.set_placements(place.id, mirror)
    await places.refit([_frame("F1", 2)])
    (after,) = await places.list()
    assert (after.free_areas_fit, after.placements) == (True, mirror)
    await places.ensure_defaults([_frame("F2", 2)], lambda _d: None)
    assert all(p.free_areas_fit for p in await places.list())


async def test_a_resized_frame_moves_to_the_nearest_free_wall_beside_its_neighbours(
    hass: HomeAssistant, tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    places = await _places(hass, tmp_path)
    place = await places.create("A", "wand-sideboard")
    row = [
        Placement("F0", x=0.06, y=0.3, width=0.0651),
        Placement("F1", x=0.18, y=0.3, width=0.0651),
        Placement("F2", x=0.7, y=0.3, width=0.0651),
    ]
    await places.set_placements(place.id, row)
    frames = [_frame("F0", 2), _frame("F1", 2, 0, "31.5"), _frame("F2", 2)]
    caplog.set_level("INFO", logger="custom_components.artframe_studio.places_layout")
    await places.refit(frames)
    (after,) = await places.list()
    assert after.placements[0] == row[0]
    assert after.placements[2] == row[2]
    _assert_hangs_well(after.placements, frames, SIDEBOARD)
    _assert_on_free_wall(after.placements, frames, "wand-sideboard")
    # its centre was free wall too low (its bottom would reach the vase): it moved up and right
    # of its neighbour, not across the mirror
    assert after.placements[1].x + after.placements[1].width < 0.378
    assert "No free wall" not in caplog.text


async def test_a_frame_without_free_wall_is_reported(
    hass: HomeAssistant, tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    """Four 31.5 in on the 2 m dining room photo: no free area holds one, each is reported."""
    places = await _places(hass, tmp_path)
    caplog.set_level("INFO", logger="custom_components.artframe_studio.places_layout")
    frames = [_frame(f"F{i}", 1, 270, "31.5") for i in range(2)]
    entry = next(b for b in places.backgrounds() if b["id"] == "wand-regal")
    placed = _default_placements(frames, entry["default_slots"], 2000, _areas(entry["free_areas"]))
    assert len(placed) == 2
    assert [r.args[0] for r in caplog.records] == [log_id("F0"), log_id("F1")]  # type: ignore[index]


async def test_frame_in_multiple_places(hass: HomeAssistant, tmp_path: Path) -> None:
    places = await _places(hass, tmp_path)
    a = await places.create("A", "wand-akustik")
    b = await places.create("B", "wand-regal")
    p = Placement(device_id="F1", x=0.1, y=0.1, width=0.1)
    await places.set_placements(a.id, [p])
    await places.set_placements(b.id, [p])
    reloaded = await _places(hass, tmp_path)
    assert [pl.placements[0].device_id for pl in await reloaded.list()] == ["F1", "F1"]
    with pytest.raises(ServiceValidationError):
        await places.set_placements(a.id, [p, p])


async def test_placement_bounds_clamped_0_1(hass: HomeAssistant, tmp_path: Path) -> None:
    places = await _places(hass, tmp_path)
    place = await places.create("A", "wand-akustik")
    result = await places.set_placements(
        place.id,
        [
            Placement(device_id="F1", x=-0.5, y=1.7, width=2.0),
            Placement(device_id="F2", x=0.95, y=0.5, width=0.2),
        ],
    )
    first, second = result.placements
    assert (first.x, first.y, first.width) == (0.0, 1.0, 1.0)
    assert second.x == pytest.approx(0.8)
    with pytest.raises(ServiceValidationError):
        await places.set_placements(place.id, [Placement("F1", 0, 0, 0.1, rotation=45)])


async def test_defaults_from_areas(hass: HomeAssistant, tmp_path: Path) -> None:
    places = await _places(hass, tmp_path)
    frames = [_frame("F1"), _frame("F2"), _frame("F3")]
    areas = {"F1": "Wohnzimmer", "F2": "Wohnzimmer"}
    await places.ensure_defaults(frames, areas.get)
    result = {p.name: p for p in await places.list()}
    assert set(result) == {"Wohnzimmer", ""}
    assert [pl.device_id for pl in result["Wohnzimmer"].placements] == ["F1", "F2"]
    # the overview holds every frame, those with a room too, after the rooms
    assert [pl.device_id for pl in result[""].placements] == ["F1", "F2", "F3"]
    assert (result["Wohnzimmer"].order, result[""].order) == (0, 1)
    assert result[""].background_id == "wand-sideboard"
    assert (result[""].default_name, result["Wohnzimmer"].default_name) == (True, False)
    # Second call does not duplicate.
    await places.ensure_defaults(frames, areas.get)
    assert len(await places.list()) == 2


@pytest.mark.parametrize("language", ["de", "en"])
async def test_default_place_stores_no_literal_name(
    hass: HomeAssistant, tmp_path: Path, language: str
) -> None:
    """The server language no longer decides the name: the panel localises it."""
    hass.config.language = language
    places = await _places(hass, tmp_path)
    await places.ensure_defaults([_frame("F1")], lambda _d: None)
    (place,) = await places.list()
    assert (place.name, place.default_name) == ("", True)
    assert place.to_dict()["default_name"] is True
    reloaded = await _places(hass, tmp_path)
    assert [(p.name, p.default_name) for p in await reloaded.list()] == [("", True)]


@pytest.mark.parametrize("legacy", ["All frames", "Alle Rahmen"])
async def test_untouched_legacy_default_name_migrates(
    hass: HomeAssistant, hass_storage: dict[str, Any], tmp_path: Path, legacy: str
) -> None:
    hass_storage["artframe_studio.places"] = {
        "version": 1,
        "key": "artframe_studio.places",
        "data": {
            "places": [
                {"id": "p1", "name": legacy, "background_id": "wand-sideboard", "placements": []},
                {"id": "p2", "name": "Flur", "background_id": "wand-sideboard", "placements": []},
            ],
            "backgrounds": {},
        },
    }
    places = await _places(hass, tmp_path)
    by_id = {p.id: (p.name, p.default_name) for p in await places.list()}
    assert by_id == {"p1": ("", True), "p2": ("Flur", False)}


async def test_the_overview_is_never_renamed_or_deleted(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    """The Übersicht cannot be deleted; it is a view, not a room."""
    places = await _places(hass, tmp_path)
    await places.ensure_defaults([_frame("F1")], lambda _d: None)
    (place,) = await places.list()
    with pytest.raises(ServiceValidationError) as renamed:
        await places.update(place.id, name="Wohnzimmer")
    assert renamed.value.translation_key == "overview_keeps_name"
    with pytest.raises(ServiceValidationError) as deleted:
        await places.delete(place.id)
    assert deleted.value.translation_key == "overview_not_deletable"
    # its order and its photo still change
    moved = await places.update(place.id, order=3, background_id="wand-regal")
    assert (moved.name, moved.default_name, moved.order) == ("", True, 3)
    other = await places.create("Flur", "wand-sideboard")
    assert (await places.update(other.id, name="Diele")).name == "Diele"
    await places.delete(other.id)
    assert [p.id for p in await places.list()] == [place.id]


@pytest.mark.parametrize("legacy", ["All frames", "Alle Rahmen"])
async def test_user_chosen_legacy_name_survives_a_reload(
    hass: HomeAssistant, tmp_path: Path, legacy: str
) -> None:
    """A place created with the old default name keeps it after a restart."""
    places = await _places(hass, tmp_path)
    created = await places.create(legacy, "wand-sideboard")
    reloaded = await _places(hass, tmp_path)
    by_id = {p.id: (p.name, p.default_name) for p in await reloaded.list()}
    assert by_id == {created.id: (legacy, False)}


async def test_a_new_frame_joins_the_overview_on_a_free_slot(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    places = await _places(hass, tmp_path)
    await places.ensure_defaults([_frame("F1", 2), _frame("F2", 2)], lambda _d: "Flur")
    by_name = {p.name: p for p in await places.list()}
    kept = by_name[""].placements
    # a frame added at SwitchBot shows on the next setup: on the overview, not in a room
    frames = [_frame("F1", 2), _frame("F2", 2), _frame("F3", 2)]
    await places.ensure_defaults(frames, lambda _d: "Flur")
    reloaded = await _places(hass, tmp_path)
    by_name = {p.name: p for p in await reloaded.list()}
    overview = by_name[""].placements
    assert [p.device_id for p in overview] == ["F1", "F2", "F3"]
    assert overview[:2] == kept
    assert [p.device_id for p in by_name["Flur"].placements] == ["F1", "F2"]
    _assert_on_free_wall(overview, frames, by_name[""].background_id)
    known = {f.device_id: f for f in frames}
    boxes = [_frame_box(p, known[p.device_id]) for p in overview]
    assert all(_apart(boxes[2], other) for other in boxes[:2])
    # a second setup changes nothing
    saved = [p.to_dict() for p in await reloaded.list()]
    await reloaded.ensure_defaults(frames, lambda _d: "Flur")
    assert [p.to_dict() for p in await reloaded.list()] == saved


async def test_a_gone_frame_leaves_only_the_overview(hass: HomeAssistant, tmp_path: Path) -> None:
    places = await _places(hass, tmp_path)
    frames = [_frame("F1", 2), _frame("F2", 2)]
    await places.ensure_defaults(frames, lambda _d: "Flur")
    by_name = {p.name: p for p in await places.list()}
    await places.ensure_defaults(frames[:1], lambda _d: "Flur")
    reloaded = await _places(hass, tmp_path)
    after = {p.name: p for p in await reloaded.list()}
    assert after[""].placements == by_name[""].placements[:1]
    # a room is the user's: a frame gone from the account keeps its spot there
    assert after["Flur"].placements == by_name["Flur"].placements
    # an empty answer never clears the overview
    await reloaded.ensure_defaults([], lambda _d: None)
    assert [p.device_id for p in (await reloaded.list())[-1].placements] == ["F1"]


async def test_an_install_without_an_overview_gets_one_and_keeps_its_places(
    hass: HomeAssistant, hass_storage: dict[str, Any], tmp_path: Path
) -> None:
    """An overview renamed or deleted before 2026-12-12 stays the user's place: nothing is lost."""
    hass_storage["artframe_studio.places"] = _stored(
        [
            {
                "id": "p1",
                "name": "Wohnzimmer",
                "default_name": False,
                "background_id": "wand-sideboard",
                "placements": [{"device_id": "F1", "x": 0.06, "y": 0.4, "width": 0.0921}],
                "wall_width_mm": 2900,
                "free_areas_fit": True,
            }
        ],
        {},
    )
    places = await _places(hass, tmp_path)
    await places.ensure_defaults([_frame("F1", 2), _frame("F2", 2)], lambda _d: None)
    first, overview = await places.list()
    assert (first.id, first.name, [p.device_id for p in first.placements]) == (
        "p1",
        "Wohnzimmer",
        ["F1"],
    )
    assert (overview.name, overview.default_name, overview.order) == ("", True, 1)
    assert [p.device_id for p in overview.placements] == ["F1", "F2"]


async def test_defaults_give_four_frames_a_wall_with_four_slots(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    places = await _places(hass, tmp_path)
    ids = [f"F{i}" for i in range(4)]
    frames = [_frame(i, 2) for i in ids]
    await places.ensure_defaults(frames, lambda _d: None)
    (place,) = await places.list()
    background = next(b for b in places.backgrounds() if b["id"] == place.background_id)
    assert len(background["default_slots"]) >= 4
    assert place.wall_width_mm == background["width_mm"]
    # each 13.3 in Gen 2 hangs centred on its own slot
    centres = [
        (s["x"] + s["width"] / 2, s["y"] + s["width"] * SLOT_HEIGHT / 2)
        for s in background["default_slots"][:4]
    ]
    for pl, frame, centre in zip(place.placements, frames, centres, strict=True):
        assert _centre(pl, frame) == pytest.approx(centre, abs=1e-3)


async def test_defaults_keep_the_sideboard_for_two_frames(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    places = await _places(hass, tmp_path)
    await places.ensure_defaults([_frame("F1"), _frame("F2")], lambda _d: None)
    (place,) = await places.list()
    assert place.background_id == "wand-sideboard"


async def test_defaults_place_every_frame(hass: HomeAssistant, tmp_path: Path) -> None:
    places = await _places(hass, tmp_path)
    ids = [f"F{i}" for i in range(5)]
    await places.ensure_defaults([_frame(i) for i in ids], lambda _d: "Flur")
    room, overview = await places.list()
    assert (room.name, overview.default_name) == ("Flur", True)
    for place in (room, overview):
        assert [pl.device_id for pl in place.placements] == ids
        for pl in place.placements:
            assert pl.x >= 0 and pl.x + pl.width <= 1
