"""What a Home Assistant Store hands back, checked before a loader reads it."""

from __future__ import annotations

import logging
from typing import Any

_LOGGER = logging.getLogger(__name__)


def stored_dict(data: Any, key: str) -> dict[str, Any]:
    """Return what a Store loaded as a dict; any other JSON value starts the store empty.

    Home Assistant moves a file that is not JSON aside itself. Valid JSON of another shape (a hand
    edit, a half restored backup) reaches the loaders, and one bad file must not stop the setup.
    """
    if isinstance(data, dict):
        return data
    if data is not None:
        _LOGGER.warning(
            "Ignoring the stored %s: it holds %s, not an object", key, type(data).__name__
        )
    return {}
