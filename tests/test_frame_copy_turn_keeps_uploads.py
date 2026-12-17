"""Turning a frame copy and turning it back never hands an upload the copy's protection."""

from __future__ import annotations

import io

from homeassistant.core import HomeAssistant
from PIL import Image
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.const import FRAME_IMPORT_SOURCE
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.library_merge import merge_pictures

from .fakes import pattern
from .frame_sync_support import (  # noqa: F401
    Side,
    frame_counted_fetch,
    frame_downloads,
    frame_library,
    frame_pauses,
    imports,
)
from .merge_support import merge_rt

RAW = pattern(11, (600, 800))


def _reencoded(data: bytes) -> bytes:
    """Same pixels, other bytes: what an upload of the picture looks like next to the copy."""
    out = io.BytesIO()
    Image.open(io.BytesIO(data)).convert("RGB").save(out, "JPEG", quality=70)
    return out.getvalue()


async def test_turning_a_merged_copy_back_leaves_the_upload_it_was_merged_into_alone(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    """Seen failing with the fold on any hash hit: the upload became a protected frame copy."""
    side = Side(hass, aioclient_mock, library, mounting=0, app=False)
    side.frame.show(RAW)
    await side.coordinator.async_refresh()
    await side.sync.import_current()
    (copy,) = await imports(library)
    upload = await library.add(_reencoded(RAW), title="mine", source="upload")
    await merge_pictures(
        hass, merge_rt(library), [upload.id, copy.id], keeper_id=upload.id, auto=True
    )
    assert copy.sha256 in library.image(upload.id).received_sha256
    device = side.info.device_id
    assert await library.turn_frame_copies(device, 90) == [copy.id]
    library._rebuild_sha_map()  # a restart, a restore or any later merge does this
    folded: dict[str, str] = {}
    assert await library.turn_frame_copies(device, 0, folded) == [copy.id]
    assert folded == {}
    kept = library.image(upload.id)
    assert (kept.protected, kept.source) == (False, "upload")
    turned = library.image(copy.id)
    assert (turned.sha256, turned.trashed_at is not None) == (copy.sha256, True)
    assert (turned.protected, turned.source) == (True, FRAME_IMPORT_SOURCE)
    assert library.backup_of(upload.id) == copy.id
