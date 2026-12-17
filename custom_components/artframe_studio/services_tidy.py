"""The tidy_library action: check, apply or stop the one-time library tidy, answering its status."""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant, ServiceCall, SupportsResponse
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.service import async_register_admin_service
import probatio

from .const import DOMAIN
from .runtime import async_get_runtime

TIDY_SCHEMA = probatio.Schema(
    {probatio.Required("action"): probatio.In(["check", "apply", "stop"])}
)


async def _tidy_library(call: ServiceCall) -> dict[str, Any]:
    """Run the action and answer the status; its image links stay unsigned, no panel reads them."""
    tidy = async_get_runtime(call.hass).tidy
    if tidy is None:
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="not_loaded")
    match call.data["action"]:
        case "check":
            await tidy.check()
        case "apply":
            await tidy.apply()
        case "stop":
            await tidy.stop()
    return tidy.status(lambda path: path)


def async_setup_tidy_service(hass: HomeAssistant) -> None:
    """Register tidy_library, admin only; it answers a response so an automation can read it."""
    async_register_admin_service(
        hass,
        DOMAIN,
        "tidy_library",
        _tidy_library,
        schema=TIDY_SCHEMA,
        supports_response=SupportsResponse.OPTIONAL,
    )
