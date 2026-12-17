"""Tiny ICC profiles built in memory for the colour tests (no system or vendor profile files).

Matrix profiles use the D50 adapted primaries of Display P3 and Adobe RGB, a gamma curve and the
D50 white point. The grey profile is a gamma curve. The CMYK profile is an 8-bit lookup table
with two grid points per ink that turns the inks into plain greys (lighter with more ink on
white paper), so a converted pixel is never mistaken for the naive CMYK to RGB formula.
"""

from __future__ import annotations

import struct

_D50 = (0.9642, 1.0, 0.8249)
_PRIMARIES = {
    "p3": ((0.5151, 0.2412, -0.0011), (0.2920, 0.6922, 0.0419), (0.1571, 0.0666, 0.7841), 2.2),
    "adobe": ((0.6097, 0.3111, 0.0195), (0.2053, 0.6257, 0.0609), (0.1492, 0.0632, 0.7446), 2.2),
}


def _s15(value: float) -> bytes:
    return struct.pack(">i", round(value * 65536))


def _xyz(value: tuple[float, float, float]) -> bytes:
    return b"XYZ \0\0\0\0" + b"".join(_s15(v) for v in value)


def _gamma(value: float) -> bytes:
    return b"curv\0\0\0\0" + struct.pack(">IH", 1, round(value * 256)) + b"\0\0"


def _text(value: str) -> bytes:
    return b"text\0\0\0\0" + value.encode() + b"\0"


def _desc(value: str) -> bytes:
    raw = value.encode() + b"\0"
    return b"desc\0\0\0\0" + struct.pack(">I", len(raw)) + raw + bytes(4 + 4 + 2 + 1 + 67)


def _profile(
    colour_space: bytes, pcs: bytes, device_class: bytes, tags: dict[bytes, bytes]
) -> bytes:
    """Assemble header, tag table and tag data (every tag padded to four bytes)."""
    tags = {b"desc": _desc("test profile"), b"cprt": _text("none"), **tags}
    offset = 128 + 4 + 12 * len(tags)
    table = struct.pack(">I", len(tags))
    body = b""
    for signature, raw in tags.items():
        padded = raw + bytes(-len(raw) % 4)
        table += signature + struct.pack(">II", offset + len(body), len(padded))
        body += padded
    size = offset + len(body)
    header = (
        struct.pack(">I4sI4s4s4s", size, b"", 0x02400000, device_class, colour_space, pcs)
        + bytes(12)
        + b"acsp"
        + bytes(4 + 4 + 4 + 4 + 8)
        + struct.pack(">I", 0)
        + b"".join(_s15(v) for v in _D50)
        + bytes(4 + 16 + 28)
    )
    return header + table + body


def matrix_profile(name: str) -> bytes:
    """Return an RGB profile: ``p3`` (Display P3 primaries) or ``adobe`` (Adobe RGB primaries)."""
    red, green, blue, gamma = _PRIMARIES[name]
    return _profile(
        b"RGB ",
        b"XYZ ",
        b"mntr",
        {
            b"wtpt": _xyz(_D50),
            b"rXYZ": _xyz(red),
            b"gXYZ": _xyz(green),
            b"bXYZ": _xyz(blue),
            b"rTRC": _gamma(gamma),
            b"gTRC": _gamma(gamma),
            b"bTRC": _gamma(gamma),
        },
    )


def grey_profile(gamma: float) -> bytes:
    """Return a grey profile with a plain gamma curve."""
    return _profile(b"GRAY", b"XYZ ", b"mntr", {b"wtpt": _xyz(_D50), b"kTRC": _gamma(gamma)})


def cmyk_profile() -> bytes:
    """Return a CMYK profile where ink only darkens: L = 100 (1 - K) (1 - (C + M + Y) / 6)."""
    clut = b""
    for c, m, y, k in (
        (c, m, y, k) for c in (0, 1) for m in (0, 1) for y in (0, 1) for k in (0, 1)
    ):
        lightness = 100 * (1 - k) * (1 - (c + m + y) / 6)
        clut += bytes((round(lightness * 255 / 100), 128, 128))
    ramp = bytes(range(256))
    identity = b"".join(_s15(1.0 if i == j else 0.0) for i in range(3) for j in range(3))
    lut = b"mft1\0\0\0\0" + bytes((4, 3, 2, 0)) + identity + ramp * 4 + clut + ramp * 3
    return _profile(b"CMYK", b"Lab ", b"prtr", {b"A2B0": lut, b"wtpt": _xyz(_D50)})


def expected_grey(lightness: float) -> int:
    """Return the sRGB grey that CIE lightness ``lightness`` (0 to 100) stands for."""
    luminance = ((lightness + 16) / 116) ** 3 if lightness > 8 else lightness / 903.3
    if luminance <= 0.0031308:
        return round(255 * 12.92 * luminance)
    return round(255 * (1.055 * luminance ** (1 / 2.4) - 0.055))
