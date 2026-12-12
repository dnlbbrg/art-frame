"""Discovery during setup: what the credentials can see, before an entry exists."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, replace
import logging

from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api.errors import ApiCommandError, ApiUnavailableError
from .api.limiter import RequestLimiter
from .api.limiter_budget import ACCOUNT_DAILY_LIMIT
from .api.openapi import OpenApiClient, is_frame
from .models import log_id

_LOGGER = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class FoundFrame:
    """A frame seen while setting up, with what its status showed."""

    device_id: str
    name: str
    device_type: str
    online: bool | None = None
    battery: int | None = None


@dataclass(frozen=True, slots=True)
class Discovery:
    """What the credentials can see: the frames and how many other devices."""

    frames: tuple[FoundFrame, ...]
    other_devices: int


# Share of the progress bar the device list takes; the frame status reads fill the rest.
DEVICE_LIST_PROGRESS = 0.3


async def async_discover(
    hass: HomeAssistant,
    token: str,
    secret: str,
    *,
    read_status: bool = True,
    on_progress: Callable[[float], None] = lambda _p: None,
) -> Discovery:
    """Check the credentials with the device list, then read each frame's status.

    Raises the API errors of the device list. A frame whose status cannot be read is
    still listed, with unknown online state and battery.

    The check is a handful of calls, so it ignores the entry's own share: a share used
    up by the running integration must not block reauth. It still counts the calls and
    stops only at the whole account limit, so a budget error here means just that.

    shortcut: uses a throwaway limiter that shares the persisted day counter, so a
    concurrent live limiter can lose one count, fine for a few calls per setup.
    """
    limiter = RequestLimiter(hass, ACCOUNT_DAILY_LIMIT, reserve=0)
    client = OpenApiClient(async_get_clientsession(hass), token, secret, limiter)
    devices = await client.list_devices()
    raw = [d for d in devices if is_frame(d)]
    on_progress(DEVICE_LIST_PROGRESS)
    found: list[FoundFrame] = []
    for index, device in enumerate(raw, 1):
        device_id = str(device.get("deviceId", ""))
        frame = FoundFrame(
            device_id=device_id,
            name=str(device.get("deviceName") or device_id),
            device_type=str(device.get("deviceType", "")),
        )
        if read_status:
            try:
                status = await client.status(device_id)
            except (ApiUnavailableError, ApiCommandError) as err:
                _LOGGER.debug("Status of %s not readable during setup: %s", log_id(device_id), err)
            else:
                battery = status.battery if isinstance(status.battery, int) else None
                frame = replace(frame, online=status.online, battery=battery)
            on_progress(DEVICE_LIST_PROGRESS + (1 - DEVICE_LIST_PROGRESS) * index / len(raw))
        found.append(frame)
    return Discovery(tuple(found), len(devices) - len(raw))
