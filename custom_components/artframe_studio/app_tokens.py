"""The app account's token store and the steps that log in, save, remove and read with it.

The config flow and the repair flow use these; setup reads the store through ``app_login``.
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING, Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.storage import Store

from .api.app import AppClient, token_key
from .api.errors import ApiAuthError, ApiError
from .api.limiter import RequestLimiter
from .const import DEFAULT_DAILY_SHARE, DOMAIN
from .models import log_id
from .storage import VersionedStore

if TYPE_CHECKING:
    from .runtime import ArtFrameRuntime

_LOGGER = logging.getLogger(__name__)


def app_token_store(hass: HomeAssistant) -> Store[dict[str, Any]]:
    """Return the token store: ``{account key: token data}``, region inside the token data."""
    return VersionedStore(hass, "app_tokens", atomic_writes=True, private=True)


async def _async_login(
    hass: HomeAssistant, email: str, password: str
) -> tuple[AppClient, dict[str, Any]]:
    """Log in once and return the client with its token data; nothing is stored here."""
    # App calls are not counted, so a throwaway limiter is enough here.
    limiter = RequestLimiter(hass, DEFAULT_DAILY_SHARE)
    tokens: dict[str, Any] = {}

    def keep(new: dict[str, Any]) -> None:
        tokens.clear()
        tokens.update(new)

    client = AppClient(async_get_clientsession(hass), email, password, limiter, on_tokens=keep)
    await client.login()
    return client, tokens


async def async_app_login(hass: HomeAssistant, email: str, password: str) -> dict[str, Any]:
    """Log in with the app account and return only its token data (the password goes nowhere).

    The caller stores the tokens with ``async_save_app_tokens`` once the user confirmed.
    Raises the API errors of ``AppClient.login``.
    """
    _client, tokens = await _async_login(hass, email, password)
    return tokens


async def async_save_app_tokens(hass: HomeAssistant, email: str, tokens: dict[str, Any]) -> None:
    """Make these tokens the only ones at rest, replacing every other account's.

    A loaded runtime owns the token file (its delayed save and its flush on unload), so the
    new tokens go through it; otherwise the unload would write the old ones back.
    """
    key = token_key(email)
    for entry in hass.config_entries.async_loaded_entries(DOMAIN):
        runtime: ArtFrameRuntime | None = getattr(entry, "runtime_data", None)
        if runtime is not None:
            runtime.app_key = key
            runtime.app_tokens.clear()
            runtime.app_tokens.update(tokens)
            await runtime.app_store.async_save({key: dict(tokens)})
            return
    await app_token_store(hass).async_save({key: dict(tokens)})


async def async_remove_app_tokens(hass: HomeAssistant) -> None:
    """Delete the token file, also a delayed save the loaded runtime still holds."""
    for entry in hass.config_entries.async_loaded_entries(DOMAIN):
        runtime: ArtFrameRuntime | None = getattr(entry, "runtime_data", None)
        if runtime is not None:
            runtime.app_tokens.clear()
            runtime.app_key = ""  # a superseded client's refresh is dropped from now on
            # Store.async_remove only cancels the timer of its own instance.
            await runtime.app_store.async_remove()
            return
    await app_token_store(hass).async_remove()


async def async_read_albums(
    hass: HomeAssistant, email: str, password: str, device_ids: list[str]
) -> tuple[dict[str, int | None], dict[str, Any]]:
    """Log in with the app account, count the images on each frame, return counts and tokens.

    Raises the API errors of ``AppClient.login``; a frame whose album cannot be read
    maps to None.
    """
    client, tokens = await _async_login(hass, email, password)
    counts: dict[str, int | None] = {}
    for device_id in device_ids:
        try:
            counts[device_id] = sum(1 for e in await client.list_album(device_id) if e.on_frame)
        except ApiAuthError:
            raise
        except ApiError as err:
            _LOGGER.debug("Album of %s not readable during setup: %s", log_id(device_id), err)
            counts[device_id] = None
    return counts, tokens
