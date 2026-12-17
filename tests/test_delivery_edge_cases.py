"""Confirmed gaps of the delivery queue found by the combination matrix."""

from __future__ import annotations

import asyncio
from datetime import timedelta

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
import pytest
from pytest_homeassistant.common import async_capture_events, async_fire_time_changed
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.limiter import RequestLimiter
from custom_components.artframe_studio.const import (
    EVENT_DELIVERY_FINISHED,
    EVENT_IMAGE_SHOWN,
    RESTORE_RECHECK_SECONDS,
)
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import (
    DeliveryPhase,
)

from .delivery_combinations_fixtures import (
    add_images,
    matrix_fast_sleep,  # noqa: F401
    matrix_library,  # noqa: F401
    matrix_limiter,  # noqa: F401
    settle,
)
from .delivery_combinations_support import (
    Rig,
    quiesce,
    wait_until,
)
from .fakes import pattern

P = DeliveryPhase


@pytest.mark.parametrize(("frame_reports", "restores"), [("other", 0), ("nothing", 1)])
async def test_restore_skipped_only_when_the_frame_reports_another_image(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    limiter: RequestLimiter,
    freezer: FrozenDateTimeFactory,
    frame_reports: str,
    restores: int,
) -> None:
    """V7: restore is skipped when the reported object key differs from the shown one.

    a frame that reports no image is no sign of a newer choice, so the
    previous image is restored.
    """
    rig = Rig(hass, aioclient_mock, library, limiter, "GAP4")
    await rig.coordinator.async_refresh()
    base, temp = await add_images(library, 2, 9700)
    await rig.queue.submit(base.id, priority=10, source="service")
    await settle(hass)
    await rig.queue.submit(temp.id, priority=10, source="service", temporary_seconds=60)
    await settle(hass)
    assert rig.queue.temporary() is not None
    if frame_reports == "other":
        rig.frame.show(pattern(9750, (90, 120)))
    else:
        rig.frame.displayed = None
    freezer.tick(timedelta(seconds=61))
    async_fire_time_changed(hass)
    await quiesce(hass, rig)
    await settle(hass)
    if frame_reports == "other":
        # One report of other content may be a stray one: the second look decides.
        assert rig.queue.temporary() is not None
        freezer.tick(timedelta(seconds=RESTORE_RECHECK_SECONDS + 1))
        async_fire_time_changed(hass)
        await quiesce(hass, rig)
        await settle(hass)
    await rig.queue.async_unload()
    assert [d.source for d in rig.queue.history()].count("restore") == restores


async def test_newer_manual_choice_invalidates_restore_at_submit(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    limiter: RequestLimiter,
    freezer: FrozenDateTimeFactory,
) -> None:
    """ "a newer manual choice invalidates the token, so there is no nested stack"."""
    rig = Rig(hass, aioclient_mock, library, limiter, "GAP2")
    await rig.coordinator.async_refresh()
    base, temp, manual = await add_images(library, 3, 9600)
    await rig.queue.submit(base.id, priority=10, source="service")
    await settle(hass)
    await rig.queue.submit(temp.id, priority=10, source="service", temporary_seconds=60)
    await settle(hass)
    assert rig.queue.temporary() is not None
    rig.frame.hold_before_send = asyncio.Event()
    chosen = await rig.queue.submit(manual.id, priority=10, source="panel")
    await wait_until(hass, lambda: rig.frame.at_gate, "manual choice at the upload gate")
    freezer.tick(timedelta(seconds=61))
    async_fire_time_changed(hass)
    await quiesce(hass, rig)
    rig.frame.hold_before_send.set()
    rig.frame.hold_before_send = None
    await settle(hass)
    shown = sorted(
        (d for d in rig.queue.history() if d.phase is P.SHOWN), key=lambda d: d.updated_at
    )
    await rig.queue.async_unload()
    assert shown[-1].id == chosen.id
    assert [d.source for d in rig.queue.history()].count("restore") == 0


async def test_manual_choice_pending_before_temporary_is_shown_blocks_restore(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    limiter: RequestLimiter,
    freezer: FrozenDateTimeFactory,
) -> None:
    """Also when the manual choice is submitted before the temporary show arms the token."""
    rig = Rig(hass, aioclient_mock, library, limiter, "GAP2B")
    await rig.coordinator.async_refresh()
    base, temp, manual = await add_images(library, 3, 9650)
    await rig.queue.submit(base.id, priority=10, source="service")
    await settle(hass)
    temp_gate = asyncio.Event()
    rig.frame.hold_before_send = temp_gate
    shown_temp = await rig.queue.submit(
        temp.id, priority=10, source="service", temporary_seconds=60
    )
    await wait_until(hass, lambda: rig.frame.at_gate, "temporary show at the upload gate")
    chosen = await rig.queue.submit(manual.id, priority=10, source="panel")
    manual_gate = asyncio.Event()
    rig.frame.hold_before_send = manual_gate
    temp_gate.set()
    await wait_until(
        hass,
        lambda: rig.phase(shown_temp.id) is P.SHOWN and rig.frame.at_gate,
        "temporary shown and manual choice at the upload gate",
    )
    freezer.tick(timedelta(seconds=61))
    async_fire_time_changed(hass)
    await quiesce(hass, rig)
    manual_gate.set()
    rig.frame.hold_before_send = None
    await settle(hass)
    shown = sorted(
        (d for d in rig.queue.history() if d.phase is P.SHOWN), key=lambda d: d.updated_at
    )
    await rig.queue.async_unload()
    assert shown[-1].id == chosen.id
    assert [d.source for d in rig.queue.history()].count("restore") == 0


async def test_expiry_is_persisted_before_its_event(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    limiter: RequestLimiter,
    freezer: FrozenDateTimeFactory,
) -> None:
    """ "Every delivery persists intent and phase *before* each side effect"."""
    finished = async_capture_events(hass, EVENT_DELIVERY_FINISHED)
    rig = Rig(hass, aioclient_mock, library, limiter, "GAP3")
    await rig.coordinator.async_refresh()
    first, waiting = await add_images(library, 2, 9700)
    rig.frame.hold_before_send = asyncio.Event()
    await rig.queue.submit(first.id, priority=10, source="service")
    await wait_until(hass, lambda: rig.frame.at_gate, "first at the upload gate")
    late = await rig.queue.submit(waiting.id, priority=10, source="service")
    freezer.tick(timedelta(minutes=31))
    rig.frame.hold_before_send.set()
    rig.frame.hold_before_send = None
    await settle(hass)
    assert rig.phase(late.id) is P.EXPIRED
    # Power cut: no unload, a new queue resumes from what was stored.
    crashed = rig.queue
    rig.queue = rig._new_queue()
    await rig.queue.resume_after_restart()
    await settle(hass)
    await crashed.async_unload()
    await rig.queue.async_unload()
    assert [e.data["delivery_id"] for e in finished].count(late.id) == 1


async def test_shown_and_finished_events_once_per_terminal_delivery(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    limiter: RequestLimiter,
) -> None:
    """V6 for the outcomes of one frame: one image_shown per shown, one finished per terminal."""
    shown = async_capture_events(hass, EVENT_IMAGE_SHOWN)
    finished = async_capture_events(hass, EVENT_DELIVERY_FINISHED)
    rig = Rig(hass, aioclient_mock, library, limiter, "EV01")
    await rig.coordinator.async_refresh()
    images = await add_images(library, 5, 9800)
    script = [("ok", "match"), ("ok", "other"), ("ok", "never"), ("401", "match"), ("ok", "match")]
    for image, (outcome, confirm) in zip(images, script, strict=True):
        rig.frame.outcomes = [] if outcome == "ok" else [outcome]
        rig.frame.show_other_on_upload = confirm == "other"
        rig.frame.upload_delay_polls = 99 if confirm == "never" else 0
        await rig.queue.submit(image.id, priority=10, source="service")
        await settle(hass)
    history = rig.queue.history()
    await rig.queue.async_unload()
    assert [d.phase for d in history] == [P.SHOWN, P.REPLACED, P.UNCONFIRMED, P.FAILED, P.SHOWN]
    assert [e.data["delivery_id"] for e in shown] == [d.id for d in history if d.phase is P.SHOWN]
    assert [e.data["delivery_id"] for e in finished] == [d.id for d in history]
