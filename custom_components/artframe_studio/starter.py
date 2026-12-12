"""Starter pictures: four shipped photos added once to a library that was never seeded.

The set lives in ``starter/manifest.json``; swapping a picture means replacing its file and
entry there. A library that already holds images when the flag is missing (an install from
before this existed) only gets the flag. Deleted starter pictures never come back, because
the flag is kept in the library index and is never cleared.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant

from .const import STARTER_SOURCE
from .library import Library
from .models import ImageCredit

_LOGGER = logging.getLogger(__name__)

STARTER_DIR = Path(__file__).parent / "starter"


def _read_pictures() -> list[tuple[dict[str, Any], bytes]]:
    pictures: list[dict[str, Any]] = json.loads((STARTER_DIR / "manifest.json").read_text())[
        "pictures"
    ]
    return [(p, (STARTER_DIR / p["file"]).read_bytes()) for p in pictures]


async def async_seed_starter(hass: HomeAssistant, library: Library) -> None:
    """Add the starter pictures to a library that never had them; never raise."""
    if library.seeded:
        return
    try:
        if library.empty:
            lang = "de" if hass.config.language.startswith("de") else "en"
            for picture, data in await hass.async_add_executor_job(_read_pictures):
                credit = ImageCredit(
                    name=picture["photographer"],
                    url=picture["photographer_url"],
                    site=picture["licence"],
                    source_url=picture["source_url"],
                )
                await library.add(
                    data, title=picture["title"][lang], source=STARTER_SOURCE, credit=credit
                )
        await library.mark_seeded()
    except Exception:  # seeding is a courtesy: it never blocks setup
        _LOGGER.warning("Could not add the starter pictures to the library", exc_info=True)
