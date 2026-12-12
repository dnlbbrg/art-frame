"""Combination matrix for the per-frame settings.

Runs the real config entry setup, the real runtime, the real websocket commands and HTTP views
and the real select platform. Only the workers (coordinator, delivery queue, scheduler) and the
sidebar panel registration are stand-ins, and the SwitchBot device list is a recorded fixture.

Expected values come from the oracle functions below, never from the code under test.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass
from datetime import timedelta
import io
import math
from pathlib import Path
import random
import sys
import types
from typing import Any

from homeassistant.components.select.const import DATA_COMPONENT as SELECT_COMPONENT
from homeassistant.config_entries import ConfigEntryState
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, State
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from PIL import Image
import pytest
from pytest_homeassistant.common import (
    MockConfigEntry,
    async_fire_time_changed,
    mock_component,
)
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio import house
from custom_components.artframe_studio.const import CONF_SECRET, CONF_TOKEN, DOMAIN
from custom_components.artframe_studio.imaging import variant_key
from custom_components.artframe_studio.models import (
    FrameInfo,
    FrameStatus,
)
from custom_components.artframe_studio.runtime import ArtFrameRuntime
from tests.allpairs import covering, missing
from tests.conftest import load_fixture
from tests.panel_support import (
    FakeCoordinator as PanelCoordinator,
    FakeQueue as PanelQueue,
    FakeScheduler as PanelScheduler,
)

PKG = f"custom_components.{DOMAIN}"
DEVICES_URL = "https://api.switch-bot.com/v1.1/devices"
DEV = "AA0000000003"  # Gen 2 Living Room in the recorded device list
OTHER = "AA0000000001"
UPDATE = f"{DOMAIN}/frame/update"
BASE = "/api/artframe_studio"


class _Absent:
    """A factor value that leaves the key out of the payload."""

    def __repr__(self) -> str:
        return "ABSENT"


ABSENT = _Absent()

# ------------------------------------------------------------------ oracles (not code)

SPEC_MOUNTINGS = (0, 90, 180, 270)
# 0 and 180 hang portrait, 90 and 270 landscape.
SPEC_ORIENTATION = {0: "portrait", 90: "landscape", 180: "portrait", 270: "landscape"}
# Switching orientation keeps an upside-down hang upside down.
SPEC_TURN = {
    (0, "landscape"): 270,
    (180, "landscape"): 90,
    (90, "portrait"): 180,
    (270, "portrait"): 0,
}


def spec_turn(start: int, orientation: str) -> int:
    """Return the mounting after asking for `orientation` on a frame mounted at `start`."""
    if SPEC_ORIENTATION[start] == orientation:
        return start
    return SPEC_TURN[(start, orientation)]


def valid_mounting(value: Any) -> bool:
    """Mountings the ws API accepts: the four ints, 90.0 (a JSON number equal to 90), no bool."""
    if isinstance(value, bool) or value is ABSENT:
        return False
    return isinstance(value, (int, float)) and value in SPEC_MOUNTINGS


def valid_orientation(value: Any) -> bool:
    return value in ("portrait", "landscape") and isinstance(value, str)


@dataclass(frozen=True)
class Outcome:
    """Expected result of one frame/update call."""

    ok: bool
    mounting: int | None = None  # final mounting when ok
    error: str | None = None  # ws error code when not ok
    message: str | None = None


def oracle_a(start: int, mounting: Any, orientation: Any) -> Outcome:
    """Matrix A oracle with the expected results."""
    if mounting is not ABSENT and not valid_mounting(mounting):
        return Outcome(False, error="invalid_format")
    if orientation is not ABSENT and not valid_orientation(orientation):
        return Outcome(False, error="invalid_format")
    if mounting is ABSENT and orientation is ABSENT:
        return Outcome(False, error="home_assistant_error", message="nothing_to_update")
    if mounting is not ABSENT and orientation is not ABSENT:
        if SPEC_ORIENTATION[int(mounting)] != orientation:
            # "mounting is the only source of truth"; a contradiction is refused.
            return Outcome(False, error="home_assistant_error")
        return Outcome(True, int(mounting))
    if mounting is not ABSENT:
        return Outcome(True, int(mounting))
    return Outcome(True, spec_turn(start, orientation))


def is_conflict(mounting: Any, orientation: Any) -> bool:
    return (
        valid_mounting(mounting)
        and valid_orientation(orientation)
        and SPEC_ORIENTATION[int(mounting)] != orientation
    )


# ------------------------------------------------------------------ setup (real entry)


class _Coordinator(PanelCoordinator):
    """FrameCoordinator signature on top of the panel test coordinator."""

    def __init__(
        self,
        hass: Any,
        entry: Any,
        frame: FrameInfo,
        openapi: Any,
        limiter: Any,
        *,
        app: Any = None,
        shown: Any = None,
        readings: Any = None,
    ) -> None:
        status = FrameStatus(frame.device_id, True, 80, None, "1.0", None, dt_util.utcnow())
        super().__init__(status)
        self.frame = frame
        self.last_update_success = True
        self.update_interval = timedelta(minutes=15)

    async def async_refresh(self) -> None:
        return None


class _Queue(PanelQueue):
    """DeliveryQueue signature on top of the panel test queue."""

    def __init__(
        self,
        hass: Any,
        entry: Any,
        frame: FrameInfo,
        coordinator: Any,
        openapi: Any,
        app: Any,
        lib: Any,
        sync: Any = None,
    ) -> None:
        super().__init__(frame.device_id)
        self.frame = frame

    async def resume_after_restart(self) -> None:
        return None


class _Scheduler(PanelScheduler):
    """RotationScheduler signature on top of the panel test scheduler."""

    def __init__(
        self,
        *_: Any,
        daily_share: int = 0,
        battery: Any = None,
        runtime: Any = None,
        orientation: Any = None,
        sleep: Any = None,
        step: Any = None,
        album_count: Any = None,
        can_step: Any = None,
    ) -> None:
        super().__init__(sleep)

    async def load(self) -> None:
        return None


def _module(name: str, **attrs: Any) -> types.ModuleType:
    module = types.ModuleType(f"{PKG}.{name}")
    module.__dict__.update(attrs)
    return module


@dataclass
class Studio:
    """A loaded entry plus helpers to reach its live runtime."""

    hass: HomeAssistant
    entry: MockConfigEntry

    @property
    def rt(self) -> ArtFrameRuntime:
        return self.entry.runtime_data  # type: ignore[no-any-return]

    async def stored(self) -> dict[str, Any]:
        """The saved settings per frame, without the frame list cache of the last good start."""
        raw = dict(await self.rt.settings_store.async_load() or {})
        settings = {k: {f: v for f, v in item.items() if f != "cloud"} for k, item in raw.items()}
        return {k: item for k, item in settings.items() if item}

    async def reload(self) -> None:
        assert await self.hass.config_entries.async_reload(self.entry.entry_id)
        await self.hass.async_block_till_done()
        assert self.entry.state is ConfigEntryState.LOADED


@pytest.fixture
async def studio(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    monkeypatch: pytest.MonkeyPatch,
) -> AsyncIterator[Studio]:
    """Set up the integration through its config entry with fake workers and recorded devices."""
    from custom_components.artframe_studio.http import async_register_views  # noqa: PLC0415
    from custom_components.artframe_studio.websocket import (  # noqa: PLC0415
        async_register_commands,
    )

    hass.config.config_dir = str(tmp_path)
    mock_component(hass, "frontend")
    mock_component(hass, "panel_custom")
    assert await async_setup_component(hass, "http", {})
    assert await async_setup_component(hass, "websocket_api", {})

    async def panel_setup(hass: HomeAssistant) -> None:
        async_register_commands(hass)
        async_register_views(hass)

    for name, module in {
        "coordinator": _module("coordinator", FrameCoordinator=_Coordinator),
        "delivery": _module("delivery", DeliveryQueue=_Queue),
        "scheduler": _module("scheduler", RotationScheduler=_Scheduler),
        "panel": _module("panel", async_setup=panel_setup),
    }.items():
        monkeypatch.setitem(sys.modules, f"{PKG}.{name}", module)
    # Only the select platform matters here (Orientation); the others are not under test here.
    monkeypatch.setattr(f"{PKG}.PLATFORMS", [Platform.SELECT])
    aioclient_mock.get(DEVICES_URL, json=load_fixture("openapi_devices.json"))
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="Art Frame Studio",
        data={CONF_TOKEN: "tok-test", CONF_SECRET: "sec-test"},
        unique_id="0123456789abcdef",
    )
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.LOADED
    yield Studio(hass, entry)


async def call(client: Any, payload: dict[str, Any]) -> dict[str, Any]:
    await client.send_json_auto_id(payload)
    return await client.receive_json()  # type: ignore[no-any-return]


def payload(**fields: Any) -> dict[str, Any]:
    msg: dict[str, Any] = {"type": UPDATE, "device_id": DEV}
    msg.update({k: v for k, v in fields.items() if v is not ABSENT})
    return msg


async def settle(studio: Studio) -> None:
    """Run what is still pending: the house watcher's debounced refresh above all.

    Without this a refresh that a name write scheduled lands at whatever await the machine
    load puts it, possibly in the middle of the next row's checks.
    """
    async_fire_time_changed(studio.hass, dt_util.utcnow() + timedelta(seconds=5))
    await studio.hass.async_block_till_done()


async def set_start(studio: Studio, **fields: Any) -> None:
    """Put the frame into a known, settled state without the ws layer under test.

    A name goes to Home Assistant's device registry like the ws layer writes it: a panel name
    set through the runtime is overruled by the registry name of an earlier row as soon as the
    house watcher refreshes.
    """
    rt = studio.rt
    if "name" in fields:
        assert rt.house is not None
        house.async_write_device(
            studio.hass, rt.house.entry_id, DEV, name=fields.pop("name"), set_name=True
        )
        await rt.async_drop_panel_name(DEV)
        rt.house.refresh()
    await rt.async_update_frame(DEV, **fields)
    await settle(studio)


def worker_mismatch(rt: ArtFrameRuntime, device_id: str) -> str | None:
    """The frame in rt.frames, its coordinator and its queue are the same object."""
    frame = rt.frames[device_id]
    if rt.coordinators[device_id].frame is not frame:
        return "coordinator holds a stale frame"
    if rt.queues[device_id].frame is not frame:
        return "queue holds a stale frame"
    return None


def stored_mounting_problem(value: Any, expected: int) -> str | None:
    if type(value) is not int or value != expected:
        return f"stored {value!r} ({type(value).__name__}), expected int {expected}"
    return None


def key_for(mounting: Any) -> str:
    return variant_key("sha", (1200, 1600), mounting, (0.5, 0.5), "cover", "blur", 0.0, {}, "m")


# ------------------------------------------------------------------ Matrix A (220 rows)

MOUNTING_FIELD: list[Any] = [ABSENT, 0, 90, 180, 270, 45, 360, -90, "90", 90.0, True]
ORIENTATION_FIELD: list[Any] = [ABSENT, "portrait", "landscape", "Portrait", None]


def matrix_a() -> list[tuple[int, Any, Any]]:
    return [(s, m, o) for s in SPEC_MOUNTINGS for m in MOUNTING_FIELD for o in ORIENTATION_FIELD]


def is_float_mounting(mounting: Any) -> bool:
    return isinstance(mounting, float)


def group_of(row: tuple[int, Any, Any]) -> str:
    _, mounting, orientation = row
    if is_conflict(mounting, orientation):
        return "conflict"
    if is_float_mounting(mounting) and oracle_a(*row).ok:
        return "float_mounting"
    return "plain"


async def run_matrix_a(studio: Studio, client: Any, rows: list[tuple[int, Any, Any]]) -> list[Any]:
    mismatches: list[Any] = []
    for row in rows:
        start, mounting, orientation = row
        await set_start(studio, mounting=start)
        rt = studio.rt
        before_frame = rt.frames[DEV]
        before_store = await studio.stored()
        expected = oracle_a(start, mounting, orientation)
        reply = await call(client, payload(mounting=mounting, orientation=orientation))
        problems: list[str] = []
        if not expected.ok:
            if reply["success"]:
                problems.append(f"accepted, mounting {rt.frames[DEV].mounting!r}")
            else:
                if reply["error"]["code"] != expected.error:
                    problems.append(f"error code {reply['error']['code']}")
                if expected.message and reply["error"].get("translation_key") != expected.message:
                    problems.append(f"message {reply['error']['message']!r}")
            if rt.frames[DEV] is not before_frame:
                problems.append("rt.frames changed")
            if await studio.stored() != before_store:
                problems.append("settings_store changed")
        elif not reply["success"]:
            problems.append(f"refused: {reply['error']}")
        else:
            assert expected.mounting is not None
            info = reply["result"]["info"]
            if info["mounting"] != expected.mounting:
                problems.append(f"response mounting {info['mounting']!r}")
            if info["orientation"] != SPEC_ORIENTATION[expected.mounting]:
                problems.append(f"response orientation {info['orientation']}")
            frame = rt.frames[DEV]
            if (problem := stored_mounting_problem(frame.mounting, expected.mounting)) is not None:
                problems.append(f"model: {problem}")
            stored = (await studio.stored())[DEV]["mounting"]
            if (problem := stored_mounting_problem(stored, expected.mounting)) is not None:
                problems.append(f"store: {problem}")
            if (problem := worker_mismatch(rt, DEV)) is not None:
                problems.append(problem)
            if key_for(rt.queues[DEV].frame.mounting) != key_for(expected.mounting):
                problems.append("variant key differs from the int mounting")
        if problems:
            mismatches.append((row, expected, problems))
    return mismatches


def test_matrix_a_table_is_complete() -> None:
    rows = matrix_a()
    assert len(rows) == 220
    groups = [group_of(r) for r in rows]
    assert (groups.count("plain"), groups.count("conflict"), groups.count("float_mounting")) == (
        192,
        20,
        8,
    )


async def test_matrix_a_mounting_x_orientation(studio: Studio, hass_ws_client: Any) -> None:
    rows = [r for r in matrix_a() if group_of(r) == "plain"]
    assert len(rows) == 192
    client = await hass_ws_client(studio.hass)
    assert await run_matrix_a(studio, client, rows) == []


@pytest.mark.xfail(
    strict=True,
    reason="mounting and a conflicting orientation in one update: mounting wins silently",
)
async def test_matrix_a_conflicting_mounting_and_orientation_is_refused(
    studio: Studio, hass_ws_client: Any
) -> None:
    rows = [r for r in matrix_a() if group_of(r) == "conflict"]
    assert len(rows) == 20
    client = await hass_ws_client(studio.hass)
    assert await run_matrix_a(studio, client, rows) == []


@pytest.mark.xfail(
    strict=True,
    reason="mounting 90.0 is accepted and stored as a float; variant key differs",
)
async def test_matrix_a_float_mounting_is_stored_as_int(
    studio: Studio, hass_ws_client: Any
) -> None:
    rows = [r for r in matrix_a() if group_of(r) == "float_mounting"]
    assert len(rows) == 8
    client = await hass_ws_client(studio.hass)
    assert await run_matrix_a(studio, client, rows) == []


# ------------------------------------------------------------------ Matrix B (value tables)

EMOJI_64 = "\U0001f5bc" * 64
# (value, expected stored value or None for refused)
NAME_TABLE: list[tuple[Any, Any]] = [
    ("", ""),  # clears name_by_user: the SwitchBot name shows again
    ("a", "a"),
    ("x" * 64, "x" * 64),
    ("x" * 65, None),
    (EMOJI_64, EMOJI_64),
    ("Wohnzimmer Süd", "Wohnzimmer Süd"),
    (123, None),
    (None, None),
]
MAT_TABLE: list[tuple[Any, Any]] = [
    (-0.1, None),
    (0, 0.0),
    (0.0, 0.0),
    (15, 15.0),
    ("12.5", 12.5),
    (30, 30.0),
    (30.0001, None),
    ("abc", None),
    (None, None),
    ("inf", None),
    ("-inf", None),
    ("1e400", None),  # JSON-safe spelling of infinity after float()
]
BACKGROUND_TABLE: list[tuple[Any, Any]] = [
    ("blur", "blur"),
    ("black", "black"),
    ("white", "white"),
    ("#000000", "#000000"),
    ("#ABCDEF", "#ABCDEF"),
    ("#abcdef", "#abcdef"),
    ("#abc", None),
    ("#abcdefaa", None),
    ("red", None),
    ("BLACK", None),
    (" blur", None),
    ("", None),
    (None, None),
]


async def run_value_table(
    studio: Studio, client: Any, field: str, table: list[tuple[Any, Any]]
) -> list[Any]:
    mismatches: list[Any] = []
    for value, expected in table:
        rt = studio.rt
        before_frame = rt.frames[DEV]
        before_store = await studio.stored()
        reply = await call(client, payload(**{field: value}))
        want_value = rt.device_names[DEV] if field == "name" and expected == "" else expected
        if expected is None:
            if reply["success"] or reply["error"]["code"] != "invalid_format":
                mismatches.append((field, value, "not refused by the schema", reply))
            if rt.frames[DEV] is not before_frame or await studio.stored() != before_store:
                mismatches.append((field, value, "changed although refused"))
            continue
        if not reply["success"]:
            mismatches.append((field, value, "refused", reply["error"]))
            continue
        got = getattr(rt.frames[DEV], field)
        if got != want_value or type(got) is not type(want_value):
            mismatches.append((field, value, f"model {got!r}"))
        # The name lives in Home Assistant's device registry, not in frame_settings.
        stored = (await studio.stored()).get(DEV, {}).get(field)
        if field != "name" and (stored != want_value or type(stored) is not type(want_value)):
            mismatches.append((field, value, f"store {stored!r}"))
        if reply["result"]["info"][field] != want_value:
            mismatches.append((field, value, f"response {reply['result']['info'][field]!r}"))
        if worker_mismatch(rt, DEV) is not None:
            mismatches.append((field, value, worker_mismatch(rt, DEV)))
    return mismatches


async def test_matrix_b_value_tables(studio: Studio, hass_ws_client: Any) -> None:
    assert (len(NAME_TABLE), len(MAT_TABLE), len(BACKGROUND_TABLE)) == (8, 12, 13)
    client = await hass_ws_client(studio.hass)
    mismatches: list[Any] = []
    for field, table in (
        ("name", NAME_TABLE),
        ("mat_percent", MAT_TABLE),
        ("contain_background", BACKGROUND_TABLE),
    ):
        mismatches += await run_value_table(studio, client, field, table)
    assert mismatches == []


async def test_matrix_b_background_with_trailing_newline_is_refused(
    studio: Studio, hass_ws_client: Any
) -> None:
    # The pattern ends in "$", which also matches before a final "\n"; imaging then falls
    # back to black for every one of these values.
    client = await hass_ws_client(studio.hass)
    for value in ("blur\n", "white\n", "#ffffff\n"):
        reply = await call(client, payload(contain_background=value))
        assert not reply["success"], value
    assert studio.rt.frames[DEV].contain_background == "blur"


async def test_matrix_b_whitespace_name_clears_the_name(
    studio: Studio, hass_ws_client: Any
) -> None:
    client = await hass_ws_client(studio.hass)
    for blank in ("   ", "\t", " \n "):
        await call(client, payload(name="Flur"))
        reply = await call(client, payload(name=blank))
        # Stripped to nothing: name_by_user is cleared and the SwitchBot name shows.
        assert reply["success"], blank
        assert studio.rt.frames[DEV].name == studio.rt.device_names[DEV]
        assert reply["result"]["info"]["name_source"] == "device"


async def test_matrix_b_padded_name_keeps_the_text(studio: Studio, hass_ws_client: Any) -> None:
    client = await hass_ws_client(studio.hass)
    reply = await call(client, payload(name="  Flur  "))
    assert reply["success"]
    # Either stored as typed or stripped; the visible text survives.
    assert studio.rt.frames[DEV].name.strip() == "Flur"


@pytest.mark.xfail(strict=True, reason="mat_percent true is coerced to 1.0 and accepted")
async def test_matrix_b_bool_mat_is_refused(studio: Studio, hass_ws_client: Any) -> None:
    client = await hass_ws_client(studio.hass)
    for value in (True, False):
        reply = await call(client, payload(mat_percent=value))
        assert not reply["success"], value
    assert studio.rt.frames[DEV].mat_percent == 0.0


async def test_matrix_b_nan_mat_is_refused(studio: Studio, hass_ws_client: Any) -> None:
    """NaN reaches the schema only as a string over JSON and Range refuses it."""
    client = await hass_ws_client(studio.hass)
    for value in ("nan", "NaN", "-nan"):
        reply = await call(client, payload(mat_percent=value))
        assert not reply["success"], value
        assert reply["error"]["code"] == "invalid_format"
    assert not math.isnan(studio.rt.frames[DEV].mat_percent)
    assert DEV not in await studio.stored()


async def test_matrix_b_device_ids_and_extra_keys(studio: Studio, hass_ws_client: Any) -> None:
    client = await hass_ws_client(studio.hass)
    before = dict(studio.rt.frames)
    unknown = await call(client, {"type": UPDATE, "device_id": "ZZ9999999999", "name": "n"})
    assert not unknown["success"]
    assert unknown["error"]["code"] == "home_assistant_error"
    empty = await call(client, {"type": UPDATE, "device_id": "", "name": "n"})
    assert not empty["success"]
    missing_id = await call(client, {"type": UPDATE, "name": "n"})
    assert missing_id["error"]["code"] == "invalid_format"
    numeric_id = await call(client, {"type": UPDATE, "device_id": 3, "name": "n"})
    assert numeric_id["error"]["code"] == "invalid_format"
    extras: list[dict[str, Any]] = [
        {"focal": [0, 0]},
        {"model": "x"},
        {"generation": 1},
        {"capabilities": {}},
    ]
    for extra in extras:
        reply = await call(client, {**payload(name="n"), **extra})
        assert not reply["success"], extra
        assert reply["error"]["code"] == "invalid_format", extra
    assert studio.rt.frames == before
    assert await studio.stored() == {}
    # Unknown frame without any field still names the frame, not "Nothing to update".
    bare = await call(client, {"type": UPDATE, "device_id": "ZZ9999999999"})
    assert not bare["success"]
    assert bare["error"].get("translation_key") == "unknown_frame"
    # A known frame other than DEV is updated alone.
    other = await call(client, {"type": UPDATE, "device_id": OTHER, "mat_percent": 5})
    assert other["success"]
    assert studio.rt.frames[OTHER].mat_percent == 5.0
    assert studio.rt.frames[DEV] is before[DEV]
    assert set(await studio.stored()) == {OTHER}


# The websocket raises unknown_frame as a translation key.
async def test_matrix_b_unknown_frame_uses_translation_key(
    studio: Studio, hass_ws_client: Any
) -> None:
    client = await hass_ws_client(studio.hass)
    reply = await call(client, {"type": UPDATE, "device_id": "ZZ9999999999", "name": "n"})
    assert reply["error"].get("translation_key") == "unknown_frame"


# ------------------------------------------------------------------ Matrix C (multi-field)

C_FACTORS: dict[str, list[Any]] = {
    "start": [0, 90, 180, 270],
    "name": [ABSENT, "Wand", "Ärger ü", ""],
    "mounting": [ABSENT, 90, 180, 45],
    "orientation": [ABSENT, "portrait", "landscape", "Portrait"],
    "mat_percent": [ABSENT, 0, 30, 31],
    "contain_background": [ABSENT, "white", "#123abc", "red"],
}
C_INVALID = {"mounting": 45, "orientation": "Portrait", "mat_percent": 31,
             "contain_background": "red"}  # fmt: skip


def oracle_c(row: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    """Return ("refused" | "nothing" | "conflict" | "ok", expected field values)."""
    fields = {k: v for k, v in row.items() if k != "start" and v is not ABSENT}
    if any(k in C_INVALID and C_INVALID[k] == v for k, v in fields.items()):
        return "refused", {}
    if not fields:
        return "nothing", {}
    if is_conflict(fields.get("mounting", ABSENT), fields.get("orientation", ABSENT)):
        return "conflict", {}
    expected: dict[str, Any] = {}
    if "mounting" in fields:
        expected["mounting"] = fields["mounting"]
    elif "orientation" in fields:
        expected["mounting"] = spec_turn(row["start"], fields["orientation"])
    for key in ("name", "contain_background"):
        if key in fields:
            expected[key] = fields[key]  # name "" is resolved to the SwitchBot name below
    if "mat_percent" in fields:
        expected["mat_percent"] = float(fields["mat_percent"])
    return "ok", expected


@pytest.mark.parametrize("strength", [2, 3])
async def test_matrix_c_multi_field_updates_are_atomic(
    studio: Studio, hass_ws_client: Any, strength: int
) -> None:
    rows = covering(C_FACTORS, strength)
    assert missing(C_FACTORS, rows, strength) == []
    assert rows == covering(C_FACTORS, strength)  # deterministic
    client = await hass_ws_client(studio.hass)
    kinds: dict[str, int] = {}
    mismatches: list[Any] = []
    baseline = {"name": "Base", "mat_percent": 7.0, "contain_background": "black"}
    for row in rows:
        await set_start(studio, mounting=row["start"], **baseline)
        rt = studio.rt
        before_frame = rt.frames[DEV]
        before_store = await studio.stored()
        kind, expected = oracle_c(row)
        kinds[kind] = kinds.get(kind, 0) + 1
        reply = await call(client, payload(**{k: v for k, v in row.items() if k != "start"}))
        await settle(studio)  # a refused update must not change anything later either
        if kind == "conflict":
            continue  # conflicts, asserted in Matrix A
        if kind in ("refused", "nothing"):
            if reply["success"]:
                mismatches.append((row, kind, "accepted"))
            if rt.frames[DEV] is not before_frame or await studio.stored() != before_store:
                mismatches.append((row, kind, "partial write"))
            continue
        if not reply["success"]:
            mismatches.append((row, kind, reply["error"]))
            continue
        frame = rt.frames[DEV]
        want = {"mounting": row["start"], **baseline, **expected}
        if want["name"] == "":
            want["name"] = rt.device_names[DEV]
        got = {k: getattr(frame, k) for k in want}
        if got != want:
            mismatches.append((row, want, got))
        stored = (await studio.stored())[DEV]
        # The name lives in Home Assistant's device registry, never in frame_settings.
        stored_want = {k: v for k, v in want.items() if k != "name"}
        if "name" in stored or {k: stored[k] for k in stored_want} != stored_want:
            mismatches.append((row, "store", stored))
        if reply["result"]["info"]["orientation"] != SPEC_ORIENTATION[want["mounting"]]:
            mismatches.append((row, "orientation", reply["result"]["info"]["orientation"]))
        if worker_mismatch(rt, DEV) is not None:
            mismatches.append((row, worker_mismatch(rt, DEV)))
    assert mismatches == []
    # Every outcome class occurs, so the table really mixes valid and invalid fields.
    assert kinds["refused"] > 0
    assert kinds["ok"] > 0


async def test_start_state_survives_a_pending_house_refresh(
    studio: Studio, hass_ws_client: Any
) -> None:
    """The start state of a Matrix C row holds when the previous row's house refresh lands."""
    client = await hass_ws_client(studio.hass)
    assert (await call(client, payload(name="Wand")))["success"]
    await set_start(studio, mounting=0, name="Base")
    frame = studio.rt.frames[DEV]
    await settle(studio)
    assert studio.rt.frames[DEV] is frame
    assert frame.name == "Base"


async def test_refused_field_keeps_the_name_unwritten(studio: Studio, hass_ws_client: Any) -> None:
    """A valid name next to a size the model does not have writes nothing at all."""
    await set_start(studio, mounting=0, name="Base")
    client = await hass_ws_client(studio.hass)
    before_frame = studio.rt.frames[DEV]
    before_store = await studio.stored()
    # 7.3 passes the schema (a Gen 1 size) but not the Gen 2 frame under test.
    reply = await call(client, payload(name="Wand", size_class="7.3", mat_percent=12))
    await settle(studio)
    assert not reply["success"]
    assert studio.rt.frames[DEV] is before_frame
    assert await studio.stored() == before_store
    device = dr.async_get(studio.hass).async_get_device_by_identifier(
        (DOMAIN, DEV), studio.entry.entry_id
    )
    assert device is not None
    assert device.name_by_user == "Base"


async def test_concurrent_updates_all_reach_the_store(
    studio: Studio, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A second update that loads while the first one writes must not save the old file back."""
    store = studio.rt.settings_store
    writing = asyncio.Event()
    real_write = store._async_write_data

    async def slow_write(data: dict[str, Any]) -> None:
        writing.set()
        await asyncio.sleep(0.05)
        await real_write(data)

    monkeypatch.setattr(store, "_async_write_data", slow_write)

    async def second() -> None:
        await writing.wait()
        await studio.rt.async_update_frame(DEV, contain_background="white")

    await asyncio.gather(studio.rt.async_update_frame(DEV, mat_percent=12.5), second())
    frame = studio.rt.frames[DEV]
    assert (frame.mat_percent, frame.contain_background) == (12.5, "white")
    stored = (await studio.stored())[DEV]
    assert (stored["mat_percent"], stored["contain_background"]) == (12.5, "white")


# ------------------------------------------------------------------ persistence and reload

P_FACTORS: dict[str, list[Any]] = {
    "mounting": [0, 90, 180, 270],
    "mat_percent": [0, 12.5, 30],
    "contain_background": ["blur", "black", "white", "#a1b2c3"],
    "name": ["Küche", "n" * 64],
}


async def test_persistence_survives_reload(studio: Studio, hass_ws_client: Any) -> None:
    rows = covering(P_FACTORS, 2)
    assert missing(P_FACTORS, rows, 2) == []
    client = await hass_ws_client(studio.hass)
    mismatches: list[Any] = []
    for row in rows:
        reply = await call(client, payload(**row))
        assert reply["success"], row
        written = reply["result"]["info"]
        await studio.reload()
        rt = studio.rt
        frame = rt.frames[DEV]
        boot = await call(client, {"type": f"{DOMAIN}/bootstrap"})
        info = next(f["info"] for f in boot["result"]["frames"] if f["info"]["device_id"] == DEV)
        if info != written:
            mismatches.append((row, "bootstrap", info, written))
        want = {**row, "mat_percent": float(row["mat_percent"])}
        if {k: getattr(frame, k) for k in want} != want:
            mismatches.append((row, "model", frame))
        if frame.to_dict()["orientation"] != SPEC_ORIENTATION[row["mounting"]]:
            mismatches.append((row, "to_dict orientation", frame.to_dict()))
        if FrameInfo.from_dict(frame.to_dict()) != frame:
            mismatches.append((row, "round trip"))
        if worker_mismatch(rt, DEV) is not None:
            mismatches.append((row, worker_mismatch(rt, DEV)))
        # Frames nobody touched keep their cloud name and defaults across reloads.
        untouched = rt.frames[OTHER]
        if (untouched.mounting, untouched.mat_percent, untouched.contain_background) != (
            0,
            0.0,
            "blur",
        ):
            mismatches.append((row, "other frame changed", untouched))
    assert mismatches == []


@pytest.mark.xfail(strict=True, reason="mounting 90.0 survives a reload as a float")
async def test_persistence_float_mounting_reloads_as_int(
    studio: Studio, hass_ws_client: Any
) -> None:
    client = await hass_ws_client(studio.hass)
    assert (await call(client, payload(mounting=90.0)))["success"]
    await studio.reload()
    assert type(studio.rt.frames[DEV].mounting) is int


async def test_non_admin_cannot_update_but_reads_bootstrap(
    studio: Studio, hass_ws_client: Any, hass_read_only_access_token: str
) -> None:
    client = await hass_ws_client(studio.hass, hass_read_only_access_token)
    before = studio.rt.frames[DEV]
    for fields in (
        {"name": "n"},
        {"mounting": 90},
        {"orientation": "landscape"},
        {"mat_percent": 5},
        {"contain_background": "white"},
        {"mounting": 180, "name": "x", "mat_percent": 1, "contain_background": "#000000"},
    ):
        reply = await call(client, payload(**fields))
        assert not reply["success"], fields
        assert reply["error"]["code"] == "unauthorized", fields
    assert studio.rt.frames[DEV] is before
    assert await studio.stored() == {}
    boot = await call(client, {"type": f"{DOMAIN}/bootstrap"})
    assert boot["success"]
    assert boot["result"]["is_admin"] is False
    assert {f["info"]["device_id"] for f in boot["result"]["frames"]} == set(studio.rt.frames)


# ------------------------------------------------------------------ select entity


def state_of(hass: HomeAssistant, entity_id: str) -> State:
    state = hass.states.get(entity_id)
    assert state is not None
    return state


def orientation_entity(studio: Studio) -> str:
    entity_id = er.async_get(studio.hass).async_get_entity_id(
        "select", DOMAIN, f"{DEV}_orientation"
    )
    assert entity_id is not None
    return entity_id


async def test_select_orientation_follows_the_same_mapping(studio: Studio) -> None:
    hass = studio.hass
    entity_id = orientation_entity(studio)
    assert state_of(hass, entity_id).attributes["options"] == ["portrait", "landscape"]
    mismatches: list[Any] = []
    cases = [(s, o) for s in SPEC_MOUNTINGS for o in ("portrait", "landscape")]
    assert len(cases) == 8
    for start, option in cases:
        await set_start(studio, mounting=start)
        await hass.services.async_call(
            "select", "select_option", {"entity_id": entity_id, "option": option}, blocking=True
        )
        await hass.async_block_till_done()
        want = spec_turn(start, option)
        frame = studio.rt.frames[DEV]
        stored = (await studio.stored())[DEV]["mounting"]
        if (frame.mounting, stored, state_of(hass, entity_id).state) != (want, want, option):
            mismatches.append(((start, option), want, frame.mounting, stored))
        if worker_mismatch(studio.rt, DEV) is not None:
            mismatches.append(((start, option), worker_mismatch(studio.rt, DEV)))
    assert mismatches == []


async def test_select_orientation_refuses_other_options(studio: Studio) -> None:
    hass = studio.hass
    entity_id = orientation_entity(studio)
    await set_start(studio, mounting=90)
    before = studio.rt.frames[DEV]
    for option in ("upside_down", "Portrait", ""):
        with pytest.raises(ServiceValidationError):
            await hass.services.async_call(
                "select", "select_option", {"entity_id": entity_id, "option": option}, blocking=True
            )
    entity = hass.data[SELECT_COMPONENT].get_entity(entity_id)
    assert entity is not None
    with pytest.raises(ServiceValidationError) as err:
        await entity.async_select_option("upside_down")
    assert err.value.translation_key == "invalid_mounting"
    assert studio.rt.frames[DEV] is before


async def test_select_state_follows_panel_updates(studio: Studio, hass_ws_client: Any) -> None:
    hass = studio.hass
    entity_id = orientation_entity(studio)
    client = await hass_ws_client(hass)
    for mounting in (90, 180, 270, 0):
        assert (await call(client, payload(mounting=mounting)))["success"]
        await hass.async_block_till_done()
        assert state_of(hass, entity_id).state == SPEC_ORIENTATION[mounting]


# ------------------------------------------------------------------ current picture view


def marker_buffer() -> bytes:
    """Portrait buffer with a red stripe on the right edge and a blue block top left."""
    image = Image.new("RGB", (30, 40), (255, 255, 255))
    image.paste((255, 0, 0), (25, 0, 30, 40))
    image.paste((0, 0, 255), (0, 0, 8, 8))
    out = io.BytesIO()
    image.save(out, "PNG")
    return out.getvalue()


def turned_clockwise(buffer: bytes, degrees: int) -> Image.Image:
    """Independent oracle: the buffer turned clockwise by the mounting."""
    image = Image.open(io.BytesIO(buffer)).convert("RGB")
    for _ in range(degrees // 90):
        image = image.transpose(Image.Transpose.ROTATE_270)  # 90 degrees clockwise
    return image


def close(a: tuple[int, ...], b: tuple[int, ...]) -> bool:
    return all(abs(x - y) <= 40 for x, y in zip(a, b, strict=True))


async def test_frame_current_follows_each_mounting(
    studio: Studio, hass_ws_client: Any, hass_client: Any
) -> None:
    buffer = marker_buffer()
    ws = await hass_ws_client(studio.hass)
    http = await hass_client()
    mismatches: list[Any] = []
    for mounting in SPEC_MOUNTINGS:
        assert (await call(ws, payload(mounting=mounting)))["success"]
        studio.rt.coordinators[DEV].cached = buffer
        reply = await http.get(f"{BASE}/frame/{DEV}/current")
        assert reply.status == 200
        body = await reply.read()
        if mounting == 0 and body != buffer:
            mismatches.append((mounting, "mounting 0 must serve the bytes unchanged"))
        shown = Image.open(io.BytesIO(body)).convert("RGB")
        want = turned_clockwise(buffer, mounting)
        if shown.size != want.size:
            mismatches.append((mounting, shown.size, want.size))
            continue
        for xy in (
            (2, 2),
            (want.width - 3, 2),
            (2, want.height - 3),
            (want.width - 3, want.height - 3),
        ):
            if not close(shown.getpixel(xy), want.getpixel(xy)):  # type: ignore[arg-type]
                mismatches.append((mounting, xy, shown.getpixel(xy), want.getpixel(xy)))
        boot = await call(ws, {"type": f"{DOMAIN}/bootstrap"})
        entry = next(f for f in boot["result"]["frames"] if f["info"]["device_id"] == DEV)
        if not entry["current_url"].split("?v=")[1].split("&")[0].endswith(f"-{mounting}"):
            mismatches.append((mounting, "current_url does not carry the mounting"))
    assert mismatches == []


# ------------------------------------------------------------------ stateful walk

WALK_SEEDS = range(50)
WALK_STEPS = 20


async def walk(studio: Studio, client: Any, seed: int) -> list[Any]:
    """Run one seeded walk; return the broken invariants (empty when all hold)."""
    rng = random.Random(seed)
    mismatches: list[Any] = []
    mounting = 0
    model: dict[str, Any] = {"name": "Start", "mat_percent": 0.0, "contain_background": "blur"}

    async def update(**fields: Any) -> dict[str, Any]:
        reply = await call(client, payload(**fields))
        assert reply["success"], (seed, fields, reply)
        return reply["result"]["info"]  # type: ignore[no-any-return]

    def state() -> dict[str, Any]:
        return {"mounting": mounting, **model}

    async def set_mounting() -> None:
        nonlocal mounting
        mounting = rng.choice(SPEC_MOUNTINGS)
        await update(mounting=mounting)

    async def set_orientation() -> None:
        nonlocal mounting
        option = rng.choice(["portrait", "landscape"])
        mounting = spec_turn(mounting, option)
        await update(orientation=option)

    async def flip() -> None:
        # The panel's "Umdrehen": the same orientation, turned upside down.
        nonlocal mounting
        before = mounting
        mounting = (before + 180) % 360
        info = await update(mounting=mounting)
        if info["orientation"] != SPEC_ORIENTATION[before]:
            mismatches.append((seed, "flip changed the orientation", before))

    async def flip_twice() -> None:
        before = state()
        await flip()
        await flip()
        if {k: getattr(studio.rt.frames[DEV], k) for k in before} != before:
            mismatches.append((seed, "flip twice is not the identity", before))

    async def set_mat() -> None:
        model["mat_percent"] = float(rng.choice([0, 0.5, 7, 12.5, 29.9, 30]))
        await update(mat_percent=model["mat_percent"])

    async def set_background() -> None:
        model["contain_background"] = rng.choice(["blur", "black", "white", "#0a0B0c"])
        await update(contain_background=model["contain_background"])

    rules: list[tuple[str, Callable[[], Any]]] = [
        ("set_mounting", set_mounting),
        ("set_orientation", set_orientation),
        ("flip", flip),
        ("flip_twice", flip_twice),
        ("set_mat", set_mat),
        ("set_background", set_background),
        ("reload", studio.reload),
    ]
    await update(**state())
    for step in range(WALK_STEPS):
        name, rule = rng.choice(rules)
        await rule()
        want = state()
        frame = studio.rt.frames[DEV]
        stored = (await studio.stored())[DEV]
        actual = {k: getattr(frame, k) for k in want}
        stored_want = {k: v for k, v in want.items() if k != "name"}
        if actual != want or {k: stored[k] for k in stored_want} != stored_want:
            mismatches.append((seed, step, name, want, actual, stored))
        if frame.orientation != SPEC_ORIENTATION[mounting]:
            mismatches.append((seed, step, name, "orientation not derived"))
        if (problem := worker_mismatch(studio.rt, DEV)) is not None:
            mismatches.append((seed, step, name, problem))
        if mismatches:
            break
    return mismatches


async def test_stateful_walk(studio: Studio, hass_ws_client: Any) -> None:
    """Seeded random walk one hass, 50 seeds, a model per seed."""
    client = await hass_ws_client(studio.hass)
    mismatches: list[Any] = []
    for seed in WALK_SEEDS:
        mismatches += await walk(studio, client, seed)
    assert mismatches == []
