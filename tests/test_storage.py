"""Store versions: today's files load, old shapes migrate, a newer major never crashes."""

from __future__ import annotations

import copy
from datetime import datetime
import json
from pathlib import Path
import random
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio.api.limiter import RequestLimiter
from custom_components.artframe_studio.const import CONF_DAILY_SHARE, DOMAIN
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.places import Places
from custom_components.artframe_studio.scheduler import RotationScheduler
from custom_components.artframe_studio.storage import (
    MIGRATIONS,
    PER_FRAME_PREFIXES,
    STORE_VERSIONS,
    VersionedStore,
    version_of,
)
from tests.module_fakes import (
    FakeQueue as SetupQueue,
    Spy,
    config_dir,
    devices_mock,
    make_entry,
    mock_deps,
    spy,
)
from tests.sleep_support import make_sleep
from tests.test_scheduler import FakeLibrary, FakePlaces, FakeQueue

__all__ = ["config_dir", "devices_mock", "mock_deps", "spy"]

FIXTURES = Path(__file__).parent / "fixtures" / "stores_v1"
# The day the fixtures were written on: the limiter only keeps today's counts.
FIXTURE_DAY = datetime(2026, 12, 1, 10, 0, tzinfo=dt_util.UTC)


def _fixtures() -> dict[str, dict[str, Any]]:
    return {p.stem: json.loads(p.read_text()) for p in sorted(FIXTURES.glob("*.json"))}


def _load_all(hass_storage: dict[str, Any]) -> None:
    for raw in _fixtures().values():
        hass_storage[raw["key"]] = copy.deepcopy(raw)


def test_every_store_has_a_frozen_v1_fixture() -> None:
    names = set(_fixtures())
    for name in STORE_VERSIONS:
        if name in PER_FRAME_PREFIXES:
            assert any(n.startswith(name) and n != "frame_sync_downloads" for n in names), name
        else:
            assert name in names, name
    for raw in _fixtures().values():
        assert (raw["version"], raw["minor_version"]) == (1, 1)


@pytest.mark.parametrize("name", sorted(p.stem for p in FIXTURES.glob("*.json")))
async def test_v1_fixture_loads_through_the_versioned_store(
    hass: HomeAssistant, hass_storage: dict[str, Any], name: str
) -> None:
    raw = _fixtures()[name]
    hass_storage[raw["key"]] = copy.deepcopy(raw)
    store = VersionedStore(hass, name, key=raw["key"])
    loaded = await store.async_load()
    prefix = next((p for p in PER_FRAME_PREFIXES if name.startswith(p)), name)
    migrate = MIGRATIONS.get(prefix)
    expected = migrate(1, copy.deepcopy(raw["data"])) if migrate else raw["data"]
    assert loaded == expected
    major, minor = version_of(name)
    if (major, minor) != (1, 1):
        # The migrated file is written back at the current version.
        assert hass_storage[raw["key"]]["version"] == major
        assert hass_storage[raw["key"]]["minor_version"] == minor


async def test_full_setup_reads_every_v1_store(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    spy: Spy,
    config_dir: Any,
    devices_mock: Any,
    freezer: FrozenDateTimeFactory,
) -> None:
    freezer.move_to(FIXTURE_DAY)
    _load_all(hass_storage)
    entry = make_entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.LOADED
    rt = entry.runtime_data
    assert rt.frames["AA0000000001"].mounting == 90
    assert [p.name for p in await rt.places.list() if p.id == "p1"] == ["Living room"]
    assert [a.name for a in await rt.library.albums()] == ["Favourites"]
    # Today's 30 status reads of the fixture plus the device list of this setup.
    assert rt.limiter.usage_snapshot()["by_kind"] == {"status": 31, "command": 4, "confirm": 8}


async def test_old_limiter_total_is_migrated_to_status_reads(
    hass: HomeAssistant, hass_storage: dict[str, Any], freezer: FrozenDateTimeFactory
) -> None:
    freezer.move_to(FIXTURE_DAY)
    raw = _fixtures()["limiter"]
    del raw["data"]["by_kind"]
    hass_storage[raw["key"]] = raw
    limiter = RequestLimiter(hass, 5000)
    assert limiter.used_today() == 0  # not loaded yet
    await limiter.acquire("command")
    assert limiter.usage_snapshot()["by_kind"] == {"status": 42, "command": 1, "confirm": 0}


async def test_library_index_migrates_1_1_to_1_2(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """An index of 1.1 gains the pairs kept apart and the merges in flight, nothing else moves."""
    raw = _fixtures()["library_index"]
    hass_storage[raw["key"]] = copy.deepcopy(raw)
    loaded = await VersionedStore(hass, "library_index", key=raw["key"]).async_load()
    assert (loaded["apart"], loaded["merging"]) == ([], {})
    assert {k: v for k, v in loaded.items() if k not in ("apart", "merging")} == raw["data"]
    assert version_of("library_index") == (1, 2)
    stored = {"apart": [["a", "b"]], "merging": {"c": "d"}, **raw["data"]}
    assert MIGRATIONS["library_index"](2, copy.deepcopy(stored)) == stored
    assert MIGRATIONS["library_index"](1, {"apart": [["a", "b"]]})["apart"] == [["a", "b"]]


async def test_old_places_get_the_default_marker_and_dict_backgrounds(
    hass: HomeAssistant, hass_storage: dict[str, Any], tmp_path: Path
) -> None:
    raw = _fixtures()["places"]
    named = dict(raw["data"]["places"][0])
    fallback = {**named, "id": "p2", "name": "Alle Rahmen"}
    fallback.pop("default_name")
    kept = {**named, "id": "p3", "name": "All frames", "default_name": False}
    raw["data"]["places"] = [named, fallback, kept]
    raw["data"]["backgrounds"] = {"own-1": "Hall"}
    hass_storage[raw["key"]] = raw
    places = Places(hass, tmp_path)
    await places.load()
    by_id = {p.id: p for p in await places.list()}
    assert (by_id["p2"].name, by_id["p2"].default_name) == ("", True)
    # Stored with the key already: a place the user named so keeps the name.
    assert (by_id["p3"].name, by_id["p3"].default_name) == ("All frames", False)
    assert hass_storage[raw["key"]]["data"]["backgrounds"] == {"own-1": {"name": "Hall"}}


LEGACY_ROTATION: dict[str, Any] = {
    "id": "r1",
    "target_type": "frame",
    "target_id": "F1",
    "album_id": "A",
    "interval_minutes": 15,
    "windows": [],
    "order": "sequential",
    "enabled": True,
    "name": None,
    "only_when": None,
}


async def test_rotations_migrate_1_1_to_1_3(
    hass: HomeAssistant, hass_storage: dict[str, Any], freezer: FrozenDateTimeFactory
) -> None:
    """A rotation stored before the source fields keeps its album, its round and its schedule."""
    await hass.config.async_set_time_zone("UTC")
    freezer.move_to("2026-12-14 12:00:00+00:00")
    hass_storage["artframe_studio.rotations"] = {
        "version": 1,
        "minor_version": 1,
        "key": "artframe_studio.rotations",
        "data": {
            "rotations": [
                LEGACY_ROTATION,
                {**LEGACY_ROTATION, "id": "r2", "album_id": ""},
            ],
            "played": {"r1:A": ["i1"]},
            "last_run": {"r1:F1": "2026-12-14T11:00:00+00:00"},
            "paused": {"F2": None},
            "migrated_quiet_hours": True,
        },
    }
    store = VersionedStore(hass, "rotations")
    fakes = (FakeLibrary({"A": ["i1", "i2", "i3"]}), FakePlaces(), {"F1": FakeQueue("F1")})
    library, places, queues = fakes
    scheduler = RotationScheduler(
        hass,
        store,
        queues,  # type: ignore[arg-type]
        library,
        RequestLimiter(hass, 5000),
        places,  # type: ignore[arg-type]
        sleep=make_sleep(hass, store, places, queues),
        daily_share=5000,
        rng=random.Random(1),
    )
    await scheduler.load()
    scheduler.unload()
    r1, r2 = scheduler.rotations()
    assert (r1.source, r1.album_ids, r1.mode, r1.replaces_place) == (
        "albums",
        ["A"],
        "rotate",
        False,
    )
    assert (r2.album_id, r2.album_ids) == ("", [])
    # Run state and the quiet hours flag pass through; the file is written at 1.3.
    saved = hass_storage["artframe_studio.rotations"]
    assert (saved["version"], saved["minor_version"]) == (2, 3)
    assert saved["data"]["played"] == {"r1:A": ["i1"]}
    assert saved["data"]["paused"] == {"F2": None}
    assert saved["data"]["migrated_quiet_hours"] is True
    # An entry that is no dict is left as it is by the migration.
    junk = MIGRATIONS["rotations"](1, {"rotations": ["junk"]})
    assert junk == {"rotations": ["junk"]}
    # From 1.2 only the time fields change: no rules, outside held, no conditions.
    current = {k: v for k, v in LEGACY_ROTATION.items() if k not in ("windows", "only_when")}
    assert MIGRATIONS["rotations"](2, {"rotations": [LEGACY_ROTATION]}) == {
        "rotations": [{**current, "rules": [], "outside": "hold", "conditions": []}]
    }
    # The same behaviour as before: the round continues after i1, once the dwell is over.
    await scheduler.tick()
    assert [image for image, _, _ in queues["F1"].submitted] == ["i2"]


async def test_library_index_v1_loads(
    hass: HomeAssistant, hass_storage: dict[str, Any], tmp_path: Path
) -> None:
    raw = _fixtures()["library_index"]
    hass_storage[raw["key"]] = raw
    library = Library(hass, tmp_path)
    await library.load()
    assert [a.id for a in await library.albums()] == ["al1"]


@pytest.mark.parametrize("name", ["rotations", "limiter", "frame_settings", "places", "sleep"])
async def test_store_from_a_newer_major_is_a_repair_not_a_crash(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    spy: Spy,
    config_dir: Any,
    devices_mock: Any,
    name: str,
) -> None:
    raw = _fixtures()[name]
    _load_all(hass_storage)
    if name != "sleep":
        # No sleep file yet: the quiet hours migration reads the rotations store.
        del hass_storage[f"{DOMAIN}.sleep"]
    hass_storage[raw["key"]] = {**raw, "version": version_of(name)[0] + 1}
    before = copy.deepcopy(hass_storage)
    entry = make_entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.SETUP_ERROR
    issue = ir.async_get(hass).async_get_issue(DOMAIN, "store_too_new")
    assert issue is not None
    assert {
        k: v for k, v in issue.translation_placeholders.items() if not k.startswith("help_")
    } == {"store": name}
    # The newer file is left as it was, and the stop writes over no other store of the user.
    assert hass_storage[raw["key"]] == before[raw["key"]]
    owned = ("sleep", "rotations", "deliveries_", "frame_sync_")
    assert {
        k: v for k, v in hass_storage.items() if k.removeprefix(f"{DOMAIN}.").startswith(owned)
    } == {k: v for k, v in before.items() if k.removeprefix(f"{DOMAIN}.").startswith(owned)}


async def test_setup_that_stops_before_the_stores_loaded_writes_no_empty_ones(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    spy: Spy,
    config_dir: Any,
    devices_mock: Any,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _load_all(hass_storage)
    before = copy.deepcopy(hass_storage)

    def broken(*_args: Any, **_kwargs: Any) -> None:
        raise RuntimeError("stops between the queues and the sleep load")

    monkeypatch.setattr(SetupQueue, "__init__", broken)
    entry = make_entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.SETUP_ERROR
    for key in (f"{DOMAIN}.sleep", f"{DOMAIN}.rotations"):
        assert hass_storage[key] == before[key]


@pytest.mark.parametrize(
    ("stored", "expected"),
    [(4321, 4300), (50000, 9500), (10, 1000), ("junk", 5000), (5000, 5000)],
)
async def test_entry_1_1_is_migrated_to_1_2(
    hass: HomeAssistant,
    spy: Spy,
    config_dir: Any,
    devices_mock: Any,
    stored: Any,
    expected: int,
) -> None:
    entry = make_entry(**{CONF_DAILY_SHARE: stored})
    entry.add_to_hass(hass)
    assert entry.minor_version == 1
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.LOADED
    assert (entry.version, entry.minor_version) == (1, 2)
    assert entry.options[CONF_DAILY_SHARE] == expected
