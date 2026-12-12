"""Combination matrix for the actions in services.py.

Expected values come from small oracle functions written independently,
never from the code under test. Rows where the code contradicts the intended behaviour are split off
into strict xfail tests named after their gap id.
"""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import dataclass, field, replace
from datetime import timedelta
import hashlib
import importlib
import io
from itertools import count, product
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, patch

from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError, Unauthorized
from homeassistant.helpers import (
    area_registry as ar,
    config_validation as cv,
    device_registry as dr,
    entity_registry as er,
)
from homeassistant.helpers.storage import Store
from hypothesis import HealthCheck, given, settings, strategies as st
from PIL import Image
import probatio
import pytest
from pytest_homeassistant.common import MockUser
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker
import yaml

from custom_components.artframe_studio import frame_sync as real_frame_sync, services
from custom_components.artframe_studio.capabilities import capabilities_for
from custom_components.artframe_studio.const import (
    DOMAIN,
    PRIORITY_AUTOMATION,
    PRIORITY_MANUAL,
)
from custom_components.artframe_studio.models import (
    AlbumEntry,
    Capability,
    FrameInfo,
    Placement,
    Rotation,
    Support,
)
from custom_components.artframe_studio.places import DEFAULT_BACKGROUND
from custom_components.artframe_studio.scheduler import RotationScheduler
from tests.allpairs import covering, missing
from tests.module_fakes import (
    FakeQueue,
    Spy,
    config_dir,
    devices_mock,
    make_entry,
    mock_deps,
    platforms,
    spy,
)
from tests.sleep_support import make_sleep

__all__ = ["config_dir", "devices_mock", "mock_deps", "platforms", "spy"]

SVC = "custom_components.artframe_studio.services"
FETCH = f"{SVC}.async_fetch_image"
GEN1 = "AA0000000001"
HALL = "AA0000000002"  # second Gen 1
GEN2 = "AA0000000003"
BED = "AA0000000004"  # second Gen 2
UNKNOWN = "AA0000000009"
ABSENT = "<absent>"
BIG_SHARE = 10_000_000
ADMIN_ONLY = {"start_rotation", "stop_rotation", "delete_from_frame", "import_media"}
ALL_SERVICES = [
    "show_image",
    "show_random",
    "show_temporarily",
    "restore",
    "next",
    "previous",
    "import_media",
    "sleep",
    "wake",
    "start_rotation",
    "stop_rotation",
    "delete_from_frame",
]


def png(color: tuple[int, int, int] = (200, 10, 10), size: tuple[int, int] = (60, 80)) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, "PNG")
    return out.getvalue()


@dataclass
class World:
    """One loaded entry with Gen 1, Gen 2, an unknown model, an area and three places."""

    hass: HomeAssistant
    entry: Any
    spy: Spy
    dev: dict[str, str]
    entity_gen1: str
    area_id: str
    place_both: str  # GEN1, GEN2 in this order
    place_hall: str  # HALL, BED
    place_empty: str
    image_id: str
    user: MockUser
    admin: MockUser
    seq: Iterator[int] = field(default_factory=count)

    @property
    def runtime(self) -> Any:
        return self.entry.runtime_data

    def clear(self) -> None:
        for queue in self.spy.queues.values():
            queue.submitted.clear()
            queue.restored = 0

    def target(self, name: str) -> dict[str, Any]:
        return {
            "device_gen2": {"device_id": self.dev[GEN2]},
            "entity_gen1": {"entity_id": self.entity_gen1},
            "area_both": {"area_id": self.area_id},
            "place_both": {"place_id": self.place_both},
            "device_gen2+place": {"device_id": self.dev[GEN2], "place_id": self.place_both},
            "unknown_device": {"device_id": self.dev[UNKNOWN]},
            "none": {},
            "empty_place": {"place_id": self.place_empty},
            "unknown_place": {"place_id": "nope"},
        }[name]

    def context(self, name: str) -> Context:
        return {
            "user": Context(user_id=self.user.id),
            "admin": Context(user_id=self.admin.id),
            "none": Context(),
        }[name]

    def submits(self) -> list[tuple[str, dict[str, Any]]]:
        return [(d, s) for d, q in self.spy.queues.items() for s in q.submitted]

    def real_scheduler(self, share: int = BIG_SHARE) -> RotationScheduler:
        rt = self.runtime
        store = Store(self.hass, 1, f"{DOMAIN}.matrix_rotations_{next(self.seq)}")
        sched = RotationScheduler(
            self.hass,
            store,
            rt.queues,
            rt.library,
            rt.limiter,
            rt.places,
            sleep=make_sleep(self.hass, store, rt.places, rt.queues),
            daily_share=share,
        )
        rt.scheduler = sched
        return sched


@pytest.fixture
async def world(
    hass: HomeAssistant,
    spy: Spy,
    config_dir: Path,
    devices_mock: AiohttpClientMocker,
    hass_read_only_user: MockUser,
    hass_admin_user: MockUser,
) -> World:
    entry = make_entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    runtime = entry.runtime_data
    runtime.app = None
    model = "AI Art Frame X"
    unknown = FrameInfo(
        device_id=UNKNOWN,
        name="Unknown model",
        model=model,
        generation=None,
        firmware=None,
        capabilities=capabilities_for(model, None, set(), False),
    )
    runtime.frames[UNKNOWN] = unknown
    runtime.queues[UNKNOWN] = FakeQueue(hass, entry, unknown, None, None, None, None)
    devices = dr.async_get(hass)
    dev = {
        frame_id: devices.async_get_or_create(
            config_entry_id=entry.entry_id, identifiers={(DOMAIN, frame_id)}, name=frame_id
        ).id
        for frame_id in runtime.frames
    }
    area = ar.async_get(hass).async_create("Living room")
    for frame_id in (GEN1, GEN2):
        devices.async_update_device(dev[frame_id], area_id=area.id)
    entity = er.async_get(hass).async_get_or_create(
        "sensor", DOMAIN, f"{GEN1}_battery", config_entry=entry, device_id=dev[GEN1]
    )
    places = runtime.places
    both = await places.create("Wall both", DEFAULT_BACKGROUND)
    await places.set_placements(
        both.id, [Placement(GEN1, 0.1, 0.1, 0.2), Placement(GEN2, 0.5, 0.1, 0.2)]
    )
    hall = await places.create("Wall hall", DEFAULT_BACKGROUND)
    await places.set_placements(
        hall.id, [Placement(HALL, 0.1, 0.1, 0.2), Placement(BED, 0.5, 0.1, 0.2)]
    )
    empty = await places.create("Empty wall", DEFAULT_BACKGROUND)
    image = await runtime.library.add(png(), title="base", source="upload")
    return World(
        hass=hass,
        entry=entry,
        spy=spy,
        dev=dev,
        entity_gen1=entity.entity_id,
        area_id=area.id,
        place_both=both.id,
        place_hall=hall.id,
        place_empty=empty.id,
        image_id=image.id,
        user=hass_read_only_user,
        admin=hass_admin_user,
    )


async def attempt(
    hass: HomeAssistant, service: str, data: dict[str, Any], context: Context | None = None
) -> tuple[str, Any]:
    """Call an action and classify the outcome as (kind, detail)."""
    try:
        response = await hass.services.async_call(
            DOMAIN, service, data, blocking=True, return_response=True, context=context
        )
    except probatio.Invalid:
        return ("schema", None)
    except Unauthorized:
        return ("unauthorized", None)
    except ServiceValidationError as err:
        return ("error", err.translation_key or str(err))
    except HomeAssistantError as err:
        return ("ha_error", err.translation_key or str(err))
    return ("ok", response)


# Oracle pieces shared by several matrices -------------------------------------------------

# Frames each target form addresses, in first-seen order (direct before place members).
# None: the order is not defined (an area yields a set of devices).
TARGET_FRAMES: dict[str, tuple[list[str], bool]] = {
    "device_gen2": ([GEN2], True),
    "entity_gen1": ([GEN1], True),
    "area_both": ([GEN1, GEN2], False),
    "place_both": ([GEN1, GEN2], True),
    "device_gen2+place": ([GEN2, GEN1], True),
    "unknown_device": ([UNKNOWN], True),
}
# Style refusals for the target forms that address no frame.
TARGET_ERRORS = {
    "none": "no_target",
    "unknown_place": "place_not_found",
    "empty_place": "place_empty",
}


def frames_key(target: str, frames: list[str]) -> list[str]:
    return frames if TARGET_FRAMES[target][1] else sorted(frames)


# Matrix A: show_image full product ----------------------------------------------------------

A_SOURCES = ["image_id", "media_content_id", "url", "none", "image_id+url", "all_three"]
A_TARGETS = [
    "device_gen2",
    "entity_gen1",
    "area_both",
    "place_both",
    "device_gen2+place",
    "none",
    "empty_place",
    "unknown_place",
]
A_FITS = [ABSENT, "cover", "contain", "fill"]
A_CONTEXTS = ["user", "none"]


def source_data(world: World, source: str) -> dict[str, Any]:
    values = {
        "image_id": world.image_id,
        "media_content_id": "media-source://media_source/local/a.png",
        "url": "https://example.com/a.png",
    }
    keys = {
        "image_id": ["image_id"],
        "media_content_id": ["media_content_id"],
        "url": ["url"],
        "none": [],
        "image_id+url": ["image_id", "url"],
        "all_three": ["image_id", "media_content_id", "url"],
        "unknown_id": [],
    }[source]
    data = {k: values[k] for k in keys}
    if source == "unknown_id":
        data["image_id"] = "missing-image"
    return data


def oracle_show(source: str, target: str, fit: str, ctx: str) -> tuple[Any, ...]:
    """One image source, fit cover|contain; manual over schedule."""
    if source in ("none", "image_id+url", "all_three") or fit not in (ABSENT, "cover", "contain"):
        return ("schema",)
    if ctx == "user" and source in ("media_content_id", "url"):
        # Fetching from a url or media source is admin only, checked first
        return ("unauthorized", None)
    if target in TARGET_ERRORS:
        return ("error", TARGET_ERRORS[target])
    if source == "unknown_id":
        return ("error", "image_not_found")
    frames = TARGET_FRAMES[target][0]
    return (
        "ok",
        frames_key(target, frames),
        "cover" if fit == ABSENT else fit,
        PRIORITY_MANUAL if ctx == "user" else PRIORITY_AUTOMATION,
    )


def observe_show(
    world: World, target: str, kind: str, detail: Any, *, image_id: str | None
) -> tuple[Any, ...]:
    if kind != "ok":
        return (kind,) if kind == "schema" else (kind, detail)
    submits = world.submits()
    deliveries = detail["deliveries"]
    devices = [d["device_id"] for d in deliveries]
    per_frame = {d: sum(1 for s, _ in submits if s == d) for d in devices}
    ids_ok = [d["id"] for d in deliveries] == [f"d1-{d}" for d in devices]
    images = {s["image_id"] for _, s in submits}
    image_ok = len(images) == 1 and (image_id is None or images == {image_id})
    fits = {s["fit"] for _, s in submits}
    priorities = {s["priority"] for _, s in submits}
    sources = {s["source"] for _, s in submits}
    clean = (
        len(submits) == len(devices)
        and set(per_frame.values()) == {1}
        and ids_ok
        and image_ok
        and sources == {"service"}
        and all("temporary_seconds" not in s for _, s in submits)
    )
    if not clean or len(fits) != 1 or len(priorities) != 1:
        return ("ok-but-wrong", devices, submits, deliveries)
    return ("ok", frames_key(target, devices), fits.pop(), priorities.pop())


async def test_matrix_a_show_image_full_product(world: World) -> None:
    rows = list(product(A_SOURCES, A_TARGETS, A_FITS, A_CONTEXTS))
    assert len(rows) == 384
    mismatches = []
    with patch(FETCH, AsyncMock(return_value=png((7, 7, 7)))):
        for source, target, fit, ctx in rows:
            world.clear()
            data = {**world.target(target), **source_data(world, source)}
            if fit != ABSENT:
                data["fit"] = fit
            kind, detail = await attempt(world.hass, "show_image", data, world.context(ctx))
            expected_image = world.image_id if source == "image_id" else None
            actual = observe_show(world, target, kind, detail, image_id=expected_image)
            expected = oracle_show(source, target, fit, ctx)
            if actual != expected:
                mismatches.append(((source, target, fit, ctx), expected, actual))
    assert mismatches == []


async def test_matrix_a_unknown_image_id_per_target(world: World) -> None:
    mismatches = []
    for target in A_TARGETS:
        world.clear()
        data = {**world.target(target), **source_data(world, "unknown_id")}
        kind, detail = await attempt(world.hass, "show_image", data)
        actual = observe_show(world, target, kind, detail, image_id=None)
        expected = oracle_show("unknown_id", target, ABSENT, "none")
        if actual != expected:
            mismatches.append((target, expected, actual))
        assert world.submits() == []
    assert mismatches == []


async def test_recorded_precedence_capability_before_image_resolution(world: World) -> None:
    """No rule for the order; recorded: an unsupported frame is refused before the image
    is looked up, so an unknown image id on such a frame reports unsupported_for_frame."""
    runtime = world.runtime
    frame = runtime.frames[GEN2]
    runtime.frames[GEN2] = replace(
        frame, capabilities={**frame.capabilities, Capability.UPLOAD: Support.UNSUPPORTED}
    )
    outcome = await attempt(
        world.hass, "show_image", {**world.target("device_gen2"), "image_id": "missing-image"}
    )
    assert outcome == ("error", "unsupported_for_frame")
    assert world.submits() == []


async def test_unknown_model_upload_unverified_is_offered(world: World) -> None:
    kind, detail = await attempt(
        world.hass, "show_image", {**world.target("unknown_device"), "image_id": world.image_id}
    )
    assert kind == "ok"
    assert [d["device_id"] for d in detail["deliveries"]] == [UNKNOWN]


# Matrix B: show_temporarily durations ----------------------------------------------------------

B_DURATIONS: list[tuple[str, Any, int | None]] = [
    ("absent", ABSENT, None),
    ("0s", {"seconds": 0}, None),
    ("9s", {"seconds": 9}, None),
    ("10s", {"seconds": 10}, 10),
    ("10.5s", {"seconds": 10.5}, 10),
    ("30min", {"minutes": 30}, 1800),
    ("24h", {"hours": 24}, 86400),
    ("24h+1s", {"hours": 24, "seconds": 1}, None),
    ("-5s", {"seconds": -5}, None),
]


async def test_matrix_b_show_temporarily_durations(world: World) -> None:
    rows = list(product(B_DURATIONS, ["cover", "contain"]))
    assert len(rows) == 18
    mismatches = []
    for (label, duration, seconds), fit in rows:
        world.clear()
        data = {**world.target("device_gen2"), "image_id": world.image_id, "fit": fit}
        if duration != ABSENT:
            data["duration"] = duration
        kind, _ = await attempt(world.hass, "show_temporarily", data)
        submits = world.submits()
        actual = (
            kind,
            [(s["fit"], s.get("temporary_seconds"), s["priority"]) for _, s in submits],
        )
        # 10 s .. 24 h inclusive temporary_seconds = int(seconds).
        expected = (
            ("schema", []) if seconds is None else ("ok", [(fit, seconds, PRIORITY_AUTOMATION)])
        )
        if actual != expected:
            mismatches.append(((label, fit), expected, actual))
    assert mismatches == []


def test_g_svc_1_one_temporary_limit_on_every_path() -> None:
    websocket = importlib.import_module("custom_components.artframe_studio.websocket")
    seconds = 25 * 3600

    def ws_accepts() -> bool:
        try:
            websocket.ws_send._ws_schema(
                {
                    "id": 1,
                    "type": f"{DOMAIN}/send",
                    "image_ids": ["a"],
                    "targets": ["b"],
                    "temporary_seconds": seconds,
                }
            )
        except probatio.Invalid:
            return False
        return True

    def service_accepts() -> bool:
        try:
            services.SHOW_TEMPORARILY_SCHEMA({"image_id": "a", "duration": {"seconds": seconds}})
        except probatio.Invalid:
            return False
        return True

    assert ws_accepts() == service_accepts()


@settings(
    max_examples=200,
    deadline=None,
    derandomize=True,
    database=None,
    suppress_health_check=[HealthCheck.too_slow],
)
@given(
    st.integers(min_value=-20_000, max_value=100_000_000),
    st.integers(min_value=-20_000, max_value=100_000_000),
)
def test_property_duration_conversion_monotone(a_ms: int, b_ms: int) -> None:
    lo, hi = sorted((a_ms / 1000, b_ms / 1000))

    def convert(seconds: float) -> int | None:
        try:
            data = services.SHOW_TEMPORARILY_SCHEMA(
                {"image_id": "a", "duration": {"seconds": seconds}}
            )
        except probatio.Invalid:
            return None
        return int(data["duration"].total_seconds())

    for value in (lo, hi):
        delta = timedelta(seconds=value)
        accepted = timedelta(seconds=10) <= delta <= timedelta(hours=24)
        assert (convert(value) is not None) == accepted, value
    got_lo, got_hi = convert(lo), convert(hi)
    if got_lo is not None and got_hi is not None:
        assert got_lo <= got_hi
        assert got_lo == int(lo)


# Matrix C: show_random -----------------------------------------------------------------------

C_ALBUMS = ["three", "empty", "only_trashed", "unknown"]
C_TARGETS = ["device_gen2", "place_both"]
C_FITS = [ABSENT, "cover", "contain"]


async def _albums(world: World) -> dict[str, tuple[str, set[str]]]:
    library = world.runtime.library
    three = await library.create_album("Three")
    ids = set()
    for i in range(3):
        image = await library.add(
            png((10, 20, i)), title=f"a{i}", source="upload", albums=[three.id]
        )
        ids.add(image.id)
    empty = await library.create_album("Empty")
    trashed = await library.create_album("Trashed")
    gone = await library.add(png((99, 1, 1)), title="gone", source="upload", albums=[trashed.id])
    await library.trash(gone.id)
    return {
        "three": (three.id, ids),
        "empty": (empty.id, set()),
        "only_trashed": (trashed.id, set()),
        "unknown": ("nope", set()),
    }


def oracle_random(album: str, target: str, fit: str) -> tuple[Any, ...]:
    if album == "unknown":
        return ("error", "album_not_found")
    if album in ("empty", "only_trashed"):
        return ("error", "album_empty")
    return ("ok", frames_key(target, TARGET_FRAMES[target][0]), "cover" if fit == ABSENT else fit)


async def _run_matrix_c(world: World, rows: list[tuple[str, str, str]]) -> list[Any]:
    albums = await _albums(world)
    mismatches = []
    for album, target, fit in rows:
        world.clear()
        album_id, allowed = albums[album]
        data = {**world.target(target), "album_id": album_id}
        if fit != ABSENT:
            data["fit"] = fit
        kind, detail = await attempt(world.hass, "show_random", data)
        if kind == "ok":
            submits = world.submits()
            devices = [d["device_id"] for d in detail["deliveries"]]
            good = len(submits) == len(devices) and all(
                s["image_id"] in allowed and s["source"] == "service" for _, s in submits
            )
            fits = {s["fit"] for _, s in submits}
            actual: tuple[Any, ...] = (
                ("ok", frames_key(target, devices), fits.pop())
                if good and len(fits) == 1
                else ("ok-but-wrong", submits)
            )
        else:
            actual = (kind, detail)
        expected = oracle_random(album, target, fit)
        if actual != expected:
            mismatches.append(((album, target, fit), expected, actual))
    return mismatches


C_ROWS = list(product(C_ALBUMS, C_TARGETS, C_FITS))


async def test_matrix_c_show_random(world: World) -> None:
    assert len(C_ROWS) == 24
    rows = [r for r in C_ROWS if r[0] != "only_trashed"]
    assert await _run_matrix_c(world, rows) == []


async def test_matrix_services_1_only_trashed_album_is_empty(world: World) -> None:
    rows = [r for r in C_ROWS if r[0] == "only_trashed"]
    assert len(rows) == 6
    assert await _run_matrix_c(world, rows) == []


async def test_matrix_services_2_random_never_picks_trashed(world: World) -> None:
    library = world.runtime.library
    album = await library.create_album("Mixed")
    live = await library.add(png((1, 1, 1)), title="live", source="upload", albums=[album.id])
    gone = await library.add(png((2, 2, 2)), title="gone", source="upload", albums=[album.id])
    await library.trash(gone.id)
    offered: list[list[str]] = []

    def choice(seq: list[str]) -> str:
        offered.append(list(seq))
        return seq[-1]

    with patch(f"{SVC}.random.choice", choice):
        kind, _ = await attempt(
            world.hass, "show_random", {**world.target("place_both"), "album_id": album.id}
        )
    assert kind == "ok"
    assert offered
    assert all(gone.id not in seq and live.id in seq for seq in offered)
    assert {s["image_id"] for _, s in world.submits()} == {live.id}


# Matrix D: start_rotation ---------------------------------------------------------------------

D_INTERVALS: list[Any] = [14, 15, 60, 1440, 1441, "30", "abc", 30.5]
D_ORDERS = [ABSENT, "shuffle", "sequential", "random"]
D_QUIET: dict[str, dict[str, str]] = {
    "none": {},
    "night": {"quiet_hours_start": "22:00", "quiet_hours_end": "07:00"},
    "start_only": {"quiet_hours_start": "22:00"},
    "end_only": {"quiet_hours_end": "07:00"},
    "equal": {"quiet_hours_start": "08:00", "quiet_hours_end": "08:00"},
    "bad_time": {"quiet_hours_start": "25:00", "quiet_hours_end": "07:00"},
}
D_TARGETS = ["device_gen2", "place_both", "device_gen2+place", "unknown_device"]
D_ALBUMS = ["exists", "unknown"]
D_FACTORS: dict[str, list[Any]] = {
    "interval": D_INTERVALS,
    "order": D_ORDERS,
    "quiet": list(D_QUIET),
    "target": D_TARGETS,
    "album": D_ALBUMS,
}
D_ROWS = covering(D_FACTORS, 3)
D_GRID = [
    {"interval": i, "order": ABSENT, "quiet": q, "target": "device_gen2", "album": "exists"}
    for i, q in product(D_INTERVALS, D_QUIET)
]


def is_gap_g_svc_2(row: dict[str, Any]) -> bool:
    return bool(row["interval"] == 30.5)


def oracle_rotation(world: World, row: dict[str, Any], album_id: str) -> tuple[Any, ...]:
    """Matrix D. Interval 15..1440 inclusive (services.yaml selector), order
    shuffle|sequential, quiet hours both or neither, valid HH:MM; non-integers refused."""
    interval = row["interval"]
    valid_interval = isinstance(interval, int) or (isinstance(interval, str) and interval.isdigit())
    if (
        not valid_interval
        or not 15 <= int(interval) <= 1440
        or row["order"] not in (ABSENT, "shuffle", "sequential")
        or row["quiet"] in ("start_only", "end_only", "bad_time")
    ):
        return ("schema",)
    if row["album"] == "unknown":
        return ("error", "album_not_found")
    wanted = {
        "device_gen2": [("frame", GEN2)],
        "place_both": [("place", world.place_both)],
        "device_gen2+place": [("frame", GEN2), ("place", world.place_both)],
        "unknown_device": [("frame", UNKNOWN)],
    }[row["target"]]
    quiet = D_QUIET[row["quiet"]]
    rotations = [
        (
            f"{kind}:{target_id}",
            kind,
            target_id,
            album_id,
            int(interval),
            "shuffle" if row["order"] == ABSENT else row["order"],
            True,
        )
        for kind, target_id in wanted
    ]
    # Old quiet hours become one sleep plan per rotation; equal times make none.
    times = (quiet["quiet_hours_start"], quiet["quiet_hours_end"]) if quiet else None
    plans = (
        sorted((f"quiet_{r[0]}", *times) for r in rotations)
        if times and times[0] != times[1]
        else []
    )
    return ("ok", [r[0] for r in rotations], sorted(rotations), plans)


def _rotation_tuple(r: Rotation) -> tuple[Any, ...]:
    return (
        r.id,
        r.target_type,
        r.target_id,
        r.album_id,
        r.interval_minutes,
        r.order,
        r.enabled,
    )


async def _run_matrix_d(world: World, rows: list[dict[str, Any]]) -> list[Any]:
    album = await world.runtime.library.create_album("Loop")
    mismatches = []
    for row in rows:
        sched = world.real_scheduler()
        album_id = album.id if row["album"] == "exists" else "nope"
        data: dict[str, Any] = {
            **world.target(row["target"]),
            **D_QUIET[row["quiet"]],
            "album_id": album_id,
            "interval_minutes": row["interval"],
        }
        if row["order"] != ABSENT:
            data["order"] = row["order"]
        kind, detail = await attempt(world.hass, "start_rotation", data)
        stored = sorted(_rotation_tuple(r) for r in sched.rotations())
        actual: tuple[Any, ...]
        if kind == "ok":
            plans = sorted(
                (p.id, p.windows[0]["start"], p.windows[0]["end"]) for p in sched.sleep.plans()
            )
            actual = ("ok", detail["rotations"], stored, plans)
        else:
            actual = (kind,) if kind == "schema" else (kind, detail)
            if stored:
                actual = (*actual, "stored", stored)
        expected = oracle_rotation(world, row, album_id)
        if actual != expected:
            mismatches.append((row, expected, actual))
    return mismatches


async def test_matrix_d_start_rotation_three_wise(world: World) -> None:
    assert missing(D_FACTORS, D_ROWS, 3) == []
    assert len(D_ROWS) >= 8 * 6 * 4  # the two largest factors times the third
    rows = [r for r in D_ROWS if not is_gap_g_svc_2(r)]
    assert await _run_matrix_d(world, rows) == []


async def test_matrix_d_interval_by_quiet_full(world: World) -> None:
    assert len(D_GRID) == 48
    rows = [r for r in D_GRID if not is_gap_g_svc_2(r)]
    assert await _run_matrix_d(world, rows) == []


async def test_g_svc_2_fractional_interval_refused(world: World) -> None:
    rows = [r for r in [*D_ROWS, *D_GRID] if is_gap_g_svc_2(r)]
    assert rows
    assert await _run_matrix_d(world, rows) == []


async def test_start_rotation_over_budget_stores_nothing(world: World) -> None:
    album = await world.runtime.library.create_album("Loop")
    # 15 min on one frame projects 24*60/15 * 10 = 960 calls a day.
    sched = world.real_scheduler(share=959)
    outcome = await attempt(
        world.hass,
        "start_rotation",
        {**world.target("device_gen2"), "album_id": album.id, "interval_minutes": 15},
    )
    assert outcome[0] == "error"
    assert sched.rotations() == []


async def test_matrix_services_3_over_budget_device_and_place_stores_nothing(
    world: World,
) -> None:
    album = await world.runtime.library.create_album("Loop")
    # Frame alone fits (960), frame plus a place of two (960 + 1920) does not.
    sched = world.real_scheduler(share=1000)
    outcome = await attempt(
        world.hass,
        "start_rotation",
        {**world.target("device_gen2+place"), "album_id": album.id, "interval_minutes": 15},
    )
    assert outcome[0] == "error"
    assert sched.rotations() == []


# Matrix E: stop_rotation ----------------------------------------------------------------------

E_ROWS = list(product(["exists", "absent", "disabled"], ["device_gen2", "place_both"]))


async def _run_matrix_e(world: World, rows: list[tuple[str, str]]) -> list[Any]:
    album = await world.runtime.library.create_album("Loop")
    mismatches = []
    for state, target in rows:
        sched = world.real_scheduler()
        kind_id = ("frame", GEN2) if target == "device_gen2" else ("place", world.place_both)
        rotation_id = f"{kind_id[0]}:{kind_id[1]}"
        if state != "absent":
            await sched.upsert(
                Rotation(
                    id=rotation_id,
                    target_type=kind_id[0],  # type: ignore[arg-type]
                    target_id=kind_id[1],
                    album_id=album.id,
                    interval_minutes=60,
                    windows=[],
                    order="shuffle",
                    enabled=state == "exists",
                )
            )
        kind, _ = await attempt(world.hass, "stop_rotation", world.target(target))
        actual = (kind, [(r.id, r.enabled) for r in sched.rotations()])
        # Stop_rotation; a target without rotation is a no-op.
        expected = ("ok", [] if state == "absent" else [(rotation_id, False)])
        if actual != expected:
            mismatches.append(((state, target), expected, actual))
    return mismatches


async def test_matrix_e_stop_rotation(world: World) -> None:
    assert len(E_ROWS) == 6
    assert await _run_matrix_e(world, [r for r in E_ROWS if r[0] != "absent"]) == []


async def test_g_svc_3_stop_rotation_without_rotation_is_noop(world: World) -> None:
    assert await _run_matrix_e(world, [r for r in E_ROWS if r[0] == "absent"]) == []


async def test_stop_rotation_stops_rotations_made_by_the_switch_and_the_panel(
    world: World,
) -> None:
    """The rotation switch names its rotation frame_<id>, the panel a random id: both stop."""
    album = await world.runtime.library.create_album("Loop")
    sched = world.real_scheduler()
    for rotation_id in (f"frame_{GEN2}", "panel-made"):
        await sched.upsert(
            Rotation(
                id=rotation_id,
                target_type="frame",
                target_id=GEN2,
                album_id=album.id,
                interval_minutes=60 if rotation_id == "panel-made" else 120,
                windows=[],
                order="shuffle",
                enabled=True,
            )
        )
    kind, detail = await attempt(world.hass, "stop_rotation", world.target("device_gen2"))
    assert (kind, sorted(detail["rotations"])) == ("ok", sorted([f"frame_{GEN2}", "panel-made"]))
    assert [r.enabled for r in sched.rotations()] == [False, False]


# Matrix F: delete_from_frame ------------------------------------------------------------------

F_WHICH = ["oldest", "newest", "random", "all"]
F_APP = ["none", "connected"]
F_MODEL = {"gen1": GEN1, "gen2": GEN2, "unknown": UNKNOWN}
F_BACKUP = ["ok", "fails", "changes", "stale"]
F_ROWS = list(product(F_WHICH, F_APP, F_MODEL, F_BACKUP))


def _entry(row: int, index: int, on_frame: bool = False) -> AlbumEntry:
    url = f"https://img-example.s3.amazonaws.com/{row}/{index}"
    return AlbumEntry(index, index, 0, on_frame, "t", url, f"Bild {index}", None, False)


class FakeApp:
    """App client stand-in: answers list_album from a script."""

    def __init__(self, listings: list[list[AlbumEntry]]) -> None:
        self.listings = listings
        self.calls = 0

    async def list_album(self, device_id: str) -> list[AlbumEntry]:
        listing = self.listings[min(self.calls, len(self.listings) - 1)]
        self.calls += 1
        return listing


def real_sync(world: World, frame_id: str) -> real_frame_sync.FrameSync:
    """Give the frame a fresh real library sync (an empty album map) for the delete action."""
    runtime = world.runtime
    sync = real_frame_sync.FrameSync(
        world.hass,
        runtime.coordinators[frame_id],
        runtime.library,
        None,
        real_frame_sync.SyncPacer(world.hass),
    )
    runtime.syncs[frame_id] = sync
    return sync


def oracle_delete(which: str, app: str, model: str, backup: str, device: str) -> tuple[Any, ...]:
    """Admin; delete only with the app, a listing younger than 60 s and a
    verified protected copy of every non-displayed image; otherwise never delete."""
    if which not in ("oldest", "newest", "random"):
        return ("schema", 0)
    if app == "none":
        return ("error", "delete_needs_app", 0)
    if model == "unknown":
        return ("error", "unsupported_for_frame", 0)
    if backup in ("fails", "stale"):
        return ("error", "backup_failed", 0)
    return ("ok", 1, (device, which), True, [(device, 1, 2)])


async def _delete_row(
    world: World, n: int, which: str, app: str, model: str, backup: str
) -> tuple[Any, ...]:
    runtime = world.runtime
    library = runtime.library
    device = F_MODEL[model]
    e1, e2, e3 = _entry(n, 1, True), _entry(n, 2), _entry(n, 3)
    blobs = {e.main_url: png((n, e.image_index * 40, 200)) for e in (e1, e2, e3)}
    if backup == "fails":
        blobs[e2.main_url] = b"broken bytes"
    listings = [[e1, e2], [e1, e2, e3]] if backup == "changes" else [[e1, e2, e3]]
    app_client = FakeApp(listings) if app == "connected" else None
    runtime.app = app_client
    deletes: list[tuple[str, str]] = []
    covered: list[bool] = []
    # Every row reuses album ids 1 to 3, so each row starts from an empty album map.
    for frame_id in (GEN1, GEN2):
        real_sync(world, frame_id)

    async def fetch(hass: HomeAssistant, url: str) -> bytes:
        return blobs[url]

    async def delete(device_id: str, which_: str) -> tuple[int, int]:
        deletes.append((device_id, which_))
        assert app_client is not None
        imports, _ = await library.list(None, limit=100_000, view="imports")
        protected = {i.sha256 for i in imports if i.protected}
        covered.append(
            all(
                hashlib.sha256(blobs[e.main_url]).hexdigest() in protected
                for e in app_client.listings[-1]
                if not e.on_frame
            )
        )
        return (1, 2)

    clock = count(0.0, 61.0 if backup == "stale" else 0.0)
    with (
        patch.object(real_frame_sync, "fetch_bytes", fetch),
        patch.object(runtime.openapi, "delete", delete),
        patch(f"{SVC}.time", SimpleNamespace(monotonic=lambda: next(clock))),
    ):
        kind, detail = await attempt(
            world.hass, "delete_from_frame", {"device_id": world.dev[device], "which": which}
        )
    runtime.app = None
    if kind == "ok":
        return (
            "ok",
            len(deletes),
            deletes[0] if deletes else None,
            all(covered) and bool(covered),
            [(d["device_id"], d["deleted_index"], d["remaining"]) for d in detail["deleted"]],
        )
    if kind == "schema":
        return ("schema", len(deletes))
    return (kind, detail, len(deletes))


async def test_matrix_f_delete_from_frame_full_product(world: World) -> None:
    assert len(F_ROWS) == 96
    mismatches = []
    for n, (which, app, model, backup) in enumerate(F_ROWS):
        actual = await _delete_row(world, n, which, app, model, backup)
        expected = oracle_delete(which, app, model, backup, F_MODEL[model])
        if actual != expected:
            mismatches.append(((which, app, model, backup), expected, actual))
    assert mismatches == []


async def test_matrix_services_4_backup_protects_existing_library_copy(world: World) -> None:
    runtime = world.runtime
    library = runtime.library
    data = png((123, 45, 67))
    mine = await library.add(data, title="mine", source="upload")
    entry = _entry(0, 2)
    runtime.app = FakeApp([[entry]])
    real_sync(world, GEN2)
    with (
        patch.object(real_frame_sync, "fetch_bytes", AsyncMock(return_value=data)),
        patch.object(runtime.openapi, "delete", AsyncMock(return_value=(1, 0))),
    ):
        kind, _ = await attempt(
            world.hass, "delete_from_frame", {"device_id": world.dev[GEN2], "which": "oldest"}
        )
    runtime.app = None
    assert kind == "ok"
    image = await library.get(mine.id)
    # The copies are imported as protected "Frame import" images.
    assert image.protected
    imports, _ = await library.list(None, view="imports")
    assert any(i.sha256 == image.sha256 and i.protected for i in imports)


# Matrix G: restore / next / previous ----------------------------------------------------------

G_TARGETS = [
    "device_gen2",
    "entity_gen1",
    "area_both",
    "place_both",
    "device_gen2+place",
    "unknown_device",
    "none",
    "empty_place",
    "unknown_place",
]
G_ROWS = list(product(["restore", "next", "previous"], G_TARGETS, ["as_is", "gen2_unsupported"]))


def oracle_step(service: str, target: str, caps: str) -> tuple[Any, ...]:
    """Restore pops the token (none: skipped quietly); next/previous where capable,
    unverified (unknown model) is worth trying."""
    if target in TARGET_ERRORS:
        return ("error", TARGET_ERRORS[target])
    frames = frames_key(target, TARGET_FRAMES[target][0])
    if service == "restore":
        # The fake queues only count restores, so compare the set of frames.
        return ("ok", sorted(frames), [])
    if caps == "gen2_unsupported" and GEN2 in frames:
        return ("error", "unsupported_for_frame", [])
    return ("ok", frames, frames)


async def test_matrix_g_restore_next_previous(world: World) -> None:
    assert len(G_ROWS) == 54
    runtime = world.runtime
    original = runtime.frames[GEN2]
    unsupported = replace(
        original,
        capabilities={**original.capabilities, Capability.NEXT_PREVIOUS: Support.UNSUPPORTED},
    )
    mismatches = []
    for service, target, caps in G_ROWS:
        world.clear()
        runtime.frames[GEN2] = unsupported if caps == "gen2_unsupported" else original
        step = AsyncMock()
        with patch.object(runtime.openapi, service if service != "restore" else "next", step):
            kind, detail = await attempt(world.hass, service, world.target(target))
        calls = [c.args[0] for c in step.await_args_list]
        restored = sorted(d for d, q in world.spy.queues.items() if q.restored)
        actual: tuple[Any, ...]
        if kind != "ok":
            actual = (kind, detail)
            if detail == "unsupported_for_frame":
                actual = (kind, detail, calls)
        elif service == "restore":
            counts = {q.restored for d, q in world.spy.queues.items() if q.restored}
            actual = ("ok", restored, detail["deliveries"])
            if counts - {1}:
                actual = ("ok-but-twice", counts)
        else:
            actual = ("ok", frames_key(target, detail["frames"]), frames_key(target, calls))
        expected = oracle_step(service, target, caps)
        if actual != expected:
            mismatches.append(((service, target, caps), expected, actual))
    runtime.frames[GEN2] = original
    assert mismatches == []


# Matrix H: authorization ----------------------------------------------------------------------


async def _valid_calls(world: World) -> dict[str, dict[str, Any]]:
    library = world.runtime.library
    album = await library.create_album("Auth")
    await library.add(png((3, 3, 3)), title="x", source="upload", albums=[album.id])
    device = {"device_id": world.dev[GEN2]}
    return {
        "show_image": {**device, "image_id": world.image_id},
        "show_random": {**device, "album_id": album.id},
        "show_temporarily": {**device, "image_id": world.image_id, "duration": {"minutes": 1}},
        "restore": device,
        "next": device,
        "previous": device,
        "import_media": {"url": "https://example.com/a.png"},
        "sleep": device,
        "wake": device,
        "start_rotation": {**device, "album_id": album.id},
        "stop_rotation": device,
        "delete_from_frame": {**device, "which": "oldest"},
    }


async def test_matrix_h_authorization(world: World) -> None:
    calls = await _valid_calls(world)
    assert sorted(calls) == sorted(ALL_SERVICES)
    rows = list(product(ALL_SERVICES, ["admin", "user", "none"]))
    assert len(rows) == 36
    runtime = world.runtime
    real_sync(world, GEN2)
    mismatches = []
    for service, ctx in rows:
        world.clear()
        runtime.app = FakeApp([[_entry(0, 1)]])
        with (
            patch(FETCH, AsyncMock(return_value=png((4, 4, 4)))),
            patch.object(real_frame_sync, "fetch_bytes", AsyncMock(return_value=png((4, 4, 4)))),
            patch.object(runtime.openapi, "delete", AsyncMock(return_value=(1, 0))),
            patch.object(runtime.openapi, "next", AsyncMock()),
            patch.object(runtime.openapi, "previous", AsyncMock()),
        ):
            kind, _ = await attempt(world.hass, service, calls[service], world.context(ctx))
        priorities = sorted({s["priority"] for _, s in world.submits()})
        actual = (kind, priorities)
        # Sending any user; schedules and deleting from a frame admin only.
        if service in ADMIN_ONLY and ctx == "user":
            expected: tuple[Any, ...] = ("unauthorized", [])
        elif service.startswith("show_"):
            expected = ("ok", [PRIORITY_AUTOMATION if ctx == "none" else PRIORITY_MANUAL])
        else:
            expected = ("ok", [])
        if actual != expected:
            mismatches.append(((service, ctx), expected, actual))
    runtime.app = None
    assert mismatches == []


async def test_matrix_i_no_entry_loaded(world: World) -> None:
    calls = await _valid_calls(world)
    assert await world.hass.config_entries.async_unload(world.entry.entry_id)
    mismatches = []
    for service in ALL_SERVICES:
        outcome = await attempt(world.hass, service, calls[service])
        # Commands against an unloaded entry raise ServiceValidationError.
        if outcome != ("error", "not_loaded"):
            mismatches.append((service, outcome))
    assert mismatches == []


# import_media ---------------------------------------------------------------------------------

IM_FACTORS: dict[str, list[Any]] = {
    "source": ["media", "url", "none", "both"],
    "album": [ABSENT, "exists", "unknown"],
    "title": [ABSENT, "", "Titel ä"],
    "bytes": ["image", "non_image", "oversize"],
}
IM_ROWS = covering(IM_FACTORS, 2)


async def test_matrix_import_media_pairwise(world: World) -> None:
    assert missing(IM_FACTORS, IM_ROWS, 2) == []
    assert len(IM_ROWS) >= 12
    library = world.runtime.library
    album = await library.create_album("Imports")
    mismatches = []
    for n, row in enumerate(IM_ROWS):
        size = (30 + n, 40)
        blob = {
            "image": png((n, 50, 60), size),
            "non_image": b"<html>not an image</html>",
            "oversize": b"\x89PNG" + bytes(40_000_001),
        }[row["bytes"]]
        data: dict[str, Any] = {}
        if row["source"] in ("media", "both"):
            data["media_content_id"] = "media-source://media_source/local/a.png"
        if row["source"] in ("url", "both"):
            data["url"] = "https://example.com/a.png"
        if row["album"] != ABSENT:
            data["album_id"] = album.id if row["album"] == "exists" else "nope"
        if row["title"] != ABSENT:
            data["title"] = row["title"]
        fetch = AsyncMock(return_value=blob)
        with patch(FETCH, fetch):
            kind, detail = await attempt(world.hass, "import_media", data)
        actual: tuple[Any, ...]
        if kind == "ok":
            image = await library.get(detail["image_id"])
            actual = (
                "ok",
                (detail["width"], detail["height"]),
                image.title,
                image.albums,
                image.source,
                fetch.await_args.kwargs if fetch.await_args else None,
            )
        else:
            actual = (kind,) if kind == "schema" else (kind, detail)
        # Media content id or url -> library, optional album.
        expected: tuple[Any, ...]
        if row["source"] in ("none", "both"):
            expected = ("schema",)
        elif row["album"] == "unknown":
            expected = ("error", "album_not_found")
        elif row["bytes"] == "oversize":
            # The size refusal names itself instead of "invalid image".
            expected = ("error", "image_too_large")
        elif row["bytes"] != "image":
            expected = ("error", "invalid_image")
        else:
            expected = (
                "ok",
                size,
                None if row["title"] == ABSENT else row["title"],
                [album.id] if row["album"] == "exists" else [],
                "import",
                {
                    "media_content_id": data.get("media_content_id"),
                    "url": data.get("url"),
                },
            )
        if actual != expected:
            mismatches.append((row, expected, actual))
    assert mismatches == []


# Target resolution ------------------------------------------------------------------------------

SUBSET_FORMS = ["device_gen2", "device_hall", "entity_gen1", "area_both", "place_hall"]
FORM_FRAMES = {
    "device_gen2": [GEN2],
    "device_hall": [HALL],
    "entity_gen1": [GEN1],
    "area_both": [GEN1, GEN2],
    "place_hall": [HALL, BED],
}


async def test_target_dedupe_over_every_subset(world: World) -> None:
    """Every non-empty subset of the target forms: each addressed frame gets exactly one
    submit, and frames addressed directly come before frames only reached via the place."""
    mismatches: list[tuple[Any, ...]] = []
    subsets = [
        [f for i, f in enumerate(SUBSET_FORMS) if mask >> i & 1]
        for mask in range(1, 2 ** len(SUBSET_FORMS))
    ]
    assert len(subsets) == 31
    for subset in subsets:
        for reverse in (False, True):
            world.clear()
            devices = [world.dev[GEN2]] if "device_gen2" in subset else []
            if "device_hall" in subset:
                devices.append(world.dev[HALL])
            if reverse:
                devices.reverse()
            data: dict[str, Any] = {"image_id": world.image_id}
            if devices:
                data["device_id"] = devices
            if "entity_gen1" in subset:
                data["entity_id"] = [world.entity_gen1]
            if "area_both" in subset:
                data["area_id"] = [world.area_id]
            if "place_hall" in subset:
                data["place_id"] = world.place_hall
            kind, detail = await attempt(world.hass, "show_image", data)
            direct = {f for form in subset if form != "place_hall" for f in FORM_FRAMES[form]}
            union = direct | (set(FORM_FRAMES["place_hall"]) if "place_hall" in subset else set())
            if kind != "ok":
                mismatches.append((subset, reverse, kind, detail))
                continue
            order = [d["device_id"] for d in detail["deliveries"]]
            counts = sorted({sum(1 for d, _ in world.submits() if d == f) for f in order})
            head = set(order[: len(direct)])
            if sorted(order) != sorted(union) or counts != [1] or head != direct:
                mismatches.append((subset, reverse, "order", order))
    assert mismatches == []


@settings(
    max_examples=200,
    deadline=None,
    derandomize=True,
    database=None,
    suppress_health_check=[HealthCheck.too_slow],
)
@given(
    st.lists(st.sampled_from([GEN1, HALL, GEN2, BED, UNKNOWN]), max_size=8),
    st.lists(st.sampled_from([GEN1, HALL, GEN2, BED, UNKNOWN]), max_size=8),
)
def test_property_targets_keep_first_seen_order(direct: list[str], members: list[str]) -> None:
    frames = services.Targets(direct, "p" if members else None, members).frames
    seen: list[str] = []
    for frame_id in [*direct, *members]:
        if frame_id not in seen:
            seen.append(frame_id)
    assert frames == seen


# services.yaml against the schemas ----------------------------------------------------------------

TARGET_KEYS = {str(k) for k in cv.TARGET_FIELDS}
SCHEMAS: dict[str, Any] = {
    "show_image": services.SHOW_IMAGE_SCHEMA,
    "show_random": services.SHOW_RANDOM_SCHEMA,
    "show_temporarily": services.SHOW_TEMPORARILY_SCHEMA,
    "restore": services.TARGET_ONLY_SCHEMA,
    "next": services.TARGET_ONLY_SCHEMA,
    "previous": services.TARGET_ONLY_SCHEMA,
    "import_media": services.IMPORT_SCHEMA,
    "sleep": services.SLEEP_SCHEMA,
    "wake": services.TARGET_ONLY_SCHEMA,
    "start_rotation": services.START_ROTATION_SCHEMA,
    "stop_rotation": services.TARGET_ONLY_SCHEMA,
    "delete_from_frame": services.DELETE_SCHEMA,
}


def _schema_keys(schema: Any) -> set[str]:
    inner = schema.schema
    if not isinstance(inner, dict):
        inner = inner.validators[0]
    return {str(k) for k in inner} - TARGET_KEYS


def test_services_yaml_matches_schemas() -> None:
    path = Path(services.__file__).with_name("services.yaml")
    described = yaml.safe_load(path.read_text())
    assert sorted(described) == sorted(ALL_SERVICES)
    mismatches: list[tuple[Any, ...]] = []
    for name, spec in described.items():
        fields = set(spec.get("fields", {}))
        if fields != _schema_keys(SCHEMAS[name]):
            mismatches.append((name, sorted(fields), sorted(_schema_keys(SCHEMAS[name]))))
        has_target = "target" in spec
        if has_target != (name != "import_media"):
            mismatches.append((name, "target", has_target))
    rotation = described["start_rotation"]["fields"]
    number = rotation["interval_minutes"]["selector"]["number"]
    checks: list[tuple[str, Any, Any]] = [
        ("interval range", (number["min"], number["max"]), (15, 1440)),
        ("interval default", rotation["interval_minutes"]["default"], 60),
        ("order", rotation["order"]["selector"]["select"]["options"], ["shuffle", "sequential"]),
        (
            "which",
            described["delete_from_frame"]["fields"]["which"]["selector"]["select"]["options"],
            ["oldest", "newest", "random"],
        ),
        (
            "duration required",
            described["show_temporarily"]["fields"]["duration"]["required"],
            True,
        ),
    ]
    for name in ("show_image", "show_random", "show_temporarily"):
        fit = described[name]["fields"]["fit"]
        checks.append(
            (
                f"{name} fit",
                (fit["default"], fit["selector"]["select"]["options"]),
                ("cover", ["cover", "contain"]),
            )
        )
    mismatches.extend(c for c in checks if c[1] != c[2])
    assert mismatches == []


def test_matrix_services_5_delete_from_frame_yaml_lists_place_id() -> None:
    described = yaml.safe_load(Path(services.__file__).with_name("services.yaml").read_text())
    fields = set(described["delete_from_frame"]["fields"])
    assert fields == _schema_keys(services.DELETE_SCHEMA)
