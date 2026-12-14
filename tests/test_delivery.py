"""Tests for the delivery queue."""

from __future__ import annotations

import asyncio
from dataclasses import replace
from datetime import datetime, timedelta
from pathlib import Path
import re
from typing import Any
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
import pytest
from pytest_homeassistant.common import async_capture_events, async_fire_time_changed
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.errors import ApiCommandError
from custom_components.artframe_studio.const import (
    DOMAIN,
    EVENT_DELIVERY_FINISHED,
    EVENT_IMAGE_SHOWN,
    PRIORITY_AUTOMATION,
    PRIORITY_MANUAL,
    PRIORITY_SCHEDULE,
)
from custom_components.artframe_studio.models import (
    Capability,
    Delivery,
    DeliveryPhase,
    FrameStatus,
    LibraryImage,
    Support,
)

from .delivery_support import (
    Env,
    _full_album,
    delivery_env,  # noqa: F401
    delivery_fast_sleep,  # noqa: F401
)
from .fakes import pattern


async def test_happy_path_phases_and_event(env: Env) -> None:
    shown = async_capture_events(env.hass, EVENT_IMAGE_SHOWN)
    finished = async_capture_events(env.hass, EVENT_DELIVERY_FINISHED)
    phases: list[DeliveryPhase] = []
    env.queue.async_add_listener(lambda d: phases.append(d.phase))
    env.frame.upload_delay_polls = 2
    delivery = await env.send(1)
    await env.settle()
    assert [p for i, p in enumerate(phases) if i == 0 or p != phases[i - 1]] == [
        DeliveryPhase.QUEUED,
        DeliveryPhase.PREPARING,
        DeliveryPhase.UPLOADING,
        DeliveryPhase.CONFIRMING,
        DeliveryPhase.SHOWN,
    ]
    done = env.get(delivery)
    assert done.phase is DeliveryPhase.SHOWN
    assert done.variant_key
    assert {"prepare", "upload", "confirm"} <= set(done.timings)
    assert env.frame.status_calls == 1 + 2
    assert shown[0].data["image_id"] == delivery.image_id
    assert finished[0].data["phase"] == "shown"
    assert env.queue.current() is None


async def test_skip_identical_image(env: Env, freezer: FrozenDateTimeFactory) -> None:
    image = await env.image(1)
    _, variant = await env.library.variant(image, env.info, "cover")
    env.frame.show(variant)
    env.poll_during_prepare(freezer)
    delivery = await env.queue.submit(image.id, priority=PRIORITY_MANUAL, source="test")
    await env.settle()
    done = env.get(delivery)
    assert done.phase is DeliveryPhase.SHOWN
    assert done.timings["skipped"] == 1
    assert env.frame.upload_calls == 0


async def test_confirm_reports_replaced_when_other_content(env: Env) -> None:
    env.frame.show_other_on_upload = True
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.REPLACED
    assert await env.queue.restore() is None


async def test_gen1_key_change_without_same_image_is_not_shown(env: Env) -> None:
    """Gen 1 briefly points at another album picture: the key changes, ours is not there yet."""
    env.frame.upload_delay_polls = 3
    blip = env.frame.add(pattern(999))
    env.frame.pending.append([1, blip])
    seen: list[tuple[str, datetime | None]] = []
    poll = env.coordinator.poll

    async def recording_poll(*, confirm: bool = False) -> FrameStatus | None:
        status = await poll(confirm=confirm)
        if status is not None and status.reported is not None:
            seen.append((status.reported.object_key, status.reported.shown_since))
        return status

    env.coordinator.poll = recording_poll  # type: ignore[method-assign]
    delivery = await env.send(1)
    await env.settle()
    done = env.get(delivery)
    assert done.phase is DeliveryPhase.SHOWN
    assert env.frame.status_calls == 1 + 3
    # The coordinator does not date the other picture as shown; ours starts when it appears.
    assert [since for key, since in seen if key == blip] == [None, None]
    assert seen[-1][1] == env.coordinator.data.reported.observed_at
    assert env.coordinator._expected is None


async def test_unconfirmed_after_schedule(env: Env) -> None:
    env.frame.upload_delay_polls = 99
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.UNCONFIRMED
    assert env.frame.status_calls == 1 + 8


@pytest.mark.parametrize(
    ("phase", "linked"),
    [
        (DeliveryPhase.SHOWN, True),
        (DeliveryPhase.UNCONFIRMED, True),
        (DeliveryPhase.REPLACED, True),
        (DeliveryPhase.FAILED, False),
        (DeliveryPhase.CANCELLED, False),
        (DeliveryPhase.EXPIRED, False),
    ],
)
async def test_delivered_image_for_by_phase(env: Env, phase: DeliveryPhase, linked: bool) -> None:
    image = await env.image(1)
    _, variant = await env.library.variant(image, env.info, "cover")
    delivery = await env.queue.submit(image.id, priority=PRIORITY_MANUAL, source="test")
    await env.settle()
    env.queue._deliveries[delivery.id] = replace(env.get(delivery), phase=phase)
    assert await env.queue.delivered_image_for(variant) == (image.id if linked else None)


async def test_restart_after_upload_reconciles_without_reupload(env: Env) -> None:
    gate = asyncio.Event()
    original = env.openapi.upload

    async def upload_then_hang(device_id: str, jpeg: bytes) -> None:
        await original(device_id, jpeg)
        await gate.wait()

    env.openapi.upload = upload_then_hang  # type: ignore[method-assign]
    delivery = await env.send(1)
    await env.wait_phase(delivery, DeliveryPhase.UPLOADING)
    await env.queue.async_unload()

    env.build_queue()
    await env.queue.resume_after_restart()
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert env.frame.upload_calls == 1


async def test_lost_upload_reply_reconciles(env: Env) -> None:
    env.frame.lose_upload_reply = True
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert env.frame.upload_calls == 1


async def test_lost_delete_reply_relists_not_redeletes(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker
) -> None:
    env = Env(hass, tmp_path, aioclient_mock)
    await env.library.load()
    await _full_album(env)
    await env.coordinator.async_refresh()
    env.build_queue(app=True)
    env.frame.lose_delete_reply = True
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert env.frame.delete_calls == 1
    assert env.frame.upload_calls == 1


async def test_evict_requires_backup_of_every_album_entry(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker
) -> None:
    env = Env(hass, tmp_path, aioclient_mock)
    await env.library.load()
    datas = await _full_album(env, displayed_oldest=True)
    await env.coordinator.async_refresh()
    env.build_queue(app=True)
    seen: list[list[LibraryImage]] = []

    async def check() -> None:
        images, _ = await env.library.list(None, limit=100)
        seen.append(images)

    env.frame.before_delete = check
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    imports = [i for i in seen[0] if i.source == "frame_import"]
    # The displayed picture is copied too.
    assert len(imports) == 10
    assert all(i.protected for i in imports)
    assert env.frame.delete_calls == 1
    assert datas  # the displayed oldest image was the one deleted
    assert env.frame.upload_calls == 1


async def test_failed_backup_never_deletes(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker
) -> None:
    env = Env(hass, tmp_path, aioclient_mock)
    await env.library.load()
    await _full_album(env)
    await env.coordinator.async_refresh()
    env.build_queue(app=True)
    aioclient_mock.clear_requests()
    aioclient_mock.get(re.compile(r"https://img-test\.s3\.amazonaws\.com/.*"), status=404)
    delivery = await env.send(1)
    await env.settle()
    done = env.get(delivery)
    assert done.phase is DeliveryPhase.FAILED
    assert done.error is not None
    assert "could not download" in done.error
    assert env.frame.delete_calls == 0
    assert env.frame.upload_calls == 0


async def test_full_without_app_fails_with_repair(env: Env) -> None:
    await _full_album(env)
    delivery = await env.send(1)
    await env.settle()
    done = env.get(delivery)
    assert done.phase is DeliveryPhase.FAILED
    assert done.error == "frame_full"
    assert env.frame.delete_calls == 0
    issue = ir.async_get(env.hass).async_get_issue(DOMAIN, f"frame_full_{env.info.device_id}")
    assert issue is not None


async def test_upload_rejected_as_invalid_image_fails_after_one_attempt(env: Env) -> None:
    """SwitchBot refusing the bytes is final: no second upload, no confirm polling."""
    env.frame.upload_error = ApiCommandError(190, "image is invalid")
    finished = async_capture_events(env.hass, EVENT_DELIVERY_FINISHED)
    delivery = await env.send(1)
    await env.settle()
    done = env.get(delivery)
    assert (done.phase, done.error) == (DeliveryPhase.FAILED, "190: image is invalid")
    assert env.frame.upload_calls == 1
    assert "confirm" not in done.timings
    assert [e.data["phase"] for e in finished] == ["failed"]


async def _block_worker(env: Env) -> tuple[asyncio.Event, Delivery]:
    gate = asyncio.Event()
    original = env.openapi.upload

    async def slow(device_id: str, jpeg: bytes) -> None:
        await gate.wait()
        await original(device_id, jpeg)

    env.openapi.upload = slow  # type: ignore[method-assign]
    first = await env.send(1)
    await env.wait_phase(first, DeliveryPhase.UPLOADING)
    return gate, first


async def test_manual_preempts_schedule_and_coalesces(env: Env) -> None:
    gate, first = await _block_worker(env)
    s1 = await env.send(2, priority=PRIORITY_SCHEDULE, source="schedule")
    s2 = await env.send(3, priority=PRIORITY_SCHEDULE, source="schedule")
    assert env.phase(s1) is DeliveryPhase.CANCELLED
    assert env.phase(s2) is DeliveryPhase.QUEUED
    auto = await env.send(4, priority=PRIORITY_AUTOMATION, source="automation")
    manual = await env.send(5, priority=PRIORITY_MANUAL, source="panel")
    assert env.phase(s2) is DeliveryPhase.CANCELLED
    gate.set()
    await env.settle()
    assert env.phase(first) is DeliveryPhase.SHOWN
    order = [d.image_id for d in env.frame_order()]
    assert order == [first.image_id, manual.image_id, auto.image_id]


async def test_expire_after_30_min(env: Env, freezer: FrozenDateTimeFactory) -> None:
    gate, _ = await _block_worker(env)
    waiting = await env.send(2)
    freezer.tick(timedelta(minutes=31))
    later = await env.send(3)
    assert env.phase(waiting) is DeliveryPhase.EXPIRED
    assert env.phase(later) is DeliveryPhase.QUEUED
    gate.set()
    await env.settle()


async def test_offline_frame_does_not_hold_or_expire_an_upload(env: Env) -> None:
    """A sleeping e-paper frame reports offline between wakes; the cloud takes the upload anyway."""
    assert env.coordinator.data is not None
    env.coordinator.async_set_updated_data(replace(env.coordinator.data, online=False))
    delivery = await env.send(1)
    await env.settle()
    assert env.frame.upload_calls == 1
    assert env.phase(delivery) is not DeliveryPhase.EXPIRED


async def test_cancel_before_upload(env: Env) -> None:
    gate, first = await _block_worker(env)
    waiting = await env.send(2)
    assert await env.queue.cancel(waiting.id) is True
    assert await env.queue.cancel(first.id) is False  # already uploading
    gate.set()
    await env.settle()
    assert env.phase(waiting) is DeliveryPhase.CANCELLED
    assert env.frame.upload_calls == 1


async def test_cancel_with_error_records_reason(env: Env) -> None:
    gate, _ = await _block_worker(env)
    waiting = await env.send(2)
    assert await env.queue.cancel(waiting.id, error="asleep") is True
    gate.set()
    await env.settle()
    cancelled = next(d for d in env.queue.history() if d.id == waiting.id)
    assert (cancelled.phase, cancelled.error) == (DeliveryPhase.CANCELLED, "asleep")


async def test_temporary_restores_previous_unless_overridden(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    base = await env.send(1)
    await env.settle()
    assert env.phase(base) is DeliveryPhase.SHOWN

    temp = await env.send(2, temporary_seconds=60)
    await env.settle()
    assert env.phase(temp) is DeliveryPhase.SHOWN
    freezer.tick(timedelta(seconds=61))
    async_fire_time_changed(env.hass)
    await env.settle()
    restored = env.queue.history()[-1]
    assert restored.source == "restore"
    assert restored.image_id == base.image_id
    assert restored.phase is DeliveryPhase.SHOWN

    # An override by a later manual choice invalidates the restore.
    await env.send(3, temporary_seconds=60)
    await env.settle()
    await env.send(4)
    await env.settle()
    uploads = env.frame.upload_calls
    freezer.tick(timedelta(seconds=120))
    async_fire_time_changed(env.hass)
    await env.settle()
    assert env.frame.upload_calls == uploads
    assert await env.queue.restore() is None


async def test_unload_cancels_worker(env: Env) -> None:
    await _block_worker(env)
    worker = env.queue._worker
    assert worker is not None
    await env.queue.async_unload()
    assert worker.cancelled() or worker.done()
    assert env.queue._worker is None


@pytest.mark.parametrize(
    ("capability", "support"),
    [
        (Capability.DELETE, Support.UNVERIFIED),
        (Capability.DELETE, Support.UNSUPPORTED),
        (Capability.ALBUM_LIST, Support.UNVERIFIED),
        (Capability.ALBUM_LIST, Support.UNSUPPORTED),
    ],
)
async def test_full_frame_never_evicts_without_capability(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    capability: Capability,
    support: Support,
) -> None:
    env = Env(hass, tmp_path, aioclient_mock)
    await env.library.load()
    env.info.capabilities[capability] = support
    await _full_album(env)
    env.build_queue(app=True)
    delivery = await env.send(1)
    await env.settle()
    assert env.get(delivery).phase is DeliveryPhase.FAILED
    assert env.get(delivery).error == "frame_full"
    assert env.frame.delete_calls == 0
    issue = ir.async_get(hass).async_get_issue(DOMAIN, f"frame_full_{env.info.device_id}")
    assert issue is not None


async def test_temporary_not_restored_over_newer_choice(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    await env.send(1)
    await env.settle()
    temp = await env.send(2, temporary_seconds=60)
    await env.settle()
    assert env.phase(temp) is DeliveryPhase.SHOWN
    env.frame.show(pattern(777))  # changed in the SwitchBot app
    uploads = env.frame.upload_calls
    freezer.tick(timedelta(seconds=61))
    async_fire_time_changed(env.hass)
    await env.settle()
    assert env.frame.upload_calls == uploads
    assert await env.queue.restore() is None


async def test_restart_tells_listeners_the_latest_delivery(env: Env) -> None:
    delivery = await env.send(1)
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    await env.queue.async_unload()

    env.build_queue()
    seen: list[DeliveryPhase] = []
    env.queue.async_add_listener(lambda d: seen.append(d.phase))
    await env.queue.resume_after_restart()
    assert seen == [DeliveryPhase.SHOWN]


async def test_stale_mid_pipeline_delivery_expires_after_restart(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    gate = asyncio.Event()
    original = env.library.variant

    async def hang(*args: Any) -> Any:
        await gate.wait()
        return await original(*args)

    with patch.object(env.library, "variant", hang):
        delivery = await env.send(1)
        await env.wait_phase(delivery, DeliveryPhase.PREPARING)
        await env.queue.async_unload()
    freezer.tick(timedelta(hours=3))
    env.build_queue()
    await env.queue.resume_after_restart()
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.EXPIRED
    assert env.frame.upload_calls == 0


@pytest.mark.parametrize("phase", [DeliveryPhase.BACKING_UP, DeliveryPhase.EVICTING])
async def test_restart_during_eviction_phases_resumes(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    phase: DeliveryPhase,
) -> None:
    env = Env(hass, tmp_path, aioclient_mock)
    await env.library.load()
    await _full_album(env)
    env.build_queue(app=True)
    gate = asyncio.Event()
    original_delete = env.openapi.delete

    async def delete_then_hang(device_id: str, which: str) -> tuple[int, int]:
        result = await original_delete(device_id, which)
        await gate.wait()
        return result

    async def download_hang(hass: HomeAssistant, url: str) -> bytes:
        await gate.wait()
        return b""

    if phase is DeliveryPhase.EVICTING:
        hook = patch.object(env.openapi, "delete", delete_then_hang)
    else:
        hook = patch("custom_components.artframe_studio.frame_sync.fetch_bytes", download_hang)
    with hook:
        delivery = await env.send(1)
        await env.wait_phase(delivery, phase)
        await env.queue.async_unload()

    env.build_queue(app=True)
    await env.queue.resume_after_restart()
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert env.frame.delete_calls == 1
    assert env.frame.upload_calls == 1


async def test_restart_during_confirming_resumes_without_reupload(env: Env) -> None:
    gate = asyncio.Event()
    original = env.coordinator.poll

    async def hang(*, confirm: bool = False) -> Any:
        await gate.wait()
        return await original(confirm=confirm)

    with patch.object(env.coordinator, "poll", hang):
        delivery = await env.send(1)
        await env.wait_phase(delivery, DeliveryPhase.CONFIRMING)
        await env.queue.async_unload()

    env.build_queue()
    await env.queue.resume_after_restart()
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.SHOWN
    assert env.frame.upload_calls == 1


async def _restart_in_confirming(env: Env, *, app: bool, hang_polls: bool = False) -> Delivery:
    """Send, stop the queue while it confirms (as a deploy does), return the delivery."""
    gate = asyncio.Event()
    original = env.coordinator.poll

    async def hang(*, confirm: bool = False) -> Any:
        await gate.wait()
        return await original(confirm=confirm)

    env.build_queue(app=app)
    with patch.object(env.coordinator, "poll", hang):
        delivery = await env.send(1)
        await env.wait_phase(delivery, DeliveryPhase.CONFIRMING)
        await env.queue.async_unload()
    env.build_queue(app=app)
    return delivery


async def test_gen1_restart_in_confirming_with_landed_picture_ends_unconfirmed_landed(
    env: Env,
) -> None:
    """The upload joined the album but is not on display: resolve, never wait forever."""
    env.frame.display_on_upload = False
    delivery = await _restart_in_confirming(env, app=True)
    await env.queue.resume_after_restart()
    await env.settle()
    done = env.get(delivery)
    assert (done.phase, done.error) == (DeliveryPhase.UNCONFIRMED, "landed")
    assert env.frame.upload_calls == 1


async def test_gen1_restart_in_confirming_without_evidence_ends_unconfirmed(env: Env) -> None:
    env.frame.display_on_upload = False
    delivery = await _restart_in_confirming(env, app=False)
    await env.queue.resume_after_restart()
    await env.settle()
    done = env.get(delivery)
    assert (done.phase, done.error) == (DeliveryPhase.UNCONFIRMED, None)


async def test_confirming_ends_at_the_persisted_deadline_after_a_late_restart(
    env: Env, freezer: FrozenDateTimeFactory
) -> None:
    """A restart long after the start ends after one last poll, not after a fresh schedule."""
    env.frame.display_on_upload = False
    delivery = await _restart_in_confirming(env, app=False)
    freezer.tick(timedelta(minutes=20))
    calls = env.frame.status_calls
    await env.queue.resume_after_restart()
    await env.settle()
    assert env.phase(delivery) is DeliveryPhase.UNCONFIRMED
    assert env.frame.status_calls - calls == 1


async def test_hung_confirm_poll_is_cut_off_and_confirming_still_ends(
    env: Env, monkeypatch: pytest.MonkeyPatch, freezer: FrozenDateTimeFactory
) -> None:
    """A poll that never answers must not keep the delivery confirming forever."""
    monkeypatch.setattr(
        "custom_components.artframe_studio.delivery.CONFIRM_POLL_TIMEOUT_SECONDS", 0.01
    )

    original = env.coordinator.poll

    async def hang(*, confirm: bool = False) -> Any:
        if confirm:
            # The freezer stops the loop clock, so move it past the poll's deadline.
            freezer.tick(timedelta(seconds=1))
            await asyncio.Event().wait()
        return await original(confirm=confirm)

    await env.start()
    with patch.object(env.coordinator, "poll", hang):
        delivery = await env.send(1)
        await env.wait_phase(delivery, DeliveryPhase.UNCONFIRMED)


async def test_resume_in_confirming_never_shows_preparing_again(env: Env) -> None:
    env.frame.display_on_upload = False
    delivery = await _restart_in_confirming(env, app=False)
    phases: list[DeliveryPhase] = []
    env.queue.async_add_listener(lambda d: phases.append(d.phase))
    await env.queue.resume_after_restart()
    await env.settle()
    assert DeliveryPhase.PREPARING not in phases
    assert env.phase(delivery) is DeliveryPhase.UNCONFIRMED


async def test_resume_with_hung_picture_read_ends_unconfirmed(
    env: Env, monkeypatch: pytest.MonkeyPatch, freezer: FrozenDateTimeFactory
) -> None:
    monkeypatch.setattr(
        "custom_components.artframe_studio.delivery.CONFIRM_STEP_TIMEOUT_SECONDS", 0.01
    )
    delivery = await _restart_in_confirming(env, app=False)

    async def hang(*_args: Any, **_kwargs: Any) -> Any:
        freezer.tick(timedelta(seconds=1))
        await asyncio.Event().wait()

    with patch.object(env.queue._library, "variant", hang):
        await env.queue.resume_after_restart()
        await env.wait_phase(delivery, DeliveryPhase.UNCONFIRMED)
    assert env.frame.upload_calls == 1


async def test_hung_album_listing_while_checking_landing_still_ends(
    env: Env, monkeypatch: pytest.MonkeyPatch, freezer: FrozenDateTimeFactory
) -> None:
    monkeypatch.setattr(
        "custom_components.artframe_studio.delivery.CONFIRM_STEP_TIMEOUT_SECONDS", 0.01
    )
    env.frame.display_on_upload = False
    delivery = await _restart_in_confirming(env, app=True)

    async def hang() -> Any:
        freezer.tick(timedelta(seconds=1))
        await asyncio.Event().wait()

    with patch.object(env.queue, "_list_album", hang):
        await env.queue.resume_after_restart()
        await env.wait_phase(delivery, DeliveryPhase.UNCONFIRMED)
    assert env.get(delivery).error is None
