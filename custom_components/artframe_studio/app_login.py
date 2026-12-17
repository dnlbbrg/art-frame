"""Optional SwitchBot app login of the entry: tokens, renewal and the legacy password."""

from __future__ import annotations

import logging
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.storage import Store

from .api.app import AppClient, token_key
from .api.errors import ApiAuthError, ApiError
from .api.limiter import RequestLimiter
from .const import CONF_APP_EMAIL, CONF_APP_PASSWORD
from .repairs import async_clear_app_auth_failed, async_raise_app_auth_failed
from .runtime import ArtFrameConfigEntry, async_notify_changed
from .store_data import stored_dict

_LOGGER = logging.getLogger(__name__)


async def _setup_app(
    hass: HomeAssistant,
    entry: ArtFrameConfigEntry,
    limiter: RequestLimiter,
    store: Store[dict[str, Any]],
    tokens: dict[str, Any],
) -> tuple[AppClient | None, bool]:
    """Create the optional app client. A failure only costs the album features.

    Returns the client (None without one) and whether the login needs renewing.
    The client works from stored tokens; a password left in the options by an older
    version is used once to log in (when no tokens exist) and then dropped.
    """
    email = entry.options.get(CONF_APP_EMAIL)
    if not email:
        async_clear_app_auth_failed(hass, entry)
        return None, False
    key = token_key(email)
    legacy_password = entry.options.get(CONF_APP_PASSWORD)

    def on_tokens(new: dict[str, Any]) -> None:
        runtime = getattr(entry, "runtime_data", None)
        if runtime is None or runtime.app is not client:
            # Setup: the runtime does not exist yet and copies these tokens when it is built.
            tokens.clear()
            tokens.update(new)
            return
        if runtime.app_key != key:
            # A superseded client (account switched or disconnected) must not write tokens.
            return
        runtime.app_tokens.clear()
        runtime.app_tokens.update(new)
        store.async_delay_save(lambda: {runtime.app_key: dict(runtime.app_tokens)}, 1)

    def on_auth_failed() -> None:
        """Switch albums off and ask for a new login after a failed refresh."""
        runtime = getattr(entry, "runtime_data", None)
        if runtime is None or runtime.app_auth_failed:
            return
        runtime.app_auth_failed = True
        async_raise_app_auth_failed(hass, entry)
        async_notify_changed(hass, "app_auth")
        _start_app_reauth(hass, entry)

    client = AppClient(
        async_get_clientsession(hass),
        email,
        legacy_password,
        limiter,
        on_tokens,
        tokens or None,
        on_auth_failed,
    )
    if not tokens:
        try:
            await client.login()
        except ApiAuthError:
            # Without a password or with a rejected one: ask once, keep only tokens.
            # A flat token file of the old version (token strings at the top level) is dead
            # weight now; another account's keyed entry is left alone.
            stored = stored_dict(await store.async_load(), store.key)
            if any(not isinstance(v, dict) for v in stored.values()):
                await store.async_remove()
            _drop_legacy_password(hass, entry)
            async_raise_app_auth_failed(hass, entry)
            _start_app_reauth(hass, entry)
            return None, True
        except ApiError as err:
            # The legacy password stays until a login worked, so the next start can retry.
            _LOGGER.warning("The app login could not be tested, albums stay off: %s", err)
            return None, False
        await store.async_save({key: dict(tokens)})
    _drop_legacy_password(hass, entry)
    async_clear_app_auth_failed(hass, entry)
    return client, False


async def _load_app_tokens(
    store: Store[dict[str, Any]], email: str | None
) -> tuple[str, dict[str, Any]]:
    """Return the store key and the saved tokens of this account (never another account's)."""
    if not email:
        return "", {}
    key = token_key(email)
    saved = stored_dict(await store.async_load(), store.key).get(key)
    return key, dict(saved) if isinstance(saved, dict) else {}


def _drop_legacy_password(hass: HomeAssistant, entry: ArtFrameConfigEntry) -> None:
    """Remove a plain text password stored by an older version."""
    if CONF_APP_PASSWORD in entry.options:
        options = {k: v for k, v in entry.options.items() if k != CONF_APP_PASSWORD}
        hass.config_entries.async_update_entry(entry, options=options)


def _start_app_reauth(hass: HomeAssistant, entry: ArtFrameConfigEntry) -> None:
    """Open the reauth flow that asks for the app password once.

    shortcut: HA skips this while another reauth flow of the entry is open (a rejected
    SwitchBot token), the repair issue still shows, upgrade if both need to run at once.
    """
    entry.async_start_reauth(hass, data={**entry.data, "app_login": True})
