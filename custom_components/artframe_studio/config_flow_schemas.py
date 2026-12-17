"""Selectors, schemas and the share range check of the config and options flows."""

from __future__ import annotations

from typing import Any

from homeassistant.data_entry_flow import section
from homeassistant.helpers import selector
import probatio

from .const import (
    CONF_APP_EMAIL,
    CONF_APP_PASSWORD,
    CONF_DAILY_SHARE,
    CONF_SECRET,
    CONF_TOKEN,
    DEFAULT_DAILY_SHARE,
    MAX_DAILY_SHARE,
    MIN_DAILY_SHARE,
    SHARE_STEP,
)

SECTION_ADVANCED = "advanced"

PASSWORD = selector.TextSelector(
    selector.TextSelectorConfig(type=selector.TextSelectorType.PASSWORD)
)
EMAIL = selector.TextSelector(
    selector.TextSelectorConfig(type=selector.TextSelectorType.EMAIL, autocomplete="username")
)


class _ShareSelector(selector.NumberSelector):
    """Number box that shows the range but leaves the range check to the step.

    The core check answers in English only ("Value 500.0 is too small"), so the
    steps check the range and show share_out_of_range in the viewer's language.
    """

    def __call__(self, data: Any) -> float:
        return float(probatio.Coerce(float)(data))


def _share_in_range(value: float) -> bool:
    """Whole hundreds from the minimum to the maximum, as the number box steps."""
    return MIN_DAILY_SHARE <= value <= MAX_DAILY_SHARE and value % SHARE_STEP == 0


SHARE = _ShareSelector(
    selector.NumberSelectorConfig(
        min=MIN_DAILY_SHARE,
        max=MAX_DAILY_SHARE,
        step=SHARE_STEP,
        mode=selector.NumberSelectorMode.BOX,
    )
)

CREDENTIALS_SCHEMA = probatio.Schema(
    {
        probatio.Required(probatio.Secret(CONF_TOKEN)): PASSWORD,
        probatio.Required(probatio.Secret(CONF_SECRET)): PASSWORD,
    }
)
USER_SCHEMA = CREDENTIALS_SCHEMA.extend(
    {
        probatio.Required(SECTION_ADVANCED): section(
            probatio.Schema(
                {probatio.Required(CONF_DAILY_SHARE, default=DEFAULT_DAILY_SHARE): SHARE}
            ),
            {"collapsed": True},
        )
    }
)
SHARE_SCHEMA = probatio.Schema({probatio.Required(CONF_DAILY_SHARE): SHARE})
# Setup: both fields empty means "finish without the app account".
APP_SCHEMA_OPTIONAL = probatio.Schema(
    {
        probatio.Optional(CONF_APP_EMAIL): EMAIL,
        probatio.Optional(probatio.Secret(CONF_APP_PASSWORD)): PASSWORD,
    }
)
APP_PASSWORD_SCHEMA = probatio.Schema(
    {probatio.Required(probatio.Secret(CONF_APP_PASSWORD)): PASSWORD}
)
APP_SCHEMA = probatio.Schema(
    {
        probatio.Required(CONF_APP_EMAIL): EMAIL,
        probatio.Required(probatio.Secret(CONF_APP_PASSWORD)): PASSWORD,
    }
)
EMPTY_SCHEMA = probatio.Schema({})
