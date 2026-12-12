"""Summary texts of the config flow: frame list, other devices, counts."""

from __future__ import annotations

from collections.abc import Callable, Mapping
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.translation import async_get_translations

from .capabilities import generation_for
from .const import DOMAIN
from .discovery import Discovery

type Text = Callable[..., str]


def format_count(value: int) -> str:
    """Group thousands with a narrow no-break space, as the copy does in every language."""
    return f"{value:,}".replace(",", "\u202f")


def _markdown(text: str) -> str:
    """Escape the characters that would turn a frame name into markdown."""
    for char in "\\*_`[]#<>":
        text = text.replace(char, f"\\{char}")
    return text


async def setup_texts(hass: HomeAssistant) -> Text:
    """Return a formatter for the setup summary snippets (``exceptions.setup_*``).

    Placeholders are filled on the server, so their words come from these entries.
    shortcut: uses the server language, not the language of the person in the dialog;
    switch when Home Assistant passes the viewer's language into flows.
    """
    table = await async_get_translations(hass, hass.config.language, "exceptions", [DOMAIN])

    def text(key: str, **values: Any) -> str:
        template = table.get(f"component.{DOMAIN}.exceptions.setup_{key}.message", key)
        return template.format(**values)

    return text


def frame_list(
    discovery: Discovery, text: Text, albums: Mapping[str, int | None] | None = None
) -> str:
    """Return one markdown list line per found frame: name, model, state, battery or album."""
    lines = []
    for frame in discovery.frames:
        generation = generation_for(frame.device_type)
        parts = [
            text(f"model_gen{generation}")
            if generation
            else text("model_unknown", device_type=frame.device_type or "?")
        ]
        if albums is not None:
            count = albums.get(frame.device_id)
            if count is None:
                parts.append(text("album_unknown"))
            else:
                parts.append(text("album_one" if count == 1 else "album_other", count=count))
        else:
            if frame.online is None:
                parts.append(text("state_unknown"))
            else:
                parts.append(text("online" if frame.online else "offline"))
            if frame.battery is not None:
                parts.append(text("battery", battery=frame.battery))
        lines.append(f"- **{_markdown(frame.name)}** · " + " · ".join(parts))
    return "\n".join(lines)


def other_devices(discovery: Discovery, text: Text) -> str:
    """Return the sentence about the account's other devices, empty when there are none."""
    count = discovery.other_devices
    if count == 0:
        return ""
    return text("other_one" if count == 1 else "other_other", count=format_count(count))
