"""Tests for delivery upload limits and the frame backup before an eviction."""

from __future__ import annotations

import asyncio
from datetime import timedelta
from pathlib import Path
from typing import Any
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.errors import (
    ApiAuthError,
    ApiPayloadTooLargeError,
    ApiUnavailableError,
    FrameFullError,
)
from custom_components.artframe_studio.const import (
    DOMAIN,
    PRIORITY_MANUAL,
)
from custom_components.artframe_studio.coordinator import FrameCoordinator
from custom_components.artframe_studio.models import (
    DeliveryPhase,
)

from .delivery_support import (
    Env,
    _full_album,
    delivery_env,  # noqa: F401
    delivery_fast_sleep,  # noqa: F401
)
from .fakes import FakeApp, FakeLimiter, frame_info, pattern


async def test_variant_too_large_fails_without_cloud_request(
    env: Env, monkeypatch: pytest.MonkeyPatch
) -> None:
    """An oversized variant is a local reason, no upload is ever made."""
    monkeypatch.setattr("custom_components.artframe_studio.imaging_variant.MAX_VARIANT_BYTES", 100)
    delivery = await env.send(1)
    await env.settle()
    done = env.get(delivery)
    assert (done.phase, done.error) == (DeliveryPhase.FAILED, "variant_too_large")
    assert env.frame.upload_calls == 0


async def test_upload_413_is_variant_too_large_final(
    env: Env, caplog: pytest.LogCaptureFixture
) -> None:
    """A 413 means the size guarantee broke: final error, one upload, one error log."""
    env.frame.upload_error = ApiPayloadTooLargeError("too large")
    delivery = await env.send(1)
    await env.settle()
    done = env.get(delivery)
    assert (done.phase, done.error) == (DeliveryPhase.FAILED, "variant_too_large")
    assert env.frame.upload_calls == 1
    assert len([r for r in caplog.records if r.levelname == "ERROR"]) == 1


async def test_full_frame_backup_on_a_full_disk_deletes_nothing(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker
) -> None:
    """The backup stops at the disk reserve with reason disk_full, the frame keeps all."""
    env = Env(hass, tmp_path, aioclient_mock)
    await env.library.load()
    await _full_album(env)
    env.build_queue(app=True)
    image = await env.image(1)
    with patch.object(env.library, "free_bytes", return_value=0):
        delivery = await env.queue.submit(image.id, priority=PRIORITY_MANUAL, source="test")
        await env.settle()
    done = env.get(delivery)
    assert (done.phase, done.error) == (DeliveryPhase.FAILED, "disk_full")
    assert env.frame.delete_calls == 0
    assert env.frame.upload_calls == 0


async def _full_env(
    hass: HomeAssistant, tmp_path: Path, mock: AiohttpClientMocker, **info: Any
) -> Env:
    env = Env(hass, tmp_path, mock)
    if info:
        env.info = frame_info(**info)
        env.coordinator = FrameCoordinator(hass, None, env.info, env.openapi, FakeLimiter())  # type: ignore[arg-type]
        env.frame.cloud_mounting = env.info.mounting
    await env.library.load()
    await _full_album(env)
    env.build_queue(app=True)
    return env


async def test_backup_uses_frame_sync_map(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker
) -> None:
    env = await _full_env(hass, tmp_path, aioclient_mock)
    album = await FakeApp(env.frame).list_album(env.info.device_id)
    await env.queue.sync.import_entries(album, strict=True)
    downloads: list[str] = []

    async def counted(hass_: HomeAssistant, url: str) -> bytes:
        downloads.append(url)
        raise AssertionError("the map should make this download unnecessary")

    with patch("custom_components.artframe_studio.frame_sync.fetch_bytes", counted):
        delivery = await env.send(1)
        await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert downloads == []
    assert env.frame.delete_calls == 1


async def test_backup_still_fails_on_checksum_mismatch(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker
) -> None:
    env = await _full_env(hass, tmp_path, aioclient_mock)
    with patch("custom_components.artframe_studio.frame_sync_copy._sha256", lambda _data: "0" * 64):
        delivery = await env.send(1)
        await env.settle()
    done = env.get(delivery)
    assert done.phase is DeliveryPhase.FAILED
    assert done.error is not None
    assert "checksum mismatch" in done.error
    assert env.frame.delete_calls == 0


async def test_backup_of_turned_frame_passes_checksum(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker
) -> None:
    # A landscape frame stores the upright (re-encoded) copy; the check covers those bytes.
    env = await _full_env(hass, tmp_path, aioclient_mock, mounting=270)
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert env.frame.delete_calls == 1
    copies, _ = await env.library.list(None, limit=100, view="imports")
    assert len(copies) == 10
    assert all((i.width, i.height) == (1600, 1200) for i in copies)


async def test_backup_ignores_pause_and_cap(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker
) -> None:
    env = await _full_env(hass, tmp_path, aioclient_mock)
    paused: list[float] = []

    async def pause(seconds: float) -> None:
        paused.append(seconds)

    exhausted = patch(
        "custom_components.artframe_studio.frame_sync.SyncPacer.exhausted", lambda _self: True
    )
    with patch("custom_components.artframe_studio.frame_sync._pause", pause), exhausted:
        delivery = await env.send(1)
        await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert paused == []
    assert env.frame.delete_calls == 1


def _album_listing_fails(env: Env, error: Exception) -> None:
    async def fail(device_id: str) -> Any:
        raise error

    env.queue._app.list_album = fail  # type: ignore[union-attr,method-assign]


@pytest.mark.parametrize("error", [ApiUnavailableError("HTTP 502"), ApiAuthError("signed out")])
async def test_failed_album_listing_does_not_stop_a_send_with_free_space(
    env: Env, error: Exception
) -> None:
    """The app API is optional: its failure must not fail an upload that has room."""
    env.build_queue(app=True)
    for seed in range(3):
        env.frame.add(pattern(300 + seed), title="old")
    _album_listing_fails(env, error)
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert env.frame.upload_calls == 1
    assert env.frame.delete_calls == 0


async def test_failed_album_listing_on_a_full_frame_deletes_nothing(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker
) -> None:
    env = await _full_env(hass, tmp_path, aioclient_mock)
    _album_listing_fails(env, ApiUnavailableError("HTTP 502"))
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.FAILED
    assert env.frame.upload_calls == 1
    assert env.frame.delete_calls == 0


@pytest.mark.parametrize("fresh", [0, 9])
async def test_a_402_with_a_listing_that_is_not_full_deletes_nothing(env: Env, fresh: int) -> None:
    """The picture to delete may be one the listing left out, so no copy exists of it."""
    env.build_queue(app=True)
    for seed in range(fresh):
        env.frame.add(pattern(400 + seed), title="old")
    env.frame.upload_error = FrameFullError("album full")
    delivery = await env.send(1)
    await env.settle()
    done = env.get(delivery)
    assert (done.phase, done.error) == (DeliveryPhase.FAILED, "frame_full")
    assert env.frame.upload_calls == 1
    assert env.frame.delete_calls == 0
    assert ir.async_get(env.hass).async_get_issue(DOMAIN, f"frame_full_{env.info.device_id}")


async def test_album_that_gets_a_free_slot_while_backing_up_deletes_nothing(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    env = await _full_env(hass, tmp_path, aioclient_mock)
    original = env.queue.sync.import_entries

    async def slow_then_freed(entries: Any, **kwargs: Any) -> Any:
        result = await original(entries, **kwargs)
        # The backup took long, so the listing is stale; meanwhile the user cleared a picture.
        freezer.tick(timedelta(seconds=61))
        env.frame.album.pop()
        return result

    env.queue.sync.import_entries = slow_then_freed  # type: ignore[method-assign]
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert env.frame.delete_calls == 0
    assert env.frame.upload_calls == 1


async def test_a_cancel_during_the_backup_survives_a_restart(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    hass_storage: dict[str, Any],
) -> None:
    """The user was told cancelled: a restart must not resume it and send the picture."""
    env = await _full_env(hass, tmp_path, aioclient_mock)
    gate = asyncio.Event()

    async def hang(hass_: HomeAssistant, url: str) -> bytes:
        await gate.wait()
        return b""

    with patch("custom_components.artframe_studio.frame_sync.fetch_bytes", hang):
        delivery = await env.send(1)
        await env.wait_phase(delivery, DeliveryPhase.BACKING_UP)
        assert await env.queue.cancel(delivery.id) is True
        # stored before the answer, so even a crash right now keeps it
        saved = hass_storage["artframe_studio.deliveries_aa0000000001"]["data"]["deliveries"]
        assert saved[0]["ctx"]["cancel"] == "cancelled"
        await env.queue.async_unload()

    env.build_queue(app=True)
    phases: list[DeliveryPhase] = []
    env.queue.async_add_listener(lambda d: phases.append(d.phase))
    await env.queue.resume_after_restart()
    await env.settle()
    done = env.get(delivery)
    assert (done.phase, done.error) == (DeliveryPhase.CANCELLED, "cancelled")
    # it is ended as cancelled at once, never run again from the start
    assert phases == [DeliveryPhase.CANCELLED]
    assert (env.frame.delete_calls, env.frame.upload_calls) == (0, 0)
