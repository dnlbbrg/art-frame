"""Starter pictures: added once to a never seeded library, never again (starter.py)."""

from __future__ import annotations

from datetime import timedelta
import io
import json
import logging
from pathlib import Path
from unittest.mock import patch

from homeassistant.core import HomeAssistant
from PIL import Image
import pytest

from custom_components.artframe_studio import _load_library_and_places
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import LibraryImage
from custom_components.artframe_studio.starter import STARTER_DIR, async_seed_starter

MANIFEST = json.loads((STARTER_DIR / "manifest.json").read_text())["pictures"]


async def _library(hass: HomeAssistant, root: Path) -> Library:
    library = Library(hass, root / "library")
    await library.load()
    return library


async def _all(library: Library) -> list[LibraryImage]:
    items, _ = await library.list(None, limit=100)
    trashed, _ = await library.list(None, limit=100, view="trash")
    return [*items, *trashed]


def _png() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (40, 30), (10, 20, 30)).save(out, "PNG")
    return out.getvalue()


@pytest.mark.parametrize(
    ("language", "titles"),
    [
        ("de", ["Kübel in Budapest", "Strand von oben", "Kätzchen", "Corbusierhaus"]),
        ("en", ["Planter in Budapest", "Beach from above", "Kitten", "Corbusierhaus"]),
    ],
)
async def test_fresh_install_adds_the_four_in_the_home_language(
    hass: HomeAssistant, tmp_path: Path, language: str, titles: list[str]
) -> None:
    """A library that was never seeded gets the four pictures with credit and source starter."""
    hass.config.language = language
    library = await _library(hass, tmp_path)
    await async_seed_starter(hass, library)

    images = await _all(library)
    assert sorted(i.title for i in images) == sorted(titles)
    assert {i.source for i in images} == {"starter"}
    assert all(not i.protected and i.trashed_at is None for i in images)
    by_title = {i.title: i for i in images}
    planter = by_title[titles[0]]
    assert planter.height > planter.width  # the portrait one
    assert planter.credit is not None
    assert planter.credit.to_dict() == {
        "name": "Daniel Boberg",
        "url": "https://unsplash.com/@dbbrg",
        "site": "Unsplash",
        "source_url": "https://unsplash.com/photos/8-28P8Kal_g",
    }
    assert library.seeded


async def test_setup_seeds_the_library(hass: HomeAssistant, tmp_path: Path) -> None:
    """Loading the library during setup adds the starter pictures to a new install."""
    hass.config.config_dir = str(tmp_path)  # the library never touches the repo
    library, _places = await _load_library_and_places(hass)
    assert sorted(i.title or "" for i in await _all(library)) == sorted(
        p["title"]["en"] for p in MANIFEST
    )


async def test_deleted_starter_pictures_stay_gone_after_restart(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    """The persisted flag keeps deleted starter pictures out, also after a restart."""
    library = await _library(hass, tmp_path)
    await async_seed_starter(hass, library)
    for image in await _all(library):
        await library.trash(image.id)
    await library.purge_trash(older_than=timedelta(0))
    assert await _all(library) == []

    await async_seed_starter(hass, library)
    restarted = await _library(hass, tmp_path)
    await async_seed_starter(hass, restarted)

    assert await _all(restarted) == []
    assert restarted.seeded


async def test_existing_library_gets_only_the_flag(hass: HomeAssistant, tmp_path: Path) -> None:
    """An install from before the starter pictures keeps its images and gets nothing new."""
    library = await _library(hass, tmp_path)
    own = await library.add(_png(), title="Mine", source="upload")
    await async_seed_starter(hass, library)

    assert [i.id for i in await _all(library)] == [own.id]
    assert library.seeded
    restarted = await _library(hass, tmp_path)
    assert restarted.seeded


async def test_failure_fails_open(
    hass: HomeAssistant, tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    """A broken starter set logs a warning and setup goes on; the next start tries again."""
    library = await _library(hass, tmp_path)
    with (
        patch(
            "custom_components.artframe_studio.starter._read_pictures",
            side_effect=OSError("gone"),
        ),
        caplog.at_level(logging.WARNING),
    ):
        await async_seed_starter(hass, library)

    assert "Could not add the starter pictures" in caplog.text
    assert await _all(library) == []
    assert not library.seeded


def test_shipped_files_match_the_manifest() -> None:
    """Every manifest entry has its file, at most 2400 px and about 600 KB, without EXIF."""
    assert len(MANIFEST) == 4
    for picture in MANIFEST:
        path = STARTER_DIR / picture["file"]
        assert path.stat().st_size <= 620_000, picture["file"]
        with Image.open(path) as image:
            assert max(image.size) == 2400
            assert not image.getexif()
            orientation = "portrait" if image.height > image.width else "landscape"
            assert orientation == picture["orientation"], picture["file"]
