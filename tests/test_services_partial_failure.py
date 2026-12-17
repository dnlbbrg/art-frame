"""A multi-frame action goes on after a frame failed and names the finished and failed frames."""

from __future__ import annotations

from typing import Any
from unittest.mock import AsyncMock, patch

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
import pytest

from custom_components.artframe_studio.api.errors import ApiBudgetError, ApiCommandError
from custom_components.artframe_studio.frame_delete import Removed
from custom_components.artframe_studio.frame_delete_chosen import Pick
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

    async def delete(runtime: Any, device_id: str, pick: Pick) -> Removed:
        if device_id == GEN2:
            raise ApiCommandError(500, "x")
        return Removed(1, [], "done")

    with (
        patch("custom_components.artframe_studio.services.async_delete_chosen", delete),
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


@pytest.mark.parametrize("reason", ["backup_failed", "disk_full"])
async def test_delete_from_frame_names_the_deleted_frame_when_a_later_backup_fails(
    hass: HomeAssistant, entry, reason: str
) -> None:
    runtime = entry.runtime_data
    runtime.app = AsyncMock()
    done, stopped = _in_call_order(hass)
    refusal = ServiceValidationError(translation_domain="artframe_studio", translation_key=reason)
    delete = AsyncMock(side_effect=[Removed(1, [], "done"), refusal])
    with (
        patch("custom_components.artframe_studio.services.async_delete_chosen", delete),
        pytest.raises(ServiceValidationError) as err,
    ):
        await _call(
            hass,
            "delete_from_frame",
            {"device_id": [_device(hass, GEN1), _device(hass, GEN2)], "which": "oldest"},
        )
    assert [c.args[1:] for c in delete.await_args_list] == [
        (done, Pick(which="oldest")),
        (stopped, Pick(which="oldest")),
    ]
    assert err.value.translation_key == f"{reason}_some_done"
    assert err.value.translation_placeholders == {
        "done": runtime.frames[done].name,
        "failed": runtime.frames[stopped].name,
    }
    assert err.value.__cause__ is refusal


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
        patch("custom_components.artframe_studio.services.async_delete_chosen", delete),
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
