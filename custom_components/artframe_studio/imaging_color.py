"""Bringing a decoded picture to the one shape every later step expects: 8-bit sRGB on white.

Sync, run in an executor. The panel, the thumbnails and the frame variants all start here, so a
picture looks the same everywhere: 16-bit grey scaled to 8 bit, an embedded colour profile
converted to sRGB, transparent pixels flattened onto white (a transparent PNG never turns black).
"""

from __future__ import annotations

from io import BytesIO

from PIL import Image, ImageCms

_ALPHA_MODES = frozenset({"RGBA", "LA", "PA", "La", "RGBa"})
# The colour space a profile must declare for the mode of the picture it is applied to.
_PROFILE_SPACE = {"RGB": "RGB ", "L": "GRAY", "CMYK": "CMYK"}
_WHITE = (255, 255, 255)


def _has_alpha(image: Image.Image) -> bool:
    return image.mode in _ALPHA_MODES or image.info.get("transparency") is not None


def needs_normalising(image: Image.Image) -> bool:
    """Return True when a plain RGB conversion would lose something: a profile, alpha or 16 bits."""
    return bool(image.info.get("icc_profile")) or _has_alpha(image) or image.mode.startswith("I")


def is_srgb(profile: ImageCms.ImageCmsProfile) -> bool:
    """Return True when the profile calls itself sRGB (its description starts with that)."""
    return ImageCms.getProfileDescription(profile).strip().startswith("sRGB")


def _to_srgb(image: Image.Image, icc: bytes | None) -> Image.Image:
    """Convert to RGB, through the embedded profile when it fits the mode of the picture.

    A profile that does not open, does not match the mode or fails in the transform leaves the
    plain conversion: a picture with a broken profile still has to be shown.
    """
    if icc and image.mode in _PROFILE_SPACE:
        try:
            source = ImageCms.ImageCmsProfile(BytesIO(icc))
            if source.profile.xcolor_space == _PROFILE_SPACE[image.mode] and not is_srgb(source):
                converted = ImageCms.profileToProfile(
                    image,
                    source,
                    ImageCms.createProfile("sRGB"),
                    renderingIntent=ImageCms.Intent.PERCEPTUAL,
                    outputMode="RGB",
                )
                if converted is not None:
                    return converted
        except ImageCms.PyCMSError, OSError, ValueError:
            pass
    return image.convert("RGB")


def normalise(image: Image.Image, edge: int | None = None) -> Image.Image:
    """Return an upright picture as 8-bit sRGB RGB, transparency flattened onto white.

    Turn it upright first (``ImageOps.exif_transpose``). With ``edge`` the picture is shrunk to
    fit that many pixels before the colour work, in place when it is already 8-bit RGB, so a
    large original is never converted at full size.
    """
    icc = image.info.get("icc_profile")
    has_alpha = _has_alpha(image)
    if image.mode.startswith("I"):
        # 16-bit grey (a scan, a film export): scale to 8 bit, convert() would clip to white.
        image = image.point(lambda v: v * (1 / 256)).convert("L")
        image.info.pop("transparency", None)
        has_alpha = False
    if has_alpha:
        image = image.convert("RGBA")
    elif image.mode not in _PROFILE_SPACE:
        image = image.convert("RGB")
    if edge is not None:
        image.thumbnail((edge, edge))
    alpha = None
    if image.mode == "RGBA":
        alpha = image.getchannel("A")
        image = image.convert("RGB")
    image = _to_srgb(image, icc)
    if alpha is None:
        return image
    flat = Image.new("RGB", image.size, _WHITE)
    flat.paste(image, mask=alpha)
    return flat
