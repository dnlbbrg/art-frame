"""Tests for the config, options, reauth and reconfigure flows."""

from __future__ import annotations

from collections.abc import Iterator
from email.utils import format_datetime
import hashlib
import json
from pathlib import Path
from typing import Any
from unittest.mock import ANY, AsyncMock, patch

from homeassistant.config_entries import SOURCE_IGNORE, ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import config_validation as cv
from homeassistant.loader import async_get_integration
from homeassistant.util import dt as dt_util
import probatio
import pytest
from pytest_homeassistant.common import MockConfigEntry
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.app import token_key
from custom_components.artframe_studio.api.errors import (
    ApiAuthError,
    ApiError,
    ApiTwoFactorError,
    ApiUnavailableError,
)
from custom_components.artframe_studio.config_flow import format_count
from custom_components.artframe_studio.const import (
    CONF_APP_EMAIL,
    CONF_APP_PASSWORD,
    CONF_DAILY_SHARE,
    CONF_SECRET,
    CONF_TOKEN,
    DOMAIN,
)
from custom_components.artframe_studio.discovery import async_discover
from custom_components.artframe_studio.models import AlbumEntry
from custom_components.artframe_studio.runtime import app_token_store
from tests.conftest import load_fixture
from tests.module_fakes import DEVICES_URL, SECRET, TOKEN, make_entry, mock_deps

__all__ = ["mock_deps"]

CREDS = {CONF_TOKEN: "new-token", CONF_SECRET: "new-secret"}
USER_INPUT = {CONF_TOKEN: TOKEN, CONF_SECRET: SECRET}
# What the dialog submits: the collapsed section arrives with its default.
FORM_INPUT = {**USER_INPUT, "advanced": {CONF_DAILY_SHARE: 5000}}
STATUS_URL = "https://api.switch-bot.com/v1.1/devices/{}/status"
FRAME_IDS = ("AA0000000003", "AA0000000001", "AA0000000002", "AA0000000004")
APP = "custom_components.artframe_studio.api.app.AppClient"
APP_LOGIN = {CONF_APP_EMAIL: "me@example.com", CONF_APP_PASSWORD: "pw"}
NO_FRAMES = {
    "statusCode": 100,
    "message": "success",
    "body": {
        "deviceList": [
            {"deviceId": "B1", "deviceName": "Hub", "deviceType": "Hub 2"},
            {"deviceId": "B2", "deviceName": "Plug", "deviceType": "Plug Mini (EU)"},
        ],
        "infraredRemoteList": [],
    },
}


def _fields(result: dict) -> list[dict[str, Any]]:
    return probatio.to_field_list(result["data_schema"], custom_serializer=cv.custom_serializer)


def _uid(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()[:16]


@pytest.fixture(autouse=True)
def no_entry_setup(mock_deps: None) -> Iterator[AsyncMock]:
    """The flows are tested on their own, not the setup they trigger."""
    with patch("custom_components.artframe_studio.async_setup_entry", return_value=True) as m:
        yield m


def _mock_account(m: AiohttpClientMocker, devices: Any = None, status: bool = True) -> None:
    m.clear_requests()
    m.get(DEVICES_URL, json=devices or load_fixture("openapi_devices.json"))
    for device_id in FRAME_IDS:
        if status:
            m.get(
                STATUS_URL.format(device_id), json=load_fixture(f"openapi_status_{device_id}.json")
            )
        else:
            m.get(STATUS_URL.format(device_id), status=503)


@pytest.fixture
def account(aioclient_mock: AiohttpClientMocker) -> AiohttpClientMocker:
    _mock_account(aioclient_mock)
    return aioclient_mock


async def _start(hass: HomeAssistant) -> dict:
    return await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})


async def _submit(hass: HomeAssistant, flow_id: str, data: dict | None = None) -> dict:
    """Submit a step; when it starts a progress task, wait for it and return the next step."""
    result = await hass.config_entries.flow.async_configure(flow_id, data)
    while result["type"] is FlowResultType.SHOW_PROGRESS:
        await hass.async_block_till_done()
        result = await hass.config_entries.flow.async_configure(flow_id)
    return result


async def _to_frames(hass: HomeAssistant) -> dict:
    result = await _start(hass)
    return await _submit(hass, result["flow_id"], FORM_INPUT)


async def _to_app_login(hass: HomeAssistant) -> dict:
    result = await _to_frames(hass)
    result = await _submit(hass, result["flow_id"], {})
    return await _submit(hass, result["flow_id"], {"next_step_id": "app_login"})


# ------------------------------------------------------------ welcome and token


async def test_user_form_explains_where_token_and_secret_are(hass: HomeAssistant) -> None:
    result = await _start(hass)
    assert result["type"] is FlowResultType.FORM and result["step_id"] == "user"
    assert result["errors"] == {}
    placeholders = result["description_placeholders"]
    assert placeholders["token_help_url"].startswith("https://support.switch-bot.com/")
    assert placeholders["logs_url"] == "/config/logs"
    fields = _fields(result)
    assert [field["name"] for field in fields] == [CONF_TOKEN, CONF_SECRET, "advanced"]
    assert fields[1]["selector"] == {
        "text": {"type": "password", "multiline": False, "multiple": False}
    }
    assert fields[2]["type"] == "expandable" and fields[2]["expanded"] is False


async def test_connect_step_shows_progress_while_checking(
    hass: HomeAssistant, account: AiohttpClientMocker
) -> None:
    result = await _start(hass)
    result = await hass.config_entries.flow.async_configure(result["flow_id"], FORM_INPUT)
    assert result["type"] is FlowResultType.SHOW_PROGRESS
    assert result["step_id"] == "connect"
    assert result["progress_action"] == "connecting"
    await hass.async_block_till_done()
    result = await hass.config_entries.flow.async_configure(result["flow_id"])
    assert result["type"] is FlowResultType.FORM and result["step_id"] == "frames"


async def test_full_user_flow_lists_frames_and_creates_entry(
    hass: HomeAssistant, account: AiohttpClientMocker
) -> None:
    result = await _to_frames(hass)
    assert result["step_id"] == "frames"
    frame_list = result["description_placeholders"]["frame_list"]
    assert frame_list.splitlines()[0] == (
        "- **Gen 2 Living Room** · AI Art Frame, 2nd generation · online · battery 84\u00a0%"
    )
    assert "- **Gen 1 Office** · AI Art Frame, 1st generation · online · battery 52\u00a0%" in (
        frame_list
    )
    assert len(frame_list.splitlines()) == 4
    assert result["description_placeholders"]["other_devices"] == ""

    result = await _submit(hass, result["flow_id"], {})
    assert result["type"] is FlowResultType.MENU and result["step_id"] == "app_account"
    assert result["menu_options"] == ["app_login", "finish"]

    result = await _submit(hass, result["flow_id"], {"next_step_id": "finish"})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["title"] == "SwitchBot Art Frames"
    assert result["data"] == USER_INPUT
    assert result["description_placeholders"] == {"panel_url": "/artframe-studio"}
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    assert entry.unique_id == _uid(TOKEN)
    assert entry.options == {CONF_DAILY_SHARE: 5000}


async def test_advanced_section_sets_daily_share_and_input_is_trimmed(
    hass: HomeAssistant, account: AiohttpClientMocker
) -> None:
    result = await _start(hass)
    result = await _submit(
        hass,
        result["flow_id"],
        {
            CONF_TOKEN: f"  {TOKEN}\n",
            CONF_SECRET: f"{SECRET} ",
            "advanced": {CONF_DAILY_SHARE: 7000},
        },
    )
    result = await _submit(hass, result["flow_id"], {})
    result = await _submit(hass, result["flow_id"], {"next_step_id": "finish"})
    assert result["data"] == USER_INPUT
    assert hass.config_entries.async_entries(DOMAIN)[0].options == {CONF_DAILY_SHARE: 7000}


async def test_unreadable_frame_status_still_lists_the_frame(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    _mock_account(aioclient_mock, status=False)
    result = await _to_frames(hass)
    assert result["step_id"] == "frames"
    assert (
        "- **Gen 1 Hallway** · AI Art Frame, 1st generation · status not readable right now"
        in result["description_placeholders"]["frame_list"]
    )


async def test_frame_names_are_escaped_and_other_devices_counted(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    devices = load_fixture("openapi_devices.json")
    devices["body"]["deviceList"][0]["deviceName"] = "Büro *links*"
    devices["body"]["deviceList"] += NO_FRAMES["body"]["deviceList"]
    _mock_account(aioclient_mock, devices)
    result = await _to_frames(hass)
    placeholders = result["description_placeholders"]
    assert "- **Büro \\*links\\*** ·" in placeholders["frame_list"]
    assert placeholders["other_devices"] == "2 other SwitchBot devices are not used here."


@pytest.mark.parametrize(
    ("mock", "error"),
    [
        ({"status": 401}, "invalid_auth"),
        ({"status": 503}, "cannot_connect"),
        ({"status": 429}, "rate_limited"),
        ({"exc": TimeoutError()}, "cannot_connect"),
    ],
)
async def test_user_flow_errors_then_recovers(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, mock: dict, error: str
) -> None:
    aioclient_mock.get(DEVICES_URL, **mock)
    result = await _start(hass)
    result = await _submit(hass, result["flow_id"], FORM_INPUT)
    assert result["type"] is FlowResultType.FORM and result["step_id"] == "user"
    assert result["errors"] == {"base": error}
    _mock_account(aioclient_mock)
    result = await _submit(hass, result["flow_id"], FORM_INPUT)
    assert result["step_id"] == "frames"


async def test_rejected_signature_with_wrong_clock_reports_clock_skew(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    server_time = dt_util.utcnow().replace(microsecond=0) - dt_util.dt.timedelta(minutes=12)
    aioclient_mock.get(
        DEVICES_URL, status=401, headers={"Date": format_datetime(server_time, usegmt=True)}
    )
    result = await _start(hass)
    result = await _submit(hass, result["flow_id"], FORM_INPUT)
    assert result["errors"] == {"base": "clock_skew"}
    assert result["description_placeholders"]["skew_minutes"] == "12"


async def test_rejected_signature_with_right_clock_is_invalid_auth(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    now = format_datetime(dt_util.utcnow(), usegmt=True)
    aioclient_mock.get(DEVICES_URL, status=401, headers={"Date": now})
    result = await _start(hass)
    result = await _submit(hass, result["flow_id"], FORM_INPUT)
    assert result["errors"] == {"base": "invalid_auth"}


async def test_unexpected_error_is_logged_and_reported(
    hass: HomeAssistant, caplog: pytest.LogCaptureFixture
) -> None:
    result = await _start(hass)
    with patch(
        "custom_components.artframe_studio.config_flow.async_discover",
        side_effect=RuntimeError("boom"),
    ):
        result = await _submit(hass, result["flow_id"], FORM_INPUT)
    assert result["errors"] == {"base": "unknown"}
    assert result["description_placeholders"]["logger"] == "custom_components.artframe_studio"
    assert "Unexpected error during setup" in caplog.text


@pytest.mark.parametrize("ignored", [False, True], ids=["entry", "ignored-entry"])
async def test_second_account_is_refused_by_core_before_asking_for_a_token(
    hass: HomeAssistant, ignored: bool
) -> None:
    # The manifest declares one entry, so core refuses before the flow runs and
    # the frontend hides "Add hub" instead of opening an empty confirm dialog.
    # Core's own copy shows; the flow carries no second, unreachable copy.
    assert (await async_get_integration(hass, DOMAIN)).single_config_entry
    MockConfigEntry(domain=DOMAIN, data=USER_INPUT, unique_id=_uid(TOKEN)).add_to_hass(hass)
    if ignored:
        MockConfigEntry(
            domain=DOMAIN, data={}, unique_id=_uid("other-token"), source=SOURCE_IGNORE
        ).add_to_hass(hass)
    result = await _start(hass)
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "single_instance_allowed"
    assert result["translation_domain"] == "homeassistant"
    assert len(hass.config_entries.async_entries(DOMAIN)) == 1 + ignored


async def test_only_an_ignored_entry_does_not_block_adding(hass: HomeAssistant) -> None:
    MockConfigEntry(
        domain=DOMAIN, data={}, unique_id=_uid("other-token"), source=SOURCE_IGNORE
    ).add_to_hass(hass)
    result = await _start(hass)
    assert result["type"] is FlowResultType.FORM and result["step_id"] == "user"


async def test_second_flow_finished_after_the_first_is_refused(
    hass: HomeAssistant, account: AiohttpClientMocker
) -> None:
    first = await _to_frames(hass)
    second = await _to_frames(hass)
    first = await _submit(hass, first["flow_id"], {})
    first = await _submit(hass, first["flow_id"], {"next_step_id": "finish"})
    assert first["type"] is FlowResultType.CREATE_ENTRY
    # Creating the first entry aborts every other add flow still open.
    assert not hass.config_entries.flow.async_progress_by_handler(DOMAIN)
    assert second["flow_id"] != first["flow_id"]
    assert len(hass.config_entries.async_entries(DOMAIN)) == 1


@pytest.mark.parametrize("name", ["strings.json", "translations/en.json", "translations/de.json"])
def test_no_own_copy_for_the_abort_core_shows(name: str) -> None:
    # Core aborts with its own translation, so an own copy would never be read.
    path = Path(__file__).parent.parent / "custom_components" / DOMAIN / name
    strings = json.loads(path.read_text(encoding="utf-8"))
    assert "single_instance_allowed" not in strings["config"]["abort"]


# ------------------------------------------------------------ no frames


async def test_no_frames_step_offers_rescan_and_finish(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    _mock_account(aioclient_mock, NO_FRAMES)
    result = await _to_frames(hass)
    assert result["type"] is FlowResultType.MENU and result["step_id"] == "no_frames"
    assert result["menu_options"] == ["rescan", "finish"]
    assert result["description_placeholders"]["other_devices"] == (
        "2 other SwitchBot devices are not used here."
    )

    _mock_account(aioclient_mock)
    result = await _submit(hass, result["flow_id"], {"next_step_id": "rescan"})
    assert result["step_id"] == "frames"
    assert len(result["description_placeholders"]["frame_list"].splitlines()) == 4


async def test_no_frames_can_finish_anyway(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    _mock_account(aioclient_mock, NO_FRAMES)
    result = await _to_frames(hass)
    result = await _submit(hass, result["flow_id"], {"next_step_id": "finish"})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"] == USER_INPUT


# ------------------------------------------------------------ app account during setup


def _album(count: int) -> list[AlbumEntry]:
    return [
        AlbumEntry(
            album_id=i,
            image_index=i,
            angle=0,
            on_frame=True,
            thumb_url="",
            main_url="",
            title=None,
            description=None,
            created_by_api=False,
        )
        for i in range(count)
    ]


async def test_app_account_connects_and_lists_albums(
    hass: HomeAssistant, account: AiohttpClientMocker
) -> None:
    result = await _to_app_login(hass)
    assert result["type"] is FlowResultType.FORM and result["step_id"] == "app_login"

    albums = {"AA0000000003": _album(10), "AA0000000001": _album(1)}

    async def list_album(_self: Any, device_id: str) -> list[AlbumEntry]:
        if device_id not in albums:
            raise ApiError("not in account")
        return albums[device_id]

    with (
        patch(f"{APP}.login", new=AsyncMock()) as login,
        patch(f"{APP}.list_album", new=list_album),
    ):
        first = await hass.config_entries.flow.async_configure(result["flow_id"], APP_LOGIN)
        assert first["type"] is FlowResultType.SHOW_PROGRESS
        assert first["progress_action"] == "app_connecting"
        result = await _submit(hass, result["flow_id"], None)
    login.assert_awaited_once()
    assert result["step_id"] == "app_done"
    placeholders = result["description_placeholders"]
    assert placeholders["app_email"] == "me@example.com"
    lines = placeholders["album_list"].splitlines()
    assert lines[0] == "- **Gen 2 Living Room** · AI Art Frame, 2nd generation · 10 images"
    assert lines[1] == "- **Gen 1 Office** · AI Art Frame, 1st generation · 1 image"
    assert lines[2].endswith("· album not readable right now")

    result = await _submit(hass, result["flow_id"], {})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    assert entry.options == {CONF_DAILY_SHARE: 5000, CONF_APP_EMAIL: "me@example.com"}


@pytest.mark.parametrize(
    ("error", "key"),
    [
        (ApiTwoFactorError("code"), "app_two_factor"),
        (ApiAuthError("no"), "app_invalid_auth"),
        (ApiUnavailableError("down"), "app_cannot_connect"),
        (RuntimeError("boom"), "unknown"),
    ],
)
async def test_app_login_errors_then_finish_without_app(
    hass: HomeAssistant, account: AiohttpClientMocker, error: Exception, key: str
) -> None:
    result = await _to_app_login(hass)
    with patch(f"{APP}.login", new=AsyncMock(side_effect=error)):
        result = await _submit(hass, result["flow_id"], APP_LOGIN)
    assert result["step_id"] == "app_login"
    assert result["errors"] == {"base": key}

    result = await _submit(hass, result["flow_id"], {})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert hass.config_entries.async_entries(DOMAIN)[0].options == {CONF_DAILY_SHARE: 5000}


async def test_app_login_needs_both_fields(
    hass: HomeAssistant, account: AiohttpClientMocker
) -> None:
    result = await _to_app_login(hass)
    result = await _submit(hass, result["flow_id"], {CONF_APP_EMAIL: "me@example.com"})
    assert result["step_id"] == "app_login"
    assert result["errors"] == {"base": "app_incomplete"}


# ------------------------------------------------------------ reauth and reconfigure


async def test_reauth_checks_with_progress_and_updates_credentials(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    _mock_account(aioclient_mock)
    entry = make_entry()
    entry.add_to_hass(hass)
    result = await entry.start_reauth_flow(hass)
    assert result["step_id"] == "reauth_confirm"
    assert result["description_placeholders"]["account"] == entry.title
    first = await hass.config_entries.flow.async_configure(result["flow_id"], CREDS)
    assert first["type"] is FlowResultType.SHOW_PROGRESS
    assert first["progress_action"] == "checking"
    result = await _submit(hass, result["flow_id"], None)
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "reauth_successful"
    assert entry.data == CREDS
    assert entry.unique_id == _uid("new-token")
    # Only the device list is read, no frame status.
    assert aioclient_mock.call_count == 1


@pytest.mark.parametrize(
    ("status", "error"), [(401, "invalid_auth"), (503, "cannot_connect"), (429, "rate_limited")]
)
async def test_reauth_errors_keep_old_credentials(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, status: int, error: str
) -> None:
    aioclient_mock.get(DEVICES_URL, status=status)
    entry = make_entry()
    entry.add_to_hass(hass)
    result = await entry.start_reauth_flow(hass)
    result = await _submit(hass, result["flow_id"], CREDS)
    assert result["step_id"] == "reauth_confirm"
    assert result["errors"] == {"base": error}
    assert entry.data[CONF_TOKEN] == TOKEN


@pytest.mark.parametrize("source", ["reauth", "reconfigure"])
async def test_credential_check_ignores_the_used_up_share(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    aioclient_mock: AiohttpClientMocker,
    source: str,
) -> None:
    # The running integration (share 9500) has used 4500 status reads today, more than
    # the default share of 5000 minus its reserve.
    hass_storage["artframe_studio.limiter"] = {
        "version": 1,
        "key": "artframe_studio.limiter",
        "data": {
            "day": dt_util.now().date().isoformat(),
            "used": 4500,
            "share": 9500,
            "by_kind": {"status": 4500, "command": 0, "confirm": 0},
        },
    }
    _mock_account(aioclient_mock)
    entry = make_entry(**{CONF_DAILY_SHARE: 9500})
    entry.add_to_hass(hass)
    if source == "reauth":
        result = await entry.start_reauth_flow(hass)
    else:
        result = await entry.start_reconfigure_flow(hass)
    result = await _submit(hass, result["flow_id"], CREDS)
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == f"{source}_successful"
    assert entry.data == CREDS


async def test_reconfigure_prefills_and_updates_credentials(
    hass: HomeAssistant, account: AiohttpClientMocker
) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    result = await entry.start_reconfigure_flow(hass)
    assert result["step_id"] == "reconfigure"
    suggested = {
        field["name"]: field.get("description", {}).get("suggested_value")
        for field in _fields(result)
    }
    assert suggested == {CONF_TOKEN: TOKEN, CONF_SECRET: SECRET}
    result = await _submit(hass, result["flow_id"], CREDS)
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "reconfigure_successful"
    assert entry.data == CREDS


@pytest.mark.parametrize("source", ["reauth", "reconfigure"])
async def test_blank_token_or_secret_is_a_form_error_before_the_network(
    hass: HomeAssistant, account: AiohttpClientMocker, source: str
) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    if source == "reauth":
        result = await entry.start_reauth_flow(hass)
    else:
        result = await entry.start_reconfigure_flow(hass)
    calls = account.call_count
    result = await _submit(hass, result["flow_id"], {CONF_TOKEN: " \n", CONF_SECRET: SECRET})
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"base": "missing_credentials"}
    assert account.call_count == calls
    assert entry.data[CONF_TOKEN] == TOKEN


async def test_reconfigure_to_another_configured_account_aborts(
    hass: HomeAssistant, account: AiohttpClientMocker
) -> None:
    MockConfigEntry(domain=DOMAIN, data=CREDS, unique_id=_uid("new-token")).add_to_hass(hass)
    entry = make_entry()
    entry.add_to_hass(hass)
    result = await entry.start_reconfigure_flow(hass)
    result = await _submit(hass, result["flow_id"], CREDS)
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "already_configured"
    assert entry.data[CONF_TOKEN] == TOKEN


# ------------------------------------------------------------ options


async def _options(hass: HomeAssistant, **options: Any) -> tuple[MockConfigEntry, dict]:
    entry = make_entry(**options)
    entry.add_to_hass(hass)
    return entry, await hass.config_entries.options.async_init(entry.entry_id)


async def _options_submit(hass: HomeAssistant, flow_id: str, data: dict | None = None) -> dict:
    result = await hass.config_entries.options.async_configure(flow_id, data)
    while result["type"] is FlowResultType.SHOW_PROGRESS:
        await hass.async_block_till_done()
        result = await hass.config_entries.options.async_configure(flow_id)
    return result


async def test_options_menu_shows_current_settings(hass: HomeAssistant) -> None:
    _entry, result = await _options(hass, **{CONF_DAILY_SHARE: 6500})
    assert result["type"] is FlowResultType.MENU and result["step_id"] == "init"
    assert result["menu_options"] == ["app_login", "daily_share"]
    # the server language is English here; neither dialog language may read "6,500"
    assert result["description_placeholders"]["daily_share"] == "6\u202f500"


async def test_options_menu_with_app_account_offers_disconnect(hass: HomeAssistant) -> None:
    _entry, result = await _options(hass, **APP_LOGIN)
    assert result["step_id"] == "init_app"
    assert result["menu_options"] == ["app_login", "app_disconnect", "daily_share"]
    assert result["description_placeholders"]["app_email"] == "me@example.com"


async def test_options_daily_share(hass: HomeAssistant) -> None:
    entry, result = await _options(hass, **APP_LOGIN)
    result = await _options_submit(hass, result["flow_id"], {"next_step_id": "daily_share"})
    assert result["step_id"] == "daily_share"
    result = await _options_submit(hass, result["flow_id"], {CONF_DAILY_SHARE: 7000})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options == {**APP_LOGIN, CONF_DAILY_SHARE: 7000}


@pytest.mark.parametrize("share", [999, 9501])
async def test_options_share_out_of_range_is_rejected(hass: HomeAssistant, share: int) -> None:
    # A translated field error, not core's English "Value 999.0 is too small".
    entry, result = await _options(hass)
    result = await _options_submit(hass, result["flow_id"], {"next_step_id": "daily_share"})
    result = await _options_submit(hass, result["flow_id"], {CONF_DAILY_SHARE: share})
    assert result["type"] is FlowResultType.FORM and result["step_id"] == "daily_share"
    assert result["errors"] == {CONF_DAILY_SHARE: "share_out_of_range"}
    assert CONF_DAILY_SHARE not in entry.options


async def test_setup_share_out_of_range_keeps_the_form(hass: HomeAssistant) -> None:
    result = await _start(hass)
    result = await _submit(
        hass, result["flow_id"], {**USER_INPUT, "advanced": {CONF_DAILY_SHARE: 500}}
    )
    assert result["type"] is FlowResultType.FORM and result["step_id"] == "user"
    assert result["errors"] == {"base": "share_out_of_range"}


async def test_options_app_login_is_tested_with_progress_then_saved(hass: HomeAssistant) -> None:
    entry, result = await _options(hass, **{CONF_DAILY_SHARE: 5000})
    result = await _options_submit(hass, result["flow_id"], {"next_step_id": "app_login"})
    assert result["step_id"] == "app_login"
    with patch(f"{APP}.login", new=AsyncMock()) as login:
        first = await hass.config_entries.options.async_configure(result["flow_id"], APP_LOGIN)
        assert first["type"] is FlowResultType.SHOW_PROGRESS
        result = await _options_submit(hass, result["flow_id"], None)
    login.assert_awaited_once()
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options == {CONF_DAILY_SHARE: 5000, CONF_APP_EMAIL: "me@example.com"}


async def test_options_flow_stores_no_password(hass: HomeAssistant) -> None:
    entry, result = await _options(
        hass,
        **{CONF_DAILY_SHARE: 5000, CONF_APP_EMAIL: "old@example.com", CONF_APP_PASSWORD: "old"},
    )

    async def fake_login(client: Any) -> None:
        client._set_tokens({"access_token": "fake-access", "refresh_token": "fake-refresh"})

    result = await _options_submit(hass, result["flow_id"], {"next_step_id": "app_login"})
    with patch(f"{APP}.login", new=fake_login):
        result = await _options_submit(hass, result["flow_id"], APP_LOGIN)
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert CONF_APP_PASSWORD not in entry.options
    stored = await app_token_store(hass).async_load()
    assert stored == {
        token_key("me@example.com"): {
            "access_token": "fake-access",
            "refresh_token": "fake-refresh",
            "expires_at": ANY,
        }
    }
    assert "pw" not in repr(stored)


async def test_reauth_app_asks_for_the_password_and_keeps_only_tokens(hass: HomeAssistant) -> None:
    entry = make_entry(**{CONF_APP_EMAIL: "me@example.com", CONF_DAILY_SHARE: 5000})
    entry.add_to_hass(hass)
    entry.async_start_reauth(hass, data={**entry.data, "app_login": True})
    await hass.async_block_till_done()
    (flow,) = hass.config_entries.flow.async_progress_by_handler(DOMAIN)
    assert flow["step_id"] == "reauth_app"

    async def fake_login(client: Any) -> None:
        client._set_tokens({"access_token": "fake-access", "refresh_token": "fake-refresh"})

    with (
        patch(f"{APP}.login", new=fake_login),
        patch("homeassistant.config_entries.ConfigEntries.async_schedule_reload") as reload,
    ):
        result = await hass.config_entries.flow.async_configure(
            flow["flow_id"], {CONF_APP_PASSWORD: "pw"}
        )
    # Its own success copy: "token and secret are renewed" would name what was not asked for.
    assert result["type"] is FlowResultType.ABORT and result["reason"] == "reauth_app_successful"
    reload.assert_called_once_with(entry.entry_id)
    assert CONF_APP_PASSWORD not in entry.options
    stored = await app_token_store(hass).async_load()
    assert (
        stored is not None
        and stored[token_key("me@example.com")]["refresh_token"] == "fake-refresh"
    )


@pytest.mark.parametrize(
    ("error", "key"),
    [
        (ApiTwoFactorError("code"), "reauth_app_two_factor"),
        (ApiAuthError("no"), "app_invalid_auth"),
        (ApiUnavailableError("down"), "reauth_app_cannot_connect"),
        (RuntimeError("boom"), "unknown"),
    ],
)
async def test_reauth_app_errors_fit_its_one_password_field(
    hass: HomeAssistant, error: Exception, key: str
) -> None:
    entry = make_entry(**{CONF_APP_EMAIL: "me@example.com", CONF_DAILY_SHARE: 5000})
    entry.add_to_hass(hass)
    entry.async_start_reauth(hass, data={**entry.data, "app_login": True})
    await hass.async_block_till_done()
    (flow,) = hass.config_entries.flow.async_progress_by_handler(DOMAIN)
    with patch(f"{APP}.login", new=AsyncMock(side_effect=error)):
        result = await hass.config_entries.flow.async_configure(
            flow["flow_id"], {CONF_APP_PASSWORD: "pw"}
        )
    assert result["step_id"] == "reauth_app"
    assert result["errors"] == {"base": key}
    # The form has one field and no way to finish without the account: no "both fields" advice.
    base = Path(__file__).parent.parent / "custom_components" / DOMAIN / "translations"
    for lang, words in (("en", "both fields"), ("de", "beide Felder")):
        copy = json.loads((base / f"{lang}.json").read_text(encoding="utf-8"))
        assert words not in copy["config"]["error"][key]


async def test_disconnect_removes_token_store(hass: HomeAssistant) -> None:
    await app_token_store(hass).async_save({token_key("me@example.com"): {"access_token": "a"}})
    entry, result = await _options(hass, **{**APP_LOGIN, CONF_DAILY_SHARE: 5000})
    result = await _options_submit(hass, result["flow_id"], {"next_step_id": "app_disconnect"})
    result = await _options_submit(hass, result["flow_id"], {})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert await app_token_store(hass).async_load() is None
    assert CONF_APP_EMAIL not in entry.options


@pytest.mark.parametrize(
    ("error", "key"),
    [
        (ApiTwoFactorError("code"), "app_two_factor"),
        (ApiAuthError("no"), "app_invalid_auth"),
        (ApiUnavailableError("down"), "app_cannot_connect"),
        (RuntimeError("boom"), "unknown"),
    ],
)
async def test_options_app_login_failure_keeps_entry_working(
    hass: HomeAssistant, error: Exception, key: str
) -> None:
    entry, result = await _options(hass, **{CONF_DAILY_SHARE: 5000})
    result = await _options_submit(hass, result["flow_id"], {"next_step_id": "app_login"})
    with patch(f"{APP}.login", new=AsyncMock(side_effect=error)):
        result = await _options_submit(hass, result["flow_id"], APP_LOGIN)
    assert result["type"] is FlowResultType.FORM and result["step_id"] == "app_login"
    assert result["errors"] == {"base": key}
    assert entry.options == {CONF_DAILY_SHARE: 5000}
    assert entry.state is not ConfigEntryState.SETUP_ERROR


async def test_options_disconnect_removes_app_login(hass: HomeAssistant) -> None:
    entry, result = await _options(hass, **{**APP_LOGIN, CONF_DAILY_SHARE: 5000})
    result = await _options_submit(hass, result["flow_id"], {"next_step_id": "app_disconnect"})
    assert result["step_id"] == "app_disconnect"
    assert result["description_placeholders"]["app_email"] == "me@example.com"
    assert result["description_placeholders"]["help_change_or_disconnect_the_app_account"]
    result = await _options_submit(hass, result["flow_id"], {})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options == {CONF_DAILY_SHARE: 5000}


# ------------------------------------------------------------ helpers


async def test_discovery_reports_progress_per_frame(
    hass: HomeAssistant, account: AiohttpClientMocker
) -> None:
    seen: list[float] = []
    discovery = await async_discover(hass, TOKEN, SECRET, on_progress=seen.append)
    assert len(discovery.frames) == 4
    assert seen == pytest.approx([0.3, 0.475, 0.65, 0.825, 1.0])


def test_thousands_use_a_narrow_no_break_space_in_every_language() -> None:
    assert format_count(10000) == "10\u202f000"
    assert format_count(950) == "950"
