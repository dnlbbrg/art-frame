"""Tests for the logbook lines of the sleep events."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any

from homeassistant.components.logbook import LOGBOOK_ENTRY_MESSAGE, LOGBOOK_ENTRY_NAME
from homeassistant.core import Event, HomeAssistant

from custom_components.artframe_studio.const import DOMAIN, EVENT_SEND_HELD, EVENT_SLEEP_ENDED
from custom_components.artframe_studio.logbook import async_describe_events
from custom_components.artframe_studio.texts import async_load_texts


async def _describe(hass: HomeAssistant, skipped: int, language: str = "de") -> dict[str, str]:
    described: dict[str, Any] = {}
    async_describe_events(hass, lambda domain, name, fn: described.update({name: (domain, fn)}))
    domain, describe = described[EVENT_SLEEP_ENDED]
    assert domain == DOMAIN
    hass.config.language = language
    # The setup loads the words; here the test does.
    await async_load_texts(hass)
    event = Event(EVENT_SLEEP_ENDED, {"device_id": "F1", "skipped": skipped})
    return describe(event)  # type: ignore[no-any-return]


async def test_sleep_ended_with_skips_is_described(hass: HomeAssistant) -> None:
    hass.data[DOMAIN] = SimpleNamespace()
    line = await _describe(hass, 6)
    assert line[LOGBOOK_ENTRY_MESSAGE] == "hat geruht, 6 geplante Wechsel ausgelassen"
    assert line[LOGBOOK_ENTRY_NAME] == "F1"


async def test_sleep_ended_without_skips_not_described(hass: HomeAssistant) -> None:
    # The logbook cannot hide one event of a described type: the line carries no count.
    line = await _describe(hass, 0)
    assert line[LOGBOOK_ENTRY_MESSAGE] == "hat geruht"


async def test_sleep_ended_line_follows_the_language(hass: HomeAssistant) -> None:
    line = await _describe(hass, 2, "en")
    assert line[LOGBOOK_ENTRY_MESSAGE] == "slept, 2 planned changes skipped"
    swiss = await _describe(hass, 0, "de-CH")
    assert swiss[LOGBOOK_ENTRY_MESSAGE] == "hat geruht"


async def test_send_held_line_follows_the_language(hass: HomeAssistant) -> None:
    hass.data[DOMAIN] = SimpleNamespace()
    described: dict[str, Any] = {}
    async_describe_events(hass, lambda domain, name, fn: described.update({name: (domain, fn)}))
    _, describe = described[EVENT_SEND_HELD]
    event = Event(EVENT_SEND_HELD, {"device_id": "F1", "reason": "nobody_home", "kept": True})
    for language, text in (
        ("de", "Zurückgehalten, weil niemand zu Hause ist"),
        ("en", "Held back because nobody is home"),
    ):
        hass.config.language = language
        await async_load_texts(hass)
        line = describe(event)
        assert line[LOGBOOK_ENTRY_MESSAGE] == text
        assert line[LOGBOOK_ENTRY_NAME] == "F1"
