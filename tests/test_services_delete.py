"""The delete_from_frame action: which picture goes, what is answered and what is refused."""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import replace
from typing import Any
from unittest.mock import AsyncMock, patch

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
import probatio
import pytest

from custom_components.artframe_studio import frame_sync as real_frame_sync
from custom_components.artframe_studio.api.errors import ApiError
from custom_components.artframe_studio.models import Capability, Support
from tests.album_app import AlbumApp, album_entry
from tests.module_fakes import Spy
from tests.services_support import (
    GEN2,
    _call,
    _device,
    config_dir,
    devices_mock,
    entry,
    mock_deps,
    platforms,
    png,
    spy,
)

__all__ = ["config_dir", "devices_mock", "entry", "mock_deps", "platforms", "spy"]


@pytest.fixture
def real_sync(hass: HomeAssistant, entry) -> real_frame_sync.FrameSync:
    """Give the frame the real library sync, which a delete backs up through."""
    runtime = entry.runtime_data
    sync = real_frame_sync.FrameSync(
        hass, runtime.coordinators[GEN2], runtime.library, None, real_frame_sync.SyncPacer(hass)
    )
    runtime.syncs[GEN2] = sync
    return sync


@pytest.fixture
def fetched() -> Iterator[list[str]]:
    urls: list[str] = []

    async def fetch(hass: HomeAssistant, url: str) -> bytes:
        urls.append(url)
        return png((int(url[-1]) * 40, 10, 10))

    with patch.object(real_frame_sync, "fetch_bytes", fetch):
        yield urls


async def _delete(hass: HomeAssistant, **pick: Any) -> dict[str, Any]:
    reply = await _call(hass, "delete_from_frame", {"device_id": _device(hass, GEN2), **pick})
    [deleted] = reply["deleted"]
    assert deleted.pop("device_id") == GEN2
    return deleted


async def _refused(hass: HomeAssistant, **pick: Any) -> str | None:
    with pytest.raises(ServiceValidationError) as err:
        await _delete(hass, **pick)
    return err.value.translation_key


async def test_without_the_app_account_nothing_is_deleted(hass, entry, spy: Spy) -> None:
    assert await _refused(hass, which="oldest") == "delete_needs_app"


async def test_an_unknown_model_is_refused(hass: HomeAssistant, entry, spy: Spy) -> None:
    runtime = entry.runtime_data
    runtime.app = app = AlbumApp({GEN2: [album_entry(1)]})
    frame = runtime.frames[GEN2]
    caps = {**frame.capabilities, Capability.DELETE: Support.UNSUPPORTED}
    runtime.frames[GEN2] = replace(frame, capabilities=caps)
    assert await _refused(hass, which="oldest") == "unsupported_for_frame"
    assert not app.released


async def test_only_the_chosen_picture_is_copied_and_deleted(
    hass: HomeAssistant, entry, real_sync, fetched: list[str]
) -> None:
    runtime = entry.runtime_data
    runtime.app = app = AlbumApp({GEN2: [album_entry(n) for n in (3, 2, 1)]}, selected=43)
    public = AsyncMock()
    with patch.object(runtime.openapi, "delete", public):
        result = await _delete(hass, which="oldest")
    assert result == {"deleted_index": 41, "remaining": 2, "state": "done"}
    assert fetched == ["https://img-example.s3.amazonaws.com/1"]
    assert app.released == app.forgotten == [(GEN2, 41)]
    public.assert_not_awaited()


async def test_a_library_image_is_deleted_by_its_id(
    hass: HomeAssistant, entry, real_sync, fetched
) -> None:
    runtime = entry.runtime_data
    album = [album_entry(2), album_entry(1)]
    runtime.app = app = AlbumApp({GEN2: album}, selected=42)
    await real_sync.import_entries(album, strict=True)
    image_id = real_sync.library_copy(1)[0]
    result = await _delete(hass, image_id=image_id)
    assert result == {"deleted_index": 41, "remaining": 1, "state": "done"}
    assert app.forgotten == [(GEN2, 41)]
    assert (await runtime.library.get(image_id)).trashed_at is None


async def test_a_library_image_that_never_was_on_the_frame_is_not_found(
    hass: HomeAssistant, entry, real_sync
) -> None:
    entry.runtime_data.app = AlbumApp({GEN2: [album_entry(1)]})
    assert await _refused(hass, image_id="nope") == "delete_not_found"


@pytest.mark.parametrize("pick", [{}, {"which": "oldest", "image_id": "x"}, {"which": "all"}])
async def test_exactly_one_choice_is_accepted(hass, entry, spy: Spy, pick) -> None:
    with pytest.raises(probatio.Invalid):
        await _delete(hass, **pick)


async def test_a_failed_backup_keeps_the_picture(hass: HomeAssistant, entry, real_sync) -> None:
    entry.runtime_data.app = app = AlbumApp({GEN2: [album_entry(1)]}, selected=9)
    broken = AsyncMock(return_value=b"not an image")
    with patch.object(real_frame_sync, "fetch_bytes", broken):
        assert await _refused(hass, which="oldest") == "backup_failed"
    assert not app.released
    assert not app.forgotten


async def test_a_full_disk_keeps_the_picture(
    hass: HomeAssistant, entry, real_sync, fetched
) -> None:
    runtime = entry.runtime_data
    runtime.app = app = AlbumApp({GEN2: [album_entry(1)]}, selected=9)
    with patch.object(runtime.library, "free_bytes", return_value=0):
        assert await _refused(hass, which="oldest") == "disk_full"
    assert not app.released
    assert not app.forgotten


async def test_an_error_of_the_cloud_is_passed_on(hass: HomeAssistant, entry, real_sync) -> None:
    entry.runtime_data.app = app = AlbumApp({GEN2: [album_entry(1)]})
    with (
        patch.object(app, "list_album", AsyncMock(side_effect=ApiError("no"))),
        pytest.raises(HomeAssistantError) as err,
    ):
        await _delete(hass, which="oldest")
    assert err.value.translation_key == "api_error"


async def test_the_backup_is_kept_booked_and_linked_to_the_frame(
    hass: HomeAssistant, entry, real_sync, fetched
) -> None:
    """The delete backs up through the frame sync: saved map, origin, daily tally."""
    runtime = entry.runtime_data
    runtime.app = AlbumApp({GEN2: [album_entry(7)]}, selected=9)
    await real_sync.import_entries([album_entry(7)], strict=True)
    await _delete(hass, which="oldest")
    # The entry was in the map already, so it is not downloaded again.
    assert fetched == ["https://img-example.s3.amazonaws.com/7"]
    images = (await runtime.library.list(None))[0]
    assert [(o.device_id, o.album_id) for o in images[0].origins] == [(GEN2, 7)]
    # The map is saved: a fresh sync of the same frame knows the entry after a restart.
    reloaded = real_frame_sync.FrameSync(
        hass, runtime.coordinators[GEN2], runtime.library, None, real_frame_sync.SyncPacer(hass)
    )
    await reloaded.async_load()
    assert reloaded.has_entry(7)
    # The download is booked in the day's tally.
    assert real_sync._pacer._count == 1
