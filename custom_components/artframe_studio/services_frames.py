"""Send to every frame a call addresses, and hold automations while nobody is home."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from datetime import timedelta
import logging
from typing import Any, Literal

from homeassistant.core import ServiceCall
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError

from .api.errors import ApiBudgetError, ApiError
from .const import DOMAIN, EVENT_SEND_HELD, PRIORITY_AUTOMATION, PRIORITY_MANUAL, SOME_DONE_REFUSALS
from .models import log_id
from .runtime import ArtFrameRuntime

_LOGGER = logging.getLogger(__name__)


def _api_error(err: ApiError) -> HomeAssistantError:
    return HomeAssistantError(
        translation_domain=DOMAIN,
        translation_key="api_error",
        translation_placeholders={"error": str(err)},
    )


async def each_frame[T](
    runtime: ArtFrameRuntime,
    device_ids: list[str],
    step: Callable[[str], Awaitable[T]],
) -> list[T]:
    """Run the step for every frame and keep going after a frame failed.

    A failure to reach one frame must not hide what the others already got: the call raises
    once at the end and names the frames that are done and those that are not. After a budget
    or block error the remaining frames are not tried, they would fail the same way. A refusal
    that is not about reaching a frame (trashed image, full disk) stops the call at once. It is
    raised unchanged when no frame is done yet, else as its ``<key>_some_done`` text (or the generic
    ``frames_stopped``) naming the frames that are done and those that are not, as a delete cannot
    be undone.
    """
    results: list[T] = []
    done: list[str] = []
    done_ids: list[str] = []
    failed: list[str] = []
    first: Exception | None = None
    for index, device_id in enumerate(device_ids):
        try:
            results.append(await step(device_id))
        except ApiError as err:
            if len(device_ids) == 1:
                raise _api_error(err) from err
            first = first or err
            failed.append(runtime.frames[device_id].name)
            if isinstance(err, ApiBudgetError):
                failed.extend(runtime.frames[rest].name for rest in device_ids[index + 1 :])
                break
        except HomeAssistantError as err:
            if not done:
                raise
            # The texts name no action ("sent", "deleted"): show, restore and delete share them, and
            # a frame that failed on the way may still have done its step.
            _LOGGER.warning("Stopped after %s: %s", ", ".join(log_id(d) for d in done_ids), err)
            own = err.translation_domain == DOMAIN and err.translation_key in SOME_DONE_REFUSALS
            raise (
                ServiceValidationError
                if isinstance(err, ServiceValidationError)
                else HomeAssistantError
            )(
                translation_domain=DOMAIN,
                translation_key=f"{err.translation_key}_some_done" if own else "frames_stopped",
                translation_placeholders={
                    **(err.translation_placeholders or {}),
                    "done": ", ".join(done),
                    "failed": ", ".join(
                        [*failed, *(runtime.frames[rest].name for rest in device_ids[index:])]
                    ),
                },
            ) from err
        else:
            done.append(runtime.frames[device_id].name)
            done_ids.append(device_id)
    if first is not None:
        raise HomeAssistantError(
            translation_domain=DOMAIN,
            translation_key="frames_failed" if done else "frames_failed_none_done",
            translation_placeholders={
                "error": str(first),
                "done": ", ".join(done),
                "failed": ", ".join(failed),
            },
        ) from first
    return results


def priority(call: ServiceCall) -> int:
    """Return the queue priority of a call: a person's wins over an automation's."""
    return PRIORITY_MANUAL if call.context.user_id else PRIORITY_AUTOMATION


async def nobody_home_gate(
    call: ServiceCall,
    runtime: ArtFrameRuntime,
    device_ids: list[str],
    pictures: dict[str, str] | None = None,
    fit: Literal["cover", "contain"] = "cover",
) -> tuple[list[str], dict[str, str]]:
    """Return the frames the call may reach, and the response part that names what was held.

    A call without a user (an automation or a script) does not reach a frame that pauses while
    nobody is home. With `pictures` (image of each frame) the newest one per frame is kept and
    sent when someone returns; without them (a temporary show, a step) the send is dropped.
    """
    sleep = runtime.scheduler.sleep
    if call.context.user_id is not None or not (
        held := [d for d in device_ids if sleep.nobody_home_holds(d)]
    ):
        return device_ids, {}
    for device_id in held:
        if pictures is not None:
            await sleep.keep_picture(device_id, pictures[device_id], fit)
        call.hass.bus.async_fire(
            EVENT_SEND_HELD,
            {"device_id": device_id, "reason": "nobody_home", "kept": pictures is not None},
        )
    return [d for d in device_ids if d not in held], {"held": "nobody_home"}


async def submit_images(
    call: ServiceCall,
    runtime: ArtFrameRuntime,
    pairs: list[tuple[str, str]],
    *,
    fit: Literal["cover", "contain"],
    temporary: timedelta | None = None,
) -> dict[str, Any]:
    """Queue each frame's image; a temporary show is never kept for later."""
    image_of = dict(pairs)
    sendable, held = await nobody_home_gate(
        call, runtime, [d for d, _ in pairs], None if temporary else image_of, fit
    )

    async def submit(device_id: str) -> dict[str, Any]:
        delivery = await runtime.queues[device_id].submit(
            image_of[device_id],
            fit=fit,
            priority=priority(call),
            source="service",
            **({"temporary_seconds": int(temporary.total_seconds())} if temporary else {}),
        )
        return {"id": delivery.id, "device_id": delivery.device_id, "phase": str(delivery.phase)}

    return {"deliveries": await each_frame(runtime, sendable, submit), **held}
