"""Tests for the media source platform: the browse tree and resolving its images."""

from __future__ import annotations

from dataclasses import replace
from datetime import timedelta
from pathlib import Path

from freezegun.api import FrozenDateTimeFactory
from homeassistant.components.media_player import BrowseError, MediaClass
from homeassistant.components.media_source import (
    BrowseMediaSource,
    MediaSourceItem,
    Unresolvable,
)
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio import media_source
from custom_components.artframe_studio.const import DOMAIN, NAME
from custom_components.artframe_studio.media_source import (
    ArtFrameSource,
    async_get_media_source,
)
from custom_components.artframe_studio.models import DeliveryPhase, FrameOrigin, LibraryImage
from tests.panel_support import FakeRuntime, install_runtime, png

EN_ROOT = [
    "All images",
    "Albums",
    "Uploaded",
    "From media sources",
    "From frames",
    "On the frames now",
]
DE_ROOT = [
    "Alle Bilder",
    "Alben",
    "Hochgeladen",
    "Aus Medienquellen",
    "Von Rahmen",
    "Gerade auf den Rahmen",
]


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> FakeRuntime:
    """Return the installed fake runtime with invented frame names."""
    assert await async_setup_component(hass, "http", {})
    runtime = await install_runtime(hass, tmp_path)
    runtime.frames["F1"] = replace(runtime.frames["F1"], name="Wohnzimmer")
    runtime.frames["F2"] = replace(runtime.frames["F2"], name="atelier")
    return runtime


def item(hass: HomeAssistant, identifier: str | None) -> MediaSourceItem:
    return MediaSourceItem(hass, DOMAIN, identifier, None)


async def browse(hass: HomeAssistant, identifier: str | None) -> BrowseMediaSource:
    return await ArtFrameSource(hass).async_browse_media(item(hass, identifier))


def titles(node: BrowseMediaSource) -> list[str]:
    return [c.title for c in node.children or []]


def ids(node: BrowseMediaSource) -> list[str | None]:
    return [c.identifier for c in node.children or []]


def origin(device_id: str) -> FrameOrigin:
    return FrameOrigin(device_id, 1, None, dt_util.utcnow())


async def show(rt: FakeRuntime, device_id: str, image: LibraryImage) -> None:
    """Record a delivery of image to the frame that reached the shown phase."""
    queue = rt.queues[device_id]
    delivery = await queue.submit(image.id, priority=1, source="test")
    queue.deliveries[-1] = replace(delivery, phase=DeliveryPhase.SHOWN)


async def full_library(rt: FakeRuntime, freezer: FrozenDateTimeFactory) -> dict[str, LibraryImage]:
    """One image per scope, each a minute newer than the one before."""
    lib = rt.library
    made: dict[str, LibraryImage] = {}
    for key, source, frame in (
        ("upload", "upload", None),
        ("media", "media_source", None),
        ("service", "service", None),
        ("frame", "frame_import", "F1"),
    ):
        freezer.tick(timedelta(minutes=1))
        made[key] = await lib.add(
            png((len(made) + 1, 0, 0)),
            title=f"Picture {key}",
            source=source,
            origin=origin(frame) if frame else None,
            protected=frame is not None,
        )
    zebra = await lib.create_album("Zebra walk")
    harbour = await lib.create_album("harbour")
    await lib.set_album_images(zebra.id, [made["upload"].id])
    await lib.set_album_images(harbour.id, [made["media"].id, made["service"].id])
    await show(rt, "F2", made["service"])
    return made


async def test_root_arrives_as_none_or_empty(hass: HomeAssistant, rt: FakeRuntime) -> None:
    """Home Assistant opens the source root with identifier None; both forms give the root."""
    assert MediaSourceItem.from_uri(hass, f"media-source://{DOMAIN}", None).identifier is None
    for identifier in (None, ""):
        root = await browse(hass, identifier)
        assert root.title == NAME
        assert root.identifier is None
        assert root.can_expand
        assert not root.can_play
        assert root.children_media_class == MediaClass.DIRECTORY
        # an empty library: only "All images", empty and without a thumbnail
        assert titles(root) == ["All images"]
        assert root.children[0].thumbnail is None
    every = await browse(hass, "all")
    assert every.children == []
    assert every.thumbnail is None


async def test_full_tree_en(
    hass: HomeAssistant, rt: FakeRuntime, freezer: FrozenDateTimeFactory
) -> None:
    made = await full_library(rt, freezer)
    source = await async_get_media_source(hass)
    assert isinstance(source, ArtFrameSource)
    root = await source.async_browse_media(item(hass, None))
    assert titles(root) == EN_ROOT
    assert ids(root) == ["all", "albums", "source/upload", "source/media_source", "frames", "now"]
    for child in root.children or []:
        assert child.media_class == MediaClass.DIRECTORY
        assert child.can_expand
        assert not child.can_play
        assert child.thumbnail
        assert "authSig=" in child.thumbnail
    by_id = {c.identifier: c for c in root.children or []}
    assert by_id["albums"].children_media_class == MediaClass.DIRECTORY
    assert by_id["frames"].children_media_class == MediaClass.DIRECTORY
    assert by_id["all"].children_media_class == MediaClass.IMAGE
    assert by_id["now"].children_media_class == MediaClass.IMAGE
    # each folder's thumbnail is its newest image (or the album cover)
    assert f"/image/{made['frame'].id}/thumb" in (by_id["all"].thumbnail or "")
    assert f"/image/{made['upload'].id}/thumb" in (by_id["source/upload"].thumbnail or "")
    assert f"/image/{made['frame'].id}/thumb" in (by_id["frames"].thumbnail or "")
    assert f"/image/{made['service'].id}/thumb" in (by_id["now"].thumbnail or "")
    # harbour sorts before Zebra walk; its cover is its first image
    assert f"/image/{made['media'].id}/thumb" in (by_id["albums"].thumbnail or "")

    albums = await browse(hass, "albums")
    assert titles(albums) == ["harbour", "Zebra walk"]
    assert all(c.thumbnail and "authSig=" in c.thumbnail for c in albums.children or [])
    harbour = await browse(hass, albums.children[0].identifier)
    assert titles(harbour) == ["Picture service", "Picture media"]
    assert f"/image/{made['media'].id}/thumb" in (harbour.thumbnail or "")

    uploaded = await browse(hass, "source/upload")
    assert (uploaded.title, titles(uploaded)) == ("Uploaded", ["Picture upload"])
    media = await browse(hass, "source/media_source")
    assert (media.title, titles(media)) == ("From media sources", ["Picture media"])

    frames = await browse(hass, "frames")
    assert ids(frames) == ["frame/F1"]  # F2 found nothing, so it has no folder
    assert titles(frames) == ["Wohnzimmer"]
    wohnzimmer = await browse(hass, "frame/F1")
    assert (wohnzimmer.title, titles(wohnzimmer)) == ("Wohnzimmer", ["Picture frame"])

    now = await browse(hass, "now")
    assert titles(now) == ["atelier: Picture service"]
    assert ids(now) == [f"image/{made['service'].id}/F2"]

    every = await browse(hass, "all")
    assert every.title == "All images"
    child = every.children[0]
    assert child.media_class == MediaClass.IMAGE
    assert child.can_play
    assert not child.can_expand
    assert child.media_content_id == f"media-source://{DOMAIN}/image/{made['frame'].id}"
    assert child.thumbnail
    assert "authSig=" in child.thumbnail


async def test_full_tree_de(
    hass: HomeAssistant, rt: FakeRuntime, freezer: FrozenDateTimeFactory
) -> None:
    hass.config.language = "de"
    await full_library(rt, freezer)
    assert titles(await browse(hass, None)) == DE_ROOT
    for identifier, title in (
        ("all", "Alle Bilder"),
        ("albums", "Alben"),
        ("source/upload", "Hochgeladen"),
        ("source/media_source", "Aus Medienquellen"),
        ("frames", "Von Rahmen"),
        ("now", "Gerade auf den Rahmen"),
    ):
        assert (await browse(hass, identifier)).title == title


async def test_empty_filters_are_hidden(hass: HomeAssistant, rt: FakeRuntime) -> None:
    """Only "All images" shows for a library without albums, sources or frame finds."""
    await rt.library.add(png((1, 1, 1)), title="Harbour", source="service")
    root = await browse(hass, None)
    assert titles(root) == ["All images"]
    assert (await browse(hass, "frames")).children == []
    assert (await browse(hass, "now")).children == []
    # an empty album still shows inside "Albums", like in the panel
    await rt.library.create_album("Empty one")
    assert titles(await browse(hass, None)) == ["All images", "Albums"]
    albums = await browse(hass, "albums")
    assert titles(albums) == ["Empty one"]
    assert albums.children[0].thumbnail is None
    assert (await browse(hass, albums.children[0].identifier)).children == []


async def test_trash_never_shows(
    hass: HomeAssistant, rt: FakeRuntime, freezer: FrozenDateTimeFactory
) -> None:
    made = await full_library(rt, freezer)
    for key in ("upload", "service"):
        await rt.library.trash(made[key].id)
    await rt.library.trash(made["frame"].id, force=True)
    root = await browse(hass, None)
    # Uploaded, From frames and On the frames now held only trashed images
    assert titles(root) == ["All images", "Albums", "From media sources"]
    assert titles(await browse(hass, "all")) == ["Picture media"]
    for identifier in ("source/upload", "frame/F1", "now"):
        assert (await browse(hass, identifier)).children == []
    albums = await browse(hass, "albums")
    zebra = albums.children[1]
    assert zebra.thumbnail is None  # its only image is in the trash
    assert (await browse(hass, zebra.identifier)).children == []
    seen = [
        c.identifier
        for identifier in ("all", "source/media_source", albums.children[0].identifier)
        for c in (await browse(hass, identifier)).children or []
    ]
    assert seen == [f"image/{made['media'].id}"] * 3


async def test_trashed_album_cover_falls_back_to_newest(
    hass: HomeAssistant, rt: FakeRuntime, freezer: FrozenDateTimeFactory
) -> None:
    made = await full_library(rt, freezer)
    harbour = next(a for a in await rt.library.albums() if a.name == "harbour")
    await rt.library.set_album_cover(harbour.id, made["media"].id)
    await rt.library.trash(made["media"].id)
    page = await browse(hass, f"album/{harbour.id}")
    assert f"/image/{made['service'].id}/thumb" in (page.thumbnail or "")
    tile = (await browse(hass, "albums")).children[0]
    assert f"/image/{made['service'].id}/thumb" in (tile.thumbnail or "")


async def test_sort_newest_first(
    hass: HomeAssistant, rt: FakeRuntime, freezer: FrozenDateTimeFactory
) -> None:
    for i, name in enumerate(("first", "second", "third")):
        freezer.tick(timedelta(minutes=1))
        await rt.library.add(png((i, 0, 0)), title=name, source="upload")
    assert titles(await browse(hass, "all")) == ["third", "second", "first"]
    assert titles(await browse(hass, "source/upload")) == ["third", "second", "first"]


async def test_frames_sort_by_name(hass: HomeAssistant, rt: FakeRuntime) -> None:
    for i, device_id in enumerate(("F1", "F2")):
        await rt.library.add(
            png((i, 9, 9)), title=None, source="frame_import", origin=origin(device_id)
        )
    assert titles(await browse(hass, "frames")) == ["atelier", "Wohnzimmer"]


async def test_untitled_images_get_a_dated_title(
    hass: HomeAssistant, rt: FakeRuntime, freezer: FrozenDateTimeFactory
) -> None:
    freezer.move_to("2026-03-04 12:00:00+00:00")
    await rt.library.add(png((1, 1, 1)), title=None, source="upload")
    await rt.library.add(png((2, 2, 2)), title="   ", source="upload")
    assert titles(await browse(hass, "all")) == ["Image from 2026-03-04"] * 2
    hass.config.language = "de-CH"
    assert titles(await browse(hass, "all")) == ["Bild vom 4.3.2026"] * 2


async def test_long_folders_end_with_an_honest_note(
    hass: HomeAssistant, rt: FakeRuntime, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(media_source, "BROWSE_LIMIT", 2)
    for i in range(3):
        await rt.library.add(png((i, 5, 5)), title=f"Pic {i}", source="upload")
    every = await browse(hass, "all")
    assert len(every.children or []) == 3
    note = every.children[-1]
    assert note.title == "More in the Art Frame Studio panel: 1"
    assert not note.can_play
    assert not note.can_expand
    assert all(c.can_play for c in every.children[:2])
    with pytest.raises(BrowseError, match="panel shows every image"):
        await browse(hass, note.identifier)
    hass.config.language = "de"
    note = (await browse(hass, "source/upload")).children[-1]
    assert note.title == "Weitere im Art Frame Studio Panel: 1"


async def test_old_album_all_id_still_opens(hass: HomeAssistant, rt: FakeRuntime) -> None:
    await rt.library.add(png((1, 1, 1)), title="Sunset", source="upload")
    page = await browse(hass, "album/all")
    assert (page.identifier, titles(page)) == ("all", ["Sunset"])


@pytest.mark.parametrize(
    ("identifier", "message"),
    [
        ("album/ghost", "Album ghost no longer exists"),
        ("frame/ghost", "Frame ghost is no longer set up"),
        ("source/panel", "Unknown folder source/panel"),
        ("image/abc", "Unknown folder image/abc"),
        ("albums/x", "Unknown folder albums/x"),
        ("nonsense", "Unknown folder nonsense"),
        ("album/", "Unknown folder album/"),
    ],
)
async def test_stale_or_unknown_ids_raise_browse_error(
    hass: HomeAssistant, rt: FakeRuntime, identifier: str, message: str
) -> None:
    with pytest.raises(BrowseError, match=f"^{message}$"):
        await browse(hass, identifier)


async def test_browse_without_runtime(hass: HomeAssistant) -> None:
    with pytest.raises(BrowseError):
        await browse(hass, None)


async def test_every_image_node_resolves(
    hass: HomeAssistant, rt: FakeRuntime, freezer: FrozenDateTimeFactory
) -> None:
    await full_library(rt, freezer)
    source = ArtFrameSource(hass)
    leaves: list[BrowseMediaSource] = []
    pending: list[str | None] = [None]
    while pending:
        node = await source.async_browse_media(item(hass, pending.pop()))
        for child in node.children or []:
            if child.can_expand:
                pending.append(child.identifier)
            else:
                leaves.append(child)
    assert len(leaves) == 4 + 2 + 1 + 1 + 1 + 1 + 1  # all, albums, sources, frame, now
    for leaf in leaves:
        play = await source.async_resolve_media(item(hass, leaf.identifier))
        image_id = (leaf.identifier or "").split("/")[1]
        assert play.mime_type == "image/jpeg"
        assert play.url.startswith(f"/api/artframe_studio/image/{image_id}/variant?")
        assert "authSig=" in play.url
    now = next(leaf for leaf in leaves if (leaf.identifier or "").endswith("/F2"))
    assert "frame=F2" in (await source.async_resolve_media(item(hass, now.identifier))).url


async def test_resolve_errors(hass: HomeAssistant, rt: FakeRuntime) -> None:
    source = ArtFrameSource(hass)
    for identifier in ("image/missing", "album/all", "image/", None):
        with pytest.raises(Unresolvable):
            await source.async_resolve_media(item(hass, identifier))
    image = await rt.library.add(png(), title="a", source="test")
    with pytest.raises(Unresolvable):
        await source.async_resolve_media(item(hass, f"image/{image.id}/ghost"))


async def test_media_source_all_images_title_follows_the_language_on_its_page(
    hass: HomeAssistant, rt: FakeRuntime
) -> None:
    """The root lists "Alle Bilder" in German, so the opened page must not read "All images"."""
    hass.config.language = "de"
    source = ArtFrameSource(hass)
    root = await source.async_browse_media(item(hass, None))
    page = await source.async_browse_media(item(hass, "album/all"))
    assert [c.title for c in root.children or []] == ["Alle Bilder"]
    assert page.title == "Alle Bilder"
