"""Client for the parts of SwitchBot's private app API the album uses.

This is the undocumented API the phone app uses, not the public OpenAPI. It can
change without notice, so everything here is optional: the integration works
without it, only the album view and removing a chosen picture need it. This module
only reads; the calls that remove one picture are in ``app_frame``.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable, Iterator, Mapping
from contextlib import contextmanager
import hashlib
import logging
import re
import time
from typing import TYPE_CHECKING, Any

from aiohttp import ClientError, ClientSession, ClientTimeout

from ..models import AlbumEntry
from .app_frame import FRAME_PATHS, AppFrameMixin
from .errors import (
    ApiAuthError,
    ApiBudgetError,
    ApiError,
    ApiTwoFactorError,
    ApiUnavailableError,
)

if TYPE_CHECKING:
    from .limiter import RequestLimiter

_LOGGER = logging.getLogger(__name__)

API = "api.switchbot.net"
# The SwitchBot app's public client ID, as used by PySwitchbot.
CLIENT_ID = "5nnwmhmsa9xxskm14hd85lm9bm"
OK = 100

LOGIN_PATH = "account/api/v1/user/login"
USERINFO_PATH = "account/api/v1/user/userinfo"
TOKEN_URL = f"https://account.{API}/merchant/v1/oauth/token"
DEVICES_PATH = "wonder/device/v3/getdevice"
IMAGES_LIST_PATH = "device/artframe/api/v1/images/list"

# Refresh this many seconds before the access token runs out.
REFRESH_MARGIN = 300
# Image record "status": 1 means synced to the frame, 0 only in the cloud.
STATUS_SYNCED = 1

ACCESS_TOKEN = "access_token"
REFRESH_TOKEN = "refresh_token"
EXPIRES_AT = "expires_at"
REGION = "region"


def token_key(email: str) -> str:
    """Key of one account in the token store: a hash, so the email itself is never on disk."""
    return hashlib.sha256(email.strip().lower().encode()).hexdigest()


@contextmanager
def _reading(path: str) -> Iterator[None]:
    """Turn a reply of an unexpected shape into an ApiError; this API can change unannounced."""
    try:
        yield
    except (KeyError, TypeError, AttributeError, ValueError) as err:
        raise ApiError(f"{path}: unexpected reply") from err


def _describe(err: BaseException) -> str:
    """Text of an error, never its repr (aiohttp reprs can carry the token)."""
    return str(err) or type(err).__name__


class AppClient(AppFrameMixin):
    """Logged-in session for the app API, kept alive with a refresh token."""

    # PLR0917: built in one place (setup) from the stored login; the arguments are its fields.
    def __init__(  # noqa: PLR0917
        self,
        session: ClientSession,
        email: str,
        password: str | None,
        limiter: RequestLimiter,
        on_tokens: Callable[[dict[str, Any]], None],
        tokens: Mapping[str, Any] | None = None,
        on_auth_failed: Callable[[], None] | None = None,
    ) -> None:
        """Store credentials; `on_tokens` receives the token data (with the region) on change.

        The password is only needed for `login()`; a client built from stored tokens has none.
        `on_auth_failed` is called when the tokens can no longer be renewed.
        """
        self._session = session
        self._email = email
        self._password = password
        self._limiter = limiter
        self._on_tokens = on_tokens
        self._on_auth_failed = on_auth_failed
        self._tokens: dict[str, Any] = dict(tokens or {})
        self._refresh_lock = asyncio.Lock()
        self._groups: dict[str, str] = {}
        self.region: str | None = self._tokens.get(REGION)

    async def _request(
        self,
        method_url: str,
        *,
        json: dict[str, Any] | None = None,
        form: dict[str, Any] | None = None,
        auth: bool = True,
        token: str | None = None,
        extra: dict[str, str] | None = None,
    ) -> tuple[int, Any]:
        """One budgeted HTTP POST. Returns (status, parsed JSON).

        ``token`` is the access token the caller judged; without it the current one is sent.
        ``extra`` are headers besides the token.
        """
        await self._limiter.acquire("app")
        token = token or self._tokens.get(ACCESS_TOKEN)
        headers = {**(extra or {}), **({"authorization": token} if auth and token else {})}
        try:
            async with self._session.post(
                method_url,
                json=json,
                data=form,
                headers=headers,
                timeout=ClientTimeout(total=20),
            ) as resp:
                status = resp.status
                if status in (401, 403):
                    # The app account's own token; the caller refreshes it or logs in again.
                    return status, None
                if status == 400 and form is not None:
                    # The token endpoint's answer to a revoked refresh token (RFC 6749, 5.2).
                    return status, None
                if status >= 500 or status == 429:
                    if status == 429 or not method_url.endswith(FRAME_PATHS):
                        self._limiter.note_app_refusal(status)
                    raise ApiUnavailableError(f"HTTP {status}")
                if status >= 400:
                    raise ApiError(f"HTTP {status}")
                return status, await resp.json(content_type=None)
        except (ClientError, TimeoutError, ValueError) as err:
            raise ApiUnavailableError(_describe(err)) from err

    def _set_tokens(self, reply: Any) -> None:
        if not isinstance(reply, dict) or not reply.get(ACCESS_TOKEN):
            raise ApiAuthError("SwitchBot returned no access token")
        self._tokens = {
            ACCESS_TOKEN: reply[ACCESS_TOKEN],
            REFRESH_TOKEN: reply.get(REFRESH_TOKEN) or self._tokens.get(REFRESH_TOKEN),
            EXPIRES_AT: time.time() + int(reply.get("expires_in") or 0),
        }
        if self.region:
            self._tokens[REGION] = self.region
        self._on_tokens(dict(self._tokens))

    @staticmethod
    def _payload(path: str, body: Any) -> Any:
        """Check the vendor status code and return the payload (`body` or `data`)."""
        if not isinstance(body, dict):
            raise ApiError(f"{path}: unexpected reply")
        code = body.get("statusCode", body.get("resultCode"))
        if code != OK:
            raise ApiError(f"{path}: {body.get('message')} (code {code})")
        return body["body"] if "body" in body else body.get("data")

    async def _post(
        self, host: str, path: str, data: dict[str, Any], headers: dict[str, str] | None = None
    ) -> Any:
        """Call with the access token, refreshing once on 401, then ApiAuthError."""
        try:
            return await self._call(host, path, data, headers)
        except ApiAuthError:
            if self._on_auth_failed is not None:
                self._on_auth_failed()
            raise

    async def _call(
        self, host: str, path: str, data: dict[str, Any], headers: dict[str, str] | None
    ) -> Any:
        token = self._tokens.get(ACCESS_TOKEN)
        if not token or time.time() > self._tokens.get(EXPIRES_AT, 0) - REFRESH_MARGIN:
            await self._refresh(token)
        url = f"https://{host}.{API}/{path}"
        # The token this call sends: a refresh another call finished meanwhile is not stale.
        sent = self._tokens.get(ACCESS_TOKEN)
        status, body = await self._request(url, json=data, token=sent, extra=headers)
        if status in (401, 403):
            await self._refresh(sent)
            status, body = await self._request(url, json=data, extra=headers)
            if status in (401, 403):
                raise ApiAuthError(f"{path}: HTTP {status}")
        return self._payload(path, body)

    async def _refresh(self, stale_token: str | None) -> None:
        """Get a new access token, unless another call already did."""
        async with self._refresh_lock:
            if self._tokens.get(ACCESS_TOKEN) != stale_token:
                return
            refresh_token = self._tokens.get(REFRESH_TOKEN)
            if not refresh_token:
                raise ApiAuthError("No refresh token, log in again")
            status, body = await self._request(
                TOKEN_URL,
                form={
                    "client_id": CLIENT_ID,
                    "grant_type": "refresh_token",
                    "refresh_token": refresh_token,
                },
                auth=False,
            )
            if not isinstance(body, dict) or not body.get(ACCESS_TOKEN):
                raise ApiAuthError(f"SwitchBot refused to renew the session ({status})")
            self._set_tokens(body)

    async def login(self) -> None:
        """Log in with the password and find the account's region."""
        if not self._password:
            raise ApiAuthError("No password stored, log in again")
        self._tokens = {}
        self.region = None
        try:
            status, body = await self._request(
                f"https://account.{API}/{LOGIN_PATH}",
                json={
                    "clientId": CLIENT_ID,
                    "username": self._email,
                    "password": self._password,
                    "grantType": "password",
                    "verifyCode": "",
                },
                auth=False,
            )
            if status in (401, 403):
                raise ApiAuthError(f"login: HTTP {status}")
            self._set_tokens(self._payload(LOGIN_PATH, body))
        except ApiUnavailableError, ApiBudgetError, ApiAuthError:
            raise
        except ApiError as err:
            # Wrong password, 2FA or captcha demanded: nothing we can retry.
            # shortcut: two-step login is recognised by "verif" in the reply message, the exact
            # SwitchBot status code is unknown; match on the code once a real reply is captured.
            if "verif" in str(err).lower():
                raise ApiTwoFactorError(f"SwitchBot asks for a verification code: {err}") from err
            raise ApiAuthError(f"SwitchBot login failed: {err}") from err
        await self._load_region()

    async def _load_region(self) -> None:
        """Read the account's region and keep it with the tokens, so a restart can refresh."""
        info = await self._post("account", USERINFO_PATH, {})
        with _reading(USERINFO_PATH):
            region = str((info or {}).get("botRegion") or "us").lower()
        # The region becomes part of a host name: never let a reply steer it elsewhere.
        if not re.fullmatch(r"[a-z]{2,8}", region):
            raise ApiError("SwitchBot sent an unexpected account region")
        self.region = region
        self._tokens[REGION] = self.region
        self._on_tokens(dict(self._tokens))

    async def _devices(self) -> list[dict[str, Any]]:
        if self.region is None:
            if self._password and not self._tokens.get(ACCESS_TOKEN):
                await self.login()
            else:
                await self._load_region()
        data = await self._post(f"wonderlabs.{self.region}", DEVICES_PATH, {"required_type": "All"})
        with _reading(DEVICES_PATH):
            items = (data or {}).get("Items") or []
            for item in items:
                mac = str(item.get("device_mac", "")).upper()
                if mac and item.get("groupID"):
                    self._groups[mac] = item["groupID"]
            return list(items)

    async def device_meta(self) -> dict[str, dict[str, Any]]:
        """Per MAC: name, device_type, screen_size and firmware versions."""
        meta: dict[str, dict[str, Any]] = {}
        items = await self._devices()
        with _reading(DEVICES_PATH):
            for item in items:
                mac = str(item.get("device_mac", "")).upper()
                if not mac:
                    continue
                detail = item.get("device_detail") or {}
                meta[mac] = {
                    "name": item.get("device_name"),
                    "device_type": detail.get("device_type"),
                    "screen_size": detail.get("screen_size"),
                    "hardware_version": item.get("hardware_version"),
                    "wifi_version": item.get("wifi_version"),
                    "ble_version": item.get("ble_version"),
                }
        return meta

    async def _frame_ids(self, device_id: str) -> dict[str, str]:
        """Return how the app API names a frame: its device and its group."""
        mac = device_id.replace(":", "").upper()
        if mac not in self._groups:
            await self._devices()
        if mac not in self._groups:
            raise ApiError("This frame is not in the SwitchBot account")
        return {"deviceID": mac, "groupID": self._groups[mac]}

    async def list_album(self, device_id: str) -> list[AlbumEntry]:
        """Return the frame's own album, newest first."""
        ids = await self._frame_ids(device_id)
        data = await self._post(f"wonderlabs.{self.region}", IMAGES_LIST_PATH, ids)
        with _reading(IMAGES_LIST_PATH):
            images = sorted(
                (data or {}).get("images") or [], key=lambda i: i.get("id", 0), reverse=True
            )
            return [
                AlbumEntry(
                    album_id=img["id"],
                    image_index=img["imageIndex"],
                    angle=img.get("angle") or 0,
                    on_frame=img.get("status") == STATUS_SYNCED,
                    thumb_url=img.get("thumbnailImageUrl") or "",
                    main_url=img.get("mainImageUrl") or "",
                    title=img.get("fileTitle") or None,
                    description=img.get("fileDesc") or None,
                    created_by_api=(img.get("metaData") or {}).get("createMethod") == "openapi",
                )
                for img in images
            ]
