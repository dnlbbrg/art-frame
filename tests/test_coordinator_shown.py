"""Tests for the shown_since store across restarts of the frame coordinator."""

from __future__ import annotations

from typing import Any

from homeassistant.const import EVENT_HOMEASSISTANT_FINAL_WRITE
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.coordinator import FrameCoordinator
from custom_components.artframe_studio.shown import ShownSinceStore

from .fakes import DEVICE, FakeFrame, FakeLimiter, FakeOpenApi, cloud_copy, frame_info, pattern

# ---------------------------------------------------------------- shown_since across restarts

SHOWN_KEY = f"{DOMAIN}.shown_since"


async def _flush(hass: HomeAssistant) -> None:
    """Write the delayed store save, as Home Assistant does when it stops."""
    hass.bus.async_fire(EVENT_HOMEASSISTANT_FINAL_WRITE)
    await hass.async_block_till_done()


async def _started(
    hass: HomeAssistant, frame: FakeFrame, generation: int = 2, device_ids: tuple[str, ...] = ()
) -> tuple[FrameCoordinator, ShownSinceStore]:
    """Start a coordinator as setup does after a restart: store loaded first."""
    shown = ShownSinceStore(hass)
    await shown.load(device_ids or (DEVICE,))
    coordinator = FrameCoordinator(
        hass,
        None,
        frame_info(generation=generation),
        FakeOpenApi(frame),  # type: ignore[arg-type]
        FakeLimiter(),  # type: ignore[arg-type]
        shown=shown,
    )
    return coordinator, shown


@pytest.mark.parametrize("generation", [1, 2])
async def test_restart_with_the_same_image_keeps_shown_since(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    hass_storage: dict[str, Any],
    generation: int,
) -> None:
    # Gen 1 (reported_may_lag) keeps the moment the cloud reported the change the same way.
    frame = FakeFrame(aioclient_mock)
    frame.show(pattern(1))
    coordinator, _ = await _started(hass, frame, generation)
    await coordinator.async_refresh()
    frame.show(pattern(2))
    await coordinator.async_refresh()
    since = coordinator.data.reported.shown_since
    assert since is not None
    await _flush(hass)
    assert hass_storage[SHOWN_KEY]["data"] == {
        DEVICE: {"object_key": frame.displayed, "shown_since": since.isoformat()}
    }

    restarted, _ = await _started(hass, frame, generation)
    await restarted.async_refresh()
    assert restarted.data.reported.shown_since == since
    await restarted.async_refresh()
    assert restarted.data.reported.shown_since == since


async def test_restart_with_another_image_is_unknown_until_the_next_change(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, hass_storage: dict[str, Any]
) -> None:
    frame = FakeFrame(aioclient_mock)
    frame.show(pattern(1))
    coordinator, _ = await _started(hass, frame)
    await coordinator.async_refresh()
    frame.show(pattern(2))
    await coordinator.async_refresh()
    await _flush(hass)

    # The frame changed while Home Assistant was down: the change time is unknown.
    frame.show(pattern(3))
    restarted, _ = await _started(hass, frame)
    await restarted.async_refresh()
    assert restarted.data.reported.shown_since is None
    await _flush(hass)
    assert hass_storage[SHOWN_KEY]["data"][DEVICE] == {
        "object_key": frame.displayed,
        "shown_since": None,
    }
    # A second restart with this image stays unknown, not the older image's time.
    again, _ = await _started(hass, frame)
    await again.async_refresh()
    assert again.data.reported.shown_since is None
    frame.show(pattern(4))
    await again.async_refresh()
    assert again.data.reported.shown_since == again.data.reported.observed_at


async def test_missing_store_leaves_the_first_image_unknown(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, hass_storage: dict[str, Any]
) -> None:
    frame = FakeFrame(aioclient_mock)
    frame.show(pattern(1))
    coordinator, _ = await _started(hass, frame)
    await coordinator.async_refresh()
    assert coordinator.data.reported.shown_since is None
    await _flush(hass)
    assert hass_storage[SHOWN_KEY]["data"] == {
        DEVICE: {"object_key": frame.displayed, "shown_since": None}
    }


@pytest.mark.parametrize(
    "stored",
    [
        ["not", "a", "mapping"],
        {DEVICE: "obj1.jpg"},
        {DEVICE: {"shown_since": "2026-12-01T10:00:00+00:00"}},
        {DEVICE: {"object_key": "", "shown_since": "2026-12-01T10:00:00+00:00"}},
        {DEVICE: {"object_key": "obj1.jpg", "shown_since": "yesterday"}},
        {DEVICE: {"object_key": "obj1.jpg", "shown_since": "2026-13-01T10:00:00+00:00"}},
        {DEVICE: {"object_key": "obj1.jpg", "shown_since": "2026-12-01T10:00:00"}},
        {DEVICE: {"object_key": "obj1.jpg", "shown_since": 1765000000}},
    ],
    ids=[
        "list",
        "entry-not-a-mapping",
        "no-key",
        "empty-key",
        "unparsable-time",
        "invalid-month",
        "naive-time",
        "number-time",
    ],
)
async def test_unreadable_store_entries_are_ignored(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    hass_storage: dict[str, Any],
    stored: Any,
) -> None:
    hass_storage[SHOWN_KEY] = {"version": 1, "key": SHOWN_KEY, "data": stored}
    frame = FakeFrame(aioclient_mock)
    frame.show(pattern(1))  # obj1.jpg, the key the entries name
    coordinator, _ = await _started(hass, frame)
    await coordinator.async_refresh()
    assert coordinator.data.reported.shown_since is None
    await _flush(hass)
    assert hass_storage[SHOWN_KEY]["data"] == {
        DEVICE: {"object_key": "obj1.jpg", "shown_since": None}
    }


async def test_stored_unknown_start_is_kept_unknown(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, hass_storage: dict[str, Any]
) -> None:
    hass_storage[SHOWN_KEY] = {
        "version": 1,
        "key": SHOWN_KEY,
        "data": {DEVICE: {"object_key": "obj1.jpg", "shown_since": None}},
    }
    frame = FakeFrame(aioclient_mock)
    frame.show(pattern(1))
    coordinator, _ = await _started(hass, frame)
    await coordinator.async_refresh()
    assert coordinator.data.reported.shown_since is None


async def test_removed_frames_are_dropped_from_the_store(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    since = "2026-12-01T10:00:00+00:00"
    hass_storage[SHOWN_KEY] = {
        "version": 1,
        "key": SHOWN_KEY,
        "data": {
            DEVICE: {"object_key": "obj1.jpg", "shown_since": since},
            "AA0000000009": {"object_key": "gone.jpg", "shown_since": since},
        },
    }
    shown = ShownSinceStore(hass)
    await shown.load([DEVICE])
    assert shown.shown_since(DEVICE, "obj1.jpg") == dt_util.parse_datetime(since)
    assert shown.shown_since("AA0000000009", "gone.jpg") is None
    await _flush(hass)
    assert set(hass_storage[SHOWN_KEY]["data"]) == {DEVICE}


async def test_frames_keep_their_own_start(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, hass_storage: dict[str, Any]
) -> None:
    other = "AA0000000002"
    since = "2026-12-01T10:00:00+00:00"
    hass_storage[SHOWN_KEY] = {
        "version": 1,
        "key": SHOWN_KEY,
        "data": {DEVICE: {"object_key": "obj1.jpg", "shown_since": since}},
    }
    shown = ShownSinceStore(hass)
    await shown.load([DEVICE, other])
    # The same object key on another frame is not that frame's start.
    assert shown.shown_since(other, "obj1.jpg") is None
    assert shown.shown_since(DEVICE, "obj1.jpg") == dt_util.parse_datetime(since)


@pytest.mark.parametrize("mounting", [90, 180])
async def test_shown_since_dates_the_turned_buffer_of_the_expected_picture(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, mounting: int
) -> None:
    """The buffer is compared upright: at 90 and 180 raw bytes do not look like the variant."""
    frame = FakeFrame(aioclient_mock)
    coordinator = FrameCoordinator(
        hass,
        None,
        frame_info(mounting=mounting),
        FakeOpenApi(frame),  # type: ignore[arg-type]
        FakeLimiter(),  # type: ignore[arg-type]
    )
    frame.show(pattern(1, (800, 600)))
    await coordinator.async_refresh()
    sent = pattern(7, (800, 600))
    coordinator.expect(sent)
    frame.show(cloud_copy(sent, mounting))
    await coordinator.async_refresh()
    assert coordinator.data.reported.shown_since is not None

    frame.show(cloud_copy(pattern(8, (800, 600)), mounting))
    await coordinator.async_refresh()
    assert coordinator.data.reported.shown_since is None


@pytest.mark.parametrize(("configured", "measured"), [(0, 90), (0, 180), (90, 270), (270, 0)])
async def test_shown_since_dates_a_picture_turned_against_the_configured_mounting(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, configured: int, measured: int
) -> None:
    """The app's mounting differs from the panel's: the delivery counts it shown, so does this."""
    frame = FakeFrame(aioclient_mock)
    coordinator = FrameCoordinator(
        hass,
        None,
        frame_info(mounting=configured),
        FakeOpenApi(frame),  # type: ignore[arg-type]
        FakeLimiter(),  # type: ignore[arg-type]
    )
    frame.show(pattern(1, (800, 600)))
    await coordinator.async_refresh()
    sent = pattern(7, (800, 600))
    coordinator.expect(sent)
    frame.show(cloud_copy(sent, measured))
    await coordinator.async_refresh()
    assert coordinator.data.reported.shown_since is not None

    frame.show(cloud_copy(pattern(8, (800, 600)), measured))
    await coordinator.async_refresh()
    assert coordinator.data.reported.shown_since is None
