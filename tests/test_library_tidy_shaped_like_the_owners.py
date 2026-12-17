"""A library shaped like the owner's: the tidy merges, shrinks and titles it as the plan says."""

from __future__ import annotations

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from PIL import Image
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.const import FRAME_IMPORT_SOURCE, STARTER_SOURCE
from custom_components.artframe_studio.frame_sync_map import SyncMap
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import FrameOrigin

from .fakes import pattern
from .frame_sync_support import Side
from .merge_support import merge_library, set_fields  # noqa: F401
from .photo_support import encode, picture
from .tidy_support import fat, legacy, run, snapshot, status_of, tidy_of


async def test_library_shaped_like_the_owners(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, lib: Library
) -> None:
    size = (2100, 2800)
    one_day = [(0, 5), (5, 5), (10, 5), (20, 5), (30, 10), (30, 40)]  # two share a minute
    times = [f"2024:06:27 10:{m:02d}:{s:02d}" for m, s in one_day]
    times += [f"2024:0{n}:15 09:00:00" for n in (1, 2, 3, 4, 5, 7)]
    uploads = [await legacy(lib, fat(10 + n, size, t, 95)) for n, t in enumerate(times)]
    twin = await legacy(lib, fat(10, size, times[0], 90), original_name="IMG_copy.jpg")
    side = Side(hass, aioclient_mock, lib, app=False)
    device = side.info.device_id
    copies = []
    for n, upload_index in enumerate((6, 7, 8, 9), start=1):
        origin = FrameOrigin(device, n, f"key{n}", dt_util.utcnow())
        raw = encode(picture((1200, 1600), 10 + upload_index), "JPEG", quality=90)
        copy = await lib.add(
            raw, title=None, source=FRAME_IMPORT_SOURCE, protected=True, origin=origin
        )
        side.sync._map.entries[n] = {"image_id": copy.id, "object_key": f"key{n}", "missing": 0}
        copies.append((copy, uploads[upload_index]))
    starter = await lib.add(pattern(99), title="Starter", source=STARTER_SOURCE)
    in_trash = [await legacy(lib, fat(40 + n, size, None)) for n in range(2)]
    for gone in in_trash:
        await lib.trash(gone.id)
    edited = await set_fields(lib, uploads[11].id, edit={"v": 2, "rev": 1, "crops": {}})
    untouched = await snapshot(lib)
    tidy = tidy_of(hass, lib, {device: side.info}, syncs={device: side.sync})

    await run(tidy, "apply")
    result = status_of(tidy)["result"]

    assert (result["groups"], result["merged"], result["smaller"]) == (5, 5, 12)
    assert (result["failed"], result["held"]) == (0, 0)
    live = [i for i in lib._images.values() if i.trashed_at is None]
    assert {i.source for i in live} == {"upload", STARTER_SOURCE}
    for keeper in (c[1] for c in copies):
        assert lib.image(keeper.id).trashed_at is None and not lib.image(keeper.id).protected
    for copy, keeper in copies:
        merged = lib.image(copy.id)
        assert (merged.trashed_at is not None, merged.protected) == (True, True)
        assert lib.backup_of(keeper.id) == copy.id
        assert SyncMap(hass, lib, device).exists(keeper.id, protected=True)
    assert [side.sync._map.entries[n]["image_id"] for n in range(1, 5)] == [k.id for _, k in copies]
    assert aioclient_mock.call_count == 0
    for image in live:
        if image.source == "upload":
            with Image.open(await lib.original_path(image.id)) as stored:
                assert max(stored.size) <= 2400
    assert lib.image(edited.id).edit == edited.edit and await lib.display_bytes(edited.id)
    after = await snapshot(lib)
    for kept in (starter, *in_trash):
        assert after[kept.id] == untouched[kept.id]
    assert [lib.image(twin.id).trashed_at, lib.image(uploads[0].id).trashed_at].count(None) == 1
    titles = sorted(i.title for i in live if i.source == "upload" and i.title.startswith("27 June"))
    assert titles == [
        "27 June 2024 · 10:00",
        "27 June 2024 · 10:05",
        "27 June 2024 · 10:10",
        "27 June 2024 · 10:20",
        "27 June 2024 · 10:30:10",
        "27 June 2024 · 10:30:40",
    ]
    settled = await snapshot(lib)
    await run(tidy, "apply")
    assert await snapshot(lib) == settled
