"""Bildstudio recipe v2 on the server: tone LUT, crop geometry and the render for sending.

The math mirrors the panel's editor (frontend/src/editor/geometry.ts and recipe.ts) so the frame
receives what the editor showed. Spaces: O is the photo after EXIF transpose, quarter turns and
flips; P is O after the keystone correction; the crop is a rectangle in P turned by the straighten
angle. All functions are synchronous (run them in an executor).
"""

from __future__ import annotations

import math
from typing import Any

from PIL import Image, ImageEnhance, ImageFilter

ASPECTS = ("3:4", "4:3")
TONE_KEYS = ("exposure", "contrast", "highlights", "shadows", "saturation", "warmth", "sharpness")
# "Kräftig für E-Ink" offsets, scaled by the helper amount.
PUNCH = {"contrast": 18, "saturation": 28, "shadows": 12, "sharpness": 35}
# Mat colours of the editor swatches. White is the panel's own white ink (a warm off-white dithers
# stray yellow dots into the mat); the coloured boards keep their printed board tones.
MAT_RGB = {
    "white": (255, 255, 255),
    "black": (27, 28, 30),
    "red": (143, 42, 42),
    "yellow": (226, 199, 102),
    "blue": (47, 74, 120),
    "green": (60, 94, 72),
}
_KEYSTONE = 0.45

type Vec = tuple[float, float]


def _r(value: float, digits: int) -> float:
    return round(float(value), digits)


def effective_recipe(edit: dict[str, Any] | None, aspect: str) -> dict[str, Any] | None:
    """Return the canonical projection of a recipe for one aspect, or None for no edit.

    Only what changes the picture of that aspect is kept: geometry, tone, this aspect's crop (or the
    focal point when the crop is automatic), the mat and, for Einpassen, the background and the
    crop's own aspect. Floats are rounded so equal edits hash equal.
    """
    if not edit:
        return None
    geometry = edit.get("geometry") or {}
    tone = edit.get("tone") or {}
    helper = tone.get("helper")
    crop = (edit.get("crops") or {}).get(aspect)
    finish = edit.get("finish") or {}
    mat = finish.get("mat")
    out: dict[str, Any] = {
        "geometry": {
            "rot90": int(geometry.get("rot90", 0)) % 4,
            "flip_h": bool(geometry.get("flip_h", False)),
            "flip_v": bool(geometry.get("flip_v", False)),
            "straighten": _r(geometry.get("straighten", 0), 2),
            "perspective": {
                "v": int((geometry.get("perspective") or {}).get("v", 0)),
                "h": int((geometry.get("perspective") or {}).get("h", 0)),
            },
        },
        "tone": {key: int(tone.get(key, 0)) for key in TONE_KEYS},
        "helper": (
            {
                "kind": helper["kind"],
                "amount": int(helper["amount"]),
                "black": _r(helper["black"], 4),
                "white": _r(helper["white"], 4),
                "gamma": _r(helper["gamma"], 4),
            }
            if helper
            else None
        ),
        "mat": {"percent": int(mat["percent"]), "color": mat["color"]} if mat else None,
    }
    if finish.get("fit") == "contain":
        out["fit"] = "contain"
        out["background"] = finish.get("background") or "blur"
    if crop:
        out["crop"] = {k: _r(crop[k], 5) for k in ("cx", "cy", "size")}
        if out.get("fit") == "contain" and crop.get("ar") in ("original", "free"):
            out["crop"]["ar"] = crop["ar"]
            if crop["ar"] == "free":
                out["crop"]["ratio"] = _r(crop.get("ratio") or 1, 4)
    else:
        focal = edit.get("focal_o") or (0.5, 0.5)
        out["focal_o"] = [_r(focal[0], 5), _r(focal[1], 5)]
    return out


# ---------------------------------------------------------------- tone


def _smoothstep(a: float, b: float, x: float) -> float:
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def _to_linear(x: float) -> float:
    return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4


def _to_srgb(lin: float) -> float:
    return lin * 12.92 if lin <= 0.0031308 else 1.055 * lin ** (1 / 2.4) - 0.055


def effective_tone(
    effective: dict[str, Any],
) -> tuple[dict[str, float], dict[str, float] | None, float]:
    """Return the tone with the helper offsets, the helper levels and the helper amount (0..1)."""
    tone: dict[str, float] = {k: float(v) for k, v in effective["tone"].items()}
    helper = effective.get("helper")
    if not helper:
        return tone, None, 0.0
    amount = helper["amount"] / 100
    if helper["kind"] == "punch":
        for key, offset in PUNCH.items():
            tone[key] += offset * amount
    return tone, helper, amount


def build_lut(
    tone: dict[str, float], levels: dict[str, float] | None = None, amount: float = 0.0
) -> list[int]:
    """Per channel tone LUT, 256 entries for red, green and blue."""
    warm = tone.get("warmth", 0) / 100
    gains = (1 + 0.1 * warm, 1.0, 1 - 0.1 * warm)
    expo = 2 ** (2 * tone.get("exposure", 0) / 100)
    k = tone.get("contrast", 0) / 100
    s = tone.get("shadows", 0) / 100
    hl = tone.get("highlights", 0) / 100
    out: list[int] = []
    for gain in gains:
        for i in range(256):
            y = _to_srgb(min(_to_linear(i / 255) * gain * expo, 1.0))
            if levels and amount:
                span = max(levels["white"] - levels["black"], 1e-6)
                t = min(1.0, max(0.0, (y - levels["black"]) / span))
                y += amount * (t ** levels["gamma"] - y)
            if k >= 0:
                y += k * (_smoothstep(0, 1, y) - y)
            else:
                y += -k * (0.5 + (y - 0.5) * 0.5 - y)
            y += 0.35 * s * (1 - y) * (1 - _smoothstep(0, 0.6, y))
            y += 0.25 * hl * y * _smoothstep(0.4, 1, y)
            y = min(1.0, max(0.0, y))
            out.append(math.floor(y * 255 + 0.5))
    return out


def apply_tone(image: Image.Image, effective: dict[str, Any]) -> Image.Image:
    """LUT, saturation (ITU-R 601 luma, as Pillow) and sharpening of an RGB picture."""
    tone, helper, amount = effective_tone(effective)
    if any(tone[k] for k in ("exposure", "contrast", "highlights", "shadows", "warmth")) or helper:
        image = image.point(build_lut(tone, helper, amount))
    if tone["saturation"]:
        image = ImageEnhance.Color(image).enhance(max(0.0, 1 + tone["saturation"] / 100))
    if tone["sharpness"] > 0:
        image = image.filter(
            ImageFilter.UnsharpMask(radius=1.2, percent=round(1.6 * tone["sharpness"]), threshold=2)
        )
    return image


# ---------------------------------------------------------------- geometry


def orient(image: Image.Image, geometry: dict[str, Any]) -> Image.Image:
    """Quarter turns clockwise, then flips in the turned picture."""
    for _ in range(geometry["rot90"] % 4):
        image = image.transpose(Image.Transpose.ROTATE_270)
    if geometry["flip_h"]:
        image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if geometry["flip_v"]:
        image = image.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    return image


class _Crop:
    """A crop rectangle of w x h O px about centre c, turned by th degrees, on a keystoned O."""

    def __init__(self, size: tuple[int, int], geometry: dict[str, Any]) -> None:
        self.W, self.H = size
        self.L = max(self.W, self.H)
        persp = geometry["perspective"]
        self.a = persp["h"] / 100 * _KEYSTONE
        self.b = persp["v"] / 100 * _KEYSTONE
        self.th = math.radians(geometry["straighten"])

    def p_to_o(self, px: float, py: float) -> Vec:
        if not self.a and not self.b:
            return px, py
        ux, uy = (px - self.W / 2) / self.L, (py - self.H / 2) / self.L
        d = 1 - self.a * ux - self.b * uy
        return self.W / 2 + ux / d * self.L, self.H / 2 + uy / d * self.L

    def corners(self, c: Vec, w: float, h: float) -> list[Vec]:
        cos, sin = math.cos(-self.th), math.sin(-self.th)
        return [
            self.p_to_o(c[0] + cos * dx - sin * dy, c[1] + sin * dx + cos * dy)
            for dx, dy in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))
        ]

    def clamp(self, c: Vec, w: float, h: float) -> tuple[Vec, bool]:
        """Move the centre until the crop lies on the photo (the editor's clampCenter)."""
        cx, cy = c
        eps = 0.01
        for _ in range(12):
            pts = self.corners((cx, cy), w, h)
            x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
            y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
            if x1 - x0 > self.W + eps or y1 - y0 > self.H + eps:
                return (cx, cy), False
            dx = -x0 if x0 < 0 else self.W - x1 if x1 > self.W else 0
            dy = -y0 if y0 < 0 else self.H - y1 if y1 > self.H else 0
            if abs(dx) < eps and abs(dy) < eps:
                return (cx, cy), True
            cx += dx * 1.02
            cy += dy * 1.02
        ok = all(
            -0.5 < x < self.W + 0.5 and -0.5 < y < self.H + 0.5
            for x, y in self.corners((cx, cy), w, h)
        )
        return (cx, cy), ok


def crop_rect(
    size: tuple[int, int],
    effective: dict[str, Any],
    ratio: float,
    frame_ratio: float | None = None,
) -> tuple[Vec, float, float]:
    """Return centre, width and height in O px of the crop for an output of `ratio` (w / h).

    An explicit crop keeps its size unless it would show an empty corner; an automatic one is the
    largest crop at the focal point. Either way the result covers only photo.

    The stored size is the crop width for the frame's own shape. With `frame_ratio` (the frame's
    plain width over height, no mat) a crop of the frame's aspect reads it as a zoom over fill, so
    a mat around the output shows the same zoom the editor showed, not a wider crop.
    """
    crop = _Crop(size, effective["geometry"])
    fill = min(crop.W, crop.H * ratio)
    if "crop" in effective:
        c = (effective["crop"]["cx"] * crop.W, effective["crop"]["cy"] * crop.H)
        stored = effective["crop"]["size"] * crop.W
        if frame_ratio is None or "ar" in effective["crop"]:
            w = min(fill, stored)
        else:
            frame_fill = min(crop.W, crop.H * frame_ratio)
            w = fill * min(1.0, stored / frame_fill)
    else:
        c = (effective["focal_o"][0] * crop.W, effective["focal_o"][1] * crop.H)
        w = fill
    centre, ok = crop.clamp(c, w, w / ratio)
    if not ok:
        lo, hi = 0.0, w
        for _ in range(30):
            mid = (lo + hi) / 2
            if crop.clamp(c, mid, mid / ratio)[1]:
                lo = mid
            else:
                hi = mid
        w = lo
        centre, _ = crop.clamp(c, w, w / ratio)
    return centre, w, w / ratio


def crop_ratio(size: tuple[int, int], effective: dict[str, Any], frame: float) -> float:
    """Width over height of an Einpassen crop: the photo's, the free one or `frame`."""
    crop = effective.get("crop") or {}
    if crop.get("ar") == "original":
        oriented = _Crop(size, effective["geometry"])
        return oriented.W / oriented.H
    if crop.get("ar") == "free":
        return float(crop["ratio"])
    return frame


def render_contained(
    oriented: Image.Image,
    effective: dict[str, Any],
    inner: tuple[int, int],
    frame_ratio: float | None = None,
) -> Image.Image:
    """Einpassen: the crop at its own aspect, centred on the background."""
    iw, ih = inner
    ratio = crop_ratio(oriented.size, effective, iw / ih)
    w = max(1, min(iw, round(ih * ratio)))
    h = max(1, min(ih, round(w / ratio)))
    background = effective.get("background") or "blur"
    if background == "blur":
        toned = apply_tone(oriented, effective)
        scale = max(iw / toned.width, ih / toned.height)
        cw, ch = iw / scale, ih / scale
        box = (
            (toned.width - cw) / 2,
            (toned.height - ch) / 2,
            (toned.width + cw) / 2,
            (toned.height + ch) / 2,
        )
        canvas = toned.resize(inner, Image.Resampling.BILINEAR, box=box).filter(
            ImageFilter.GaussianBlur(24)
        )
    else:
        canvas = Image.new("RGB", inner, MAT_RGB.get(background, MAT_RGB["black"]))
    canvas.paste(render(oriented, effective, (w, h), frame_ratio), ((iw - w) // 2, (ih - h) // 2))
    return canvas


def _perspective_data(
    crop: _Crop, c: Vec, w: float, h: float, out: tuple[int, int]
) -> tuple[float, ...]:
    """Coefficients for Image.transform(PERSPECTIVE): output pixel to O, one homography."""
    ow, oh = out
    cos, sin = math.cos(-crop.th), math.sin(-crop.th)
    # p = A x + B y + C (affine: output pixel to P)
    a1, b1, c1 = cos * w / ow, -sin * h / oh, c[0] - cos * w / 2 + sin * h / 2
    a2, b2, c2 = sin * w / ow, cos * h / oh, c[1] - sin * w / 2 - cos * h / 2
    ocx, ocy, big = crop.W / 2, crop.H / 2, crop.L
    # d = 1 - a (px - ocx) / L - b (py - ocy) / L, O = Oc + (p - Oc) / d
    d1 = -(crop.a * a1 + crop.b * a2) / big
    d2 = -(crop.a * b1 + crop.b * b2) / big
    d0 = 1 - (crop.a * (c1 - ocx) + crop.b * (c2 - ocy)) / big
    nx = (ocx * d1 + a1, ocx * d2 + b1, ocx * d0 + c1 - ocx)
    ny = (ocy * d1 + a2, ocy * d2 + b2, ocy * d0 + c2 - ocy)
    return (
        nx[0] / d0,
        nx[1] / d0,
        nx[2] / d0,
        ny[0] / d0,
        ny[1] / d0,
        ny[2] / d0,
        d1 / d0,
        d2 / d0,
    )


def render(
    oriented: Image.Image,
    effective: dict[str, Any],
    out: tuple[int, int],
    frame_ratio: float | None = None,
) -> Image.Image:
    """Render the crop of an oriented RGB photo to exactly `out` pixels, with tone.

    Tone, geometry and crop steps. `frame_ratio` is passed on to crop_rect.
    """
    geometry = effective["geometry"]
    centre, w, h = crop_rect(oriented.size, effective, out[0] / out[1], frame_ratio)
    if (
        not geometry["straighten"]
        and not geometry["perspective"]["v"]
        and not geometry["perspective"]["h"]
    ):
        box = (centre[0] - w / 2, centre[1] - h / 2, centre[0] + w / 2, centre[1] + h / 2)
        picture = oriented.resize(out, Image.Resampling.LANCZOS, box=box)
    else:
        crop = _Crop(oriented.size, geometry)
        big = (out[0] * 2, out[1] * 2)
        data = _perspective_data(crop, centre, w, h, big)
        # Image.transform does not filter when it shrinks, so reduce the source by whole steps
        # first (spec 14.2 step 3). Reduced pixel i covers source pixels n*i to n*(i+1), so the
        # coordinates divide by exactly n, however reduce() rounds the size.
        n = math.floor(min(w / big[0], h / big[1]))
        source = oriented
        if n >= 2:
            source = oriented.reduce(n)
            data = (*(v / n for v in data[:6]), *data[6:])
        picture = source.transform(
            big, Image.Transform.PERSPECTIVE, data, Image.Resampling.BICUBIC
        ).resize(out, Image.Resampling.LANCZOS)
    return apply_tone(picture, effective)


def mat_color(effective: dict[str, Any] | None) -> tuple[int, int, int] | None:
    """Return the mat colour the edit chose, or None to keep the frame's."""
    mat = effective and effective.get("mat")
    return MAT_RGB.get(mat["color"], MAT_RGB["white"]) if mat else None
