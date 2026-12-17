"""Library search: every field the panel shows or the user typed, folded, words AND-combined."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, patch

from aiohttp import FormData
from homeassistant.components.media_source import PlayMedia
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio.const import FRAME_IMPORT_SOURCE
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.library_text import date_labels, fold
from custom_components.artframe_studio.media_source import async_import_media
from custom_components.artframe_studio.models import FrameOrigin, ImageCredit
from tests.panel_support import FakeRuntime, png, setup_panel

LIST = "artframe_studio/library/list"
# Noon UTC on 4 March 2026 is the morning of the same day in the test time zone.
MARCH_4 = datetime(2026, 3, 4, 12, 0, tzinfo=dt_util.UTC)


@pytest.fixture
async def lib(hass: HomeAssistant, tmp_path: Path) -> Library:
    """Return a loaded, empty library."""
    library = Library(hass, tmp_path / "library")
    await library.load()
    return library


async def titles(lib: Library, query: str | None, **scope: Any) -> list[str | None]:
    """Return the titles a search lists (all pages) after checking the count agrees."""
    rows, cursor = await lib.list(None, 1000, query=query, **scope)
    assert cursor is None
    assert lib.count(query=query, **scope) == len(rows)
    return [i.title for i in rows]


def origin(device_id: str) -> FrameOrigin:
    return FrameOrigin(device_id, 1, None, MARCH_4)


def test_fold_drops_case_and_accents() -> None:
    assert fold("Hügel am ABEND") == "hugel am abend"
    assert fold("Straße") == "strasse"
    assert fold("Crème Brûlée") == "creme brulee"
    assert fold("IMG_0042") == "img 0042"


def test_date_labels_in_both_languages(hass: HomeAssistant) -> None:
    assert date_labels(MARCH_4) == ("4. März", "March 4")


async def test_title_and_folding(lib: Library) -> None:
    """The title is found without case or accents; ß reads as ss and back."""
    await lib.add(png((1, 0, 0)), title="Hügel am Abend", source="upload")
    await lib.add(png((2, 0, 0)), title="Straße im Regen", source="upload")
    await lib.add(png((3, 0, 0)), title="Strasse ohne Eszett", source="upload")
    assert await titles(lib, "hugel") == ["Hügel am Abend"]
    assert await titles(lib, "HÜGEL") == ["Hügel am Abend"]
    assert sorted(await titles(lib, "strasse")) == ["Strasse ohne Eszett", "Straße im Regen"]
    assert sorted(await titles(lib, "Straße")) == ["Strasse ohne Eszett", "Straße im Regen"]


async def test_words_are_and_combined_and_trimmed(lib: Library) -> None:
    """Every word has to appear, in any order and in any field; outer spaces do not count."""
    album = await lib.create_album("Urlaub")
    await lib.add(png((1, 0, 0)), title="Hügel am Abend", source="upload", albums=[album.id])
    await lib.add(png((2, 0, 0)), title="Hügel am Morgen", source="upload")
    assert await titles(lib, "  abend   hugel ") == ["Hügel am Abend"]
    assert await titles(lib, "hugel urlaub") == ["Hügel am Abend"]
    assert await titles(lib, "hugel meer") == []
    assert len(await titles(lib, "   ")) == 2


async def test_original_file_name_is_a_field(lib: Library) -> None:
    """A renamed upload is still found by its file name, the new title too."""
    image = await lib.add(
        png((1, 0, 0)), title="IMG_0042", source="upload", original_name="IMG_0042.jpeg"
    )
    await lib.update(image.id, title="Sommer am See")
    assert await titles(lib, "sommer") == ["Sommer am See"]
    assert await titles(lib, "img_0042") == ["Sommer am See"]
    assert await titles(lib, "img 0042") == ["Sommer am See"]
    assert await titles(lib, "jpeg") == []


async def test_description_tags_and_albums(lib: Library) -> None:
    album = await lib.create_album("Familienfeier")
    image = await lib.add(png((1, 0, 0)), title="Eins", source="upload", albums=[album.id])
    await lib.update(image.id, description="Am Gartenzaun", tags=["Blumen"])
    assert await titles(lib, "gartenzaun") == ["Eins"]
    assert await titles(lib, "blumen") == ["Eins"]
    assert await titles(lib, "familienfeier") == ["Eins"]
    await lib.rename_album(album.id, "Geburtstag")
    assert await titles(lib, "familienfeier") == []
    assert await titles(lib, "geburtstag") == ["Eins"]


async def test_credit_line(lib: Library) -> None:
    """The photographer, the site and the credit line in both languages are found."""
    credit = ImageCredit("Erika Muster", "https://example.com/e", "Unsplash", "https://x/1")
    await lib.add(png((1, 0, 0)), title="Kätzchen", source="starter", credit=credit)
    await lib.add(png((2, 0, 0)), title="Eigenes", source="upload")
    assert await titles(lib, "erika muster") == ["Kätzchen"]
    assert await titles(lib, "unsplash") == ["Kätzchen"]
    assert await titles(lib, "foto: erika") == ["Kätzchen"]
    assert await titles(lib, "photo: erika") == ["Kätzchen"]
    assert await titles(lib, "katzchen") == ["Kätzchen"]


async def test_frame_name_it_came_from(lib: Library) -> None:
    """A picture found on a frame is found by that frame's name, when the caller knows it."""
    await lib.add(
        png((1, 0, 0)), title="Vom Rahmen", source=FRAME_IMPORT_SOURCE, origin=origin("F1")
    )
    await lib.add(png((2, 0, 0)), title="Hochgeladen", source="upload")
    names = {"F1": "Flur Süd"}
    assert await titles(lib, "flur sud", frame_names=names) == ["Vom Rahmen"]
    assert await titles(lib, "flur sud") == []


async def test_untitled_label_and_day(lib: Library, freezer: Any) -> None:
    """An untitled picture is found by the label the panel shows and its day, in de and en."""
    freezer.move_to(MARCH_4)
    await lib.add(png((1, 0, 0)), title=None, source="upload")
    await lib.add(png((2, 0, 0)), title="Am 4. März", source="upload")
    assert await titles(lib, "ohne titel") == [None]
    assert await titles(lib, "untitled image") == [None]
    assert set(await titles(lib, "4. marz")) == {"Am 4. März", None}
    assert await titles(lib, "march 4") == [None]
    # a titled picture is not found by the day it was added
    assert await titles(lib, "march") == [None]


async def test_query_with_every_scope(lib: Library) -> None:
    """The query narrows the trash, an album, the frame imports and one frame, count included."""
    album = await lib.create_album("A")
    await lib.add(png((1, 0, 0)), title="Baum eins", source="upload", albums=[album.id])
    await lib.add(png((2, 0, 0)), title="Baum zwei", source="upload")
    gone = await lib.add(png((3, 0, 0)), title="Baum drei", source="upload")
    await lib.trash(gone.id)
    await lib.add(
        png((4, 0, 0)), title="Baum vier", source=FRAME_IMPORT_SOURCE, origin=origin("F1")
    )
    await lib.add(
        png((5, 0, 0)), title="Baum fünf", source=FRAME_IMPORT_SOURCE, origin=origin("F2")
    )
    await lib.add(png((6, 0, 0)), title="Haus", source="upload", albums=[album.id])
    assert len(await titles(lib, "baum")) == 4
    assert await titles(lib, "baum", view="trash") == ["Baum drei"]
    assert await titles(lib, "haus", view="trash") == []
    assert await titles(lib, "baum", album=album.id) == ["Baum eins"]
    assert await titles(lib, "baum", view="imports") == ["Baum fünf", "Baum vier"]
    assert await titles(lib, "funf", view="imports", frame="F2") == ["Baum fünf"]
    assert await titles(lib, "funf", view="imports", frame="F1") == []


async def test_media_path_folder(hass: HomeAssistant, lib: Library, tmp_path: Path) -> None:
    """A media source import is found by its file name and the folder it came from."""
    source = tmp_path / "IMG_7.png"
    source.write_bytes(png((9, 9, 9)))
    play = PlayMedia("/media/local/Urlaub/IMG_7.png", "image/png", path=source)
    with patch(
        "custom_components.artframe_studio.importing.media_source.async_resolve_media",
        new=AsyncMock(return_value=play),
    ):
        await async_import_media(
            hass, lib, "media-source://media_source/local/Urlaub 2025/IMG_7.png", title="Bucht"
        )
    assert await titles(lib, "urlaub 2025") == ["Bucht"]
    assert await titles(lib, "img_7") == ["Bucht"]
    assert await titles(lib, "media source") == []


async def test_ws_list_finds_upload_name_and_frame_name(
    hass: HomeAssistant, tmp_path: Path, hass_client: Any, hass_ws_client: Any
) -> None:
    """Over the wire: an upload keeps its file name, frame names come from the runtime."""
    rt: FakeRuntime = await setup_panel(hass, tmp_path)
    client = await hass_client()
    body = FormData()
    body.add_field("file", png((1, 2, 3)), filename="DSC_0815.png", content_type="image/png")
    uploaded = await (await client.post("/api/artframe_studio/upload", data=body)).json()
    image_id = uploaded["images"][0]["id"]
    assert "original_name" not in uploaded["images"][0]
    await rt.library.update(image_id, title="Leuchtturm")
    await rt.library.add(
        png((4, 5, 6)), title="Vom Rahmen", source=FRAME_IMPORT_SOURCE, origin=origin("F1")
    )
    ws = await hass_ws_client(hass)

    async def search(query: str) -> tuple[list[str], int]:
        await ws.send_json_auto_id({"type": LIST, "query": query})
        result = (await ws.receive_json())["result"]
        return [i["title"] for i in result["images"]], result["total"]

    assert await search("dsc_0815") == (["Leuchtturm"], 1)
    assert await search(rt.frames["F1"].name) == (["Vom Rahmen"], 1)
