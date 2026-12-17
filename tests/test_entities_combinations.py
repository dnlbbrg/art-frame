"""Combination matrix for the entities of one frame.

Covers the capability table ("Every entity is created only if its capability is true"),
the entity list, capability states and transient errors, online and data age as separate
entities and the Orientation select.

Every expectation below comes from the oracles in this file, never from the code under test.
"""

from __future__ import annotations

from dataclasses import replace
from datetime import timedelta
import os
import random
from typing import Any
from unittest.mock import AsyncMock, patch

from freezegun.api import FrozenDateTimeFactory
from homeassistant.components.image import async_get_image
from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import Event, HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import entity_registry as er
from hypothesis import HealthCheck, given, settings, strategies as st
import pytest
from pytest_homeassistant.common import async_fire_time_changed

from custom_components.artframe_studio.api.errors import ApiCommandError, ApiError
from custom_components.artframe_studio.capabilities import capabilities_for, generation_for
from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.models import Capability, DeliveryPhase, FrameInfo, Support
from custom_components.artframe_studio.models_schedule import Rotation
from custom_components.artframe_studio.runtime import async_notify_changed

from .allpairs import covering, missing
from .entities_combinations_support import (
    DEVICE_ID,
    DOMAIN_OF,
    NOW,
    MatrixRuntime,
    delivery,
    registry_by_key,
    setup,
    status,
)

FULL = bool(os.environ.get("ARTFRAME_MATRIX_FULL"))


@pytest.fixture(autouse=True)
def no_sidebar_panel() -> Any:
    """The sidebar panel needs the frontend package, which is not installed here."""
    with patch(
        "custom_components.artframe_studio.panel.panel_custom.async_register_panel",
        new_callable=AsyncMock,
    ):
        yield


# --------------------------------------------------------------------------- Matrix A

MODELS = {
    "gen1": "AI Art Frame",
    "gen2": "AI Art Frame 2",
    # Unknown model whose discovery status carried none of the read-only keys.
    "unknown_bare": "AI Art Frame 9",
    # Unknown model whose discovery status carried battery, version and onlineStatus
    # (minus whatever the status shape leaves out).
    "unknown_keys": "AI Art Frame 9",
}
SHAPES = ["full", "battery_none", "online_none", "version_missing", "display_mode_none"]
FACTORS: dict[str, list[Any]] = {
    "generation": list(MODELS),
    "app": [True, False],
    "shape": SHAPES,
}
ROWS = covering(FACTORS, strength=3)

UPLOAD_KEYS = {"delivery_state", "rotation_album", "rotation_interval", "rotation", "image"}
NEXT_PREVIOUS_KEYS = {"next", "previous"}
STATUS_KEY_OF = {"battery": "battery", "firmware": "version", "online": "onlineStatus"}


def discovery_keys(generation: str, shape: str) -> set[str]:
    """Vendor status keys an unknown model reported at discovery."""
    if generation != "unknown_keys":
        return set()
    keys = {"battery", "version", "onlineStatus"}
    keys -= {
        "battery_none": {"battery"},
        "online_none": {"onlineStatus"},
        "version_missing": {"version"},
    }.get(shape, set())
    return keys


def expected_entities(generation: str, app: bool, shape: str) -> dict[str, bool]:
    """Oracle: entity key -> enabled by default."""
    known = generation in ("gen1", "gen2")
    # Every frame gets a flip button, whatever its capabilities.
    out = {
        "orientation": True,
        "flip": True,
        "current": True,
        "last_change": True,
        "data_age": False,
    }
    # Upload/next/previous: yes on Gen 1 and 2; unknown "yes if OpenAPI accepts", which
    # makes "unverified": created, but disabled until the user enables it.
    for key in UPLOAD_KEYS | NEXT_PREVIOUS_KEYS:
        out[key] = known
    # Battery, firmware, online: yes on Gen 1 and 2, unknown "if present in status".
    keys = discovery_keys(generation, shape)
    for key, status_key in STATUS_KEY_OF.items():
        if known or status_key in keys:
            out[key] = True
    # The battery runtime forecast rides on the same capability as the battery level.
    if "battery" in out:
        out["battery_runtime"] = True
    # DisplayMode meaningful: Gen 2 only.
    if generation == "gen2":
        out["display_mode"] = True
    # Album listing (app API): yes on Gen 1 and 2, "probe" on unknown models (a read-only
    # feature). Without the app API there is nothing to list.
    if app:
        out["album_count"] = True
    # Sleep entities ride on the capability the rotation switch needs, so they are enabled or
    # disabled (probe) exactly like it.
    if "rotation" in out:
        out["sleep"] = out["rotation"]
    out["asleep"] = True  # the binary sensor needs no capability: sleep is local
    return out


def make_frame(generation: str, app: bool, shape: str) -> FrameInfo:
    model = MODELS[generation]
    firmware = None if shape == "version_missing" else "0.9.0"
    return FrameInfo(
        device_id=DEVICE_ID,
        name="Frame",
        model=model,
        generation=generation_for(model),
        firmware=firmware,
        capabilities=capabilities_for(model, firmware, discovery_keys(generation, shape), app),
    )


def make_status(shape: str) -> Any:
    return status(
        battery=None if shape == "battery_none" else 77,
        online=None if shape == "online_none" else True,
        firmware=None if shape == "version_missing" else "1.2.3",
        display_mode=None if shape == "display_mode_none" else 1,
    )


def expected_state(key: str, shape: str) -> str | None:
    """Oracle: state right after setup; None values show `unknown`, never an error."""
    return {
        "battery": STATE_UNKNOWN if shape == "battery_none" else "77",
        "battery_runtime": STATE_UNKNOWN,
        "online": STATE_UNKNOWN if shape == "online_none" else "on",
        "firmware": STATE_UNKNOWN if shape == "version_missing" else "1.2.3",
        "display_mode": STATE_UNKNOWN if shape == "display_mode_none" else "1",
        "album_count": "0",
        "last_change": NOW.isoformat(),
        "current": NOW.isoformat(),
        "delivery_state": STATE_UNKNOWN,
        "orientation": "portrait",
        "rotation_interval": "60",
        "rotation": "off",
        "sleep": "off",
        "asleep": "off",
        "rotation_album": STATE_UNKNOWN,
        "next": STATE_UNKNOWN,
        "previous": STATE_UNKNOWN,
        "flip": STATE_UNKNOWN,
        "image": STATE_UNKNOWN,
        "data_age": None,  # Depends on the clock; checked as a number.
    }[key]


def row_id(row: dict[str, Any]) -> str:
    return f"{row['generation']}-{'app' if row['app'] else 'noapp'}-{row['shape']}"


def test_matrix_a_is_full_cartesian() -> None:
    assert len(ROWS) == 40
    assert missing(FACTORS, ROWS, 3) == []


async def assert_states(
    hass: HomeAssistant, entries: dict[str, er.RegistryEntry], keys: set[str], shape: str
) -> list[tuple[str, str | None, str | None]]:
    bad: list[tuple[str, str | None, str | None]] = []
    for key in sorted(keys):
        state = hass.states.get(entries[key].entity_id)
        actual = state.state if state else None
        want = expected_state(key, shape)
        if key == "data_age":
            if actual is None or not actual.isdigit():
                bad.append((key, "<seconds>", actual))
        elif actual != want:
            bad.append((key, want, actual))
    return bad


async def toggle_availability(
    hass: HomeAssistant,
    runtime: MatrixRuntime,
    entries: dict[str, er.RegistryEntry],
    keys: set[str],
    shape: str,
) -> list[Any]:
    """A transient error marks every entity unavailable and removes none."""
    bad: list[Any] = []
    coordinator = runtime.coordinators[DEVICE_ID]
    before = set(er.async_get(hass).entities)
    coordinator.last_update_success = False
    coordinator.async_update_listeners()
    await hass.async_block_till_done()
    # Sleep is local state: it stays available while the cloud cannot be reached.
    for key in sorted(keys - {"sleep", "asleep"}):
        state = hass.states.get(entries[key].entity_id)
        if state is None or state.state != STATE_UNAVAILABLE:
            bad.append(("failure", key, state.state if state else None))
    if set(er.async_get(hass).entities) != before:
        bad.append(("registry changed", sorted(before ^ set(er.async_get(hass).entities))))
    coordinator.last_update_success = True
    coordinator.async_update_listeners()
    await hass.async_block_till_done()
    bad += [("recovery", *m) for m in await assert_states(hass, entries, keys, shape)]
    return bad


@pytest.mark.parametrize("row", ROWS, ids=row_id)
async def test_matrix_a_defaults(hass: HomeAssistant, row: dict[str, Any]) -> None:
    """Registry with default enablement: ids, unique ids, disabled_by, states, availability."""
    generation, app, shape = row["generation"], row["app"], row["shape"]
    expected = expected_entities(generation, app, shape)
    _, runtime = await setup(hass, make_frame(generation, app, shape), make_status(shape))

    entries = registry_by_key(hass, DEVICE_ID)
    assert sorted(entries) == sorted(expected)
    for key, entry in entries.items():
        assert entry.unique_id == f"{DEVICE_ID}_{key}"
        assert entry.domain == DOMAIN_OF[key], key
        assert entry.platform == DOMAIN
        want = None if expected[key] else er.RegistryEntryDisabler.INTEGRATION
        assert entry.disabled_by == want, key
    # Nothing greyed out: disabled entities have no state at all.
    for key, enabled in expected.items():
        assert (hass.states.get(entries[key].entity_id) is not None) is enabled, key

    enabled_keys = {k for k, v in expected.items() if v}
    assert await assert_states(hass, entries, enabled_keys, shape) == []
    assert await toggle_availability(hass, runtime, entries, enabled_keys, shape) == []


@pytest.mark.parametrize("row", ROWS, ids=row_id)
async def test_matrix_a_all_enabled(hass: HomeAssistant, row: dict[str, Any]) -> None:
    """With every created entity enabled by the user: states and availability of all of them."""
    generation, app, shape = row["generation"], row["app"], row["shape"]
    expected = expected_entities(generation, app, shape)
    reg = er.async_get(hass)
    # Pre-registered entries without disabled_by are what the user enabling them leaves behind.
    for key in expected:
        reg.async_get_or_create(DOMAIN_OF[key], DOMAIN, f"{DEVICE_ID}_{key}")
    _, runtime = await setup(hass, make_frame(generation, app, shape), make_status(shape))

    entries = registry_by_key(hass, DEVICE_ID)
    assert sorted(entries) == sorted(expected)
    with_state = {k for k, e in entries.items() if hass.states.get(e.entity_id) is not None}
    assert with_state == set(expected)
    assert await assert_states(hass, entries, set(expected), shape) == []
    assert await toggle_availability(hass, runtime, entries, set(expected), shape) == []


# ------------------------------------------------------------- capabilities, property based

KNOWN_STATUS_KEYS = ["battery", "version", "onlineStatus", "displayMode", "slideShow"]


@settings(
    max_examples=200,
    deadline=None,
    derandomize=True,
    database=None,
    suppress_health_check=[HealthCheck.too_slow],
)
@given(
    device_type=st.text(max_size=20).filter(lambda t: t not in ("AI Art Frame", "AI Art Frame 2")),
    firmware=st.none() | st.text(max_size=8),
    keys=st.sets(st.sampled_from(KNOWN_STATUS_KEYS)),
    app=st.booleans(),
)
def test_unknown_model_capabilities(
    device_type: str, firmware: str | None, keys: set[str], app: bool
) -> None:
    """For every unknown model, firmware, status key set and app state."""
    caps = capabilities_for(device_type, firmware, keys, app)
    assert set(caps) == set(Capability)
    assert caps[Capability.UPLOAD] is Support.UNVERIFIED
    assert caps[Capability.NEXT_PREVIOUS] is Support.UNVERIFIED
    # "Delete stays hidden until the model is known."
    assert caps[Capability.DELETE] is Support.UNSUPPORTED
    for cap, key in (
        (Capability.BATTERY, "battery"),
        (Capability.FIRMWARE, "version"),
        (Capability.ONLINE_STATUS, "onlineStatus"),
    ):
        assert caps[cap] is (Support.SUPPORTED if key in keys else Support.UNSUPPORTED)
    assert caps[Capability.ALBUM_LIST] is (Support.SUPPORTED if app else Support.UNSUPPORTED)


@settings(max_examples=100, deadline=None, derandomize=True, database=None)
@given(
    generation=st.sampled_from([1, 2]),
    firmware=st.none() | st.text(max_size=8),
    keys=st.sets(st.sampled_from(KNOWN_STATUS_KEYS)),
    app=st.booleans(),
)
def test_known_model_capabilities(
    generation: int, firmware: str | None, keys: set[str], app: bool
) -> None:
    """Gen 1 and Gen 2 rows do not depend on firmware or status keys."""
    model = "AI Art Frame" if generation == 1 else "AI Art Frame 2"
    caps = capabilities_for(model, firmware, keys, app)
    gen1_no = {Capability.UPLOAD_JOINS_ROTATION, Capability.DISPLAY_MODE, Capability.GALLERY_TITLES}
    for cap in Capability:
        if cap is Capability.ALBUM_LIST:
            want = Support.SUPPORTED if app else Support.UNSUPPORTED
        elif generation == 1 and cap in gen1_no:
            want = Support.UNSUPPORTED
        else:
            want = Support.SUPPORTED
        assert caps[cap] is want, cap


# ------------------------------------------------------------------- value tables (Gen 2)

GEN2 = make_frame("gen2", True, "full")


def eid(hass: HomeAssistant, key: str) -> str:
    return registry_by_key(hass, DEVICE_ID)[key].entity_id


def state_of(hass: HomeAssistant, key: str) -> str | None:
    state = hass.states.get(eid(hass, key))
    return state.state if state else None


def entity_obj(hass: HomeAssistant, key: str) -> Any:
    return hass.data[DOMAIN_OF[key]].get_entity(eid(hass, key))


async def reload_albums(hass: HomeAssistant, runtime: MatrixRuntime) -> None:
    """The album select reloads names when the library reports album changes."""
    async_notify_changed(hass, "albums")
    await hass.async_block_till_done()


async def test_rotation_interval_values(hass: HomeAssistant) -> None:
    _, runtime = await setup(hass, GEN2, status())
    scheduler = runtime.scheduler
    # Default shown without a rotation.
    assert state_of(hass, "rotation_interval") == "60"
    assert scheduler.rotation_for_frame(DEVICE_ID) is None

    # (value, accepted, stored afterwards); 15..10080 minutes, whole minutes (int(value)).
    table: list[tuple[float, bool, int]] = [
        (14, False, 60),
        (15, True, 15),
        (15.5, True, 15),
        (30.7, True, 30),
        (1440, True, 1440),
        (10081, False, 1440),
        (-1, False, 1440),
    ]
    bad = []
    for value, accepted, stored in table:
        raised = False
        try:
            await hass.services.async_call(
                "number",
                "set_value",
                {"entity_id": eid(hass, "rotation_interval"), "value": value},
                blocking=True,
            )
        except ServiceValidationError:
            raised = True
        rotation = scheduler.rotation_for_frame(DEVICE_ID)
        got = (
            not raised,
            state_of(hass, "rotation_interval"),
            rotation and rotation.interval_minutes,
        )
        want = (accepted, str(stored), None if stored == 60 and not accepted else stored)
        if got != want:
            bad.append((value, want, got))
    assert bad == []
    rotation = scheduler.rotation_for_frame(DEVICE_ID)
    # Setting the interval alone creates a disabled rotation without an album.
    assert rotation is not None and (rotation.enabled, rotation.album_id) == (False, "")


# Matrix A: (mounting, chosen orientation) -> mounting afterwards.
ORIENTATION_ORACLE = {
    (0, "portrait"): 0,
    (0, "landscape"): 270,
    (90, "portrait"): 180,
    (90, "landscape"): 90,
    (180, "portrait"): 180,
    (180, "landscape"): 90,
    (270, "portrait"): 0,
    (270, "landscape"): 270,
}


async def test_orientation_select_table(hass: HomeAssistant) -> None:
    _, runtime = await setup(hass, GEN2, status())
    assert len(ORIENTATION_ORACLE) == 8
    state = hass.states.get(eid(hass, "orientation"))
    assert state is not None and state.attributes["options"] == ["portrait", "landscape"]
    bad = []
    for (mounting, option), want in ORIENTATION_ORACLE.items():
        runtime.frames[DEVICE_ID] = replace(runtime.frames[DEVICE_ID], mounting=mounting)
        await hass.services.async_call(
            "select",
            "select_option",
            {"entity_id": eid(hass, "orientation"), "option": option},
            blocking=True,
        )
        await hass.async_block_till_done()
        stored = (await runtime.settings_store.async_load() or {}).get(DEVICE_ID, {})
        got = (
            runtime.frames[DEVICE_ID].mounting,
            state_of(hass, "orientation"),
            runtime.coordinators[DEVICE_ID].frame is runtime.frames[DEVICE_ID],
            stored.get("mounting"),
        )
        if got != (want, option, True, want):
            bad.append(((mounting, option), want, got))
    assert bad == []

    before = runtime.frames[DEVICE_ID]
    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(
            "select",
            "select_option",
            {"entity_id": eid(hass, "orientation"), "option": "diagonal"},
            blocking=True,
        )
    with pytest.raises(ServiceValidationError) as err:
        await entity_obj(hass, "orientation").async_select_option("diagonal")
    assert err.value.translation_key == "invalid_mounting"
    assert runtime.frames[DEVICE_ID] == before


# library -> albums as (id, name)
LIBRARIES: dict[str, list[tuple[str, str]]] = {
    "none": [],
    "one": [("a1", "Summer")],
    "two_same_name": [("a1", "Same"), ("a2", "Same")],
}


@pytest.mark.parametrize(
    "library",
    [
        "none",
        "one",
        "two_same_name",
    ],
)
async def test_rotation_album_libraries(hass: HomeAssistant, library: str) -> None:
    _, runtime = await setup(hass, GEN2, status())
    albums = LIBRARIES[library]
    runtime.library.set_albums(*albums)
    await reload_albums(hass, runtime)
    state = hass.states.get(eid(hass, "rotation_album"))
    assert state is not None
    options = state.attributes["options"]
    # Every album is choosable on its own: one option per album.
    assert len(options) == len(albums)
    chosen = set()
    for option in options:
        await hass.services.async_call(
            "select",
            "select_option",
            {"entity_id": eid(hass, "rotation_album"), "option": option},
            blocking=True,
        )
        rotation = runtime.scheduler.rotation_for_frame(DEVICE_ID)
        assert rotation is not None
        chosen.add(rotation.album_id)
        assert state_of(hass, "rotation_album") == option
    assert chosen == {i for i, _ in albums}

    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(
            "select",
            "select_option",
            {"entity_id": eid(hass, "rotation_album"), "option": "Nope"},
            blocking=True,
        )
    with pytest.raises(ServiceValidationError) as err:
        await entity_obj(hass, "rotation_album").async_select_option("Nope")
    assert err.value.translation_key == "unknown_album"


SWITCH_STATES = ["no_rotation", "empty_album", "with_album", "over_budget"]
SWITCH_FACTORS: dict[str, list[Any]] = {"state": SWITCH_STATES, "action": ["on", "off"]}


async def test_rotation_switch_table(hass: HomeAssistant) -> None:
    _, runtime = await setup(hass, GEN2, status())
    scheduler = runtime.scheduler
    runtime.library.set_albums(("a1", "Summer"))
    rows = covering(SWITCH_FACTORS, strength=2)
    assert len(rows) == 8 and missing(SWITCH_FACTORS, rows, 2) == []
    rid = f"frame_{DEVICE_ID}"

    def rotation(album_id: str, enabled: bool) -> Rotation:
        return Rotation(rid, "frame", DEVICE_ID, album_id, 45, "shuffle", enabled)

    bad = []
    for row in rows:
        state, action = row["state"], row["action"]
        runtime.limiter.cost = 0
        await scheduler.delete(rid)
        # Turning off is only meaningful from on, where on is reachable.
        start_on = action == "off" and state in ("with_album", "over_budget")
        if state != "no_rotation":
            album = "" if state == "empty_album" else "a1"
            await scheduler.upsert(rotation(album, start_on))
        if state == "over_budget":
            runtime.limiter.cost = 2000
        await hass.async_block_till_done()
        before = scheduler.rotation_for_frame(DEVICE_ID)

        error: str | None = None
        try:
            await hass.services.async_call(
                "switch", f"turn_{action}", {"entity_id": eid(hass, "rotation")}, blocking=True
            )
        except ServiceValidationError as err:
            error = err.translation_key or "service_validation"
        after = scheduler.rotation_for_frame(DEVICE_ID)

        # Oracle.
        if action == "on" and state in ("no_rotation", "empty_album"):
            want_error, want_on = "rotation_needs_album", False
        elif action == "on" and state == "over_budget":
            want_error, want_on = "budget_exceeded", False
        else:
            want_error, want_on = None, action == "on"
        want_rotation = None if before is None else replace(before, enabled=want_on)
        got = (error, state_of(hass, "rotation"), after)
        want = (want_error, "on" if want_on else "off", want_rotation)
        if got != want:
            bad.append((row, want, got))
    assert bad == []


async def test_delivery_state_table(hass: HomeAssistant) -> None:
    _, runtime = await setup(hass, GEN2, status())
    queue = runtime.queues[DEVICE_ID]
    sensor = eid(hass, "delivery_state")
    state = hass.states.get(sensor)
    assert state is not None and state.state == STATE_UNKNOWN
    assert "delivery_id" not in state.attributes
    assert state.attributes["options"] == [p.value for p in DeliveryPhase]

    rows = [(phase, where) for phase in DeliveryPhase for where in ("current", "history")]
    assert len(rows) == 24
    bad = []
    for n, (phase, where) in enumerate(rows):
        item = delivery(phase, n, error="boom" if n % 3 == 0 else None, updated_at=NOW)
        if where == "current":
            queue.current_delivery = item
            queue.past = [delivery(DeliveryPhase.FAILED, 900)]
        else:
            queue.current_delivery = None
            # The latest by updated_at wins, wherever it sits in the history.
            older = delivery(DeliveryPhase.EXPIRED, 901, updated_at=NOW - timedelta(hours=1))
            queue.past = [item, older]
        queue.emit(item)
        await hass.async_block_till_done()
        state = hass.states.get(sensor)
        got = (
            state.state if state else None,
            {k: state.attributes.get(k) for k in ("delivery_id", "image_id", "source", "error")}
            if state
            else None,
        )
        want = (
            phase.value,
            {
                "delivery_id": item.id,
                "image_id": item.image_id,
                "source": item.source,
                "error": item.error,
            },
        )
        if got != want:
            bad.append(((phase.value, where), want, got))
    assert bad == []


FIRING = {
    DeliveryPhase.SHOWN: "shown",
    DeliveryPhase.REPLACED: "replaced",
    DeliveryPhase.FAILED: "failed",
}


async def test_image_event_table(hass: HomeAssistant) -> None:
    _, runtime = await setup(hass, GEN2, status())
    queue = runtime.queues[DEVICE_ID]
    event_id = eid(hass, "image")
    state = hass.states.get(event_id)
    assert state is not None and state.attributes["event_types"] == ["shown", "replaced", "failed"]
    changes: list[Event] = []
    hass.bus.async_listen(
        "state_changed",
        lambda e: changes.append(e) if e.data["entity_id"] == event_id else None,
    )
    phases = list(DeliveryPhase)
    assert len(phases) == 12
    bad = []
    for n, phase in enumerate(phases):
        changes.clear()
        item = delivery(phase, n, error="boom" if phase is DeliveryPhase.FAILED else None)
        queue.emit(item)
        await hass.async_block_till_done()
        if phase in FIRING:
            new = changes[-1].data["new_state"] if changes else None
            got: Any = (
                len(changes),
                new.attributes.get("event_type") if new else None,
                {k: new.attributes.get(k) for k in ("delivery_id", "image_id", "source", "error")}
                if new
                else None,
            )
            want: Any = (
                1,
                FIRING[phase],
                {
                    "delivery_id": item.id,
                    "image_id": item.image_id,
                    "source": item.source,
                    "error": item.error,
                },
            )
        else:
            got, want = len(changes), 0
        if got != want:
            bad.append((phase.value, want, got))
    assert bad == []


async def test_buttons_table(hass: HomeAssistant) -> None:
    _, runtime = await setup(hass, GEN2, status())
    coordinator = runtime.coordinators[DEVICE_ID]
    bad = []
    for key in ("next", "previous"):
        for outcome in ("ok", "api_error"):
            runtime.openapi.calls.clear()
            coordinator.refreshes = 0
            runtime.openapi.error = ApiCommandError(190, "nope") if outcome == "api_error" else None
            error: HomeAssistantError | None = None
            try:
                await hass.services.async_call(
                    "button", "press", {"entity_id": eid(hass, key)}, blocking=True
                )
            except HomeAssistantError as err:
                error = err
            if outcome == "ok":
                got: Any = (error, runtime.openapi.calls, coordinator.refreshes)
                want: Any = (None, [(key, DEVICE_ID)], 1)
            else:
                got = (
                    type(error).__name__ if error else None,
                    error and error.translation_key,
                    error and error.translation_placeholders,
                    isinstance(error and error.__cause__, ApiError),
                    coordinator.refreshes,
                )
                want = ("HomeAssistantError", "command_failed", {"error": "190: nope"}, True, 0)
            if got != want:
                bad.append(((key, outcome), want, got))
    assert bad == []


async def test_image_token_follows_object_key(hass: HomeAssistant) -> None:
    _, runtime = await setup(hass, GEN2, status())
    coordinator = runtime.coordinators[DEVICE_ID]
    image_id = eid(hass, "current")

    def token() -> str:
        state = hass.states.get(image_id)
        assert state is not None
        return str(state.attributes["access_token"])

    # (object key or None, observed_at offset in minutes, token must change)
    steps: list[tuple[str | None, int, bool]] = [
        ("img/a.jpg", 5, False),
        ("img/b.jpg", 5, True),
        ("img/b.jpg", 10, False),
        (None, 15, True),
        (None, 20, False),
        ("img/b.jpg", 25, True),
        ("img/a.jpg", 30, True),
    ]
    bad = []
    previous = token()
    for key, minutes, changes in steps:
        coordinator.data = status(object_key=key, observed_at=NOW + timedelta(minutes=minutes))
        coordinator.cached = f"bytes-{key}".encode()
        coordinator.async_update_listeners()
        await hass.async_block_till_done()
        now_token = token()
        image = await async_get_image(hass, image_id)
        got = (now_token != previous, image.content)
        if got != (changes, f"bytes-{key}".encode()):
            bad.append(((key, minutes), (changes, f"bytes-{key}"), got))
        previous = now_token
    assert bad == []


async def test_data_age_ticks_every_minute_separate_from_online(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """Online and data age are separate; data age is disabled by default and ticks."""
    freezer.move_to(NOW)
    er.async_get(hass).async_get_or_create("sensor", DOMAIN, f"{DEVICE_ID}_data_age")
    _, runtime = await setup(hass, GEN2, status(online=False))
    assert state_of(hass, "data_age") == "0"
    assert state_of(hass, "online") == "off"

    freezer.move_to(NOW + timedelta(seconds=30))
    async_fire_time_changed(hass, NOW + timedelta(seconds=30))
    await hass.async_block_till_done()
    # No tick before the minute is over.
    assert state_of(hass, "data_age") == "0"

    freezer.move_to(NOW + timedelta(seconds=61))
    async_fire_time_changed(hass, NOW + timedelta(seconds=61))
    await hass.async_block_till_done()
    assert state_of(hass, "data_age") == "61"
    assert state_of(hass, "online") == "off"

    # A fresh observation resets the age; online follows its own value.
    runtime.coordinators[DEVICE_ID].data = status(
        online=True, observed_at=NOW + timedelta(seconds=61)
    )
    runtime.coordinators[DEVICE_ID].async_update_listeners()
    await hass.async_block_till_done()
    assert (state_of(hass, "data_age"), state_of(hass, "online")) == ("0", "on")


# ---------------------------------------------------------------------- stateful walk

WALK_SEEDS = range(200) if FULL else range(50)
WALK_STEPS = 25
INTERVALS = [-1, 5, 14, 15, 15.5, 30.7, 60, 1440, 10081]


async def test_rotation_controls_walk(hass: HomeAssistant) -> None:
    """Seeded random walk over the rotation entities against a plain reference model.

    Variant: seeded walk, one hass setup, the model is reset per seed.
    """
    _, runtime = await setup(hass, GEN2, status())
    scheduler = runtime.scheduler
    rid = f"frame_{DEVICE_ID}"
    failures: list[Any] = []
    seen_outcomes: set[tuple[str, bool]] = set()

    for seed in WALK_SEEDS:
        rng = random.Random(seed)
        await scheduler.delete(rid)
        runtime.library.set_albums(("a0", "Album 0"))
        await reload_albums(hass, runtime)
        albums = {"a0": "Album 0"}
        next_id = 1
        # Reference model: None or (album_id, interval, enabled).
        model: tuple[str, int, bool] | None = None
        trace: list[str] = []

        for _ in range(WALK_STEPS):
            rule = rng.choice(
                ["set_interval", "select_album", "toggle", "delete_album", "add_album"]
            )
            ok = True
            if rule == "set_interval":
                value = rng.choice(INTERVALS)
                trace.append(f"interval {value}")
                try:
                    await hass.services.async_call(
                        "number",
                        "set_value",
                        {"entity_id": eid(hass, "rotation_interval"), "value": value},
                        blocking=True,
                    )
                except ServiceValidationError:
                    ok = False
                if 15 <= value <= 10080:
                    album, _, enabled = model or ("", 60, False)
                    model = (album, int(value), enabled)
                elif ok:
                    failures.append((seed, trace[:], "out of range accepted"))
            elif rule == "select_album":
                names = [*albums.values(), "Gone"]
                name = rng.choice(names)
                trace.append(f"select {name}")
                try:
                    await hass.services.async_call(
                        "select",
                        "select_option",
                        {"entity_id": eid(hass, "rotation_album"), "option": name},
                        blocking=True,
                    )
                except ServiceValidationError:
                    ok = False
                album_id = next((i for i, n in albums.items() if n == name), None)
                if album_id is not None:
                    _, interval, enabled = model or ("", 60, False)
                    model = (album_id, interval, enabled)
                elif ok:
                    failures.append((seed, trace[:], "unknown album accepted"))
            elif rule == "toggle":
                on = state_of(hass, "rotation") == "on"
                trace.append("off" if on else "on")
                try:
                    await hass.services.async_call(
                        "switch",
                        "turn_off" if on else "turn_on",
                        {"entity_id": eid(hass, "rotation")},
                        blocking=True,
                    )
                except ServiceValidationError:
                    ok = False
                if model is not None and (on or model[0]):
                    model = (model[0], model[1], not on)
                elif ok and not on:
                    failures.append((seed, trace[:], "on without album accepted"))
            elif rule == "delete_album" and albums:
                victim = rng.choice(sorted(albums))
                trace.append(f"delete {victim}")
                del albums[victim]
                runtime.library.set_albums(*albums.items())
                await reload_albums(hass, runtime)
            elif rule == "add_album":
                albums[f"a{next_id}"] = f"Album {next_id}"
                trace.append(f"add a{next_id}")
                next_id += 1
                runtime.library.set_albums(*albums.items())
                await reload_albums(hass, runtime)

            seen_outcomes.add((rule, ok))
            rotation = scheduler.rotation_for_frame(DEVICE_ID)
            actual = (
                None
                if rotation is None
                else (rotation.album_id, rotation.interval_minutes, rotation.enabled)
            )
            album_name = albums.get(model[0]) if model else None
            seen = (
                state_of(hass, "rotation"),
                state_of(hass, "rotation_interval"),
                state_of(hass, "rotation_album"),
            )
            want = (
                "on" if model and model[2] else "off",
                str(model[1]) if model else "60",
                album_name or STATE_UNKNOWN,
            )
            if actual != model or seen != want:
                failures.append((seed, trace[:], (model, want), (actual, seen)))
                break
    assert failures == []
    # The walk reached every rule, accepted and refused where a rule can refuse.
    assert seen_outcomes == {
        ("set_interval", True),
        ("set_interval", False),
        ("select_album", True),
        ("select_album", False),
        ("toggle", True),
        ("toggle", False),
        ("delete_album", True),
        ("add_album", True),
    }
