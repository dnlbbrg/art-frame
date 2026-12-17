"""A multi-frame action goes on after a frame failed and names the finished and failed frames."""

from __future__ import annotations

from typing import Any
from unittest.mock import AsyncMock, patch

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
import pytest

from custom_components.artframe_studio.api.errors import ApiBudgetError, ApiCommandError
from custom_components.artframe_studio.frame_sync_copy import DiskFullSyncError, FrameSyncError
from tests.module_fakes import Spy
from tests.services_support import (
    GEN1,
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


def _fails_for(failing: str, error: Exception):
    async def step(device_id: str, *_: Any, **__: Any) -> None:
        if device_id == failing:
            raise error

    return step


def _in_call_order(hass: HomeAssistant) -> tuple[str, str]:
    """The two frames in the order a call visits them: sorted by Home Assistant device id."""
    first, second = sorted([GEN1, GEN2], key=lambda frame_id: _device(hass, frame_id))
    return first, second


async def test_next_goes_on_after_a_frame_failed_and_names_both(hass: HomeAssistant, entry) -> None:
    runtime = entry.runtime_data
    with (
        patch.object(
            runtime.openapi,
            "next",
            new=AsyncMock(side_effect=_fails_for(GEN1, ApiCommandError(500, "x"))),
        ) as nxt,
        pytest.raises(HomeAssistantError) as err,
    ):
        await _call(hass, "next", {"device_id": [_device(hass, GEN1), _device(hass, GEN2)]})
    assert nxt.await_count == 2
    assert err.value.translation_key == "frames_failed"
    assert err.value.translation_placeholders == {
        "error": "500: x",
        "done": runtime.frames[GEN2].name,
        "failed": runtime.frames[GEN1].name,
    }


async def test_next_stops_at_a_budget_error_and_names_the_frames_left(
    hass: HomeAssistant, entry
) -> None:
    runtime = entry.runtime_data
    with (
        patch.object(
            runtime.openapi, "next", new=AsyncMock(side_effect=ApiBudgetError("used up"))
        ) as nxt,
        pytest.raises(HomeAssistantError) as err,
    ):
        await _call(hass, "next", {"device_id": [_device(hass, GEN1), _device(hass, GEN2)]})
    assert nxt.await_count == 1
    assert err.value.translation_key == "frames_failed_none_done"
    names = {runtime.frames[GEN1].name, runtime.frames[GEN2].name}
    assert set(err.value.translation_placeholders["failed"].split(", ")) == names


async def test_show_image_keeps_the_delivery_of_a_frame_when_another_failed(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    image = await entry.runtime_data.library.add(png(), title="t", source="upload")
    failing = AsyncMock(side_effect=ApiCommandError(500, "x"))
    with (
        patch.object(spy.queues[GEN2], "submit", new=failing),
        pytest.raises(HomeAssistantError) as err,
    ):
        await _call(
            hass,
            "show_image",
            {"device_id": [_device(hass, GEN1), _device(hass, GEN2)], "image_id": image.id},
        )
    assert len(spy.queues[GEN1].submitted) == 1
    assert err.value.translation_key == "frames_failed"
    assert err.value.translation_placeholders["done"] == entry.runtime_data.frames[GEN1].name


async def test_delete_from_frame_names_the_frames_deleted_before_a_failure(
    hass: HomeAssistant, entry
) -> None:
    runtime = entry.runtime_data
    runtime.app = AsyncMock()

    async def delete(
        hass: HomeAssistant, runtime: Any, device_id: str, which: str
    ) -> tuple[int, int]:
        if device_id == GEN2:
            raise ApiCommandError(500, "x")
        return (1, 4)

    with (
        patch("custom_components.artframe_studio.services.async_delete_backed_up", delete),
        pytest.raises(HomeAssistantError) as err,
    ):
        await _call(
            hass,
            "delete_from_frame",
            {"device_id": [_device(hass, GEN1), _device(hass, GEN2)], "which": "oldest"},
        )
    assert err.value.translation_key == "frames_failed"
    assert err.value.translation_placeholders["done"] == runtime.frames[GEN1].name
    assert err.value.translation_placeholders["failed"] == runtime.frames[GEN2].name


@pytest.mark.parametrize(
    ("backup_error", "reason"),
    [(FrameSyncError("copy"), "backup_failed"), (DiskFullSyncError("full"), "disk_full")],
)
async def test_delete_from_frame_names_the_deleted_frame_when_a_later_backup_fails(
    hass: HomeAssistant,
    entry,
    backup_error: Exception,
    reason: str,
) -> None:
    runtime = entry.runtime_data
    runtime.app = AsyncMock()
    runtime.app.list_album.return_value = []
    done, stopped = _in_call_order(hass)
    delete = AsyncMock(return_value=(1, 4))
    with (
        patch.object(runtime.openapi, "delete", delete),
        patch.object(runtime.syncs[done], "import_entries", AsyncMock(), create=True),
        patch.object(
            runtime.syncs[stopped],
            "import_entries",
            AsyncMock(side_effect=backup_error),
            create=True,
        ),
        pytest.raises(ServiceValidationError) as err,
    ):
        await _call(
            hass,
            "delete_from_frame",
            {"device_id": [_device(hass, GEN1), _device(hass, GEN2)], "which": "oldest"},
        )
    delete.assert_awaited_once_with(done, "oldest")
    assert err.value.translation_key == f"{reason}_some_done"
    assert err.value.translation_placeholders == {
        "done": runtime.frames[done].name,
        "failed": runtime.frames[stopped].name,
    }
    assert isinstance(err.value.__cause__, ServiceValidationError)
    assert err.value.__cause__.translation_key == reason


async def test_a_refusal_after_a_finished_frame_names_the_frames_done_and_not_done(
    hass: HomeAssistant, entry
) -> None:
    runtime = entry.runtime_data
    refusal = HomeAssistantError("refused")
    done, refused = _in_call_order(hass)
    with (
        patch.object(
            runtime.openapi,
            "next",
            new=AsyncMock(side_effect=_fails_for(refused, refusal)),
        ),
        pytest.raises(HomeAssistantError) as err,
    ):
        await _call(hass, "next", {"device_id": [_device(hass, GEN1), _device(hass, GEN2)]})
    assert err.value.__cause__ is refusal
    assert err.value.translation_key == "frames_stopped"
    assert err.value.translation_placeholders == {
        "done": runtime.frames[done].name,
        "failed": runtime.frames[refused].name,
    }


async def test_a_refusal_of_this_server_is_raised_unchanged_on_several_frames(
    hass: HomeAssistant, entry
) -> None:
    runtime = entry.runtime_data
    runtime.app = AsyncMock()
    refusal = ServiceValidationError(
        translation_domain="artframe_studio", translation_key="disk_full"
    )
    delete = AsyncMock(side_effect=refusal)
    with (
        patch("custom_components.artframe_studio.services.async_delete_backed_up", delete),
        pytest.raises(ServiceValidationError) as err,
    ):
        await _call(
            hass,
            "delete_from_frame",
            {"device_id": [_device(hass, GEN1), _device(hass, GEN2)], "which": "oldest"},
        )
    assert err.value is refusal
    assert delete.await_count == 1


async def test_show_image_of_a_trashed_image_on_several_frames_stays_a_validation_error(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    image = await entry.runtime_data.library.add(png(), title="t", source="upload")
    in_trash = ServiceValidationError(
        translation_domain="artframe_studio", translation_key="image_in_trash"
    )
    with (
        patch.object(spy.queues[GEN1], "submit", new=AsyncMock(side_effect=in_trash)),
        patch.object(spy.queues[GEN2], "submit", new=AsyncMock(side_effect=in_trash)),
        pytest.raises(ServiceValidationError) as err,
    ):
        await _call(
            hass,
            "show_image",
            {"device_id": [_device(hass, GEN1), _device(hass, GEN2)], "image_id": image.id},
        )
    assert err.value.translation_key == "image_in_trash"
