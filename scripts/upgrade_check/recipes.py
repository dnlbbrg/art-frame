"""Picture edits of the Bildstudio as 0.1.7 saves them: each one a recipe v2 with its crops."""

from __future__ import annotations

from typing import Any

TONE = {
    "exposure": 0, "contrast": 0, "highlights": 0, "shadows": 0, "saturation": 0, "warmth": 0,
    "sharpness": 0, "helper": None,
}  # fmt: skip
STRAIGHT = {
    "rot90": 0, "flip_h": False, "flip_v": False, "straighten": 0, "perspective": {"v": 0, "h": 0},
}  # fmt: skip

# A light edit with one landscape crop and a white mat.
PLAIN: dict[str, Any] = {
    "geometry": {**STRAIGHT, "straighten": 2.5},
    "tone": {**TONE, "exposure": 10, "contrast": 5, "sharpness": 20},
    "focal_o": [0.4, 0.5],
    "crops": {"4:3": {"cx": 0.5, "cy": 0.5, "size": 0.9, "ar": "frame", "made_for": "landscape"}},
    "finish": {"fit": "cover", "background": "blur", "mat": {"percent": 4, "color": "white"}},
}

# Turned and mirrored, the Einpassen finish on white with a black mat, both crops, and the
# helper that punches up the colours for E-Ink; one crop keeps the picture's own shape, one is free.
TURNED: dict[str, Any] = {
    "geometry": {**STRAIGHT, "rot90": 1, "flip_h": True},
    "tone": {
        **TONE,
        "saturation": 15,
        "warmth": -10,
        "helper": {"kind": "punch", "amount": 60, "black": 0.05, "white": 0.95, "gamma": 1.1},
    },
    "focal_o": [0.7, 0.3],
    "crops": {
        "3:4": {"cx": 0.4, "cy": 0.6, "size": 0.8, "ar": "original", "made_for": "portrait"},
        "4:3": {
            "cx": 0.5, "cy": 0.5, "size": 0.7, "ar": "free", "ratio": 1.5, "made_for": "landscape",
        },
    },
    "finish": {"fit": "contain", "background": "white", "mat": {"percent": 10, "color": "black"}},
}  # fmt: skip

# A portrait picture straightened and corrected for keystone, balanced, with no mat.
KEYSTONE: dict[str, Any] = {
    "geometry": {**STRAIGHT, "straighten": -12, "perspective": {"v": 10, "h": -5}},
    "tone": {
        **TONE,
        "shadows": 20,
        "highlights": -15,
        "helper": {"kind": "balance", "amount": 40, "black": 0.02, "white": 0.98, "gamma": 0.9},
    },
    "focal_o": [0.5, 0.35],
    "crops": {"3:4": {"cx": 0.5, "cy": 0.45, "size": 0.85, "ar": "frame", "made_for": "portrait"}},
    "finish": {"fit": "cover", "mat": None},
}  # fmt: skip
