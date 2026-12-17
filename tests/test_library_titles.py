"""Titles in use: a new upload and a new frame copy are named from what they carry."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.const import FRAME_IMPORT_SOURCE, TIDY_VERSION
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.library_titles import retitle_day

from .fakes import pattern
from .frame_sync_support import Side, frame_library, imports  # noqa: F401
from .merge_support import merge_library, set_fields  # noqa: F401
from .photo_support import encode, exif_of, picture


def _photo(seed: int, taken: str | None) -> bytes:
    options = {"exif": exif_of(taken=taken)} if taken else {}
    return encode(picture((800, 600), seed), "JPEG", **options)


async def test_upload_with_a_date_gets_its_title_and_day_mates_get_the_time(
    hass: HomeAssistant, lib: Library
) -> None:
    first = (
        await lib.add_upload(_photo(1, "2024:05:01 10:00:00"), title=None, source="upload")
    ).image
    assert (first.title, first.title_auto) == ("1 May 2024", True)
    second = (
        await lib.add_upload(_photo(2, "2024:05:01 11:30:00"), title=None, source="upload")
    ).image
    assert (await lib.get(first.id)).title == "1 May 2024 · 10:00"
    assert (await lib.get(second.id)).title == "1 May 2024 · 11:30"
    other = (
        await lib.add_upload(_photo(3, "2024:05:02 08:00:00"), title=None, source="upload")
    ).image
    assert (other.title, (await lib.get(first.id)).title) == ("2 May 2024", "1 May 2024 · 10:00")
    typed = (
        await lib.add_upload(_photo(4, "2024:05:01 12:00:00"), title="Opa", source="upload")
    ).image
    assert (await lib.get(typed.id)).title == "Opa"
    assert (await lib.get(first.id)).title == "1 May 2024 · 10:00"
    undated = (await lib.add_upload(_photo(5, None), title="Beach", source="upload")).image
    assert (undated.title, undated.title_auto) == ("Beach", False)


async def test_frame_copy_import_gets_frame_and_day_and_the_current_tidy_version(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    freezer: FrozenDateTimeFactory,
) -> None:
    freezer.move_to("2026-12-16 12:00:00")
    side = Side(hass, aioclient_mock, library, app=False)
    side.frame.show(pattern(1))
    await side.coordinator.async_refresh()
    runtime = SimpleNamespace(frames={side.info.device_id: side.info})
    with patch(
        "custom_components.artframe_studio.library_titles.async_find_runtime", return_value=runtime
    ):
        await side.sync.import_current()
    (copy,) = await imports(library)
    assert copy.source == FRAME_IMPORT_SOURCE and copy.protected
    assert (copy.title, copy.title_auto) == ("Hallway · 16 December 2026", True)
    assert (copy.tidy, copy.look is not None) == (TIDY_VERSION, True)


async def test_a_picture_the_frame_reports_that_the_library_held_is_not_marked_tidy(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    """Seen failing with the call to ``title_frame_copy`` back on ``image.tidy < TIDY_VERSION``."""
    held = await library.add(pattern(1), title=None, source="upload")
    side = Side(hass, aioclient_mock, library, app=False)
    side.frame.show(pattern(1))
    await side.coordinator.async_refresh()
    await side.sync.import_current()
    claimed = library.image(held.id)
    assert (claimed.source, claimed.protected) == (FRAME_IMPORT_SOURCE, True)  # same bytes, claimed
    assert (claimed.tidy, claimed.look) == (0, None)  # nothing tidied it: the tidy still will


async def test_a_title_typed_while_the_day_is_retitled_stays(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with the title check removed from ``Library.set_auto_title``."""
    first = (
        await lib.add_upload(_photo(1, "2024:05:01 10:00:00"), title=None, source="upload")
    ).image
    second = (
        await lib.add_upload(_photo(2, "2024:05:01 11:30:00"), title=None, source="upload")
    ).image
    for image in (first, second):
        await set_fields(lib, image.id, title="stale", title_auto=True)
    real = lib.set_auto_title

    async def typed_first(image_id: str, title: str) -> object:
        await lib.update(second.id, title="Opa")  # typed after the plan, before the write
        return await real(image_id, title)

    with patch.object(lib, "set_auto_title", typed_first):
        await retitle_day(hass, lib, first.id)
    assert (lib.image(second.id).title, lib.image(second.id).title_auto) == ("Opa", False)


async def test_set_auto_title_leaves_a_typed_title_and_a_file_name_title_goes(
    lib: Library,
) -> None:
    """Seen failing with the title check removed from ``Library.set_auto_title``."""
    named = (
        await lib.add_upload(
            _photo(1, None), title="IMG_1", source="upload", original_name="IMG_1.jpg"
        )
    ).image
    typed = await lib.update(named.id, title="Our trip")
    assert await lib.set_auto_title(named.id, "1 May 2024") == typed
    assert lib.image(named.id).title == "Our trip"
    untyped = (
        await lib.add_upload(
            _photo(2, None), title="IMG_2", source="upload", original_name="IMG_2.jpg"
        )
    ).image
    assert (await lib.set_auto_title(untyped.id, "1 May 2024")).title == "1 May 2024"
