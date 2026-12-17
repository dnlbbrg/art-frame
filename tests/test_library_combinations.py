"""Combination matrix for the library: stateful machine, album deletion, list paging, places.

Expected values come from small oracles in this file.
"""

from __future__ import annotations

import asyncio
from collections import Counter
from collections.abc import Callable, Coroutine
from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta
from functools import partial, wraps
import hashlib
import io
from itertools import count, product
from pathlib import Path
from typing import Any, ClassVar, cast
import unicodedata

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.util import dt as dt_util
from hypothesis import HealthCheck, strategies as st
from hypothesis.stateful import (
    Bundle,
    RuleBasedStateMachine,
    initialize,
    invariant,
    multiple,
    precondition,
    rule,
)
from PIL import Image
import pytest

from custom_components.artframe_studio import backup, places_photos
from custom_components.artframe_studio.const import FRAME_IMPORT_SOURCE, MAX_UPLOAD_BYTES
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.library_errors import LibraryError
from custom_components.artframe_studio.library_index import INDEX_KEY
from custom_components.artframe_studio.models import Album, LibraryImage
from custom_components.artframe_studio.models_places import Placement
from custom_components.artframe_studio.places import Places
from custom_components.artframe_studio.websocket_places import _PLACEMENT
from tests.allpairs import covering, missing
from tests.machine_support import run_machine_share
from tests.panel_support import png, setup_panel

LIST = "artframe_studio/library/list"
# Two byte-identical entries force the sha256 dedupe.
POOL = [
    png((10, 20, 30)),
    png((10, 20, 30)),
    png((200, 0, 0)),
    png((0, 200, 0)),
    png((0, 0, 200)),
]
POOL_SHA = [hashlib.sha256(b).hexdigest() for b in POOL]
TITLES = [None, "Sunset", "TITLE ä"]
SOURCES = ["upload", "media_source", FRAME_IMPORT_SOURCE]
ALBUM_NAMES = ["A", "A", "Ä 🖼", " "]
HOLDERS = ["delivery-1", "delivery-2"]
UPDATES: list[dict[str, Any]] = [
    {"title": "Neu ä"},
    {"title": None},
    {"description": "Morning TITLE"},
    {"tags": ["sea", "Ä"]},
    {"protected": True},
    {"protected": False},
    {"focal": [0.2, 0.8]},
    {"adjustments": {"brightness": 1.1}},
    # Not editable: the library must refuse these and change nothing.
    {"source": "upload"},
    {"albums": []},
    {"sha256": "0" * 64},
]
EDITABLE = {"title", "description", "tags", "protected", "focal", "adjustments"}
RETENTION = timedelta(days=30)


def call[T](hass: HomeAssistant, coro: Coroutine[Any, Any, T]) -> T:
    """Run a coroutine on the hass loop from the hypothesis worker thread."""
    return asyncio.run_coroutine_threadsafe(coro, hass.loop).result(timeout=30)


async def _views(
    lib: Library,
) -> tuple[list[LibraryImage], list[LibraryImage], list[LibraryImage], list[Album]]:
    """Every view and the albums in one loop round trip: the invariant runs after every step."""
    live, _ = await lib.list(None, 10**6, view="all")
    trash, _ = await lib.list(None, 10**6, view="trash")
    imports, _ = await lib.list(None, 10**6, view="imports")
    return live, trash, imports, await lib.albums()


async def _sync(func: Any, *args: Any) -> Any:
    """Run a sync library method on the loop thread."""
    return func(*args)


# ------------------------------------------------------------------ reference model


@dataclass
class MImage:
    """Reference image."""

    id: str
    sha: str
    title: str | None
    source: str
    protected: bool
    created: datetime
    albums: list[str] = field(default_factory=list)
    description: str | None = None
    tags: list[str] = field(default_factory=list)
    trashed_at: datetime | None = None


@dataclass
class MAlbum:
    """Reference album."""

    id: str
    name: str
    image_ids: list[str] = field(default_factory=list)
    cover: str | None = None


MONTHS_DE = "Januar Februar März April Mai Juni Juli August September Oktober November Dezember"
MONTHS_EN = "January February March April May June July August September October November December"


def folded(text: str) -> str:
    """Casefold, drop combining marks, read "_" as a space."""
    plain = unicodedata.normalize("NFKD", text.casefold())
    return "".join(c for c in plain if not unicodedata.combining(c)).replace("_", " ")


def shown_title(image: MImage) -> str:
    """The title the panel shows; untitled pictures read as its label plus the day."""
    if image.title:
        return image.title
    day = dt_util.as_local(image.created)
    de, en = MONTHS_DE.split()[day.month - 1], MONTHS_EN.split()[day.month - 1]
    return f"Bild ohne Titel\nUntitled image\n{day.day}. {de}\n{en} {day.day}"


def matches(
    image: MImage,
    view: str,
    album: str | None,
    query: str | None,
    album_names: dict[str, str] | None = None,
) -> bool:
    """Oracle for one list filter: view partition, album membership, folded words of the query."""
    if view == "trash":
        if image.trashed_at is None:
            return False
    elif image.trashed_at is not None:
        return False
    if view == "imports" and image.source != FRAME_IMPORT_SOURCE:
        return False
    if album is not None and album not in image.albums:
        return False
    if query and query.strip():
        names = album_names or {}
        fields_ = [shown_title(image), image.description or "", *image.tags]
        text = folded("\n".join([*fields_, *(names[a] for a in image.albums if a in names)]))
        return all(word in text for word in folded(query).split())
    return True


def newest_first(images: list[MImage]) -> list[str]:
    return [i.id for i in sorted(images, key=lambda i: i.created, reverse=True)]


# Every rule of the machine, filled by @counted; each walk must run all of them.
RULES: list[str] = []
# Every guarded path and recorded behaviour a walk must reach, by record key.
TRANSITIONS: dict[str, set[str]] = {
    "coverage": {
        "dedupe",
        "trash refused",
        "delete_album skips protected",
        "delete_album skips pinned",
        "purge listed",
        "purge 0",
        "purge 30",
    },
    # Recorded behaviour (the report quotes these): pins do not survive a reload, a cover of
    # None falls back to the first image, re-adding trashed bytes restores the image.
    "pins_after_reload": {"lost"},
    "cover_none": {"falls back to first image"},
    "readd_of_trashed": {"restores"},
    "delete_album_trashed_member": {"re-trashed"},
    "trash_of_trashed": {"resets trashed_at"},
}


def counted[F: Callable[..., Any]](func: F) -> F:
    """Count each run of a rule, so a walk can prove it ran every rule."""
    RULES.append(func.__name__)

    @wraps(func)
    def wrapper(self: LibraryMachine, *args: Any, **kwargs: Any) -> Any:
        self.rule_counts[func.__name__] += 1
        return func(self, *args, **kwargs)

    return cast(F, wrapper)


def unreached(machine: type[LibraryMachine], transitions: bool = True) -> list[str]:
    """Name every rule that never ran and every transition that was never reached."""
    missing = [f"rule {name}" for name in RULES if not machine.rule_counts[name]]
    if transitions:
        missing += [
            f"{key}: {value}"
            for key, values in TRANSITIONS.items()
            for value in sorted(values - machine.records.get(key, set()))
        ]
    return missing


class LibraryMachine(RuleBasedStateMachine):
    """Real Library against plain-dict reference state; bridge to the hass loop."""

    hass: ClassVar[HomeAssistant]
    base: ClassVar[Path]
    storage: ClassVar[dict[str, Any]]
    freezer: ClassVar[Any]
    examples: ClassVar[count[int]] = count()
    records: ClassVar[dict[str, set[str]]] = {}
    rule_counts: ClassVar[Counter[str]] = Counter()

    images = Bundle("images")
    albums = Bundle("albums")

    def __init__(self) -> None:
        super().__init__()
        self.lib: Library | None = None
        self.m_images: dict[str, MImage] = {}
        self.m_albums: dict[str, MAlbum] = {}
        self.m_pins: dict[str, set[str]] = {}

    # -------------------------------------------------------------- helpers

    def run[T](self, coro: Coroutine[Any, Any, T]) -> T:
        return call(self.hass, coro)

    def names(self) -> dict[str, str]:
        return {a.id: a.name for a in self.m_albums.values()}

    def library(self) -> Library:
        assert self.lib is not None
        return self.lib

    def new_library(self) -> Library:
        lib = Library(self.hass, self.root)
        self.run(lib.load())
        return lib

    def refused(self, coro: Coroutine[Any, Any, Any]) -> None:
        with pytest.raises(LibraryError):
            self.run(coro)

    def m_name_refused(self, name: str, album: str | None = None) -> bool:
        """A blank name, or one another album has in any case, is refused."""
        wanted = name.strip().casefold()
        others = (a for a in self.m_albums.values() if a.id != album)
        return not wanted or any(a.name.casefold() == wanted for a in others)

    def record(self, key: str, value: str) -> None:
        self.records.setdefault(key, set()).add(value)

    def m_set_albums(self, image_id: str, album_ids: list[str]) -> None:
        # An image that stays in an album keeps its place; a new album gets it at the end.
        for album_id, album in self.m_albums.items():
            if album_id in album_ids:
                if image_id not in album.image_ids:
                    album.image_ids = [*album.image_ids, image_id]
            else:
                album.image_ids = [i for i in album.image_ids if i != image_id]
        self.m_images[image_id].albums = list(album_ids)
        self.m_refresh_covers()

    def m_refresh_covers(self) -> None:
        # Recorded behaviour: a cover that leaves the album moves to the first member.
        for album in self.m_albums.values():
            if album.cover not in album.image_ids:
                album.cover = album.image_ids[0] if album.image_ids else None

    # ---------------------------------------------------------------- rules

    @initialize()
    def setup(self) -> None:
        self.root = self.base / f"ex{next(self.examples)}"
        self.storage.pop(INDEX_KEY, None)
        self.lib = self.new_library()

    @rule(
        target=images,
        pool=st.integers(0, len(POOL) - 1),
        title=st.sampled_from(TITLES),
        albums=st.lists(albums, max_size=2, unique=True),
        protected=st.booleans(),
        source=st.sampled_from(SOURCES),
    )
    @counted
    def add(
        self, pool: int, title: str | None, albums: list[str], protected: bool, source: str
    ) -> Any:
        self.freezer.tick(timedelta(seconds=1))
        lib = self.library()
        coro = lib.add(POOL[pool], title=title, source=source, albums=albums, protected=protected)
        if any(a not in self.m_albums for a in albums):
            self.refused(coro)
            return multiple()
        image = self.run(coro)
        existing = next((i for i in self.m_images.values() if i.sha == POOL_SHA[pool]), None)
        if existing is not None:
            # same bytes return the existing image with albums merged (and restored).
            assert image.id == existing.id
            self.record("coverage", "dedupe")
            merged = [*existing.albums, *(a for a in albums if a not in existing.albums)]
            # A protected add claims an unprotected copy with its source.
            claim = protected and not existing.protected
            if merged != existing.albums or existing.trashed_at is not None or claim:
                if existing.trashed_at is not None:
                    self.record("readd_of_trashed", "restores")
                self.m_set_albums(existing.id, merged)
                existing.trashed_at = None
                if claim:
                    existing.protected = True
                    existing.source = source
            return image.id
        self.m_images[image.id] = MImage(
            image.id, POOL_SHA[pool], title, source, protected, dt_util.utcnow()
        )
        self.m_set_albums(image.id, albums)
        return image.id

    @precondition(lambda self: len(self.m_albums) < 3)
    @rule(target=albums, name=st.sampled_from(ALBUM_NAMES))
    @counted
    def create_album(self, name: str) -> Any:
        coro = self.library().create_album(name)
        if self.m_name_refused(name):
            self.refused(coro)
            return multiple()
        album = self.run(coro)
        self.m_albums[album.id] = MAlbum(album.id, name.strip())
        return album.id

    @rule(album=albums, name=st.sampled_from(ALBUM_NAMES))
    @counted
    def rename_album(self, album: str, name: str) -> None:
        coro = self.library().rename_album(album, name)
        if album not in self.m_albums or self.m_name_refused(name, album):
            self.refused(coro)
            return
        self.run(coro)
        self.m_albums[album].name = name.strip()

    @rule(album=albums, with_images=st.booleans())
    @counted
    def delete_album(self, album: str, with_images: bool) -> None:
        coro = self.library().delete_album(album, with_images=with_images)
        if album not in self.m_albums:
            self.refused(coro)
            return
        trashed = self.run(coro)
        gone = self.m_albums.pop(album)
        now = dt_util.utcnow()
        expected = []
        for image_id in gone.image_ids:
            image = self.m_images[image_id]
            image.albums = [a for a in image.albums if a != album]
            if with_images and not image.albums:
                if image.protected and not self.m_pins.get(image_id):
                    self.record("coverage", "delete_album skips protected")
                if self.m_pins.get(image_id) and not image.protected:
                    self.record("coverage", "delete_album skips pinned")
            if (
                with_images
                and not image.albums
                and not image.protected
                and not self.m_pins.get(image_id)
            ):
                # Mirrors the current behaviour for an image already in the trash.
                if image.trashed_at is not None:
                    self.record("delete_album_trashed_member", "re-trashed")
                image.trashed_at = now
                expected.append(image_id)
        # pinned and protected members are never trashed by delete_album.
        assert trashed == expected

    @rule(image=images, albums=st.lists(albums, max_size=3))
    @counted
    def set_image_albums(self, image: str, albums: list[str]) -> None:
        coro = self.library().set_image_albums(image, albums)
        if image not in self.m_images or any(a not in self.m_albums for a in albums):
            self.refused(coro)
            return
        self.run(coro)
        self.m_set_albums(image, list(dict.fromkeys(albums)))

    @rule(album=albums, image_ids=st.lists(images, max_size=5))
    @counted
    def set_album_images(self, album: str, image_ids: list[str]) -> None:
        coro = self.library().set_album_images(album, image_ids)
        if album not in self.m_albums or any(i not in self.m_images for i in image_ids):
            self.refused(coro)
            return
        result = self.run(coro)
        entry = self.m_albums[album]
        # Trashed members are not in the panel's list and stay, after the others.
        kept = [i for i in entry.image_ids if i not in image_ids and self.m_images[i].trashed_at]
        wanted = list(dict.fromkeys([*image_ids, *kept]))
        for image_id in set(entry.image_ids) ^ set(wanted):
            image = self.m_images[image_id]
            image.albums = [a for a in image.albums if a != album]
            if image_id in wanted:
                image.albums.append(album)
        # duplicates removed keeping the first, order as given.
        entry.image_ids = wanted
        self.m_refresh_covers()
        assert result.image_ids == wanted

    @rule(album=albums, image=st.one_of(st.none(), images))
    @counted
    def set_album_cover(self, album: str, image: str | None) -> None:
        coro = self.library().set_album_cover(album, image)
        entry = self.m_albums.get(album)
        if entry is None or (image is not None and image not in entry.image_ids):
            self.refused(coro)
            return
        self.run(coro)
        entry.cover = image
        if image is None and entry.image_ids:
            self.record("cover_none", "falls back to first image")
        self.m_refresh_covers()

    @rule(image=images, fields=st.sampled_from(UPDATES))
    @counted
    def update(self, image: str, fields: dict[str, Any]) -> None:
        coro = self.library().update(image, **fields)
        if image not in self.m_images or set(fields) - EDITABLE:
            self.refused(coro)
            return
        updated = self.run(coro)
        model = self.m_images[image]
        for key in ("title", "description", "tags", "protected"):
            if key in fields:
                setattr(model, key, fields[key])
        if "focal" in fields:
            assert updated.focal == tuple(fields["focal"])
        if "adjustments" in fields:
            assert updated.adjustments == fields["adjustments"]

    @rule(image=images, holder=st.sampled_from(HOLDERS))
    @counted
    def pin(self, image: str, holder: str) -> None:
        self.run(_sync(self.library().pin, image, holder))
        self.m_pins.setdefault(image, set()).add(holder)

    @rule(image=images, holder=st.sampled_from(HOLDERS))
    @counted
    def unpin(self, image: str, holder: str) -> None:
        self.run(_sync(self.library().unpin, image, holder))
        holders = self.m_pins.get(image, set())
        holders.discard(holder)
        if not holders:
            self.m_pins.pop(image, None)

    @rule(image=images, force=st.booleans())
    @counted
    def trash(self, image: str, force: bool) -> None:
        coro = self.library().trash(image, force=force)
        model = self.m_images.get(image)
        # pinned is never trashed; protected only with force, except a protected frame copy.
        protected = model is not None and model.protected and model.source != FRAME_IMPORT_SOURCE
        if model is None or self.m_pins.get(image) or (protected and not force):
            if model is not None:
                self.record("coverage", "trash refused")
            self.refused(coro)
            return
        self.run(coro)
        if model.trashed_at is not None:
            self.record("trash_of_trashed", "resets trashed_at")
        model.trashed_at = dt_util.utcnow()

    @rule(image=images)
    @counted
    def restore(self, image: str) -> None:
        coro = self.library().restore(image)
        if image not in self.m_images:
            self.refused(coro)
            return
        self.run(coro)
        self.m_images[image].trashed_at = None

    @precondition(lambda self: any(i.trashed_at for i in self.m_images.values()))
    @rule(
        days=st.integers(0, 40),
        older=st.sampled_from([timedelta(0), RETENTION]),
        image_ids=st.one_of(st.none(), st.lists(images, max_size=3)),
    )
    @counted
    def purge(self, days: int, older: timedelta, image_ids: list[str] | None) -> None:
        self.freezer.tick(timedelta(days=days))
        now = dt_util.utcnow()
        # only trashed, unpinned images: listed ids, or unprotected ones older than `older`.
        gone = [
            i
            for i in self.m_images.values()
            if i.trashed_at is not None
            and not self.m_pins.get(i.id)
            and (
                i.id in image_ids
                if image_ids is not None
                else i.trashed_at <= now - older and not i.protected
            )
        ]
        if gone:
            self.record("coverage", f"purge {'listed' if image_ids is not None else older.days}")
        purged = self.run(self.library().purge_trash(older_than=older, image_ids=image_ids))
        assert purged == len(gone)
        for image in gone:
            self.m_set_albums(image.id, [])
            del self.m_images[image.id]

    @precondition(lambda self: bool(self.m_images))
    @rule(
        view=st.sampled_from(["all", "imports", "trash"]),
        album=st.one_of(st.none(), albums, st.just("no-such-album")),
        query=st.sampled_from([None, "", "ä", "TITLE", "title", "sea"]),
        limit=st.integers(1, 7),
    )
    @counted
    def list_all_pages(self, view: Any, album: str | None, query: str | None, limit: int) -> None:
        lib = self.library()
        expected = newest_first(
            [i for i in self.m_images.values() if matches(i, view, album, query, self.names())]
        )
        seen: list[str] = []
        cursor: str | None = None
        for _ in range(len(expected) + 2):
            page, cursor = self.run(lib.list(cursor, limit, album=album, query=query, view=view))
            assert len(page) <= limit
            seen += [i.id for i in page]
            if cursor is None:
                break
            assert len(page) == limit
        # pages concatenate to the full newest-first list, no duplicates, count matches.
        assert cursor is None
        assert seen == expected
        assert self.run(_sync(lib.count, album, query, view)) == len(expected)

    @precondition(lambda self: bool(self.m_images))
    @rule(chance=st.integers(0, 3))
    @counted
    def reload(self, chance: int) -> None:
        if chance:
            # Keeps reloads to about one in four picks so the walk reaches deeper states.
            return
        self.lib = self.new_library()
        # pins live in memory only and do not survive a reload (deliveries re-pin).
        if self.m_pins:
            self.record("pins_after_reload", "lost")
        self.m_pins.clear()

    # ----------------------------------------------------------- invariants

    @invariant()
    def library_matches_model(self) -> None:
        if self.lib is None:
            return
        lib = self.lib
        live, trash, imports, albums = self.run(_views(lib))
        # the views partition the library.
        assert {i.id for i in live} & {i.id for i in trash} == set()
        actual = {i.id: i for i in [*live, *trash]}
        assert set(actual) == set(self.m_images)
        assert {i.id for i in imports} == {
            i.id for i in self.m_images.values() if matches(i, "imports", None, None)
        }
        # one image per sha256.
        assert len({i.sha256 for i in actual.values()}) == len(actual)
        for image_id, model in self.m_images.items():
            image = actual[image_id]
            assert (
                image.sha256,
                image.title,
                image.description,
                image.tags,
                image.source,
                image.protected,
                image.created_at,
                image.trashed_at,
                image.albums,
            ) == (
                model.sha,
                model.title,
                model.description,
                model.tags,
                model.source,
                model.protected,
                model.created,
                model.trashed_at,
                model.albums,
            )
        assert {a.id: (a.name, a.image_ids, a.cover_image_id) for a in albums} == {
            a.id: (a.name, a.image_ids, a.cover) for a in self.m_albums.values()
        }
        for album in albums:
            # membership symmetric, no duplicates; cover None or a member.
            assert len(set(album.image_ids)) == len(album.image_ids)
            assert all(album.id in actual[i].albums for i in album.image_ids)
            assert album.cover_image_id is None or album.cover_image_id in album.image_ids
        for image in actual.values():
            assert all(image.id in self.m_albums[a].image_ids for a in image.albums)
        # every indexed image has its directory, original and sidecar; no orphans.
        folders = {p.name: p for p in self.root.glob("??/*") if p.is_dir()}
        assert set(folders) == set(self.m_images)
        for folder in folders.values():
            assert (folder / "meta.json").is_file()
            assert (folder / "thumb.webp").is_file()
            assert list(folder.glob("original.*"))


MACHINE_SHARES = 8
# The walk only has to run every rule; the rare transitions are proven by the directed walk
# below, so a library change that shifts a random walk cannot hide one. Each share has a fixed
# seed (see run_machine_share), so 8 shares of 25 examples are the 200 examples of one run.
MACHINE_SETTINGS = {
    "max_examples": 200 // MACHINE_SHARES,
    "stateful_step_count": 100,
    "deadline": None,
    "suppress_health_check": [
        HealthCheck.function_scoped_fixture,
        HealthCheck.too_slow,
        HealthCheck.filter_too_much,  # the rules' preconditions leave little to pick early on
    ],
}


def _bind(hass: HomeAssistant, tmp_path: Path, hass_storage: dict[str, Any], freezer: Any) -> None:
    LibraryMachine.hass = hass
    LibraryMachine.base = tmp_path
    LibraryMachine.storage = hass_storage
    LibraryMachine.freezer = freezer
    LibraryMachine.records = {}
    LibraryMachine.rule_counts = Counter()


@pytest.mark.exhaustive
@pytest.mark.parametrize("share", range(MACHINE_SHARES))
async def test_library_state_machine(
    hass: HomeAssistant, tmp_path: Path, hass_storage: dict[str, Any], freezer: Any, share: int
) -> None:
    """Over random rule sequences, via the hypothesis bridge (no seeded walk)."""
    _bind(hass, tmp_path, hass_storage, freezer)
    await hass.async_add_executor_job(
        partial(run_machine_share, LibraryMachine, share, **MACHINE_SETTINGS)
    )
    assert unreached(LibraryMachine, transitions=False) == []
    # Whatever the walk recorded is the recorded behaviour, never another outcome.
    for key, values in LibraryMachine.records.items():
        assert values <= TRANSITIONS[key], key


def _directed_walk(m: LibraryMachine) -> None:
    """Reach every rule and transition in a fixed order, checking the invariant each step."""

    def step(func: Callable[..., Any], *args: Any, **kwargs: Any) -> Any:
        result = func(*args, **kwargs)
        m.library_matches_model()
        return result

    m.setup()
    first = step(m.add, pool=0, title="Sunset", albums=[], protected=False, source="upload")
    assert step(m.add, pool=1, title=None, albums=[], protected=False, source="upload") == first
    album = step(m.create_album, name="A")
    step(m.rename_album, album=album, name="Ä 🖼")
    kept = step(m.add, pool=2, title=None, albums=[album], protected=True, source="upload")
    pinned = step(m.add, pool=3, title=None, albums=[album], protected=False, source="upload")
    step(m.pin, image=pinned, holder="delivery-1")
    # protected and pinned members survive delete_album with images
    step(m.delete_album, album=album, with_images=True)
    step(m.trash, image=kept, force=False)
    step(m.unpin, image=pinned, holder="delivery-1")
    step(m.update, image=pinned, fields={"tags": ["sea", "Ä"]})
    step(m.update, image=pinned, fields={"source": "upload"})
    step(m.list_all_pages, view="all", album=None, query="sea", limit=1)
    # a trashed member of an album deleted with its images is trashed again
    second = step(m.create_album, name="A")
    step(m.set_album_images, album=second, image_ids=[first, pinned])
    step(m.set_album_cover, album=second, image=None)
    step(m.trash, image=first, force=False)
    step(m.trash, image=first, force=False)
    step(m.set_image_albums, image=pinned, albums=[])
    step(m.delete_album, album=second, with_images=True)
    # re-adding trashed bytes restores the image
    step(m.add, pool=0, title=None, albums=[], protected=False, source="upload")
    step(m.restore, image=first)
    step(m.trash, image=first, force=False)
    step(m.purge, days=0, older=timedelta(0), image_ids=[first])
    step(m.trash, image=pinned, force=False)
    step(m.purge, days=0, older=timedelta(0), image_ids=None)
    late = step(m.add, pool=4, title=None, albums=[], protected=False, source="upload")
    step(m.trash, image=late, force=False)
    step(m.purge, days=31, older=RETENTION, image_ids=None)
    step(m.pin, image=kept, holder="delivery-2")
    step(m.reload, chance=0)


async def test_library_directed_walk_reaches_every_rule_and_transition(
    hass: HomeAssistant, tmp_path: Path, hass_storage: dict[str, Any], freezer: Any
) -> None:
    """Coverage that does not depend on where the random walk wanders."""
    _bind(hass, tmp_path, hass_storage, freezer)
    await hass.async_add_executor_job(_directed_walk, LibraryMachine())
    assert unreached(LibraryMachine) == []


# ------------------------------------------------------------- album order


async def test_image_album_edit_keeps_album_order(hass: HomeAssistant, tmp_path: Path) -> None:
    """Album 'ordering': changing one image's albums must not reorder an album."""
    lib = Library(hass, tmp_path / "lib")
    await lib.load()
    album = await lib.create_album("A")
    other = await lib.create_album("B")
    ids = [(await lib.add(POOL[i], title=None, source="upload")).id for i in (2, 3, 4)]
    await lib.set_album_images(album.id, ids)
    await lib.set_image_albums(ids[0], [album.id, other.id])
    assert (await lib.albums())[0].image_ids == ids


async def test_readd_keeps_album_order(hass: HomeAssistant, tmp_path: Path) -> None:
    """Dedupe merges albums; the existing album order stays as set."""
    lib = Library(hass, tmp_path / "lib")
    await lib.load()
    album = await lib.create_album("A")
    other = await lib.create_album("B")
    ids = [(await lib.add(POOL[i], title=None, source="upload")).id for i in (2, 3, 4)]
    await lib.set_album_images(album.id, ids)
    await lib.add(POOL[2], title=None, source="upload", albums=[other.id])
    assert (await lib.albums())[0].image_ids == ids


# ------------------------------------------------------ delete_album by images and state


STATES = ["only_here", "also_elsewhere", "protected", "pinned", "already_trashed"]
MATRIX_A = list(product([False, True], STATES))
assert len(MATRIX_A) == 10


def _a_param(with_images: bool, state: str) -> Any:
    marks = (
        [
            pytest.mark.xfail(
                strict=True,
                reason="delete_album(with_images) re-trashes an image "
                "already in the trash and returns it",
            )
        ]
        if with_images and state == "already_trashed"
        else []
    )
    return pytest.param(with_images, state, marks=marks, id=f"{with_images}-{state}")


@pytest.mark.parametrize(("with_images", "state"), [_a_param(*row) for row in MATRIX_A])
async def test_delete_album_by_images_and_state(
    hass: HomeAssistant, tmp_path: Path, freezer: Any, with_images: bool, state: str
) -> None:
    """with_images trashes only images in no other album, unprotected, unpinned, untrashed."""
    lib = Library(hass, tmp_path / "lib")
    await lib.load()
    album = await lib.create_album("A")
    other = await lib.create_album("B")
    albums = [album.id, other.id] if state == "also_elsewhere" else [album.id]
    image = await lib.add(
        POOL[2], title=None, source="upload", albums=albums, protected=state == "protected"
    )
    if state == "pinned":
        lib.pin(image.id, "delivery-1")
    if state == "already_trashed":
        await lib.trash(image.id)
    before = (await lib.get(image.id)).trashed_at
    freezer.tick(timedelta(days=1))

    trashed = await lib.delete_album(album.id, with_images=with_images)

    should_trash = with_images and state == "only_here"
    assert trashed == ([image.id] if should_trash else [])
    after = await lib.get(image.id)
    assert after.albums == ([other.id] if state == "also_elsewhere" else [])
    assert after.trashed_at == (dt_util.utcnow() if should_trash else before)
    assert [a.id for a in await lib.albums()] == [other.id]


# --------------------------------------------------- WS library/list


B_FACTORS: dict[str, list[Any]] = {
    "view": ["all", "imports", "trash", "bin"],
    "album": ["none", "existing", "unknown"],
    "query": [None, "", "ä", "TITLE"],
    "limit": [0, 1, 60, 200, 201],
    "cursor": ["none", "valid", "garbage"],
}
B_ROWS = covering(B_FACTORS)


async def test_ws_list_pairwise(
    hass: HomeAssistant, tmp_path: Path, hass_ws_client: Any, freezer: Any
) -> None:
    """Schema refuses 'bin', 0 and 201; the rest matches the oracle; nothing crashes."""
    assert missing(B_FACTORS, B_ROWS) == []
    assert len(B_ROWS) == 21
    rt = await setup_panel(hass, tmp_path)
    lib = rt.library
    album = await lib.create_album("X")
    model: list[MImage] = []
    spec = [
        ("Title ä one", "upload", [album.id], False, False),
        ("other", FRAME_IMPORT_SOURCE, [], True, False),
        ("plain", "upload", [album.id], False, True),
        ("TITLE two", FRAME_IMPORT_SOURCE, [album.id], True, False),
        (None, "upload", [], False, False),
    ]
    for n, (title, source, albums, protected, trashed) in enumerate(spec):
        freezer.tick(timedelta(seconds=1))
        image = await lib.add(
            png((n * 40, 1, 1)), title=title, source=source, albums=albums, protected=protected
        )
        entry = MImage(image.id, image.sha256, title, source, protected, image.created_at, albums)
        if trashed:
            await lib.trash(image.id)
            entry.trashed_at = dt_util.utcnow()
        model.append(entry)
    client = await hass_ws_client(hass)

    async def ws(payload: dict[str, Any]) -> dict[str, Any]:
        await client.send_json_auto_id({"type": LIST, **payload})
        reply: dict[str, Any] = await client.receive_json()
        return reply

    first = await ws({"limit": 1})
    valid_cursor = first["result"]["next_cursor"]
    cursor_image = first["result"]["images"][0]["id"]
    cursor_created = next(i.created for i in model if i.id == cursor_image)
    album_ids = {"none": None, "existing": album.id, "unknown": "no-such-album"}
    cursors = {"none": None, "valid": valid_cursor, "garbage": "garbage!!"}

    mismatches: list[Any] = []
    garbage_pages = set()
    for row in B_ROWS:
        payload: dict[str, Any] = {"view": row["view"], "limit": row["limit"]}
        if album_ids[row["album"]] is not None:
            payload["album"] = album_ids[row["album"]]
        if row["query"] is not None:
            payload["query"] = row["query"]
        if cursors[row["cursor"]] is not None:
            payload["cursor"] = cursors[row["cursor"]]
        reply = await ws(payload)
        if row["view"] == "bin" or row["limit"] in (0, 201):
            if reply["success"] or reply["error"]["code"] != "invalid_format":
                mismatches.append((row, "schema refusal", reply))
            continue
        if not reply["success"]:
            mismatches.append((row, "success", reply))
            continue
        result = reply["result"]
        scope = (row["view"], album_ids[row["album"]], row["query"], {album.id: album.name})
        rows = [i for i in model if matches(i, *scope)]
        got = [i["id"] for i in result["images"]]
        if result["total"] != len(rows):
            mismatches.append((row, f"total {len(rows)}", result["total"]))
        if row["cursor"] == "garbage":
            # Recorded: a garbage cursor never crashes; it is compared as a string.
            garbage_pages.add(tuple(got) == tuple(newest_first(rows)[: row["limit"]]))
            continue
        if row["cursor"] == "valid":
            rows = [i for i in rows if i.created < cursor_created]
        expected = newest_first(rows)
        want = (expected[: row["limit"]], len(expected) > row["limit"])
        if (got, result["next_cursor"] is not None) != want:
            mismatches.append((row, want, (got, result["next_cursor"])))
    assert mismatches == []
    # Recorded: 'garbage!!' sorts after every ISO date, so it returns the first page.
    assert garbage_pages == {True}


# ------------------------------------------------------- album names


async def test_ws_album_empty_name_refused(
    hass: HomeAssistant, tmp_path: Path, hass_ws_client: Any
) -> None:
    await setup_panel(hass, tmp_path)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "artframe_studio/album/create", "name": ""})
    reply = await client.receive_json()
    assert not reply["success"]


async def test_ws_album_blank_name_refused(
    hass: HomeAssistant, tmp_path: Path, hass_ws_client: Any
) -> None:
    await setup_panel(hass, tmp_path)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "artframe_studio/album/create", "name": " "})
    reply = await client.receive_json()
    assert not reply["success"]


async def test_ws_album_duplicate_name_refused(
    hass: HomeAssistant, tmp_path: Path, hass_ws_client: Any
) -> None:
    await setup_panel(hass, tmp_path)
    client = await hass_ws_client(hass)
    replies = []
    for _ in range(2):
        await client.send_json_auto_id({"type": "artframe_studio/album/create", "name": "A"})
        replies.append(await client.receive_json())
    assert replies[0]["success"]
    assert not replies[1]["success"]
    # a clean Home Assistant error with the reason, not an internal one
    assert replies[1]["error"]["code"] == "home_assistant_error"
    assert "already exists" in replies[1]["error"]["message"]


async def test_ws_album_rename_to_taken_name_refused(
    hass: HomeAssistant, tmp_path: Path, hass_ws_client: Any
) -> None:
    """Renaming to another album's name (any case) is refused, to its own it is not."""
    await setup_panel(hass, tmp_path)
    client = await hass_ws_client(hass)
    ids = []
    for name in ("Natur", "Reisen"):
        await client.send_json_auto_id({"type": "artframe_studio/album/create", "name": name})
        ids.append((await client.receive_json())["result"]["id"])
    update = {"type": "artframe_studio/album/update", "album_id": ids[1]}
    await client.send_json_auto_id({**update, "name": " natur"})
    assert not (await client.receive_json())["success"]
    await client.send_json_auto_id({**update, "name": "REISEN "})
    reply = await client.receive_json()
    assert reply["success"]
    assert reply["result"]["name"] == "REISEN"


async def test_album_keeps_its_name_when_an_older_library_holds_it_twice(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    """An index from before unique names may hold one name twice: each album can still keep it."""
    rt = await setup_panel(hass, tmp_path)
    first = await rt.library.create_album("Natur")
    second = await rt.library.create_album("Reisen")
    rt.library._albums[second.id] = replace(second, name="Natur")
    renamed = await rt.library.rename_album(second.id, "natur")
    assert renamed.name == "natur"
    assert (await rt.library.rename_album(first.id, "NATUR ")).name == "NATUR"


# ------------------------------------------------------------------ backup


async def test_backup_pre_hook_leaves_index_in_store(
    hass: HomeAssistant, tmp_path: Path, hass_storage: dict[str, Any]
) -> None:
    """After the pre hook the index Store on disk holds every added image."""
    rt = await setup_panel(hass, tmp_path)
    image = await rt.library.add(POOL[2], title="t", source="upload")
    await backup.async_pre_backup(hass)
    stored = hass_storage[INDEX_KEY]["data"]["images"]
    assert stored[image.id]["sha256"] == image.sha256
    snapshot = repr(hass_storage[INDEX_KEY])
    await backup.async_post_backup(hass)
    assert repr(hass_storage[INDEX_KEY]) == snapshot


async def test_backup_hooks_without_entries(hass: HomeAssistant) -> None:
    await backup.async_pre_backup(hass)
    await backup.async_post_backup(hass)


# ------------------------------------------------------------------ places

BOUNDS = [-1.0, 0.0, 0.5, 1.0, 2.0]


def _clamp(value: float) -> float:
    return min(1.0, max(0.0, value))


async def test_placement_bounds_full_product(hass: HomeAssistant, tmp_path: Path) -> None:
    """x, y, width clamp to 0..1 and the frame stays inside the background (125 rows)."""
    places = Places(hass, tmp_path)
    await places.load()
    place = await places.create("Wand", "wand-akustik")
    cases = list(product(BOUNDS, BOUNDS, BOUNDS))
    assert len(cases) == 125
    mismatches: list[Any] = []
    for x, y, width in cases:
        saved = await places.set_placements(
            place.id, [Placement(device_id="F1", x=x, y=y, width=width)]
        )
        got = saved.placements[0]
        w = _clamp(width)
        want = (min(_clamp(x), 1.0 - w), _clamp(y), w)
        if (got.x, got.y, got.width) != want:
            mismatches.append(((x, y, width), want, (got.x, got.y, got.width)))
    assert mismatches == []


@pytest.mark.parametrize("rotation", [0, 90, 180, 270, 45])
async def test_placement_rotation(hass: HomeAssistant, tmp_path: Path, rotation: int) -> None:
    """Legacy rotation 0/90/180/270 is accepted and stored; 45 is refused."""
    places = Places(hass, tmp_path)
    await places.load()
    place = await places.create("Wand", "wand-akustik")
    raw = {"device_id": "F1", "x": 0.1, "y": 0.1, "width": 0.2, "rotation": rotation}
    placement = Placement(device_id="F1", x=0.1, y=0.1, width=0.2, rotation=rotation)
    if rotation == 45:
        with pytest.raises(ServiceValidationError):
            await places.set_placements(place.id, [placement])
        with pytest.raises(Exception, match="value must be one of"):
            _PLACEMENT(raw)
        return
    assert _PLACEMENT(raw)["rotation"] == rotation
    saved = await places.set_placements(place.id, [placement])
    assert saved.placements[0].rotation == rotation
    reloaded = Places(hass, tmp_path)
    await reloaded.load()
    assert (await reloaded.list())[0].placements[0].rotation == rotation


def _jpeg(size: tuple[int, int]) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", size, (90, 120, 150)).save(out, "JPEG")
    return out.getvalue()


@pytest.mark.parametrize(
    ("kind", "data", "size"),
    [
        ("valid", _jpeg((300, 200)), (300, 200)),
        ("too_large", b"\xff\xd8" + b"0" * (MAX_UPLOAD_BYTES - 1), None),
        ("pdf", b"%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n", None),
        ("wide", _jpeg((3000, 150)), (places_photos.CUSTOM_MAX_WIDTH, 120)),
    ],
    ids=["valid", "too_large", "pdf", "wide"],
)
async def test_custom_background(
    hass: HomeAssistant, tmp_path: Path, kind: str, data: bytes, size: tuple[int, int] | None
) -> None:
    """Custom backgrounds: <= 40 MB, decodable image, scaled to at most 2400 px wide."""
    places = Places(hass, tmp_path)
    await places.load()
    if size is None:
        if kind == "too_large":
            assert len(data) == MAX_UPLOAD_BYTES + 1
        with pytest.raises(ServiceValidationError):
            await places.add_background(data, kind)
        assert not (tmp_path / "backgrounds").exists()
        return
    background_id = await places.add_background(data, kind)
    with Image.open(places.original_path(background_id)) as stored:
        assert stored.size == size
        assert stored.format == "JPEG"
    # the wall shows the largest centred 3 : 2 cut of it
    with Image.open(places.background_path(background_id)) as shown:
        assert shown.size == (round(size[1] * 1.5), size[1])
