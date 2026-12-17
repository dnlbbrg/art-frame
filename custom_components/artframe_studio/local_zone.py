"""Home Assistant's time zone as the `ZoneInfo` the pure rule engine takes."""

from __future__ import annotations

from zoneinfo import ZoneInfo

from homeassistant.util import dt as dt_util


def local_zone() -> ZoneInfo:
    """Return Home Assistant's time zone, read on each call so a changed setting applies at once."""
    zone = dt_util.get_default_time_zone()
    # shortcut: the unset default is a plain UTC offset without a key, read it by its name.
    return zone if isinstance(zone, ZoneInfo) else ZoneInfo(str(zone))
