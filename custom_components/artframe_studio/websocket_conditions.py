"""Websocket command that lists what a slideshow condition can be made of."""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, State, valid_entity_id
from homeassistant.helpers import area_registry as ar, device_registry as dr, entity_registry as er
from homeassistant.helpers.translation import async_get_translations
import probatio

from .const import CONDITION_DOMAINS, DOMAIN
from .websocket_common import Connection

# The entities an edited slideshow already uses that the picker lists beside its own domains.
INCLUDE_MAX = 10


def _area_name(hass: HomeAssistant, entity_id: str) -> str | None:
    """Return the name of the area of the entity or, failing that, of its device."""
    entry = er.async_get(hass).async_get(entity_id)
    if entry is None:
        return None
    device = dr.async_get(hass).async_get(entry.device_id) if entry.device_id else None
    area_id = entry.area_id or (device.area_id if device else None)
    area = ar.async_get(hass).async_get_area(area_id) if area_id else None
    return area.name if area else None


def _labels(translations: dict[str, str], language: str, state: State) -> tuple[str, str]:
    """Return how the entity's domain and device class say on and off in the language."""
    device_class = state.attributes.get("device_class")
    fallback = ("an", "aus") if language.startswith("de") else ("on", "off")

    def word(on_off: str, default: str) -> str:
        base = f"component.{state.domain}.entity_component"
        return (
            translations.get(f"{base}.{device_class}.state.{on_off}")
            or translations.get(f"{base}._.state.{on_off}")
            or default
        )

    return word("on", fallback[0]), word("off", fallback[1])


def _candidate(
    hass: HomeAssistant, translations: dict[str, str], language: str, state: State
) -> dict[str, Any]:
    person = state.domain == "person"
    on_label, off_label = (None, None) if person else _labels(translations, language, state)
    return {
        "entity_id": state.entity_id,
        "name": state.name,
        "area": _area_name(hass, state.entity_id),
        "state": state.state,
        "on_label": on_label,
        "off_label": off_label,
        "tracked": person and bool(state.attributes.get("device_trackers")),
    }


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/conditions/candidates",
        probatio.Required("language"): str,
        probatio.Optional("include", default=[]): probatio.All(
            [str], probatio.Length(max=INCLUDE_MAX)
        ),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_conditions_candidates(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """List the persons and the switches a condition can name; only entities that exist."""
    language: str = msg["language"]
    extra = [i for i in dict.fromkeys(msg["include"]) if valid_entity_id(i)]
    domains = {*CONDITION_DOMAINS, *(i.split(".", maxsplit=1)[0] for i in extra)}
    translations = await async_get_translations(hass, language, "entity_component", domains)
    switches = {s.entity_id: s for s in hass.states.async_all(list(CONDITION_DOMAINS))}
    switches.update({i: s for i in extra if (s := hass.states.get(i)) and s.domain != "person"})

    def listed(states: Iterable[State]) -> list[dict[str, Any]]:
        found = [_candidate(hass, translations, language, s) for s in states]
        return sorted(found, key=lambda c: str(c["name"]).casefold())

    connection.send_result(
        msg["id"],
        {"persons": listed(hass.states.async_all("person")), "switches": listed(switches.values())},
    )
