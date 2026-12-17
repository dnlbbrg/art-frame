"""Backend states the other suites never reach."""

from __future__ import annotations

from typing import Any
from unittest.mock import AsyncMock, patch

from homeassistant.const import STATE_UNAVAILABLE
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
import pytest

from custom_components.artframe_studio.const import DOMAIN
from tests.module_fakes import config_dir, devices_mock, mock_deps, spy
from tests.test_entities import GEN1, GEN2, setup_entry

__all__ = ["config_dir", "devices_mock", "mock_deps", "no_sidebar_panel", "spy"]


@pytest.fixture(autouse=True)
def no_sidebar_panel() -> Any:
    """The sidebar panel needs the frontend package, which is not installed here."""
    with (
        patch(
            "custom_components.artframe_studio.panel.panel_custom.async_register_panel",
            new_callable=AsyncMock,
        ),
        patch("custom_components.artframe_studio.panel.frontend.add_extra_js_url"),
    ):
        yield


async def test_frame_without_first_status_gets_every_entity_unavailable(
    hass: HomeAssistant,
) -> None:
    """A frame whose first poll failed at startup (no status yet) still gets its entities."""
    original = setup_entry.__globals__["make_status"]

    def no_status(device_id: str, display_mode: int | None) -> Any:
        return None if device_id == GEN2.device_id else original(device_id, display_mode)

    with patch.dict(setup_entry.__globals__, {"make_status": no_status}):
        await setup_entry(hass, [GEN1, GEN2])
    reg = er.async_get(hass)
    gen1 = {e.entity_id for e in reg.entities.values() if e.unique_id.startswith(GEN1.device_id)}
    gen2 = [
        e
        for e in reg.entities.values()
        if e.unique_id.startswith(GEN2.device_id) and not e.disabled_by
    ]
    assert len(gen2) >= len(gen1) - 1
    for entity in gen2:
        state = hass.states.get(entity.entity_id)
        assert state is not None, entity.entity_id
        if entity.domain in ("sensor", "image") or entity.translation_key == "online":
            assert state.state == STATE_UNAVAILABLE, entity.entity_id


# Startup with stored data of the wrong shape ---------------------------------------------------
# Home Assistant moves a file that is not JSON aside on its own; valid JSON of the wrong shape
# (a hand edit, a half restored backup) reaches the loaders and must not stop the setup.

# shortcut: only the top level (and each frame settings entry) is checked, a record of the wrong
# shape inside a list still fails its from_dict, upgrade with per-record validation if such files
# show up in the wild.
WRONG_SHAPES: list[Any] = [[], "text", 7, {"unexpected": 1}]


def _stored(hass_storage: dict[str, Any], key: str, data: Any) -> None:
    hass_storage[key] = {"version": 1, "minor_version": 1, "key": key, "data": data}


async def _load_everything(hass: HomeAssistant, tmp_path: Any) -> None:
    """Load every store the integration keeps and check each one started empty."""
    from types import SimpleNamespace  # noqa: PLC0415

    from homeassistant.helpers.storage import Store  # noqa: PLC0415

    from custom_components.artframe_studio.api.limiter import RequestLimiter  # noqa: PLC0415
    from custom_components.artframe_studio.battery_store import BatteryReadings  # noqa: PLC0415
    from custom_components.artframe_studio.delivery import DeliveryQueue  # noqa: PLC0415
    from custom_components.artframe_studio.frame_sync import FrameSync  # noqa: PLC0415
    from custom_components.artframe_studio.frame_sync_pacer import SyncPacer  # noqa: PLC0415
    from custom_components.artframe_studio.library import Library  # noqa: PLC0415
    from custom_components.artframe_studio.places import Places  # noqa: PLC0415
    from custom_components.artframe_studio.scheduler import RotationScheduler  # noqa: PLC0415
    from custom_components.artframe_studio.shown import ShownSinceStore  # noqa: PLC0415
    from custom_components.artframe_studio.sleep import SleepManager  # noqa: PLC0415
    from tests.fakes import FakeLimiter, frame_info  # noqa: PLC0415

    library = Library(hass, tmp_path / "library")
    await library.load()
    assert (await library.list(None))[0] == []
    places = Places(hass, tmp_path)
    await places.load()
    assert await places.list() == []
    shown = ShownSinceStore(hass)
    await shown.load(["F1"])
    readings = BatteryReadings(hass)
    await readings.load(["F1"])
    assert readings.readings("F1") == []
    rotations_store: Store[dict[str, Any]] = Store(hass, 1, f"{DOMAIN}.rotations")
    sleep = SleepManager(
        hass, Store(hass, 1, f"{DOMAIN}.sleep"), rotations_store, places, lambda: ["F1"]
    )
    await sleep.async_load()
    assert (sleep.plans(), sleep.holds()) == ([], [])
    scheduler = RotationScheduler(
        hass, rotations_store, {}, library, FakeLimiter(), places, sleep=sleep
    )
    await scheduler.load()
    scheduler.unload()
    assert scheduler.rotations() == []

    frame = frame_info(device_id="F1")
    coordinator: Any = SimpleNamespace(
        frame=frame,
        data=None,
        last_update_success=True,
        last_exception=None,
        async_add_listener=lambda _cb: lambda: None,
    )
    pacer = SyncPacer(hass)
    sync = FrameSync(hass, coordinator, library, None, pacer)
    queue = DeliveryQueue(hass, None, frame, coordinator, None, None, library, sync)  # type: ignore[arg-type]
    await queue.resume_after_restart()
    assert (queue.current(), queue.history(), queue.temporary()) == (None, [], None)
    assert sync.status().synced_at is None
    assert not pacer.exhausted()
    await queue.async_unload()

    limiter = RequestLimiter(hass, 10_000)
    await limiter.acquire("status")
    assert limiter.used_today() == 1


STORE_KEYS = [
    "library",
    "places",
    "shown_since",
    "battery_readings",
    "sleep",
    "rotations",
    "deliveries_f1",
    "frame_sync_f1",
    "frame_sync_downloads",
    "limiter",
]


@pytest.mark.parametrize("shape", range(len(WRONG_SHAPES)))
@pytest.mark.parametrize("key", STORE_KEYS)
async def test_wrong_shaped_store_does_not_stop_loading(
    hass: HomeAssistant, hass_storage: dict[str, Any], tmp_path: Any, key: str, shape: int
) -> None:
    store_key = "artframe_studio.places" if key == "places" else f"{DOMAIN}.{key}"
    if key == "library":
        from custom_components.artframe_studio.library_index import INDEX_KEY  # noqa: PLC0415

        store_key = INDEX_KEY
    _stored(hass_storage, store_key, WRONG_SHAPES[shape])
    await _load_everything(hass, tmp_path)


@pytest.fixture
def no_platforms() -> Any:
    """Entity platforms are not under test in the startup cases."""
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


async def _good_login(client: Any) -> None:
    client.region = "eu"
    client._set_tokens({"access_token": "fake-access", "refresh_token": "fake-refresh"})


# The frame settings file also gets a frame entry that is not an object.
SETUP_SHAPES: list[Any] = [*WRONG_SHAPES, {"AA0000000003": "text"}]


@pytest.mark.parametrize("shape", range(len(SETUP_SHAPES)))
@pytest.mark.parametrize(
    ("key", "login_ok"),
    [("frame_settings", True), ("app_tokens", True), ("app_tokens", False), ("limiter", True)],
)
async def test_wrong_shaped_store_does_not_stop_the_setup(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    no_platforms: None,
    spy: Any,
    config_dir: Any,
    devices_mock: Any,
    key: str,
    login_ok: bool,
    shape: int,
) -> None:
    """The setup reads frame settings, app tokens and the budget itself, before any other module."""
    from homeassistant.config_entries import ConfigEntryState  # noqa: PLC0415

    from custom_components.artframe_studio.api.errors import ApiAuthError  # noqa: PLC0415
    from custom_components.artframe_studio.const import (  # noqa: PLC0415
        CONF_APP_EMAIL,
        CONF_APP_PASSWORD,
    )
    from tests.module_fakes import make_entry  # noqa: PLC0415

    _stored(hass_storage, f"{DOMAIN}.{key}", SETUP_SHAPES[shape])
    login = _good_login if login_ok else AsyncMock(side_effect=ApiAuthError("bad"))
    entry = make_entry(**{CONF_APP_EMAIL: "someone@example.com", CONF_APP_PASSWORD: "pw"})
    entry.add_to_hass(hass)
    with patch("custom_components.artframe_studio.api.app.AppClient.login", new=login):
        await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.LOADED
    runtime = entry.runtime_data
    assert len(runtime.frames) == 4
    assert (runtime.app is not None) is login_ok
    # Saving a frame setting afterwards replaces the bad file with a good one.
    updated = await runtime.async_update_frame("AA0000000003", mounting=90)
    assert updated.mounting == 90
    await runtime.async_drop_panel_name("AA0000000003")
    saved = dict(hass_storage[f"{DOMAIN}.frame_settings"]["data"]["AA0000000003"])
    # The frame list cache for a start without the cloud sits next to the settings.
    assert saved.pop("cloud")["type"]
    assert saved == {"mounting": 90}


# Action fields -----------------------------------------------------------------------------------


def test_every_services_yaml_selector_is_valid() -> None:
    """Home Assistant refuses the whole action form when one selector config is wrong."""
    from pathlib import Path  # noqa: PLC0415

    from homeassistant.helpers import selector  # noqa: PLC0415
    import yaml  # noqa: PLC0415

    path = Path(__file__).parent.parent / "custom_components" / DOMAIN / "services.yaml"
    for name, spec in yaml.safe_load(path.read_text()).items():
        for field, config in spec.get("fields", {}).items():
            assert selector.validate_selector(config["selector"]), (name, field)


@pytest.mark.parametrize("service", ["show_image", "show_temporarily", "import_media"])
def test_media_picker_value_becomes_the_plain_media_id(service: str) -> None:
    """The action editor's media picker sends an object; YAML users send the id itself."""
    from datetime import timedelta  # noqa: PLC0415

    from custom_components.artframe_studio import services  # noqa: PLC0415

    schema = {
        "show_image": services.SHOW_IMAGE_SCHEMA,
        "show_temporarily": services.SHOW_TEMPORARILY_SCHEMA,
        "import_media": services.IMPORT_SCHEMA,
    }[service]
    extra = {"duration": timedelta(minutes=5)} if service == "show_temporarily" else {}
    media_id = f"media-source://{DOMAIN}/image/abc"
    picked = {"media_content_id": media_id, "media_content_type": "image/jpeg", "metadata": {}}
    assert schema({"media_content_id": picked, **extra})["media_content_id"] == media_id
    assert schema({"media_content_id": media_id, **extra})["media_content_id"] == media_id
