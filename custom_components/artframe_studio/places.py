"""Places (walls), shipped and custom backgrounds, and frame placements."""

from __future__ import annotations

import builtins
from collections.abc import Callable, Iterable
from dataclasses import replace
import io
import json
import logging
import math
from pathlib import Path
from typing import Any
import uuid

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.storage import Store
from PIL import Image, ImageOps, UnidentifiedImageError

from .const import DOMAIN
from .decode_gate import pixel_count, run_gated
from .frame_specs import outer_mm
from .imaging import InvalidImageError, fit_intake
from .models import FrameInfo, Place, Placement, log_id, stored_dict
from .places_geometry import (
    _SLOT_H,
    _SLOT_W,
    PHOTO_ASPECT,
    WHOLE_PHOTO,
    Box,
    Slot,
    _areas,
    _fits,
    _free_spot,
    _height,
    _loose_block,
    _order,
    _round4,
    _settle,
    _size,
)
from .storage import VersionedStore

_LOGGER = logging.getLogger(__name__)

MANIFEST = Path(__file__).parent / "backgrounds" / "manifest.json"
DEFAULT_BACKGROUND = "wand-sideboard"
# The plain wall ("Ohne Foto"): a place without a photo, drawn as the panel's plain wall.
# It has no file and is not listed among the backgrounds.
PLAIN_BACKGROUND = "plain"
CUSTOM_MAX_WIDTH = 2400
ROTATIONS = (0, 90, 180, 270)
# Names the fallback place was stored with before it carried default_name; such a place is
# still untouched and turns back into the localised default on load.
# shortcut: an own photo has no known width until the user sets one, so a wall of about three
# metres is assumed; upgrade when an upload can carry its width
OWN_PHOTO_MM = 3000.0
# What the panel's scale control offers, in millimetres of wall across the photo (wall-view.ts).
SCALE_MIN_MM = 500.0
SCALE_MAX_MM = 20000.0
# The smallest crop, measured line and free wall area, in photo fractions.
MIN_FRACTION = 0.05
MIN_LINE = 0.02


def _clamp(value: float) -> float:
    return min(1.0, max(0.0, float(value)))


def _clamp_placement(p: Placement) -> Placement:
    width = _clamp(p.width)
    if p.rotation not in ROTATIONS:
        raise ServiceValidationError(f"rotation must be one of {ROTATIONS}")
    return replace(
        p,
        x=min(_clamp(p.x), 1.0 - width),
        y=_clamp(p.y),
        width=width,
    )


def _prepare_background(data: bytes) -> bytes:
    """Validate an uploaded image and return it upright as a downscaled JPEG (blocking).

    The EXIF orientation is applied and no metadata is kept, so a phone photo stands upright and
    carries no location. The intake limits are imaging.fit_intake's; its error is the cause of
    the raised ServiceValidationError, so the upload view can answer with the same codes as uploads.
    """
    try:
        data, _ = fit_intake(data)
        with Image.open(io.BytesIO(data)) as img:
            img.load()
            rgb = ImageOps.exif_transpose(img).convert("RGB")
    except InvalidImageError as err:
        raise ServiceValidationError(
            translation_domain=DOMAIN, translation_key="invalid_image"
        ) from err
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError) as err:
        raise ServiceValidationError(
            translation_domain=DOMAIN, translation_key="invalid_image"
        ) from err
    if rgb.width > CUSTOM_MAX_WIDTH:
        rgb = rgb.resize((CUSTOM_MAX_WIDTH, round(rgb.height * CUSTOM_MAX_WIDTH / rgb.width)))
    out = io.BytesIO()
    rgb.save(out, "JPEG", quality=88)
    return out.getvalue()


def _default_crop(width: int, height: int) -> dict[str, float]:
    """Return the largest centred 3 : 2 part of a photo in fractions (what the stage shows)."""
    if width / height > PHOTO_ASPECT:
        w = height * PHOTO_ASPECT / width
        return {"x": _round4((1 - w) / 2), "y": 0.0, "w": _round4(w), "h": 1.0}
    h = width / PHOTO_ASPECT / height
    return {"x": 0.0, "y": _round4((1 - h) / 2), "w": 1.0, "h": _round4(h)}


def _photo_size(path: Path) -> tuple[int, int]:
    with Image.open(path) as img:
        size: tuple[int, int] = img.size
    return size


def _cut(original: Path, target: Path, crop: dict[str, float]) -> None:
    """Write the cropped part of the original as the background the stage shows (blocking)."""
    with Image.open(original) as img:
        w, h = img.size
        box = (
            round(crop["x"] * w),
            round(crop["y"] * h),
            round((crop["x"] + crop["w"]) * w),
            round((crop["y"] + crop["h"]) * h),
        )
        part = img.convert("RGB").crop(box)
    out = io.BytesIO()
    part.save(out, "JPEG", quality=88)
    _write(target, out.getvalue())


def _box(value: dict[str, Any], what: str) -> dict[str, float]:
    """Return a rectangle in photo fractions, inside the photo and not too small."""
    try:
        x, y, w, h = (float(value[k]) for k in ("x", "y", "w", "h"))
    except KeyError, TypeError, ValueError:
        raise ServiceValidationError(f"{what} needs x, y, w and h") from None
    x, y = _clamp(x), _clamp(y)
    w, h = min(_clamp(w), 1.0 - x), min(_clamp(h), 1.0 - y)
    if w < MIN_FRACTION or h < MIN_FRACTION:
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="area_too_small")
    return {"x": _round4(x), "y": _round4(y), "w": _round4(w), "h": _round4(h)}


def measure_width(measure: dict[str, Any]) -> float:
    """Millimetres of wall across the photo from a line of known length on it.

    The line runs from (x1, y1) to (x2, y2) in photo fractions of the 3 : 2 photo and is `mm`
    long on the wall. Same rule as measuredWidth in the panel (wall/geometry.ts).
    """
    try:
        x1, y1, x2, y2, mm = (float(measure[k]) for k in ("x1", "y1", "x2", "y2", "mm"))
    except KeyError, TypeError, ValueError:
        raise ServiceValidationError("A measure needs x1, y1, x2, y2 and mm") from None
    across = math.hypot(x2 - x1, (y2 - y1) / PHOTO_ASPECT)
    if across < MIN_LINE or not math.isfinite(mm) or mm <= 0:
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="measure_too_short")
    width = mm / across
    if not SCALE_MIN_MM <= width <= SCALE_MAX_MM:
        raise ServiceValidationError(
            translation_domain=DOMAIN, translation_key="measure_out_of_range"
        )
    return round(width)


def _write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def _unlink(path: Path) -> None:
    path.unlink(missing_ok=True)


def _read_manifest() -> list[dict[str, Any]]:
    backgrounds: list[dict[str, Any]] = json.loads(MANIFEST.read_text())["backgrounds"]
    return backgrounds


def _report(device_ids: Iterable[str], found: Iterable[bool]) -> None:
    for device_id, ok in zip(device_ids, found, strict=True):
        if not ok:
            _LOGGER.info(
                "No free wall for frame %s: it hangs where it covers the least", log_id(device_id)
            )


def _default_placements(
    members: list[FrameInfo],
    slots: list[dict[str, Any]],
    wall_mm: float,
    areas: tuple[Box, ...] = WHOLE_PHOTO,
) -> list[Placement]:
    """Hang every frame at its real size on free wall, the least free frames on the first slots.

    The wall's scale is its photo's width (`wall_mm`), never the frames'. Slots are the wanted
    centres: the frame with the least room (_order) wants the first slot's centre, the next one the
    second, frames beyond the slots start on the slots again from the first. In that order each
    frame hangs on the nearest spot fully inside one free area and clear of the frames before it
    (_free_spot). A photo without slots gets a centred block. Same rule as slotPlacements in the
    panel.
    """
    if not members:
        return []
    cells: list[Slot] = (
        [(s["x"], s["y"], s["width"]) for s in slots] if slots else _loose_block(len(members))
    )
    sizes = [_size(frame, wall_mm) for frame in members]
    order = _order(sizes, areas)
    boxes: list[Box] = [(0.0, 0.0, 0.0, 0.0)] * len(members)
    for rank, i in enumerate(order):
        x, y, slot_w = cells[rank % len(cells)]
        w, h = sizes[i]
        slot_h = _height(slot_w, _SLOT_W, _SLOT_H)
        boxes[i] = (x + slot_w / 2 - w / 2, y + slot_h / 2 - h / 2, w, h)
    settled, found = _settle(boxes, [True] * len(boxes), areas)
    _report((f.device_id for f in members), found)
    return [
        Placement(device_id=f.device_id, x=_round4(b[0]), y=_round4(b[1]), width=_round4(b[2]))
        for f, b in zip(members, settled, strict=True)
    ]


def _at_wall_scale(
    placements: list[Placement],
    frames: dict[str, FrameInfo],
    wall_mm: float,
    rescaled: bool,
    areas: tuple[Box, ...] = WHOLE_PHOTO,
) -> list[Placement]:
    """Every known frame at its real size on the wall's scale.

    A frame whose width is not its real one (its size, frame or orientation changed), or every
    known frame with `rescaled` (the wall's scale changed, or the place is fitted to its free
    areas once), keeps its centre where that spot lies inside a free area and clear of the
    frames that stay, else moves to the nearest such spot (_free_spot), in _order. A frame
    this place does not know stays as it is. Same rule as atWallScale in the panel.
    """
    boxes: list[Box] = []
    movable: list[bool] = []
    for p in placements:
        frame = frames.get(p.device_id)
        fw, fh = outer_mm(frame) if frame else (_SLOT_W, _SLOT_H)
        old_h = _height(p.width, fw, fh)
        if frame is None:
            boxes.append((p.x, p.y, p.width, old_h))
            movable.append(False)
            continue
        w, h = _size(frame, wall_mm)
        move = rescaled or abs(w - p.width) > 1e-4
        cx, cy = p.x + p.width / 2, p.y + old_h / 2
        boxes.append((cx - w / 2, cy - h / 2, w, h) if move else (p.x, p.y, p.width, old_h))
        movable.append(move)
    settled, found = _settle(boxes, movable, areas)
    _report((p.device_id for p in placements), found)
    return [
        replace(p, x=_round4(b[0]), y=_round4(b[1]), width=_round4(b[2])) if move else p
        for p, b, move in zip(placements, settled, movable, strict=True)
    ]


def _join(
    placements: list[Placement],
    frames: list[FrameInfo],
    slots: list[dict[str, Any]],
    wall_mm: float,
    areas: tuple[Box, ...],
) -> list[Placement]:
    """Every frame of the integration on the overview: a gone frame leaves, a new one joins.

    Frames that stay keep their spot. A new frame wants the centre of the first slot it fits on
    free wall clear of every frame (the photo's slots in order, else the centred block of all
    frames), else the next slot in turn, and hangs on the nearest free spot from there
    (_free_spot).
    """
    by_id = {f.device_id: f for f in frames}
    out = [p for p in placements if p.device_id in by_id]
    here = {p.device_id for p in out}
    new = [f for f in frames if f.device_id not in here]
    if not new:
        return out
    placed: list[Box] = []
    for p in out:
        fw, fh = outer_mm(by_id[p.device_id])
        placed.append((p.x, p.y, p.width, _height(p.width, fw, fh)))
    cells: list[Slot] = (
        [(s["x"], s["y"], s["width"]) for s in slots] if slots else _loose_block(len(frames))
    )
    for frame in new:
        w, h = _size(frame, wall_mm)
        wanted = [
            (x + sw / 2 - w / 2, y + _height(sw, _SLOT_W, _SLOT_H) / 2 - h / 2, w, h)
            for x, y, sw in cells
        ]
        start = next((b for b in wanted if _fits(b, areas, placed)), wanted[len(out) % len(cells)])
        spot, found = _free_spot(start, placed, areas)
        _report([frame.device_id], [found])
        placed.append(spot)
        out.append(
            Placement(
                device_id=frame.device_id,
                x=_round4(spot[0]),
                y=_round4(spot[1]),
                width=_round4(spot[2]),
            )
        )
    return out


class Places:
    """Persistent places and backgrounds."""

    def __init__(self, hass: HomeAssistant, root: Path) -> None:
        """Set up the store; call load() before use."""
        self._hass = hass
        self._root = root
        self._store: Store[dict[str, Any]] = VersionedStore(hass, "places")
        self._places: dict[str, Place] = {}
        # own backgrounds: name, crop of the original, measure, free_area and a revision
        self._custom: dict[str, dict[str, Any]] = {}
        self._shipped: list[dict[str, Any]] = []

    async def load(self) -> None:
        """Read the manifest and the stored places."""
        self._shipped = await self._hass.async_add_executor_job(_read_manifest)
        data = stored_dict(await self._store.async_load(), self._store.key)
        # Old shapes (default names, name-only backgrounds) are migrated by the store.
        self._places = {p["id"]: Place.from_dict(p) for p in data.get("places", [])}
        self._custom = {
            bid: dict(value)
            for bid, value in data.get("backgrounds", {}).items()
            if isinstance(value, dict)
        }

    async def _save(self) -> None:
        await self._store.async_save(
            {
                "places": [p.to_dict() for p in self._places.values()],
                "backgrounds": self._custom,
            }
        )

    def backgrounds(self) -> list[dict[str, Any]]:
        """Return shipped and custom backgrounds."""
        result = [
            {
                "id": b["id"],
                "name": b["name"],
                "shipped": True,
                "url": f"/api/artframe_studio/background/{b['id']}",
                "default_slots": b["default_slots"],
                "width_mm": b["width_mm"],
                "free_areas": b["free_areas"],
            }
            for b in self._shipped
        ]
        for bid, own in self._custom.items():
            url = f"/api/artframe_studio/background/{bid}?v={own.get('rev', 0)}"
            area = own.get("free_area")
            measure = own.get("measure")
            result.append(
                {
                    "id": bid,
                    "name": {"de": own["name"], "en": own["name"]},
                    "shipped": False,
                    "url": url,
                    "original_url": f"{url}&original=1",
                    "default_slots": [],
                    "width_mm": measure_width(measure) if measure else None,
                    "free_areas": [area] if area else [],
                    "crop": own.get("crop"),
                    "measure": measure,
                }
            )
        return result

    def _background(self, background_id: str) -> dict[str, Any]:
        if background_id == PLAIN_BACKGROUND:
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="plain_wall_no_photo"
            )
        for b in self.backgrounds():
            if b["id"] == background_id:
                return b
        raise ServiceValidationError(
            translation_domain=DOMAIN, translation_key="unknown_background"
        )

    def _check_background(self, background_id: str) -> None:
        """Accept a known photo or the plain wall as a place's background."""
        if background_id != PLAIN_BACKGROUND:
            self._background(background_id)

    def default_background(self, count: int) -> dict[str, Any]:
        """Return the default wall, or the first shipped wall with a slot for every frame.

        Default slots sit on free wall, so frames placed on them never cover furniture.
        """
        preferred = self._background(DEFAULT_BACKGROUND)
        if count <= len(preferred["default_slots"]):
            return preferred
        return next(
            (b for b in self.backgrounds() if b["shipped"] and len(b["default_slots"]) >= count),
            preferred,
        )

    def _shipped_entry(self, background_id: str) -> dict[str, Any] | None:
        return next((b for b in self._shipped if b["id"] == background_id), None)

    def _photo_width(self, background_id: str) -> float | None:
        """Return a shipped photo's width or an own photo's measured one; None when unknown."""
        entry = self._shipped_entry(background_id)
        if entry:
            return float(entry["width_mm"])
        measure = self._custom.get(background_id, {}).get("measure")
        return measure_width(measure) if measure else None

    def _free_areas(self, background_id: str) -> list[dict[str, float]] | None:
        """Return the free wall of a photo; None for an own photo nobody marked (all free)."""
        entry = self._shipped_entry(background_id)
        if entry:
            return list(entry["free_areas"])
        area = self._custom.get(background_id, {}).get("free_area")
        return [area] if area else None

    def wall_mm(self, place: Place) -> float | None:
        """Return the wall's one scale, in millimetres of wall per photo width.

        A shipped photo's width (or a measured own photo's) unless the user set one, else the
        stored one. The plain wall without one is OWN_PHOTO_MM wide, so it has a scale (and frames
        their real size) from the start; an own photo nobody measured and without a stored width
        has none.

        Same rule as wallScale in the panel.
        """
        photo = self._photo_width(place.background_id)
        if photo is not None and not place.wall_width_set:
            return photo
        plain = OWN_PHOTO_MM if place.background_id == PLAIN_BACKGROUND else None
        return place.wall_width_mm or photo or plain

    def background_path(self, background_id: str) -> Path:
        """Return the file of a known background."""
        entry = self._background(background_id)
        if entry["shipped"]:
            file = next(b["file"] for b in self._shipped if b["id"] == background_id)
            return MANIFEST.parent / str(file)
        return self._root / "backgrounds" / f"{background_id}.jpg"

    def original_path(self, background_id: str) -> Path:
        """Return the uncropped upload of an own background (the cropped file before it had one)."""
        entry = self._background(background_id)
        if entry["shipped"]:
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="shipped_background_fixed"
            )
        original = self._root / "backgrounds" / f"{background_id}.orig.jpg"
        return original if original.is_file() else self.background_path(background_id)

    def _get(self, place_id: str) -> Place:
        try:
            return self._places[place_id]
        except KeyError:
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="place_not_found"
            ) from None

    async def list(self) -> builtins.list[Place]:
        """Return places ordered by their order field."""
        return sorted(self._places.values(), key=lambda p: p.order)

    async def create(self, name: str, background_id: str) -> Place:
        """Create an empty place with the wall's one scale (wall_mm, else OWN_PHOTO_MM)."""
        self._check_background(background_id)
        place = Place(
            id=uuid.uuid4().hex[:12],
            name=name,
            background_id=background_id,
            placements=[],
            order=max((p.order for p in self._places.values()), default=-1) + 1,
            free_areas_fit=True,
        )
        # a scale from the start: an own photo nobody measured is OWN_PHOTO_MM wide
        place = replace(place, wall_width_mm=self.wall_mm(place) or OWN_PHOTO_MM)
        self._places[place.id] = place
        await self._save()
        return place

    async def update(self, place_id: str, **fields: Any) -> Place:
        """Change name, background_id or order."""
        place = self._get(place_id)
        unknown = set(fields) - {"name", "background_id", "order"}
        if unknown:
            raise ServiceValidationError(f"Cannot update {sorted(unknown)}")
        if "background_id" in fields:
            self._check_background(fields["background_id"])
            if fields["background_id"] != place.background_id:
                # another photo, another width: refit() takes a shipped photo's own
                fields["wall_width_set"] = False
        if "name" in fields and place.default_name:
            # The overview is a view of every frame, not a room to name
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="overview_keeps_name"
            )
        place = replace(place, **fields)
        self._places[place_id] = place
        await self._save()
        return place

    async def delete(self, place_id: str) -> None:
        """Delete a place; the overview stays."""
        if self._get(place_id).default_name:
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="overview_not_deletable"
            )
        del self._places[place_id]
        await self._save()

    async def set_placements(
        self,
        place_id: str,
        placements: builtins.list[Placement],
        wall_width_mm: float | None = None,
    ) -> Place:
        """Replace the placements of a place; bounds are clamped to 0..1.

        A frame may appear on several places, but only once per place. `wall_width_mm`, the
        wall's one scale, is kept when the panel does not send it; a new one is the user's, so a
        shipped photo keeps it from now on.
        """
        place = self._get(place_id)
        ids = [p.device_id for p in placements]
        if len(ids) != len(set(ids)):
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="frame_placed_twice"
            )
        place = replace(
            place,
            placements=[_clamp_placement(p) for p in placements],
            wall_width_mm=wall_width_mm if wall_width_mm is not None else place.wall_width_mm,
            wall_width_set=place.wall_width_set
            or (wall_width_mm is not None and wall_width_mm != place.wall_width_mm),
        )
        self._places[place_id] = place
        await self._save()
        return place

    async def add_background(self, data: bytes, name: str) -> str:
        """Validate and store a custom background, return its id."""
        background_id = f"custom-{uuid.uuid4().hex[:12]}"
        crop = await self._store_photo(background_id, data)
        self._custom[background_id] = {"name": name, "crop": crop, "rev": 1}
        await self._save()
        return background_id

    async def _store_photo(self, background_id: str, data: bytes) -> dict[str, float]:
        """Store an upload as the original and its default 3 : 2 crop as the background."""
        jpeg = await run_gated(self._hass, pixel_count(data), _prepare_background, data)
        folder = self._root / "backgrounds"
        original = folder / f"{background_id}.orig.jpg"
        await self._hass.async_add_executor_job(_write, original, jpeg)
        size = await self._hass.async_add_executor_job(_photo_size, original)
        crop = _default_crop(*size)
        await self._hass.async_add_executor_job(
            _cut, original, folder / f"{background_id}.jpg", crop
        )
        return crop

    def _own(self, background_id: str) -> dict[str, Any]:
        self._background(background_id)
        if background_id not in self._custom:
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="shipped_background_fixed"
            )
        return self._custom[background_id]

    def _on_new_scale(self, background_id: str, refit_areas: bool) -> None:
        """Let the places on an own photo take its new scale or free wall (refit applies it)."""
        for place in self._places.values():
            if place.background_id == background_id:
                self._places[place.id] = replace(
                    place,
                    wall_width_set=False,
                    free_areas_fit=place.free_areas_fit and not refit_areas,
                )

    async def replace_background(self, background_id: str, data: bytes) -> None:
        """Put a new photo under an own background; crop, measure and free wall start over."""
        own = self._own(background_id)
        crop = await self._store_photo(background_id, data)
        own.update(crop=crop, measure=None, free_area=None, rev=own.get("rev", 0) + 1)
        self._on_new_scale(background_id, refit_areas=True)
        await self._save()

    async def update_background(self, background_id: str, **fields: Any) -> None:
        """Rename an own background, crop its original, measure it or mark its free wall.

        `measure` and `free_area` may be None to clear them. Places on it take a new scale or
        free wall over; call refit() afterwards.
        """
        own = self._own(background_id)
        unknown = set(fields) - {"name", "crop", "measure", "free_area"}
        if unknown:
            raise ServiceValidationError(f"Cannot update {sorted(unknown)}")
        if "name" in fields:
            name = str(fields["name"]).strip()
            if not name:
                raise ServiceValidationError(
                    translation_domain=DOMAIN, translation_key="background_needs_name"
                )
            own["name"] = name
        if "measure" in fields:
            measure = fields["measure"]
            if measure is not None:
                measure_width(measure)
                measure = {k: float(measure[k]) for k in ("x1", "y1", "x2", "y2", "mm")}
            own["measure"] = measure
        if "free_area" in fields:
            area = fields["free_area"]
            own["free_area"] = _box(area, "The free wall") if area is not None else None
        if "crop" in fields:
            crop = _box(fields["crop"], "The crop")
            if crop != own.get("crop"):
                folder = self._root / "backgrounds"
                original = self.original_path(background_id)
                if original == folder / f"{background_id}.jpg":
                    # an own photo stored before originals were kept: its file becomes the original
                    keep = folder / f"{background_id}.orig.jpg"
                    data = await self._hass.async_add_executor_job(original.read_bytes)
                    await self._hass.async_add_executor_job(_write, keep, data)
                    original = keep
                await self._hass.async_add_executor_job(
                    _cut, original, folder / f"{background_id}.jpg", crop
                )
                own["crop"] = crop
                own["rev"] = own.get("rev", 0) + 1
        if {"measure", "free_area"} & set(fields):
            self._on_new_scale(background_id, refit_areas="free_area" in fields)
        await self._save()

    async def delete_background(self, background_id: str) -> builtins.list[str]:
        """Delete an own background; places on it move to the default shipped photo.

        Returns the ids of the moved places. They take the shipped photo's width and are fitted
        to its free wall by the next refit().
        """
        self._own(background_id)
        moved = [p.id for p in self._places.values() if p.background_id == background_id]
        for place_id in moved:
            self._places[place_id] = replace(
                self._places[place_id],
                background_id=DEFAULT_BACKGROUND,
                wall_width_set=False,
                free_areas_fit=False,
            )
        del self._custom[background_id]
        await self._save()
        folder = self._root / "backgrounds"
        for name in (f"{background_id}.jpg", f"{background_id}.orig.jpg"):
            await self._hass.async_add_executor_job(_unlink, folder / name)
        return moved

    async def ensure_defaults(
        self, frames: builtins.list[FrameInfo], area_of: Callable[[str], str | None]
    ) -> None:
        """Hang every frame on the overview; on the first run give each area with frames a place.

        The overview is the place with default_name (the panel calls it "Übersicht"): it always
        holds every frame of the integration, so a new frame joins it on a free slot and a gone
        one leaves it. Without one (first run, or an install whose overview was renamed or
        deleted before that was refused) a new one is added after the other places. Then every
        place is refitted: the setup's migration to each wall's scale.
        """
        if not frames:
            # shortcut: an account that answers with no frames at all leaves the overview as it
            # was, so one empty answer never clears its layout; upgrade if an emptied account
            # should empty it too
            await self.refit(frames)
            return
        changed = False
        if not self._places:
            by_area: dict[str, list[FrameInfo]] = {}
            for frame in frames:
                area = area_of(frame.device_id)
                if area:
                    by_area.setdefault(area, []).append(frame)
            for order, (area, members) in enumerate(by_area.items()):
                self._add_default(area, members, order)
            changed = True
        overviews = [p for p in self._places.values() if p.default_name]
        if not overviews:
            order = max((p.order for p in self._places.values()), default=-1) + 1
            self._add_default("", frames, order)
            changed = True
        for place in overviews:
            shipped = self._shipped_entry(place.background_id)
            placements = _join(
                place.placements,
                frames,
                shipped["default_slots"] if shipped else [],
                self.wall_mm(place) or OWN_PHOTO_MM,
                _areas(shipped["free_areas"] if shipped else []),
            )
            if placements != place.placements:
                self._places[place.id] = replace(place, placements=placements)
                changed = True
        if changed:
            await self._save()
        await self.refit(frames)

    def _add_default(self, area: str, members: builtins.list[FrameInfo], order: int) -> None:
        """Add a place for `members` on the default wall; an empty area makes it the overview."""
        background = self.default_background(len(members))
        wall_mm = background["width_mm"] or OWN_PHOTO_MM
        placements = _default_placements(
            members, background["default_slots"], wall_mm, _areas(background["free_areas"])
        )
        place = Place(
            id=uuid.uuid4().hex[:12],
            name=area,
            background_id=background["id"],
            placements=placements,
            order=order,
            default_name=not area,
            wall_width_mm=wall_mm,
            free_areas_fit=True,
        )
        self._places[place.id] = place

    async def refit(self, frames: Iterable[FrameInfo]) -> None:
        """Draw every frame at its real size on its wall's one scale, and save what changed.

        Runs after loading (a place stored with another scale than its shipped photo's width
        moves to it, every frame keeping its centre where that is free wall) and after a frame's
        size, frame or orientation changed. A place on a shipped photo stored before free areas
        existed is fitted to them once: every frame keeps its centre where that lies on free wall
        clear of the others, else moves to the nearest such spot. Only geometry changes: no
        place or placement is dropped, and a second run changes nothing. A place on an own photo
        without a stored width is left alone; one on the plain wall takes OWN_PHOTO_MM (wall_mm).
        """
        by_id = {f.device_id: f for f in frames}
        changed = False
        for place in builtins.list(self._places.values()):
            wall_mm = self.wall_mm(place)
            if wall_mm is None:
                continue
            free = self._free_areas(place.background_id)
            first_fit = free is not None and not place.free_areas_fit
            rescaled = place.wall_width_mm != wall_mm
            areas = _areas(free or [])
            placements = _at_wall_scale(
                place.placements, by_id, wall_mm, rescaled or first_fit, areas
            )
            if rescaled or first_fit or placements != place.placements:
                self._places[place.id] = replace(
                    place,
                    placements=placements,
                    wall_width_mm=wall_mm,
                    free_areas_fit=place.free_areas_fit or first_fit,
                )
                changed = True
        if changed:
            await self._save()
