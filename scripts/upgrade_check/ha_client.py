"""Talking to the Home Assistant container: login, websocket, onboarding, the config entry."""

from __future__ import annotations

import asyncio
import time
from typing import Any

import aiohttp
from report import check

DOMAIN = "artframe_studio"
HA = "http://ha:8123"
CLIENT_ID = f"{HA}/"
USER = {"name": "Upgrade Check", "username": "upgrade", "password": "upgrade-check-password"}
TOKEN, SECRET = "fake-token-for-the-upgrade-check", "fake-secret-for-the-upgrade-check"


class Socket:
    """The authenticated websocket of Home Assistant: one command at a time."""

    def __init__(self, ws: aiohttp.ClientWebSocketResponse) -> None:
        self._ws, self._next = ws, 0

    @classmethod
    async def open(cls, session: aiohttp.ClientSession, access_token: str) -> Socket:
        """Connect and log in with an access token."""
        ws = await session.ws_connect(f"{HA}/api/websocket")
        await ws.receive_json()
        await ws.send_json({"type": "auth", "access_token": access_token})
        reply = await ws.receive_json()
        if reply["type"] != "auth_ok":
            raise RuntimeError(f"websocket login failed: {reply}")
        return cls(ws)

    async def call(self, type_: str, **fields: Any) -> Any:
        """Return the result of a command; raise with Home Assistant's error when it refuses."""
        self._next += 1
        await self._ws.send_json({"id": self._next, "type": type_, **fields})
        while True:
            reply = await self._ws.receive_json()
            if reply.get("id") == self._next:
                break
        if not reply["success"]:
            raise RuntimeError(f"{type_}: {reply['error']}")
        return reply["result"]


async def wait_for(what: str, probe: Any, seconds: float = 300) -> Any:
    """Poll ``probe`` (an async callable) until it returns something truthy."""
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        try:
            if result := await probe():
                return result
        except aiohttp.ClientError, OSError, TimeoutError:
            pass
        await asyncio.sleep(2)
    raise TimeoutError(f"gave up waiting for {what}")


async def wait_up(session: aiohttp.ClientSession) -> None:
    """Wait until the web server of Home Assistant answers."""

    async def up() -> bool:
        # Any answer but a 5xx (503 while starting) shows the web server is up, onboarded or not.
        async with session.get(f"{HA}/api/") as reply:
            return reply.status < 500

    await wait_for("Home Assistant", up)


async def token_pair(session: aiohttp.ClientSession, form: dict[str, str]) -> dict[str, Any]:
    """Exchange an auth code or a refresh token for tokens."""
    async with session.post(f"{HA}/auth/token", data={"client_id": CLIENT_ID, **form}) as reply:
        tokens: dict[str, Any] = await reply.json()
        return tokens


async def onboard(session: aiohttp.ClientSession, language: str) -> dict[str, Any]:
    """Create the owner through the onboarding REST API and finish every onboarding step."""
    async with session.post(
        f"{HA}/api/onboarding/users", json={"client_id": CLIENT_ID, "language": language, **USER}
    ) as reply:
        code = (await reply.json())["auth_code"]
    tokens = await token_pair(session, {"grant_type": "authorization_code", "code": code})
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}
    for step, body in (
        ("core_config", {}),
        ("analytics", {}),
        ("integration", {"client_id": CLIENT_ID, "redirect_uri": CLIENT_ID}),
    ):
        async with session.post(f"{HA}/api/onboarding/{step}", json=body, headers=headers) as reply:
            check(reply.status == 200, f"onboarding step {step}")
    return tokens


async def add_account(session: aiohttp.ClientSession, access_token: str) -> None:
    """Walk the config flow like the dialog does, until it creates the entry."""
    headers = {"Authorization": f"Bearer {access_token}"}
    url = f"{HA}/api/config/config_entries/flow"
    async with session.post(url, json={"handler": DOMAIN}, headers=headers) as reply:
        step = await reply.json()
    for _ in range(60):
        if "type" not in step:
            raise RuntimeError(f"the config flow answered: {step}")
        kind = step["type"]
        if kind == "create_entry":
            return
        if kind == "abort":
            raise RuntimeError(f"the config flow aborted: {step}")
        body: dict[str, Any] = {}
        if kind == "form" and step["step_id"] == "user":
            body = {"token": TOKEN, "secret": SECRET, "advanced": {"daily_share": 5000}}
        elif kind == "form" and step.get("errors"):
            raise RuntimeError(f"the config flow shows an error: {step['errors']}")
        elif kind == "menu":
            body = {"next_step_id": "finish" if "finish" in step["menu_options"] else "app_login"}
        elif kind == "progress":
            await asyncio.sleep(1)
        async with session.post(f"{url}/{step['flow_id']}", json=body, headers=headers) as reply:
            step = await reply.json()
    raise RuntimeError("the config flow never ended")


async def entry_of(session: aiohttp.ClientSession, access_token: str) -> dict[str, Any]:
    """Return the integration's config entry as the REST API lists it, {} without one."""
    headers = {"Authorization": f"Bearer {access_token}"}
    async with session.get(f"{HA}/api/config/config_entries/entry", headers=headers) as reply:
        entries = [e for e in await reply.json() if e["domain"] == DOMAIN]
    return entries[0] if entries else {}


async def entry_state(session: aiohttp.ClientSession, access_token: str) -> str | None:
    """Return the state of the integration's config entry, None without one."""
    return (await entry_of(session, access_token)).get("state")


async def entry_loaded(session: aiohttp.ClientSession, access: str) -> bool:
    """Return True once the integration's config entry is loaded."""
    return await entry_state(session, access) == "loaded"


async def panel_data(ws: Socket) -> dict[str, Any] | None:
    """Return the bootstrap of the panel once the integration is set up and lists its frames."""
    boot = await ws.call(f"{DOMAIN}/bootstrap")
    return boot if boot["configured"] and boot["frames"] else None


async def entry_failed(session: aiohttp.ClientSession, access: str) -> str | None:
    """Return the state of the entry once it stopped trying to load, None while it goes on."""
    state = await entry_state(session, access)
    return state if state not in (None, "not_loaded", "setup_in_progress") else None


async def device_ids(ws: Socket) -> dict[str, str]:
    """Return Home Assistant's device id of each frame, by the frame's serial."""
    return {
        identifier[1]: device["id"]
        for device in await ws.call("config/device_registry/list")
        for identifier in device["identifiers"]
        if identifier[0] == DOMAIN
    }
