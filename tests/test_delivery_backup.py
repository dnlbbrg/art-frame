"""Tests for delivery upload limits and the frame backup before an eviction."""

from __future__ import annotations

from pathlib import Path
from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.errors import ApiPayloadTooLargeError
from custom_components.artframe_studio.const import (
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
from .fakes import FakeApp, FakeLimiter, frame_info


async def test_variant_too_large_fails_without_cloud_request(
    env: Env, monkeypatch: pytest.MonkeyPatch
) -> None:
    """An oversized variant is a local reason, no upload is ever made."""
    monkeypatch.setattr("custom_components.artframe_studio.imaging.MAX_VARIANT_BYTES", 100)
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
    with patch("custom_components.artframe_studio.frame_sync._sha256", lambda _data: "0" * 64):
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
