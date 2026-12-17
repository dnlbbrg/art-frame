"""Uploads: stored optimised, known bytes joined, answer flags, hash map and index state."""

from __future__ import annotations

from dataclasses import replace
from datetime import UTC, datetime
import hashlib
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, patch

from homeassistant.components.media_source import PlayMedia
from homeassistant.core import HomeAssistant
import pytest

from custom_components.artframe_studio import library_upload, media_source, services, wire
from custom_components.artframe_studio.const import TIDY_VERSION
from custom_components.artframe_studio.decode_gate import PixelGate
from custom_components.artframe_studio.imaging import InvalidImageError
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.library_errors import AlbumNotFoundError, DiskFullError
from custom_components.artframe_studio.library_upload import UploadResult, upload_flags
from custom_components.artframe_studio.models import LibraryImage
from tests.panel_support import FakeRuntime, form, panel_rt, png  # noqa: F401
from tests.photo_support import exif_of, jpeg

BASE = "/api/artframe_studio"
RESOLVE = "custom_components.artframe_studio.importing.media_source.async_resolve_media"
WHEN = "2026:06:27 14:32:05"


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _sign(path: str) -> str:
    return path


@pytest.fixture
async def lib(hass: HomeAssistant, tmp_path: Path) -> Library:
    library = Library(hass, tmp_path / "library")
    await library.load()
    return library


async def _put(lib: Library, image_id: str, **changes: Any) -> LibraryImage:
    """Change a stored picture directly (what a merge or a tidy step will do) and re-index."""
    lib._images[image_id] = replace(lib._images[image_id], **changes)
    await lib._persist(image_id)
    lib._rebuild_sha_map()
    return lib._images[image_id]


def _stored(lib: Library, image: LibraryImage) -> bytes:
    (path,) = (lib.root / image.id[:2] / image.id).glob("original.*")
    return path.read_bytes()


async def test_add_upload_stores_optimised_bytes_and_the_received_hash(
    hass: HomeAssistant, lib: Library
) -> None:
    raw = jpeg((3200, 2400), exif=exif_of(taken=WHEN, subsec="07"))
    result = await lib.add_upload(raw, title="IMG_1", source="upload", original_name="IMG_1.jpg")
    image = result.image
    stored = _stored(lib, image)
    assert len(stored) < len(raw)
    assert (image.sha256, image.received_sha256) == (_sha(stored), [_sha(raw)])
    assert (image.width, image.height) == (2400, 1800)
    assert (image.taken_at, image.taken_subsec) == ("2026-06-27T14:32:05", "07")
    assert (image.tidy, image.title, image.title_auto) == (TIDY_VERSION, "27 June 2026", True)
    assert image.look is not None
    assert (result.scaled, result.known, result.restored, result.near) == (None, None, False, None)
    reloaded = Library(hass, lib.root)
    await reloaded.load()
    assert reloaded.image(image.id) == image  # every new field is in the sidecar


async def test_a_lean_upload_keeps_its_bytes_and_has_no_received_hash(lib: Library) -> None:
    raw = jpeg((1200, 900), quality=30)
    image = (await lib.add_upload(raw, title=None, source="upload")).image
    assert (_stored(lib, image), image.received_sha256) == (raw, [])


async def test_same_file_again_is_known_without_any_decode(lib: Library) -> None:
    raw = jpeg((3200, 2400))
    first = (await lib.add_upload(raw, title=None, source="upload")).image
    with patch.object(library_upload, "prepare_upload", side_effect=AssertionError("decoded")):
        again = await lib.add_upload(raw, title=None, source="upload")
    assert (again.image.id, again.known, again.restored) == (first.id, first, False)
    assert len((await lib.list(None))[0]) == 1


async def test_same_file_into_an_album_is_joined_at_the_end_of_the_album(lib: Library) -> None:
    album = await lib.create_album("Trip")
    raw = jpeg((3200, 2400))
    first = (await lib.add_upload(raw, title=None, source="upload")).image
    other = (
        await lib.add_upload(jpeg(seed=2), title=None, source="upload", albums=[album.id])
    ).image
    joined = await lib.add_upload(raw, title=None, source="upload", albums=[album.id])
    assert joined.image.id == first.id
    assert joined.known is not None
    assert joined.known.albums == []  # the picture as it was before the join
    members = next(a for a in await lib.albums() if a.id == album.id).image_ids
    assert members == [other.id, first.id]


async def test_trashed_picture_uploaded_again_is_restored(lib: Library) -> None:
    raw = jpeg((3200, 2400))
    first = (await lib.add_upload(raw, title=None, source="upload")).image
    await lib.trash(first.id)
    result = await lib.add_upload(raw, title=None, source="upload")
    assert (result.image.id, result.restored, result.known) == (first.id, True, None)
    assert result.image.trashed_at is None


async def test_received_bytes_of_an_optimised_picture_find_it_after_a_reload(
    hass: HomeAssistant, lib: Library
) -> None:
    raw = jpeg((3200, 2400))
    first = (await lib.add_upload(raw, title=None, source="upload")).image
    reloaded = Library(hass, lib.root)
    await reloaded.load()
    with patch.object(library_upload, "prepare_upload", side_effect=AssertionError("decoded")):
        again = await reloaded.add_upload(raw, title=None, source="upload")
    assert again.image.id == first.id
    assert again.known is not None


async def test_optimised_bytes_uploaded_find_the_picture(lib: Library) -> None:
    """A picture stored as received before this change is found by what the upload optimises to."""
    raw = jpeg((3200, 2400))
    optimised = library_upload.prepare_upload(raw).data
    old = await lib.add(optimised, title=None, source="upload")
    result = await lib.add_upload(raw, title=None, source="upload")
    assert (result.image.id, result.known is not None) == (old.id, True)
    assert result.image.received_sha256 == [_sha(raw)]
    with patch.object(library_upload, "prepare_upload", side_effect=AssertionError("decoded")):
        assert (await lib.add_upload(raw, title=None, source="upload")).image.id == old.id
    assert len((await lib.list(None))[0]) == 1


async def test_add_upload_refuses_an_unknown_album_a_full_disk_and_a_broken_file(
    lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    with pytest.raises(AlbumNotFoundError):
        await lib.add_upload(jpeg(), title=None, source="upload", albums=["gone"])
    with pytest.raises(InvalidImageError):
        await lib.add_upload(b"not an image", title=None, source="upload")
    monkeypatch.setattr(lib, "free_bytes", lambda: 10)
    with pytest.raises(DiskFullError):
        await lib.add_upload(jpeg(), title=None, source="upload")
    assert (await lib.list(None))[0] == []


def test_upload_flags_name_each_case_and_nothing_for_a_new_picture() -> None:
    image = SimpleNamespace(albums=["a1"])
    near = SimpleNamespace(id="n")
    assert upload_flags(UploadResult(image, None, None, False, None), "a1", _sign) == {}  # type: ignore[arg-type]
    scaled = UploadResult(image, (200, 150), None, False, None)  # type: ignore[arg-type]
    assert upload_flags(scaled, None, _sign) == {"scaled": [200, 150]}
    known = UploadResult(image, None, image, False, None)  # type: ignore[arg-type]
    assert upload_flags(known, "a1", _sign) == {"existing": True, "was_in_album": True}
    assert upload_flags(known, "a2", _sign) == {"existing": True, "was_in_album": False}
    assert upload_flags(known, None, _sign) == {"existing": True, "was_in_album": False}
    restored = UploadResult(image, None, None, True, None)  # type: ignore[arg-type]
    assert upload_flags(restored, "a1", _sign) == {"restored": True}
    with patch.object(wire, "image_entry", return_value={"id": "n"}):
        with_near = UploadResult(image, None, None, False, near)  # type: ignore[arg-type]
        assert upload_flags(with_near, None, _sign) == {"near": {"id": "n"}}


async def test_upload_answer_keeps_existing_and_was_in_album_and_adds_restored(
    rt: FakeRuntime, hass_client
) -> None:
    client = await hass_client()

    async def send() -> dict:
        return (await (await client.post(f"{BASE}/upload", data=form(png((9, 8, 7))))).json())[
            "images"
        ][0]

    first = await send()
    assert not {"existing", "was_in_album", "restored", "scaled"} & first.keys()
    assert not {"received_sha256", "look", "taken_at", "tidy", "place"} & first.keys()
    again = await send()
    assert (again["existing"], again["was_in_album"], "restored" in again) == (True, False, False)
    await rt.library.trash(first["id"])
    back = await send()
    assert (back["id"], back["restored"], "existing" in back) == (first["id"], True, False)


async def test_upload_answer_has_scaled_only_over_80_megapixels(
    rt: FakeRuntime, hass_client, monkeypatch: pytest.MonkeyPatch
) -> None:
    client = await hass_client()
    big = jpeg((3200, 2400))
    body = form(big, "a.jpg", "image/jpeg")
    plain = (await (await client.post(f"{BASE}/upload", data=body)).json())["images"][0]
    assert "scaled" not in plain  # the 2400 px cap is the norm and says nothing
    monkeypatch.setattr("custom_components.artframe_studio.imaging.MAX_UPLOAD_PIXELS", 3000 * 2000)
    other = jpeg((3200, 2400), seed=2)
    answer = await (
        await client.post(f"{BASE}/upload", data=form(other, "b.jpg", "image/jpeg"))
    ).json()
    assert answer["images"][0]["scaled"] == [1600, 1200]


async def test_import_media_answer_carries_the_same_flags(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client, tmp_path: Path
) -> None:
    path = tmp_path / "a.png"
    path.write_bytes(png((3, 4, 5)))
    client = await hass_ws_client(hass)

    async def send() -> dict:
        with patch(RESOLVE, return_value=PlayMedia("x", "image/png", path=path)):
            await client.send_json_auto_id(
                {"type": "artframe_studio/import_media", "media_content_id": "media-source://x/a"}
            )
            reply = await client.receive_json()
        assert reply["success"]
        return reply["result"]

    first = await send()
    assert "existing" not in first
    again = await send()
    assert (again["id"], again["existing"], again["was_in_album"]) == (first["id"], True, False)
    await rt.library.trash(first["id"])
    assert (await send())["restored"] is True


async def test_media_import_and_service_go_through_add_upload(
    hass: HomeAssistant, rt: FakeRuntime
) -> None:
    real = rt.library.add_upload
    spy = AsyncMock(side_effect=real)
    play = SimpleNamespace(mime_type="image/png")
    with (
        patch.object(rt.library, "add_upload", spy),
        patch.object(media_source, "async_resolve_image", AsyncMock(return_value=play)),
        patch.object(media_source, "_fetch", AsyncMock(return_value=png((1, 1, 1)))),
    ):
        result = await media_source.async_import_media(hass, rt.library, "media-source://x/a")
        image = await services._store(hass, rt, png((2, 2, 2)), title=None, source="service")
    assert isinstance(result, UploadResult)
    assert [c.kwargs["source"] for c in spy.call_args_list] == ["media_source", "service"]
    assert image.source == "service"


def test_image_entry_carries_no_internal_tidy_fields() -> None:
    image = LibraryImage(
        id="i1",
        sha256="a" * 64,
        title="t",
        description=None,
        albums=[],
        tags=[],
        source="upload",
        protected=False,
        width=1,
        height=1,
        focal=(0.5, 0.5),
        adjustments={},
        created_at=datetime(2026, 1, 1, tzinfo=UTC),
        received_sha256=["b" * 64],
        look="c" * 64,
        taken_at="2026-06-27T14:32:05",
        taken_subsec="07",
        place={"de": "Bielefeld", "en": "Bielefeld", "cc": "DE"},
        title_auto=True,
        tidy=1,
        merged_into="i0",
    )
    entry = wire.image_entry(image, _sign)
    assert (
        not {
            "received_sha256",
            "look",
            "taken_at",
            "taken_subsec",
            "place",
            "title_auto",
            "tidy",
            "merged_into",
            "render_version",
        }
        & entry.keys()
    )
    assert entry["title"] == "t"


async def test_purge_keeps_a_hash_the_live_keeper_holds(lib: Library) -> None:
    keeper = (await lib.add_upload(jpeg(seed=1), title=None, source="upload")).image
    loser = (await lib.add_upload(jpeg(seed=2), title=None, source="upload")).image
    await _put(lib, keeper.id, received_sha256=[loser.sha256])
    await lib.trash(loser.id)
    lib._rebuild_sha_map()
    assert lib._by_sha[loser.sha256] == keeper.id
    await lib.purge_trash(image_ids=[loser.id])
    assert lib._by_sha[loser.sha256] == keeper.id
    assert loser.id not in lib._images


async def test_purge_forgets_the_hash_of_a_picture_nothing_else_holds(lib: Library) -> None:
    image = (await lib.add_upload(jpeg(seed=1), title=None, source="upload")).image
    await lib.trash(image.id)
    await lib.purge_trash(image_ids=[image.id])
    assert lib._by_sha == {}


async def test_own_hash_beats_another_pictures_received_hash(lib: Library) -> None:
    a = (await lib.add_upload(jpeg(seed=1), title=None, source="upload")).image
    b = (await lib.add_upload(jpeg(seed=2), title=None, source="upload")).image
    await _put(lib, a.id, received_sha256=[b.sha256])
    assert lib._by_sha[b.sha256] == b.id
    await lib.trash(b.id)  # a trashed picture's own hash loses to a live picture's received hash
    lib._rebuild_sha_map()
    assert lib._by_sha[b.sha256] == a.id


async def test_a_trashed_frame_copy_is_the_backup_of_its_keeper(lib: Library) -> None:
    keeper = (await lib.add_upload(jpeg(seed=1), title=None, source="upload")).image
    copy = await lib.add(jpeg(seed=2), title=None, source="frame_import", protected=True)
    await lib.trash(copy.id, force=True)
    assert lib.backup_of(keeper.id) is None
    await _put(lib, copy.id, merged_into=keeper.id)
    assert lib.backup_of(keeper.id) == copy.id
    await lib.purge_trash(image_ids=[copy.id])
    assert lib.backup_of(keeper.id) is None


async def test_only_a_protected_copy_with_a_living_keeper_is_a_backup(lib: Library) -> None:
    keeper = (await lib.add_upload(jpeg(seed=1), title=None, source="upload")).image
    plain = (await lib.add_upload(jpeg(seed=2), title=None, source="upload")).image
    await lib.trash(plain.id)
    await _put(lib, plain.id, merged_into=keeper.id)
    assert lib.backup_of(keeper.id) is None  # not protected: an ordinary trashed duplicate
    copy = await lib.add(jpeg(seed=3), title=None, source="frame_import", protected=True)
    await lib.trash(copy.id, force=True)
    await _put(lib, copy.id, merged_into=keeper.id)
    assert lib.backup_of(keeper.id) == copy.id
    await lib.trash(keeper.id)
    await lib.purge_trash(image_ids=[keeper.id])
    assert lib.backup_of(keeper.id) is None  # the keeper is gone: nothing to be a backup of


async def test_pairs_kept_apart_and_merges_in_flight_are_saved_in_the_index(
    hass: HomeAssistant, lib: Library
) -> None:
    a = (await lib.add_upload(jpeg(seed=1), title=None, source="upload")).image
    b = (await lib.add_upload(jpeg(seed=2), title=None, source="upload")).image
    lib._apart = {(min(a.id, b.id), max(a.id, b.id)), ("gone", a.id)}
    lib._merging = {b.id: a.id}
    await lib._save_index()
    reloaded = Library(hass, lib.root)
    await reloaded.load()
    assert reloaded.kept_apart(b.id, a.id)
    assert not reloaded.kept_apart(a.id, "gone")  # a pair with a purged picture is dropped
    assert reloaded._merging == {b.id: a.id}


async def test_typing_a_title_clears_title_auto(lib: Library) -> None:
    upload = await lib.add_upload(jpeg(), title="IMG_1", source="upload", original_name="IMG_1.jpg")
    image = upload.image  # titled after its file: the integration may rename it
    auto = await lib.set_auto_title(image.id, "27. Juni 2026")
    assert (auto.title, auto.title_auto) == ("27. Juni 2026", True)
    typed = await lib.update(image.id, title="Our trip")
    assert (typed.title, typed.title_auto) == ("Our trip", False)
    assert (await lib.update(image.id, description="x")).title_auto is False


async def test_add_upload_goes_through_the_decode_gate(
    lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    calls: list[int] = []
    real = PixelGate.acquire

    async def spy(self: PixelGate, pixels: int) -> None:
        calls.append(pixels)
        await real(self, pixels)

    monkeypatch.setattr(PixelGate, "acquire", spy)
    await lib.add_upload(jpeg((800, 600)), title=None, source="upload")
    assert calls == [800 * 600]


async def test_a_graphic_png_is_stored_as_received(lib: Library) -> None:
    image = (await lib.add_upload(png((5, 6, 7)), title=None, source="upload")).image
    assert _stored(lib, image) == png((5, 6, 7))
    assert (image.width, image.height) == (40, 30)
