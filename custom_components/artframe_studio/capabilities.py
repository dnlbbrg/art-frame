"""Which features a frame offers, derived from its model and live status."""

from __future__ import annotations

from .models import Capability, FrameStatus, Support

_GENERATIONS = {"AI Art Frame": 1, "AI Art Frame 2": 2}
_GEN1_UNSUPPORTED = {
    Capability.UPLOAD_JOINS_ROTATION,
    Capability.DISPLAY_MODE,
    Capability.GALLERY_TITLES,
}
# Status payload key that proves a read-only feature exists on unknown models.
_STATUS_KEY = {
    Capability.BATTERY: "battery",
    Capability.FIRMWARE: "version",
    Capability.ONLINE_STATUS: "onlineStatus",
}


def generation_for(device_type: str) -> int | None:
    """Return the hardware generation, or None for an unknown model."""
    return _GENERATIONS.get(device_type)


def reported_may_lag(generation: int | None, display_mode: int | None) -> bool:
    """Return True when the image the cloud reports may not be what the frame shows.

    Gen 1 (FW V0.7-1.4): the frame's own slideshow can change the picture while the cloud
    keeps reporting the last one; displayMode cannot tell (#487). Gen 2 reports what its
    commands show, but not while its own slideshow runs (displayMode 1). Unknown models
    are not trusted.
    """
    if generation == 2:
        return display_mode == 1
    return True


def capabilities_for(
    device_type: str,
    firmware: str | None,
    status_keys: set[str],
    app_connected: bool,
) -> dict[Capability, Support]:
    """Return the support level of every capability for one frame.

    shortcut: firmware is not consulted yet, add per-firmware overrides when a
    firmware is found that changes behaviour.
    """
    generation = generation_for(device_type)
    caps: dict[Capability, Support] = {}
    for cap in Capability:
        if cap is Capability.ALBUM_LIST:
            caps[cap] = Support.SUPPORTED if app_connected else Support.UNSUPPORTED
        elif generation == 1:
            caps[cap] = Support.UNSUPPORTED if cap in _GEN1_UNSUPPORTED else Support.SUPPORTED
        elif generation == 2:
            caps[cap] = Support.SUPPORTED
        elif cap in (Capability.UPLOAD, Capability.NEXT_PREVIOUS):
            caps[cap] = Support.UNVERIFIED
        elif cap in _STATUS_KEY:
            caps[cap] = (
                Support.SUPPORTED if _STATUS_KEY[cap] in status_keys else Support.UNSUPPORTED
            )
        else:
            caps[cap] = Support.UNSUPPORTED
    return caps


def status_keys(status: FrameStatus) -> set[str]:
    """Vendor status keys that were present, as the capability table expects them."""
    keys = set()
    if status.battery is not None:
        keys.add("battery")
    if status.firmware is not None:
        keys.add("version")
    if status.online is not None:
        keys.add("onlineStatus")
    return keys
