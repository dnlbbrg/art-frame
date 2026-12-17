"""Tests for the app tokens and the stores of an entry: login, renewal, removal."""

from __future__ import annotations

from datetime import timedelta
from typing import Any
from unittest.mock import AsyncMock, patch

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant.common import async_fire_time_changed
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.app import token_key
from custom_components.artframe_studio.api.errors import ApiAuthError
from custom_components.artframe_studio.app_tokens import (
    app_token_store,
    async_app_login,
    async_remove_app_tokens,
    async_save_app_tokens,
)
from custom_components.artframe_studio.const import (
    CONF_APP_EMAIL,
    CONF_APP_PASSWORD,
    DOMAIN,
)
from tests.module_fakes import (
    Spy,
    config_dir,
    devices_mock,
    mock_deps,
    platforms,
    setup_integration,
    spy,
)

__all__ = ["config_dir", "devices_mock", "mock_deps", "platforms", "spy"]

EMAIL = "me@example.com"
FAKE_TOKENS = {
    "access_token": "fake-access",
    "refresh_token": "fake-refresh",
    "expires_at": 4_000_000_000,
    "region": "eu",
}
APP_TOKEN_URL = "https://account.api.switchbot.net/merchant/v1/oauth/token"


async def _fake_login(client: Any) -> None:
    """Stand in for the password login: leaves token data behind, like the real one."""
    client.region = "eu"
    client._set_tokens({"access_token": "fake-access", "refresh_token": "fake-refresh"})


async def test_migration_drops_stored_password(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker
) -> None:
    with patch("custom_components.artframe_studio.api.app.AppClient.login", new=_fake_login):
        entry = await setup_integration(hass, **{CONF_APP_EMAIL: EMAIL, CONF_APP_PASSWORD: "pw"})
    assert entry.state is ConfigEntryState.LOADED
    assert entry.runtime_data.app is not None
    assert CONF_APP_PASSWORD not in entry.options
    assert entry.options[CONF_APP_EMAIL] == EMAIL
    stored = await app_token_store(hass).async_load()
    assert stored is not None and stored[token_key(EMAIL)]["refresh_token"] == "fake-refresh"
    assert "pw" not in repr(stored)


async def test_stored_tokens_are_enough_to_start(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker
) -> None:
    await app_token_store(hass).async_save({token_key(EMAIL): FAKE_TOKENS})
    entry = await setup_integration(hass, **{CONF_APP_EMAIL: EMAIL})
    assert entry.runtime_data.app is not None
    assert entry.runtime_data.app.region == "eu"
    assert entry.runtime_data.app_connection == "ok"
    assert hass.config_entries.flow.async_progress_by_handler(DOMAIN) == []


async def test_tokens_not_reused_for_other_email(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker
) -> None:
    await app_token_store(hass).async_save({token_key("old@example.com"): FAKE_TOKENS})
    entry = await setup_integration(hass, **{CONF_APP_EMAIL: EMAIL})
    runtime = entry.runtime_data
    assert runtime.app is None
    assert runtime.app_tokens == {}
    assert runtime.app_connection == "needs_login"


async def test_failed_refresh_starts_reauth(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker
) -> None:
    await app_token_store(hass).async_save({token_key(EMAIL): {**FAKE_TOKENS, "expires_at": 0}})
    entry = await setup_integration(hass, **{CONF_APP_EMAIL: EMAIL})
    runtime = entry.runtime_data
    assert runtime.app is not None and runtime.app_connection == "ok"
    devices_mock.post(APP_TOKEN_URL, status=401)
    with pytest.raises(ApiAuthError):
        await runtime.app.device_meta()
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.LOADED
    assert runtime.app_connection == "needs_login"
    flows = [
        f
        for f in hass.config_entries.flow.async_progress_by_handler(DOMAIN)
        if f["context"]["source"] == "reauth" and f["step_id"] == "reauth_app"
    ]
    assert len(flows) == 1
    assert ir.async_get(hass).async_get_issue(DOMAIN, f"app_auth_failed_{entry.entry_id}")


async def test_removing_the_entry_removes_the_token_store(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker
) -> None:
    await app_token_store(hass).async_save({token_key(EMAIL): FAKE_TOKENS})
    entry = await setup_integration(hass, **{CONF_APP_EMAIL: EMAIL})
    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert await app_token_store(hass).async_load() is None


async def test_removing_the_entry_removes_every_store(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    spy: Spy,
    config_dir,
    devices_mock: AiohttpClientMocker,
) -> None:
    from custom_components.artframe_studio.store_removal import (  # noqa: PLC0415
        PER_FRAME_STORES,
        STORE_NAMES,
        _stored_keys,
    )

    await app_token_store(hass).async_save({token_key(EMAIL): FAKE_TOKENS})
    entry = await setup_integration(hass, **{CONF_APP_EMAIL: EMAIL})
    frames = list(entry.runtime_data.frames)
    keys = [f"{DOMAIN}.{n}" for n in STORE_NAMES] + [
        f"{DOMAIN}.{n}_{d.lower()}" for n in PER_FRAME_STORES for d in frames
    ]
    for key in keys:
        hass_storage.setdefault(key, {"version": 1, "minor_version": 1, "key": key, "data": {}})
    hass_storage[f"{DOMAIN}.shown_since"]["data"] = {d: ["k", None] for d in frames}
    library = config_dir / "artframe_studio" / "library"
    library.mkdir(parents=True, exist_ok=True)
    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    left = sorted(k for k in hass_storage if k.startswith(f"{DOMAIN}."))
    assert left == []
    # The images stay where they are.
    assert library.is_dir()
    # A real install also finds store files nobody remembers any more.
    storage = config_dir / ".storage"
    storage.mkdir(exist_ok=True)
    (storage / f"{DOMAIN}.deliveries_gone_frame").write_text("{}")
    (storage / "core.config").write_text("{}")
    assert _stored_keys(storage) == {f"{DOMAIN}.deliveries_gone_frame"}


async def _loaded_with_dead_tokens(hass: HomeAssistant, devices_mock: AiohttpClientMocker) -> Any:
    await app_token_store(hass).async_save({token_key(EMAIL): {**FAKE_TOKENS, "expires_at": 0}})
    entry = await setup_integration(hass, **{CONF_APP_EMAIL: EMAIL})
    devices_mock.post(APP_TOKEN_URL, status=401)
    with pytest.raises(ApiAuthError):
        await entry.runtime_data.app.device_meta()
    await hass.async_block_till_done()
    return entry


async def test_reauth_tokens_survive_the_unload(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker
) -> None:
    entry = await _loaded_with_dead_tokens(hass, devices_mock)
    assert entry.runtime_data.app_tokens  # the dead tokens are still held by the runtime
    (flow,) = [
        f
        for f in hass.config_entries.flow.async_progress_by_handler(DOMAIN)
        if f["step_id"] == "reauth_app"
    ]

    async def fresh_login(client: Any) -> None:
        client.region = "eu"
        client._set_tokens({"access_token": "new-access", "refresh_token": "new-refresh"})

    with patch("custom_components.artframe_studio.api.app.AppClient.login", new=fresh_login):
        await hass.config_entries.flow.async_configure(flow["flow_id"], {CONF_APP_PASSWORD: "pw"})
        await hass.async_block_till_done()
    assert await hass.config_entries.async_unload(entry.entry_id)
    stored = await app_token_store(hass).async_load()
    assert stored is not None and stored[token_key(EMAIL)]["refresh_token"] == "new-refresh"


async def test_disconnect_cancels_the_pending_token_save(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker
) -> None:
    await app_token_store(hass).async_save({token_key(EMAIL): FAKE_TOKENS})
    entry = await setup_integration(hass, **{CONF_APP_EMAIL: EMAIL})
    runtime = entry.runtime_data
    # What on_tokens does after a refresh: a save one second later that reads the live tokens.
    runtime.app_store.async_delay_save(lambda: {runtime.app_key: dict(runtime.app_tokens)}, 1)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "app_disconnect"}
    )
    await hass.config_entries.options.async_configure(result["flow_id"], {})
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=5))
    await hass.async_block_till_done()
    assert await app_token_store(hass).async_load() is None


async def test_app_login_stores_nothing_until_confirmed(hass: HomeAssistant) -> None:
    await app_token_store(hass).async_save({token_key(EMAIL): FAKE_TOKENS})

    async def login(client: Any) -> None:
        client._set_tokens({"access_token": "other-access", "refresh_token": "other-refresh"})

    with patch("custom_components.artframe_studio.api.app.AppClient.login", new=login):
        tokens = await async_app_login(hass, "other@example.com", "pw")
    assert tokens["refresh_token"] == "other-refresh"
    assert await app_token_store(hass).async_load() == {token_key(EMAIL): FAKE_TOKENS}


OTHER_EMAIL = "other@example.com"


async def _refresh_by(client: Any, access: str) -> None:
    """What a token refresh of this client reports to the runtime."""
    client._set_tokens({"access_token": access, "refresh_token": f"{access}-refresh"})


async def test_old_client_refresh_after_account_switch_is_dropped(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker
) -> None:
    await app_token_store(hass).async_save({token_key(EMAIL): FAKE_TOKENS})
    entry = await setup_integration(hass, **{CONF_APP_EMAIL: EMAIL})
    runtime = entry.runtime_data
    old_client = runtime.app
    await async_save_app_tokens(
        hass, OTHER_EMAIL, {"access_token": "b-access", "refresh_token": "b-refresh"}
    )
    await _refresh_by(old_client, "a-late")
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=5))
    await hass.async_block_till_done()
    assert await hass.config_entries.async_unload(entry.entry_id)
    stored = await app_token_store(hass).async_load()
    assert stored is not None
    assert set(stored) == {token_key(OTHER_EMAIL)}
    assert stored[token_key(OTHER_EMAIL)]["refresh_token"] == "b-refresh"


async def test_old_client_refresh_after_disconnect_writes_nothing(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker
) -> None:
    await app_token_store(hass).async_save({token_key(EMAIL): FAKE_TOKENS})
    entry = await setup_integration(hass, **{CONF_APP_EMAIL: EMAIL})
    old_client = entry.runtime_data.app
    await async_remove_app_tokens(hass)
    await _refresh_by(old_client, "a-late")
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=5))
    await hass.async_block_till_done()
    assert await hass.config_entries.async_unload(entry.entry_id)
    assert await app_token_store(hass).async_load() is None


async def test_login_rejection_removes_the_flat_token_file(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker
) -> None:
    await app_token_store(hass).async_save({"access_token": "flat-a", "refresh_token": "flat-r"})
    with patch(
        "custom_components.artframe_studio.api.app.AppClient.login",
        new=AsyncMock(side_effect=ApiAuthError("bad")),
    ):
        entry = await setup_integration(hass, **{CONF_APP_EMAIL: EMAIL, CONF_APP_PASSWORD: "pw"})
    assert entry.runtime_data.app is None
    assert await app_token_store(hass).async_load() is None
