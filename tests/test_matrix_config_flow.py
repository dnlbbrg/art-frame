"""Combination matrix: config, options, reauth, reconfigure and repair flows, setup lifecycle.

Expected values come from the oracles in this file, never from the
code under test. Error keys are asserted by name; copy is only compared against the
translation file, never as a literal.
"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import timedelta
from email.utils import format_datetime
import hashlib
import json
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, patch

import aiohttp
from homeassistant.config_entries import SOURCE_IGNORE, ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType, InvalidData
from homeassistant.helpers import (
    config_validation as cv,
    device_registry as dr,
    issue_registry as ir,
)
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
import probatio
import pytest
from pytest_homeassistant.common import MockConfigEntry
from pytest_homeassistant.components.repairs import (
    process_repair_fix_flow,
    start_repair_fix_flow,
)
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.errors import (
    ApiAuthError,
    ApiTwoFactorError,
    ApiUnavailableError,
)
from custom_components.artframe_studio.const import (
    CONF_APP_EMAIL,
    CONF_APP_PASSWORD,
    CONF_DAILY_SHARE,
    CONF_SECRET,
    CONF_TOKEN,
    DOMAIN,
)
from tests.allpairs import covering, missing
from tests.conftest import load_fixture
from tests.module_fakes import (
    DEVICES_URL,
    FakeScheduler,
    Spy,
    config_dir,
    make_entry,
    mock_deps,
    spy,
)

__all__ = ["config_dir", "mock_deps", "spy"]

STATUS_URL = "https://api.switch-bot.com/v1.1/devices/{}/status"
APP = "custom_components.artframe_studio.api.app.AppClient"
TRANSLATIONS = Path(__file__).parents[1] / "custom_components" / DOMAIN / "translations" / "en.json"

TOKEN_A, SECRET_A = "tok-test-a", "sec-test-a"
TOKEN_B, SECRET_B = "tok-test-b", "sec-test-b"
TOKEN_C, SECRET_C = "tok-test-c", "sec-test-c"
EMAIL, PASSWORD = "me@example.com", "pw-test"
SKEW_MINUTES = 12

# ------------------------------------------------------------------ factors

# C: credential outcome. The value is the error key expected (ok: none).
C_VALUES = ["ok", "invalid_auth", "clock_skew", "rate_limited", "cannot_connect", "unknown"]

# S: daily share in the advanced section (default 5 000; 1000..9500, step 100).
ABSENT = "<absent>"
S_VALUES: list[Any] = [ABSENT, 1000, 5000, 9500, 999, 9501, 5050, "abc"]
# Recovery value used after a refused share.
RECOVERY_SHARE = 5000

# F: what the account contains.
GEN1 = {
    "deviceId": "AF0000000001",
    "deviceName": "Büro *links* [1] <b>",
    "deviceType": "AI Art Frame",
}
GEN2 = {
    "deviceId": "AF0000000002",
    "deviceName": "Living_Room #2 `x` \\",
    "deviceType": "AI Art Frame 2",
}
GEN3 = {"deviceId": "AF0000000003", "deviceName": "Future", "deviceType": "AI Art Frame 3"}
HUB = {"deviceId": "HB0000000001", "deviceName": "Hub", "deviceType": "Hub 2"}
PLUG = {"deviceId": "PL0000000001", "deviceName": "Plug", "deviceType": "Plug Mini (EU)"}
F_VALUES = ["none", "gen1", "gen1_gen2_other", "unknown"]
F_DEVICES: dict[str, list[dict[str, str]]] = {
    "none": [HUB, PLUG],
    "gen1": [GEN1],
    "gen1_gen2_other": [GEN1, GEN2, HUB],
    "unknown": [GEN3],
}
# Oracle: (name, generation or None, device type) of every listed frame, and the other count.
F_FRAMES: dict[str, list[tuple[str, int | None, str]]] = {
    "none": [],
    "gen1": [(GEN1["deviceName"], 1, "AI Art Frame")],
    "gen1_gen2_other": [(GEN1["deviceName"], 1, "AI Art Frame"), (GEN2["deviceName"], 2, "")],
    "unknown": [(GEN3["deviceName"], None, "AI Art Frame 3")],
}
F_OTHER = {"none": 2, "gen1": 0, "gen1_gen2_other": 1, "unknown": 0}

# A: app account outcome during setup.
A_VALUES = [
    "later",
    "ok",
    "email_only",
    "password_only",
    "two_factor",
    "invalid",
    "cannot_connect",
    "unknown",
]
A_KEY = {
    "email_only": "app_incomplete",
    "password_only": "app_incomplete",
    "two_factor": "app_two_factor",
    "invalid": "app_invalid_auth",
    "cannot_connect": "app_cannot_connect",
    "unknown": "unknown",
}
A_LOGIN_EFFECT: dict[str, BaseException | None] = {
    "ok": None,
    "two_factor": ApiTwoFactorError("code needed"),
    "invalid": ApiAuthError("wrong password"),
    "cannot_connect": ApiUnavailableError("down"),
    "unknown": RuntimeError("boom"),
}

# W: whitespace around the pasted token and secret. Expected stored values are literals.
W_VALUES = ["none", "around", "blank"]
W_INPUT = {
    "none": (TOKEN_A, SECRET_A),
    "around": (f"  {TOKEN_A} \n", f"\t{SECRET_A}  \n"),
    "blank": (" \n\t ", SECRET_A),
}

MD_SPECIAL = set("\\*_`[]<>#")


def _uid(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()[:16]


def _share_valid(share: Any) -> bool:
    """Oracle: absent (default 5 000) or whole hundreds from 1 000 to 9 500."""
    if share is ABSENT:
        return True
    return isinstance(share, int) and 1000 <= share <= 9500 and share % 100 == 0


def _texts() -> dict[str, str]:
    data = json.loads(TRANSLATIONS.read_text(encoding="utf-8"))
    return {k: v["message"] for k, v in data["exceptions"].items() if k.startswith("setup_")}


TEXTS = _texts()


def _model_text(generation: int | None, device_type: str) -> str:
    if generation is None:
        return TEXTS["setup_model_unknown"].format(device_type=device_type)
    return TEXTS[f"setup_model_gen{generation}"]


def _other_text(count: int) -> str:
    if count == 0:
        return ""
    key = "setup_other_one" if count == 1 else "setup_other_other"
    return TEXTS[key].format(count=count)


def _unescape(rendered: str) -> str | None:
    """Undo markdown escapes; None when a markdown character is left unescaped."""
    out: list[str] = []
    i = 0
    while i < len(rendered):
        char = rendered[i]
        if char == "\\" and i + 1 < len(rendered):
            out.append(rendered[i + 1])
            i += 2
            continue
        if char in MD_SPECIAL:
            return None
        out.append(char)
        i += 1
    return "".join(out)


def _check_frame_list(text: str, frames: list[tuple[str, int | None, str]]) -> list[str]:
    problems: list[str] = []
    lines = text.splitlines() if text else []
    if len(lines) != len(frames):
        return [f"frame list has {len(lines)} lines, expected {len(frames)}: {text!r}"]
    for line, (name, generation, device_type) in zip(lines, frames, strict=True):
        end = line.find("** · ")
        if not line.startswith("- **") or end < 0:
            problems.append(f"frame line shape: {line!r}")
            continue
        if _unescape(line[4:end]) != name:
            problems.append(f"frame name not escaped exactly: {line!r} for {name!r}")
        if _model_text(generation, device_type) not in line:
            problems.append(f"frame model missing in {line!r}")
    return problems


# ------------------------------------------------------------------ fake cloud


def _status_reply(device: dict[str, str]) -> dict[str, Any]:
    return {
        "statusCode": 100,
        "message": "success",
        "body": {
            "deviceId": device["deviceId"],
            "deviceType": device["deviceType"],
            "battery": 80,
            "onlineStatus": "online",
            "version": "V1.0",
        },
    }


def _mock_cloud(m: AiohttpClientMocker, outcome: str, devices: list[dict[str, str]]) -> None:
    """Make the fake SwitchBot cloud answer the device list with one credential outcome."""
    m.clear_requests()
    now = dt_util.utcnow().replace(microsecond=0)
    if outcome == "ok":
        m.get(
            DEVICES_URL,
            json={
                "statusCode": 100,
                "message": "success",
                "body": {"deviceList": devices, "infraredRemoteList": []},
            },
        )
        for device in devices:
            m.get(STATUS_URL.format(device["deviceId"]), json=_status_reply(device))
    elif outcome == "invalid_auth":
        m.get(DEVICES_URL, status=401, headers={"Date": format_datetime(now, usegmt=True)})
    elif outcome == "clock_skew":
        skewed = now - timedelta(minutes=SKEW_MINUTES)
        m.get(DEVICES_URL, status=401, headers={"Date": format_datetime(skewed, usegmt=True)})
    elif outcome == "rate_limited":
        m.get(DEVICES_URL, status=429)
    elif outcome == "cannot_connect":
        m.get(DEVICES_URL, exc=aiohttp.ClientConnectionError("offline"))
    elif outcome == "unknown":
        m.get(DEVICES_URL, exc=RuntimeError("boom"))
    else:  # pragma: no cover - table typo
        raise AssertionError(outcome)


def _sent_tokens(m: AiohttpClientMocker) -> list[str]:
    tokens = []
    for call in m.mock_calls:
        headers = call[3] or {}
        tokens.append(str(headers.get("Authorization")))
    return tokens


# ------------------------------------------------------------------ flow driving


@pytest.fixture
def flows_only(mock_deps: None) -> Iterator[None]:
    """Flows on their own: entries they create are not really set up."""
    with (
        patch("custom_components.artframe_studio.async_setup_entry", return_value=True),
        patch("custom_components.artframe_studio.async_unload_entry", return_value=True),
    ):
        yield


@pytest.fixture
def platforms() -> Iterator[None]:
    """Entity platforms are not under test here, so skip forwarding to them."""
    with (
        patch(
            "homeassistant.config_entries.ConfigEntries.async_forward_entry_setups",
            new=AsyncMock(),
        ),
        patch(
            "homeassistant.config_entries.ConfigEntries.async_unload_platforms",
            new=AsyncMock(return_value=True),
        ),
    ):
        yield


@pytest.fixture
def scheduler_share(monkeypatch: pytest.MonkeyPatch) -> None:
    """The shared scheduler fake lacks set_share; record it the way the real one stores it."""

    def set_share(self: FakeScheduler, share: int) -> None:
        self.daily_share = share

    monkeypatch.setattr(FakeScheduler, "set_share", set_share, raising=False)


async def _submit(hass: HomeAssistant, flow_id: str, data: dict[str, Any] | None) -> Any:
    result = await hass.config_entries.flow.async_configure(flow_id, data)
    while result["type"] is FlowResultType.SHOW_PROGRESS:
        await hass.async_block_till_done()
        result = await hass.config_entries.flow.async_configure(flow_id)
    return result


async def _options_submit(hass: HomeAssistant, flow_id: str, data: dict[str, Any] | None) -> Any:
    result = await hass.config_entries.options.async_configure(flow_id, data)
    while result["type"] is FlowResultType.SHOW_PROGRESS:
        await hass.async_block_till_done()
        result = await hass.config_entries.options.async_configure(flow_id)
    return result


def _user_input(token: str, secret: str, share: Any) -> dict[str, Any]:
    advanced = {} if share is ABSENT else {CONF_DAILY_SHARE: share}
    return {CONF_TOKEN: token, CONF_SECRET: secret, "advanced": advanced}


def _suggested(result: Any) -> dict[str, Any]:
    """Suggested values of a form, sections flattened."""
    out: dict[str, Any] = {}
    fields: Any = probatio.to_field_list(
        result["data_schema"], custom_serializer=cv.custom_serializer
    )
    for field in fields:
        for inner in field.get("schema", [field]):
            out[inner["name"]] = inner.get("description", {}).get("suggested_value")
    return out


def _shape(result: Any) -> str:
    if result is None:
        return "None"
    return f"{result['type']}/{result.get('step_id')}/{result.get('reason')}/{result.get('errors')}"


async def _cleanup(hass: HomeAssistant) -> None:
    for flow in hass.config_entries.flow.async_progress_by_handler(DOMAIN):
        hass.config_entries.flow.async_abort(flow["flow_id"])
    for entry in hass.config_entries.async_entries(DOMAIN):
        await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()


async def _run_setup_row(
    hass: HomeAssistant, m: AiohttpClientMocker, c: str, s: Any, f: str, a: str, w: str
) -> list[str]:
    """Drive one setup combination end to end and return every deviation from the oracle."""
    row = f"C={c} S={s!r} F={f} A={a} W={w}"
    problems: list[str] = []
    devices = F_DEVICES[f]
    token, secret = W_INPUT[w]
    share = s
    login = AsyncMock(side_effect=A_LOGIN_EFFECT.get(a))
    with (
        patch(f"{APP}.login", new=login),
        patch(f"{APP}.list_album", new=AsyncMock(return_value=[])),
    ):
        result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
        if result["type"] is not FlowResultType.FORM or result["step_id"] != "user":
            return [f"{row}: start {_shape(result)}"]
        flow_id = result["flow_id"]
        _mock_cloud(m, c, devices)

        # 1. A share outside 1000..9500 or off the 100 step is refused before any request.
        if not _share_valid(share):
            refused = False
            try:
                result = await _submit(hass, flow_id, _user_input(token, secret, share))
            except InvalidData:
                refused = True
            else:
                refused = (
                    result["type"] is FlowResultType.FORM
                    and result["step_id"] == "user"
                    and result["errors"] == {"base": "share_out_of_range"}
                )
            if m.mock_calls:
                problems.append(f"{row}: refused share reached the network")
            if not refused:
                await _cleanup(hass)
                return [*problems, f"{row}: share not refused: {_shape(result)}"]
            share = RECOVERY_SHARE

        # 2. A whitespace-only token is a form error before the network.
        if w == "blank":
            result = await _submit(hass, flow_id, _user_input(token, secret, share))
            if (
                m.mock_calls
                or result["type"] is not FlowResultType.FORM
                or result["step_id"] != "user"
                or not result["errors"]
            ):
                await _cleanup(hass)
                return [
                    *problems,
                    f"{row}: blank token {_shape(result)}, {len(m.mock_calls)} calls",
                ]
            token = TOKEN_A

        # 3. A credential error keeps the form, the key and the share.
        if c != "ok":
            result = await _submit(hass, flow_id, _user_input(token, secret, share))
            if (
                result["type"] is not FlowResultType.FORM
                or result["step_id"] != "user"
                or result["errors"] != {"base": c}
            ):
                await _cleanup(hass)
                return [*problems, f"{row}: credential error {_shape(result)}"]
            if c == "clock_skew":
                minutes = result["description_placeholders"].get("skew_minutes")
                if minutes != str(SKEW_MINUTES):
                    problems.append(f"{row}: skew_minutes {minutes!r}")
            expected_share = RECOVERY_SHARE if share is ABSENT else share
            if _suggested(result).get(CONF_DAILY_SHARE) != expected_share:
                problems.append(f"{row}: share not kept: {_suggested(result)}")
            _mock_cloud(m, "ok", devices)

        # 4. Correct credentials: frames or the no-frames menu.
        result = await _submit(hass, flow_id, _user_input(token, secret, share))
        sent = set(_sent_tokens(m))
        if sent != {TOKEN_A}:
            problems.append(f"{row}: sent tokens {sent}")
        frames = F_FRAMES[f]
        if not frames:
            if result["type"] is not FlowResultType.MENU or result["step_id"] != "no_frames":
                await _cleanup(hass)
                return [*problems, f"{row}: expected no_frames, got {_shape(result)}"]
            if result["menu_options"] != ["rescan", "finish"]:
                problems.append(f"{row}: no_frames options {result['menu_options']}")
            other = result["description_placeholders"].get("other_devices")
            if other != _other_text(F_OTHER[f]):
                problems.append(f"{row}: other devices {other!r}")
            if a == "later":
                # Rescan once: the account is still empty, so the same menu comes back.
                result = await _submit(hass, flow_id, {"next_step_id": "rescan"})
                if result["step_id"] != "no_frames":
                    problems.append(f"{row}: rescan {_shape(result)}")
            result = await _submit(hass, flow_id, {"next_step_id": "finish"})
            app_stored = False
        else:
            if result["type"] is not FlowResultType.FORM or result["step_id"] != "frames":
                await _cleanup(hass)
                return [*problems, f"{row}: expected frames, got {_shape(result)}"]
            placeholders = result["description_placeholders"]
            problems += [
                f"{row}: {p}" for p in _check_frame_list(placeholders["frame_list"], frames)
            ]
            if placeholders.get("other_devices") != _other_text(F_OTHER[f]):
                problems.append(f"{row}: other devices {placeholders.get('other_devices')!r}")
            result = await _submit(hass, flow_id, {})
            if result["type"] is not FlowResultType.MENU or result["menu_options"] != [
                "app_login",
                "finish",
            ]:
                await _cleanup(hass)
                return [*problems, f"{row}: app_account menu {_shape(result)}"]
            result, app_stored, app_problems = await _run_app(hass, flow_id, a, frames, login)
            problems += [f"{row}: {p}" for p in app_problems]

        # 5. Exactly one entry with stripped credentials and the chosen share.
        if result["type"] is not FlowResultType.CREATE_ENTRY:
            await _cleanup(hass)
            return [*problems, f"{row}: no entry: {_shape(result)}"]
        entries = hass.config_entries.async_entries(DOMAIN)
        expected_options: dict[str, Any] = {
            CONF_DAILY_SHARE: RECOVERY_SHARE if share is ABSENT else share
        }
        if app_stored:
            expected_options |= {CONF_APP_EMAIL: EMAIL}
        if len(entries) != 1:
            problems.append(f"{row}: {len(entries)} entries")
        else:
            entry = entries[0]
            if dict(entry.data) != {CONF_TOKEN: TOKEN_A, CONF_SECRET: SECRET_A}:
                problems.append(f"{row}: data {dict(entry.data)}")
            if dict(entry.options) != expected_options:
                problems.append(f"{row}: options {dict(entry.options)} != {expected_options}")
            if entry.unique_id != _uid(TOKEN_A):
                problems.append(f"{row}: unique_id {entry.unique_id}")
    await _cleanup(hass)
    return problems


async def _run_app(
    hass: HomeAssistant,
    flow_id: str,
    a: str,
    frames: list[tuple[str, int | None, str]],
    login: AsyncMock,
) -> tuple[Any, bool, list[str]]:
    """Walk the optional app step for outcome `a`; return the final result and whether stored."""
    problems: list[str] = []
    if a == "later":
        return await _submit(hass, flow_id, {"next_step_id": "finish"}), False, problems
    result = await _submit(hass, flow_id, {"next_step_id": "app_login"})
    if result["type"] is not FlowResultType.FORM or result["step_id"] != "app_login":
        return result, False, [f"app_login form {_shape(result)}"]
    data = {
        "email_only": {CONF_APP_EMAIL: EMAIL},
        "password_only": {CONF_APP_PASSWORD: PASSWORD},
    }.get(a, {CONF_APP_EMAIL: EMAIL, CONF_APP_PASSWORD: PASSWORD})
    result = await _submit(hass, flow_id, data)
    if a == "ok":
        if result["step_id"] != "app_done":
            return result, False, [f"app ok {_shape(result)}"]
        placeholders = result["description_placeholders"]
        if placeholders.get("app_email") != EMAIL:
            problems.append(f"app_email {placeholders.get('app_email')!r}")
        if len(placeholders["album_list"].splitlines()) != len(frames):
            problems.append(f"album list {placeholders['album_list']!r}")
        return await _submit(hass, flow_id, {}), True, problems
    if result["step_id"] != "app_login" or result["errors"] != {"base": A_KEY[a]}:
        problems.append(f"app error {_shape(result)}")
    if a in ("email_only", "password_only") and login.await_count:
        problems.append("incomplete app login reached the network")
    # Finish without the app: both fields empty.
    return await _submit(hass, flow_id, {}), False, problems


# ------------------------------------------------------------------ C x S (48)


CS_CASES = [pytest.param(c, s, id=f"{c}-{s}") for c in C_VALUES for s in S_VALUES]


def test_cs_table_size() -> None:
    assert len(CS_CASES) == 48


@pytest.mark.parametrize(("c", "s"), CS_CASES)
async def test_credentials_x_share(
    hass: HomeAssistant, flows_only: None, aioclient_mock: AiohttpClientMocker, c: str, s: Any
) -> None:
    assert await _run_setup_row(hass, aioclient_mock, c, s, "gen1", "later", "around") == []


# ------------------------------------------------------------------ F x A (32)

FA_CASES = [(f, a) for f in F_VALUES for a in A_VALUES]


@pytest.mark.parametrize(("f", "a"), FA_CASES)
async def test_frames_x_app(
    hass: HomeAssistant, flows_only: None, aioclient_mock: AiohttpClientMocker, f: str, a: str
) -> None:
    assert len(FA_CASES) == 32
    assert await _run_setup_row(hass, aioclient_mock, "ok", ABSENT, f, a, "none") == []


# ------------------------------------------------------------------ 3-wise C, S, F, A, W

FACTORS: dict[str, list[Any]] = {
    "C": C_VALUES,
    "S": S_VALUES,
    "F": F_VALUES,
    "A": A_VALUES,
    "W": W_VALUES,
}
ROWS = covering(FACTORS, strength=3)
ROWS_STEP = [r for r in ROWS if r["S"] == 5050]
ROWS_BLANK = [r for r in ROWS if r["S"] != 5050 and r["W"] == "blank"]
ROWS_CLEAN = [r for r in ROWS if r["S"] != 5050 and r["W"] != "blank"]


def test_three_wise_covers_every_triple() -> None:
    assert missing(FACTORS, ROWS, strength=3) == []
    assert len(ROWS_CLEAN) + len(ROWS_BLANK) + len(ROWS_STEP) == len(ROWS)


async def _run_rows(
    hass: HomeAssistant, m: AiohttpClientMocker, rows: list[dict[str, Any]]
) -> list[str]:
    mismatches: list[str] = []
    for r in rows:
        mismatches += await _run_setup_row(hass, m, r["C"], r["S"], r["F"], r["A"], r["W"])
    return mismatches


async def test_three_wise(
    hass: HomeAssistant, flows_only: None, aioclient_mock: AiohttpClientMocker
) -> None:
    assert await _run_rows(hass, aioclient_mock, ROWS_CLEAN) == []


async def test_three_wise_blank_token(
    hass: HomeAssistant, flows_only: None, aioclient_mock: AiohttpClientMocker
) -> None:
    assert await _run_rows(hass, aioclient_mock, ROWS_BLANK) == []


async def test_three_wise_off_step_share(
    hass: HomeAssistant, flows_only: None, aioclient_mock: AiohttpClientMocker
) -> None:
    assert await _run_rows(hass, aioclient_mock, ROWS_STEP) == []


async def test_whitespace_only_token_is_refused_before_the_network(
    hass: HomeAssistant, flows_only: None, aioclient_mock: AiohttpClientMocker
) -> None:
    assert await _run_setup_row(hass, aioclient_mock, "ok", ABSENT, "gen1", "later", "blank") == []


async def test_app_step_both_fields_empty_finishes_without_app(
    hass: HomeAssistant, flows_only: None, aioclient_mock: AiohttpClientMocker
) -> None:
    _mock_cloud(aioclient_mock, "ok", F_DEVICES["gen1"])
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    flow_id = result["flow_id"]
    await _submit(hass, flow_id, _user_input(TOKEN_A, SECRET_A, ABSENT))
    await _submit(hass, flow_id, {})
    await _submit(hass, flow_id, {"next_step_id": "app_login"})
    result = await _submit(hass, flow_id, {CONF_APP_EMAIL: "", CONF_APP_PASSWORD: ""})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert dict(hass.config_entries.async_entries(DOMAIN)[0].options) == {CONF_DAILY_SHARE: 5000}


# ------------------------------------------------------------------ second account


async def test_second_account_is_refused_before_the_token_form(
    hass: HomeAssistant, flows_only: None, aioclient_mock: AiohttpClientMocker
) -> None:
    MockConfigEntry(domain=DOMAIN, data={CONF_TOKEN: TOKEN_B}, unique_id=_uid(TOKEN_B)).add_to_hass(
        hass
    )
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "single_instance_allowed"
    assert aioclient_mock.mock_calls == []


async def test_ignored_entry_does_not_block_setup(
    hass: HomeAssistant, flows_only: None, aioclient_mock: AiohttpClientMocker
) -> None:
    MockConfigEntry(
        domain=DOMAIN, data={}, unique_id=_uid(TOKEN_B), source=SOURCE_IGNORE
    ).add_to_hass(hass)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] is FlowResultType.FORM and result["step_id"] == "user"
    _mock_cloud(aioclient_mock, "ok", F_DEVICES["gen1"])
    result = await _submit(hass, result["flow_id"], _user_input(TOKEN_A, SECRET_A, ABSENT))
    assert result["step_id"] == "frames"


# ------------------------------------------------------------------ reauth and reconfigure (16)

RR_OUTCOMES = [
    "same_account",
    "new_token_same_frames",
    "other_configured",
    "new_unconfigured",
    "invalid_auth",
    "clock_skew",
    "rate_limited",
    "cannot_connect",
    "unknown",
]
RR_CASES = [
    pytest.param(source, outcome, id=f"{source}-{outcome}")
    for source in ("reauth", "reconfigure")
    for outcome in RR_OUTCOMES
]
# A frame the entry has set up that the other account (TOKEN_C) does not list.
KNOWN_ELSEWHERE = "AF00000000A1"


def test_reauth_reconfigure_table_size() -> None:
    assert len(RR_CASES) == 18


@pytest.mark.parametrize(("source", "outcome"), RR_CASES)
async def test_reauth_and_reconfigure(
    hass: HomeAssistant,
    flows_only: None,
    aioclient_mock: AiohttpClientMocker,
    source: str,
    outcome: str,
) -> None:
    old = {CONF_TOKEN: TOKEN_A, CONF_SECRET: SECRET_A}
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="SwitchBot Art Frames",
        data=old,
        options={CONF_DAILY_SHARE: 5000},
        unique_id=_uid(TOKEN_A),
    )
    entry.add_to_hass(hass)
    # The frame the entry knows: listed by its own account, missing in the other one.
    known = KNOWN_ELSEWHERE if outcome == "new_unconfigured" else GEN1["deviceId"]
    registry = dr.async_get(hass)
    registry.async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={(DOMAIN, entry.entry_id)}, name="Service"
    )
    registry.async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={(DOMAIN, known)}, name="Flur [oben]"
    )
    other = MockConfigEntry(
        domain=DOMAIN, data={CONF_TOKEN: TOKEN_B, CONF_SECRET: SECRET_B}, unique_id=_uid(TOKEN_B)
    )
    other.add_to_hass(hass)
    if source == "reauth":
        result = await entry.start_reauth_flow(hass)
        step = "reauth_confirm"
    else:
        result = await entry.start_reconfigure_flow(hass)
        step = "reconfigure"
    assert result["step_id"] == step
    new_input = {
        "same_account": {CONF_TOKEN: f" {TOKEN_A} ", CONF_SECRET: "sec-test-a2\n"},
        "new_token_same_frames": {CONF_TOKEN: TOKEN_C, CONF_SECRET: SECRET_C},
        "other_configured": {CONF_TOKEN: TOKEN_B, CONF_SECRET: SECRET_B},
        "new_unconfigured": {CONF_TOKEN: TOKEN_C, CONF_SECRET: SECRET_C},
    }.get(outcome, {CONF_TOKEN: TOKEN_A, CONF_SECRET: "sec-test-a2"})
    cloud = outcome if outcome in C_VALUES else "ok"
    _mock_cloud(aioclient_mock, cloud, F_DEVICES["gen1"])
    result = await _submit(hass, result["flow_id"], new_input)

    if outcome == "same_account":
        assert result["type"] is FlowResultType.ABORT
        assert result["reason"] == f"{source}_successful"
        assert dict(entry.data) == {CONF_TOKEN: TOKEN_A, CONF_SECRET: "sec-test-a2"}
        assert entry.unique_id == _uid(TOKEN_A)
    elif outcome == "new_token_same_frames":
        # A sign out and in makes a new token for the same account: saved without asking.
        assert result["type"] is FlowResultType.ABORT
        assert result["reason"] == f"{source}_successful"
        assert dict(entry.data) == {CONF_TOKEN: TOKEN_C, CONF_SECRET: SECRET_C}
        assert entry.unique_id == _uid(TOKEN_C)
    elif outcome == "other_configured":
        assert result["type"] is FlowResultType.ABORT
        assert result["reason"] == "already_configured"
        assert dict(entry.data) == old
    elif outcome == "new_unconfigured":
        # Another account: asked first, with the frames that would be lost, nothing saved yet.
        assert result["type"] is FlowResultType.MENU and result["step_id"] == "other_account"
        assert result["menu_options"] == ["save", "retry"]
        assert result["description_placeholders"]["known_frames"] == "- **Flur \\[oben\\]**"
        assert dict(entry.data) == old
        # Back: the form again, the other account's token is not kept.
        result = await _submit(hass, result["flow_id"], {"next_step_id": "retry"})
        assert result["type"] is FlowResultType.FORM and result["step_id"] == step
        assert dict(entry.data) == old and entry.unique_id == _uid(TOKEN_A)
        # Same token again, then confirmed: the entry switches accounts.
        result = await _submit(hass, result["flow_id"], new_input)
        assert result["step_id"] == "other_account"
        result = await _submit(hass, result["flow_id"], {"next_step_id": "save"})
        assert result["type"] is FlowResultType.ABORT
        assert result["reason"] == f"{source}_successful"
        assert dict(entry.data) == {CONF_TOKEN: TOKEN_C, CONF_SECRET: SECRET_C}
        assert entry.unique_id == _uid(TOKEN_C)
    else:
        assert result["type"] is FlowResultType.FORM and result["step_id"] == step
        assert result["errors"] == {"base": outcome}
        if outcome == "clock_skew":
            assert result["description_placeholders"]["skew_minutes"] == str(SKEW_MINUTES)
        assert dict(entry.data) == old
        # Recovery on the same form.
        _mock_cloud(aioclient_mock, "ok", F_DEVICES["gen1"])
        result = await _submit(hass, result["flow_id"], new_input)
        assert result["type"] is FlowResultType.ABORT
        assert result["reason"] == f"{source}_successful"
    # Only the device list is read: no frame status during the check.
    assert all(call[1].path.endswith("/devices") for call in aioclient_mock.mock_calls)


# ------------------------------------------------------------------ options


@pytest.mark.parametrize(
    ("options", "menu", "step"),
    [
        ({}, ["app_login", "daily_share"], "init"),
        ({CONF_APP_EMAIL: ""}, ["app_login", "daily_share"], "init"),
        ({CONF_APP_EMAIL: EMAIL, CONF_APP_PASSWORD: PASSWORD}, None, "init_app"),
    ],
)
async def test_options_menu(
    hass: HomeAssistant,
    flows_only: None,
    options: dict[str, Any],
    menu: list[str] | None,
    step: str,
) -> None:
    entry = make_entry(**options)
    entry.add_to_hass(hass)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.MENU and result["step_id"] == step
    options_offered = result["menu_options"]
    assert ("app_disconnect" in options_offered) is (step == "init_app")
    if menu is not None:
        assert options_offered == menu


def _state(entry: Any) -> ConfigEntryState:
    state: ConfigEntryState = entry.state
    return state


async def _loaded_entry(hass: HomeAssistant, m: AiohttpClientMocker, **options: Any) -> Any:
    m.get(DEVICES_URL, json=load_fixture("openapi_devices.json"))
    entry = make_entry(**options)
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.LOADED
    return entry


OPTION_SHARES: list[Any] = [1000, 5000, 9500, 999, 9501, "abc"]


async def test_options_daily_share(
    hass: HomeAssistant,
    spy: Spy,
    config_dir: Path,
    platforms: None,
    scheduler_share: None,
    aioclient_mock: AiohttpClientMocker,
) -> None:
    entry = await _loaded_entry(hass, aioclient_mock, **{CONF_DAILY_SHARE: 4000})
    mismatches: list[str] = []
    current = 4000
    for value in OPTION_SHARES:
        result: Any = await hass.config_entries.options.async_init(entry.entry_id)
        flow_id = result["flow_id"]
        result = await _options_submit(hass, flow_id, {"next_step_id": "daily_share"})
        if _suggested(result).get(CONF_DAILY_SHARE) != current:
            mismatches.append(f"{value!r}: suggested {_suggested(result)}")
        try:
            result = await _options_submit(hass, flow_id, {CONF_DAILY_SHARE: value})
        except InvalidData:
            result = None
        await hass.async_block_till_done()
        if _share_valid(value):
            current = value
            if result is None or result["type"] is not FlowResultType.CREATE_ENTRY:
                mismatches.append(f"{value!r}: not saved {_shape(result)}")
        else:
            # Refused: by the schema ("abc") or with the translated range error.
            if result is not None and result["errors"] != {CONF_DAILY_SHARE: "share_out_of_range"}:
                mismatches.append(f"{value!r}: errors {result['errors']}")
            hass.config_entries.options.async_abort(flow_id)
        runtime = entry.runtime_data
        observed = (
            entry.options.get(CONF_DAILY_SHARE),
            runtime.daily_share,
            runtime.limiter.usage_snapshot()["share"],
            spy.scheduler.daily_share if spy.scheduler else None,
        )
        if observed != (current,) * 4:
            mismatches.append(f"{value!r}: options/runtime/limiter/scheduler {observed}")
        if entry.state is not ConfigEntryState.LOADED:
            mismatches.append(f"{value!r}: state {entry.state}")
    assert mismatches == []


async def test_options_daily_share_off_step_is_refused(
    hass: HomeAssistant, flows_only: None
) -> None:
    entry = make_entry(**{CONF_DAILY_SHARE: 5000})
    entry.add_to_hass(hass)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await _options_submit(hass, result["flow_id"], {"next_step_id": "daily_share"})
    result = await _options_submit(hass, result["flow_id"], {CONF_DAILY_SHARE: 5050})
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {CONF_DAILY_SHARE: "share_out_of_range"}
    assert entry.options[CONF_DAILY_SHARE] == 5000


@pytest.mark.parametrize("a", A_VALUES)
async def test_options_app_login(
    hass: HomeAssistant,
    spy: Spy,
    config_dir: Path,
    platforms: None,
    aioclient_mock: AiohttpClientMocker,
    a: str,
) -> None:
    entry = await _loaded_entry(hass, aioclient_mock, **{CONF_DAILY_SHARE: 5000})
    runtime = entry.runtime_data
    login = AsyncMock(side_effect=A_LOGIN_EFFECT.get(a))

    async def fake_login(client: Any) -> None:
        await login()
        # A real login leaves token data behind; the reloaded entry works from it.
        client._set_tokens({"access_token": "fake-access", "refresh_token": "fake-refresh"})

    with patch(f"{APP}.login", new=fake_login):
        result: Any = await hass.config_entries.options.async_init(entry.entry_id)
        result = await _options_submit(hass, result["flow_id"], {"next_step_id": "app_login"})
        assert result["step_id"] == "app_login"
        data = {
            "email_only": {CONF_APP_EMAIL: EMAIL},
            "password_only": {CONF_APP_PASSWORD: PASSWORD},
        }.get(a, {CONF_APP_EMAIL: f" {EMAIL} ", CONF_APP_PASSWORD: PASSWORD})
        if a == "later":
            hass.config_entries.options.async_abort(result["flow_id"])
            result = None
        elif a in ("email_only", "password_only"):
            try:
                result = await _options_submit(hass, result["flow_id"], data)
            except InvalidData:
                result = None  # refused by the schema: both fields are required here
            else:
                assert result["errors"] == {"base": "app_incomplete"}
        else:
            result = await _options_submit(hass, result["flow_id"], data)
        await hass.async_block_till_done()

        assert entry.state is ConfigEntryState.LOADED
        if a == "ok":
            assert result["type"] is FlowResultType.CREATE_ENTRY
            assert dict(entry.options) == {
                CONF_DAILY_SHARE: 5000,
                CONF_APP_EMAIL: EMAIL,
            }
            # A new app account reloads the entry, which now has an app client.
            assert entry.runtime_data is not runtime
            assert entry.runtime_data.app is not None
        else:
            if a in A_KEY and a not in ("email_only", "password_only"):
                assert result["step_id"] == "app_login"
                assert result["errors"] == {"base": A_KEY[a]}
            assert dict(entry.options) == {CONF_DAILY_SHARE: 5000}
            assert entry.runtime_data is runtime
            assert set(runtime.frames) == {
                "AA0000000001",
                "AA0000000002",
                "AA0000000003",
                "AA0000000004",
            }
            assert len(runtime.coordinators) == 4
    if a in ("email_only", "password_only", "later"):
        assert login.await_count == 0


async def test_options_app_disconnect(
    hass: HomeAssistant,
    spy: Spy,
    config_dir: Path,
    platforms: None,
    aioclient_mock: AiohttpClientMocker,
) -> None:
    with patch(f"{APP}.login", new=AsyncMock()):
        entry = await _loaded_entry(
            hass,
            aioclient_mock,
            **{CONF_DAILY_SHARE: 5000, CONF_APP_EMAIL: EMAIL, CONF_APP_PASSWORD: PASSWORD},
        )
    assert entry.runtime_data.app is not None
    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await _options_submit(hass, result["flow_id"], {"next_step_id": "app_disconnect"})
    assert result["description_placeholders"]["app_email"] == EMAIL
    result = await _options_submit(hass, result["flow_id"], {})
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert dict(entry.options) == {CONF_DAILY_SHARE: 5000}
    assert entry.state is ConfigEntryState.LOADED
    assert entry.runtime_data.app is None


# ------------------------------------------------------------------ repair fix flow (5)

REPAIR_CASES = [
    pytest.param("ok", None, None, id="ok"),
    pytest.param("invalid", ApiAuthError("no"), "app_invalid_auth", id="app_invalid_auth"),
    pytest.param(
        "cannot_connect", ApiUnavailableError("down"), "app_cannot_connect", id="app_cannot_connect"
    ),
    pytest.param(
        "two_factor",
        ApiTwoFactorError("code"),
        "app_two_factor",
        id="two_factor",
    ),
    pytest.param(
        "unknown",
        RuntimeError("boom"),
        "unknown",
        id="unexpected",
    ),
]


@pytest.mark.parametrize(("outcome", "error", "key"), REPAIR_CASES)
async def test_repair_fix_flow(
    hass: HomeAssistant,
    hass_client: Any,
    spy: Spy,
    config_dir: Path,
    platforms: None,
    aioclient_mock: AiohttpClientMocker,
    outcome: str,
    error: Exception | None,
    key: str | None,
) -> None:
    old = {CONF_APP_EMAIL: EMAIL, CONF_APP_PASSWORD: "old"}
    with patch(f"{APP}.login", new=AsyncMock(side_effect=ApiAuthError("bad"))):
        entry = await _loaded_entry(hass, aioclient_mock, **old)
    issue_id = f"app_auth_failed_{entry.entry_id}"
    assert ir.async_get(hass).async_get_issue(DOMAIN, issue_id) is not None
    assert await async_setup_component(hass, "repairs", {})
    client = await hass_client()
    flow = await start_repair_fix_flow(client, DOMAIN, issue_id)
    assert flow["step_id"] == "login"
    with patch(f"{APP}.login", new=AsyncMock(side_effect=error)):
        flow = await process_repair_fix_flow(
            client, flow["flow_id"], {CONF_APP_EMAIL: EMAIL, CONF_APP_PASSWORD: "new"}
        )
        await hass.async_block_till_done()
    issue = ir.async_get(hass).async_get_issue(DOMAIN, issue_id)
    if outcome == "ok":
        assert flow["type"] == "create_entry"
        assert CONF_APP_PASSWORD not in entry.options
        assert issue is None
        assert entry.state is ConfigEntryState.LOADED
    else:
        assert flow["type"] == "form" and flow["step_id"] == "login"
        assert flow["errors"] == {"base": key}
        assert CONF_APP_PASSWORD not in entry.options
        assert issue is not None


# ------------------------------------------------------------------ setup lifecycle (15)

OPENAPI_OUTCOMES = ["ok", "invalid_auth", "clock_skew", "unreachable", "budget"]
APP_SETUPS = ["none", "ok", "fails"]
LIFECYCLE = [(o, a) for o in OPENAPI_OUTCOMES for a in APP_SETUPS]


@pytest.mark.parametrize(("openapi", "app"), LIFECYCLE)
async def test_setup_lifecycle(
    hass: HomeAssistant,
    spy: Spy,
    config_dir: Path,
    platforms: None,
    aioclient_mock: AiohttpClientMocker,
    openapi: str,
    app: str,
) -> None:
    assert len(LIFECYCLE) == 15
    cloud = {"unreachable": "cannot_connect", "budget": "rate_limited"}.get(openapi, openapi)
    _mock_cloud(aioclient_mock, cloud, F_DEVICES["gen1"])
    options: dict[str, Any] = {CONF_DAILY_SHARE: 5000}
    if app != "none":
        options |= {CONF_APP_EMAIL: EMAIL, CONF_APP_PASSWORD: PASSWORD}
    effect = ApiAuthError("bad") if app == "fails" else None
    entry = make_entry(**options)
    entry.add_to_hass(hass)
    with patch(f"{APP}.login", new=AsyncMock(side_effect=effect)):
        await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
    registry = ir.async_get(hass)
    reauths = [
        f
        for f in hass.config_entries.flow.async_progress_by_handler(DOMAIN)
        if f["context"]["source"] == "reauth"
    ]
    app_issue = registry.async_get_issue(DOMAIN, f"app_auth_failed_{entry.entry_id}")
    skew_issue = registry.async_get_issue(DOMAIN, "clock_skew")
    expected_state = {
        "ok": ConfigEntryState.LOADED,
        "invalid_auth": ConfigEntryState.SETUP_ERROR,
        "clock_skew": ConfigEntryState.SETUP_RETRY,
        "unreachable": ConfigEntryState.SETUP_RETRY,
        "budget": ConfigEntryState.SETUP_RETRY,
    }[openapi]
    assert entry.state is expected_state
    # A rejected app login opens its own reauth flow (the password is asked once).
    assert len(reauths) == (
        1 if openapi == "invalid_auth" or (openapi == "ok" and app == "fails") else 0
    )
    assert (skew_issue is not None) is (openapi == "clock_skew")
    if skew_issue is not None:
        assert {
            k: v
            for k, v in skew_issue.translation_placeholders.items()
            if not k.startswith("help_")
        } == {"skew_minutes": str(SKEW_MINUTES)}
    if openapi == "ok":
        runtime = entry.runtime_data
        assert set(runtime.frames) == {GEN1["deviceId"]}
        assert (runtime.app is not None) is (app == "ok")
        assert (app_issue is not None) is (app == "fails")
        if app_issue is not None:
            assert app_issue.is_fixable
    else:
        assert app_issue is None
        assert spy.active == 0


async def test_401_after_heavy_use_at_setup_is_a_budget_error(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    spy: Spy,
    config_dir: Path,
    platforms: None,
    aioclient_mock: AiohttpClientMocker,
) -> None:
    # 4 200 of a 5 000 share used today (heavy, still below share minus reserve).
    hass_storage["artframe_studio.limiter"] = {
        "version": 1,
        "key": "artframe_studio.limiter",
        "data": {
            "day": dt_util.now().date().isoformat(),
            "used": 4200,
            "share": 5000,
            "by_kind": {"status": 4200, "command": 0, "confirm": 0},
        },
    }
    _mock_cloud(aioclient_mock, "invalid_auth", F_DEVICES["gen1"])
    entry = make_entry(**{CONF_DAILY_SHARE: 5000})
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert hass.config_entries.flow.async_progress_by_handler(DOMAIN) == []
    assert entry.state is ConfigEntryState.SETUP_RETRY


async def test_unload_reload_twice_and_remove_keeps_library(
    hass: HomeAssistant,
    spy: Spy,
    config_dir: Path,
    platforms: None,
    aioclient_mock: AiohttpClientMocker,
) -> None:
    with patch(f"{APP}.login", new=AsyncMock()):
        entry = await _loaded_entry(
            hass, aioclient_mock, **{CONF_APP_EMAIL: EMAIL, CONF_APP_PASSWORD: PASSWORD}
        )
        workers = spy.active
        assert workers == 4 + 4 + 1  # coordinators, queues, scheduler
        services = set(hass.services.async_services_for_domain(DOMAIN))
        for _ in range(2):
            assert await hass.config_entries.async_unload(entry.entry_id)
            await hass.async_block_till_done()
            assert _state(entry) is ConfigEntryState.NOT_LOADED
            assert spy.active == 0
            assert await hass.config_entries.async_setup(entry.entry_id)
            await hass.async_block_till_done()
            assert spy.active == workers
            await hass.config_entries.async_reload(entry.entry_id)
            await hass.async_block_till_done()
            assert _state(entry) is ConfigEntryState.LOADED
            assert spy.active == workers
    assert spy.domain_setups == {"panel": 1}
    assert set(hass.services.async_services_for_domain(DOMAIN)) == services

    kept = config_dir / "artframe_studio" / "library" / "keep.txt"
    kept.parent.mkdir(parents=True, exist_ok=True)
    kept.write_text("image", encoding="utf-8")
    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert kept.read_text(encoding="utf-8") == "image"
    assert spy.active == 0
    issue = ir.async_get(hass).async_get_issue(DOMAIN, "library_retained_after_removal")
    assert issue is not None
    assert {
        k: v for k, v in issue.translation_placeholders.items() if not k.startswith("help_")
    } == {
        "path": str(config_dir / "artframe_studio"),
        "count": "0",
    }


async def test_entry_from_a_newer_version_does_not_load(
    hass: HomeAssistant,
    spy: Spy,
    config_dir: Path,
    platforms: None,
    aioclient_mock: AiohttpClientMocker,
) -> None:
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={CONF_TOKEN: TOKEN_A, CONF_SECRET: SECRET_A},
        unique_id=_uid(TOKEN_A),
        version=2,
    )
    entry.add_to_hass(hass)
    assert not await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.MIGRATION_ERROR
    assert aioclient_mock.mock_calls == []
    assert spy.active == 0
