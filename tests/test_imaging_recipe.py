"""Tests for the Bildstudio recipe on the server (tone LUT, crop geometry, render, variant key)."""

from __future__ import annotations

from io import BytesIO
import math
from typing import Any

from PIL import Image
import pytest

from custom_components.artframe_studio.const import PROCESSING_VERSION
from custom_components.artframe_studio.imaging_recipe import (
    _Crop,
    _perspective_data,
    build_lut,
    crop_rect,
    effective_recipe,
    mat_color,
    orient,
    render,
)
from custom_components.artframe_studio.imaging_variant import prepare_variant, variant_key


def recipe(**over: Any) -> dict[str, Any]:
    """Return a recipe v2 with defaults; keyword groups replace whole sections."""
    base: dict[str, Any] = {
        "v": 2,
        "rev": 3,
        "geometry": {
            "rot90": 0,
            "flip_h": False,
            "flip_v": False,
            "straighten": 0,
            "perspective": {"v": 0, "h": 0},
        },
        "tone": {
            "exposure": 0,
            "contrast": 0,
            "highlights": 0,
            "shadows": 0,
            "saturation": 0,
            "warmth": 0,
            "sharpness": 0,
            "helper": None,
        },
        "focal_o": [0.5, 0.5],
        "crops": {},
        "finish": {"fit": "cover", "mat": None},
    }
    base.update(over)
    return base


def halves(size: tuple[int, int] = (400, 300)) -> Image.Image:
    """Left half red, right half blue."""
    image = Image.new("RGB", size, (200, 20, 20))
    image.paste((20, 20, 200), (size[0] // 2, 0, size[0], size[1]))
    return image


def test_lut_matches_the_panel_golden_entries() -> None:
    """Same entries as frontend/test/editor/recipe.test.ts (one recipe, two renderers)."""
    tone = {
        "exposure": 25,
        "contrast": 30,
        "shadows": 20,
        "highlights": -40,
        "warmth": 50,
        "saturation": 0,
        "sharpness": 0,
    }
    lut = build_lut(tone, {"black": 0.02, "white": 0.95, "gamma": 0.9}, 0.8)
    picks = (0, 64, 128, 192, 255)
    assert [lut[i] for i in picks] == [18, 86, 163, 219, 230]
    assert [lut[512 + i] for i in picks] == [18, 82, 156, 213, 230]


def test_lut_is_the_identity_at_zero() -> None:
    assert build_lut({k: 0 for k in ("exposure", "contrast", "shadows", "highlights")}) == [
        *range(256),
        *range(256),
        *range(256),
    ]


def test_effective_recipe_keeps_only_the_aspect() -> None:
    """Editing the landscape crop leaves the portrait projection alone."""
    crop = {"cx": 0.4, "cy": 0.5, "size": 0.6, "ar": "frame", "made_for": "landscape"}
    edited = recipe(crops={"4:3": crop})
    assert effective_recipe(edited, "3:4") == effective_recipe(recipe(), "3:4")
    assert effective_recipe(edited, "4:3") != effective_recipe(recipe(), "4:3")
    assert "rev" not in effective_recipe(edited, "4:3")  # type: ignore[operator]
    assert effective_recipe(None, "3:4") is None


def test_variant_key_changes_per_aspect_only() -> None:
    crop = {"cx": 0.4, "cy": 0.5, "size": 0.6, "ar": "frame", "made_for": "landscape"}
    args = ("a" * 64, (1200, 1600), 0, (0.5, 0.5), "cover", "white", 0.0, {}, "m")
    portrait = [
        variant_key(*args, effective_recipe(r, "3:4"))
        for r in (recipe(), recipe(crops={"4:3": crop}))
    ]
    landscape = [
        variant_key(*args, effective_recipe(r, "4:3"))
        for r in (recipe(), recipe(crops={"4:3": crop}))
    ]
    assert portrait[0] == portrait[1]
    assert landscape[0] != landscape[1]
    assert variant_key(*args) != variant_key(*args, effective_recipe(recipe(), "3:4"))


def test_orient_turns_then_flips() -> None:
    image = halves((4, 2))
    turned = orient(image, {"rot90": 1, "flip_h": False, "flip_v": False})
    assert turned.size == (2, 4)
    # a clockwise quarter turn puts the left (red) half on top
    assert turned.getpixel((0, 0)) == (200, 20, 20)
    flipped = orient(image, {"rot90": 1, "flip_h": False, "flip_v": True})
    assert flipped.getpixel((0, 0)) == (20, 20, 200)


def test_explicit_crop_picks_its_region() -> None:
    crop = {"cx": 0.2, "cy": 0.5, "size": 0.2, "ar": "frame", "made_for": "portrait"}
    out = render(halves(), effective_recipe(recipe(crops={"3:4": crop}), "3:4"), (30, 40))  # type: ignore[arg-type]
    assert out.size == (30, 40)
    red, _, blue = out.getpixel((15, 20))  # type: ignore[misc]
    assert red > 150 and blue < 60


def test_automatic_crop_is_the_largest_at_the_focal_point() -> None:
    eff = effective_recipe(recipe(focal_o=[0.9, 0.5]), "3:4")
    centre, w, h = crop_rect((400, 300), eff, 3 / 4)  # type: ignore[arg-type]
    assert (w, h) == pytest.approx((225, 300))
    # clamped to the right edge; like the editor the clamp steps 2 % past the edge
    assert centre[0] == pytest.approx(400 - 112.5, abs=2)


def test_turned_and_keystoned_crop_never_shows_an_empty_corner() -> None:
    """Clamp to cover on the server: straighten and perspective together."""
    geometry = {
        "rot90": 0,
        "flip_h": False,
        "flip_v": False,
        "straighten": 9.5,
        "perspective": {"v": 50, "h": -30},
    }
    crop = {"cx": 0.02, "cy": 0.98, "size": 0.9, "ar": "frame", "made_for": "portrait"}
    eff = effective_recipe(recipe(geometry=geometry, crops={"3:4": crop}), "3:4")
    centre, w, h = crop_rect((400, 300), eff, 3 / 4)  # type: ignore[arg-type]
    corners = _Crop((400, 300), eff["geometry"]).corners(centre, w, h)  # type: ignore[index]
    assert all(-0.6 < x < 400.6 and -0.6 < y < 300.6 for x, y in corners)
    out = render(Image.new("RGB", (400, 300), (255, 255, 255)), eff, (60, 80))  # type: ignore[arg-type]
    for xy in ((0, 0), (59, 0), (0, 79), (59, 79)):
        assert min(out.getpixel(xy)) > 200  # type: ignore[arg-type]


def test_perspective_data_maps_the_output_corners_onto_the_crop() -> None:
    """The single homography equals crop, turn and keystone applied one after the other."""
    geometry = {
        "rot90": 0,
        "flip_h": False,
        "flip_v": False,
        "straighten": -4,
        "perspective": {"v": 20, "h": 10},
    }
    crop = _Crop((400, 300), geometry)
    data = _perspective_data(crop, (200, 150), 120, 160, (60, 80))
    a, b, c, d, e, f, g, h = data
    corners = crop.corners((200, 150), 120, 160)
    for (x, y), expected in zip(((0, 0), (60, 0), (60, 80), (0, 80)), corners, strict=True):
        den = g * x + h * y + 1
        assert ((a * x + b * y + c) / den, (d * x + e * y + f) / den) == pytest.approx(expected)
    assert math.isfinite(sum(data))


def test_prepare_variant_applies_the_edit_and_its_mat() -> None:
    buf = BytesIO()
    halves((800, 600)).save(buf, "PNG")
    crop = {"cx": 0.8, "cy": 0.5, "size": 0.3, "ar": "frame", "made_for": "portrait"}
    edit = recipe(
        crops={"3:4": crop}, finish={"fit": "cover", "mat": {"percent": 5, "color": "black"}}
    )
    data = prepare_variant(
        buf.getvalue(),
        (1200, 1600),
        0,
        (0.1, 0.5),
        "cover",
        "white",
        0,
        {},
        effective_recipe(edit, "3:4"),
    )
    out = Image.open(BytesIO(data)).convert("RGB")
    assert out.size == (1200, 1600)
    assert max(out.getpixel((10, 10))) < 50  # type: ignore[arg-type]  # black mat, 60 px wide
    red, _, blue = out.getpixel((600, 800))  # type: ignore[misc]
    assert blue > 150 and red < 80  # the crop sits in the blue half, not at the old focal point


def _contained(finish: dict[str, Any], crop: dict[str, Any] | None = None) -> Image.Image:
    buf = BytesIO()
    halves((800, 600)).save(buf, "PNG")
    edit = recipe(crops={"3:4": crop} if crop else {}, finish=finish)
    data = prepare_variant(
        buf.getvalue(),
        (1200, 1600),
        0,
        (0.5, 0.5),
        "cover",
        "white",
        0,
        {},
        effective_recipe(edit, "3:4"),
    )
    return Image.open(BytesIO(data)).convert("RGB")


def test_einpassen_keeps_the_whole_photo_on_its_background() -> None:
    """The edit's Einpassen wins over the send option, the crop keeps its own aspect."""
    whole = {"cx": 0.5, "cy": 0.5, "size": 1, "ar": "original", "made_for": "portrait"}
    out = _contained({"fit": "contain", "background": "black", "mat": None}, whole)
    assert out.size == (1200, 1600)
    # a 4:3 photo on a 3:4 frame: 1200 x 900 in the middle, black above and below
    assert max(out.getpixel((600, 100))) < 40  # type: ignore[arg-type]
    left, right = out.getpixel((100, 800)), out.getpixel((1100, 800))
    assert left[0] > 150 and right[2] > 150  # type: ignore[index]  # both halves stay visible


def test_einpassen_free_aspect_and_blurred_background() -> None:
    square = {"cx": 0.25, "cy": 0.5, "size": 0.3, "ar": "free", "ratio": 1, "made_for": "portrait"}
    out = _contained(
        {"fit": "contain", "background": "blur", "mat": {"percent": 5, "color": "white"}}, square
    )
    assert min(out.getpixel((10, 10))) > 240  # type: ignore[arg-type]  # the white mat around it
    # the square crop sits in the red half; the blurred background above it is the whole photo
    assert out.getpixel((600, 800))[0] > 150  # type: ignore[index]
    top = out.getpixel((600, 250))
    assert top[0] > 60 and top[2] > 60  # type: ignore[index]  # red and blue blur into each other


def test_effective_recipe_carries_the_einpassung_only_when_set() -> None:
    crop = {"cx": 0.5, "cy": 0.5, "size": 0.5, "ar": "free", "ratio": 1.25, "made_for": "portrait"}
    cover = effective_recipe(recipe(crops={"3:4": crop}), "3:4")
    assert cover is not None and "fit" not in cover and "ar" not in cover["crop"]
    contain = effective_recipe(
        recipe(crops={"3:4": crop}, finish={"fit": "contain", "background": "blue", "mat": None}),
        "3:4",
    )
    assert contain is not None
    assert (contain["fit"], contain["background"], contain["crop"]["ratio"]) == (
        "contain",
        "blue",
        1.25,
    )


def test_white_mat_is_the_panels_neutral_white() -> None:
    # a warm off-white would dither stray yellow ink into the mat on the Spectra 6 panel
    assert mat_color({"mat": {"percent": 5, "color": "white"}}) == (255, 255, 255)
    assert mat_color({"mat": {"percent": 5, "color": "unknown"}}) == (255, 255, 255)
    assert mat_color(None) is None


def test_processing_version_moved_past_the_warm_mat() -> None:
    # variants cached with version 2 or older carry the warm off-white mat (250, 250, 247): the
    # bump to 3 puts them under new keys, so every frame re-renders with the neutral white
    assert PROCESSING_VERSION >= 3


@pytest.mark.parametrize("photo", [(1600, 1200), (1200, 1600)], ids=["landscape", "portrait"])
@pytest.mark.parametrize(
    "frame", [(1200, 1600), (1600, 1200)], ids=["portrait-frame", "landscape-frame"]
)
@pytest.mark.parametrize("mat", [0, 10, 20])
def test_zoomed_crop_inside_a_mat_shows_the_editors_zoom(
    photo: tuple[int, int], frame: tuple[int, int], mat: int
) -> None:
    """The stored size is a zoom over fill: a mat narrows the crop, it never widens it."""
    border = round(mat / 100 * min(frame))
    inner = (frame[0] - 2 * border, frame[1] - 2 * border)
    frame_ratio = frame[0] / frame[1]
    zoom = 2.0
    frame_fill = min(photo[0], photo[1] * frame_ratio)
    crop = {"cx": 0.5, "cy": 0.5, "size": frame_fill / zoom / photo[0]}
    eff = effective_recipe(recipe(crops={"3:4": crop, "4:3": crop}), "3:4")
    assert eff is not None
    _, w, h = crop_rect(photo, eff, inner[0] / inner[1], frame_ratio)
    bordered_fill = min(photo[0], photo[1] * inner[0] / inner[1])
    assert w == pytest.approx(bordered_fill / zoom)
    assert w / h == pytest.approx(inner[0] / inner[1])


def test_zoomed_crop_with_a_twenty_percent_mat_is_narrower_than_the_frame_crop() -> None:
    crop = {"cx": 0.5, "cy": 0.5, "size": 0.28125}
    eff = effective_recipe(recipe(crops={"3:4": crop}), "3:4")
    assert eff is not None
    _, w, h = crop_rect((1600, 1200), eff, 720 / 1120, 3 / 4)
    assert (round(w, 1), round(h)) == (385.7, 600)
    _, w, _ = crop_rect((1600, 1200), eff, 720 / 1120)  # no frame ratio: the stored width as is
    assert round(w) == 450


def test_zoomed_crop_inside_a_mat_reaches_the_variant() -> None:
    """A marker just outside the editor's crop stays out of the frame at a 20 % mat."""
    photo = Image.new("RGB", (1600, 1200), (255, 255, 255))
    photo.paste((255, 0, 0), (0, 250, 1600, 300))  # a red band just above the editor's crop
    crop = {"cx": 0.5, "cy": 0.5, "size": 0.28125, "ar": "frame", "made_for": "portrait"}
    edit = recipe(
        crops={"3:4": crop}, finish={"fit": "cover", "mat": {"percent": 20, "color": "white"}}
    )
    buf = BytesIO()
    photo.save(buf, "PNG")
    data = prepare_variant(
        buf.getvalue(),
        (1200, 1600),
        0,
        (0.5, 0.5),
        "cover",
        "white",
        0,
        {},
        effective_recipe(edit, "3:4"),
    )
    out = Image.open(BytesIO(data)).convert("RGB")
    # the editor's crop is 600 px tall about row 600, so it starts at row 300; a wider one shows red
    assert min(out.getpixel((600, 245))) > 200  # type: ignore[arg-type]


def _stripes(size: tuple[int, int], period: int = 5) -> Image.Image:
    """Vertical stripes of a fine period, a red block marking a position."""
    image = Image.new("RGB", size, (0, 0, 0))
    for x in range(0, size[0], period):
        image.paste((204, 204, 204), (x, 0, min(x + 2, size[0]), size[1]))
    image.paste((255, 0, 0), (size[0] // 5, size[1] // 4, size[0] // 5 + 150, size[1] // 4 + 150))
    return image


def _tilted(straighten: float) -> dict[str, Any]:
    geometry = {
        "rot90": 0,
        "flip_h": False,
        "flip_v": False,
        "straighten": straighten,
        "perspective": {"v": 0, "h": 0},
    }
    eff = effective_recipe(recipe(geometry=geometry), "3:4")
    assert eff is not None
    return eff


def _red_box(image: Image.Image) -> tuple[int, int, int, int]:
    red = [
        (x, y)
        for x in range(image.width)
        for y in range(image.height)
        if image.getpixel((x, y))[0] > 200 and image.getpixel((x, y))[1] < 60  # type: ignore[index]
    ]
    xs, ys = [p[0] for p in red], [p[1] for p in red]
    return min(xs), min(ys), max(xs), max(ys)


def test_straightened_crop_of_a_large_photo_keeps_fine_detail_calm() -> None:
    """The source is reduced before the transform, so a 5 px pattern does not alias into bands."""
    source = _stripes((1999, 1503))
    out = render(source, _tilted(1), (90, 120))
    row = [out.getpixel((x, 100))[1] for x in range(20, 70)]  # type: ignore[index]
    assert max(row) - min(row) < 90  # without the reduce it spans 14 to 163


def test_reduced_straightened_crop_stays_where_the_unrotated_one_is() -> None:
    """An odd source size does not shift the picture when the source is reduced first."""
    source = _stripes((1999, 1503))
    tilted = render(source, _tilted(0.01), (90, 120))
    straight = render(source, _tilted(0), (90, 120))
    assert _red_box(tilted) == _red_box(straight)
