"""The options flow: connect, change or disconnect the app account, and the daily request share."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import OptionsFlow
from homeassistant.core import callback

from .app_tokens import async_app_login, async_remove_app_tokens, async_save_app_tokens
from .config_flow_errors import app_error_key
from .config_flow_progress import _ProgressSteps
from .config_flow_schemas import APP_SCHEMA, EMPTY_SCHEMA, SHARE_SCHEMA, _share_in_range
from .config_flow_text import format_count
from .const import CONF_APP_EMAIL, CONF_APP_PASSWORD, CONF_DAILY_SHARE, DEFAULT_DAILY_SHARE
from .help_links import help_placeholders


class ArtFrameOptionsFlow(_ProgressSteps, OptionsFlow):
    """App account connect, change or disconnect, and the daily request share."""

    def __init__(self) -> None:
        """Start with no pending login."""
        self._login: dict[str, str] = {}
        self._tokens: dict[str, Any] = {}

    @callback
    def async_remove(self) -> None:
        """Stop a running login check when the dialog is closed."""
        self._cancel()

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> Any:
        """Menu: what to change. The description shows the current settings."""
        current = self.config_entry.options
        share = int(current.get(CONF_DAILY_SHARE, DEFAULT_DAILY_SHARE))
        placeholders = {
            **help_placeholders(self.hass.config.language),
            # The menu sentence comes in the viewer's language but the number is filled here, so
            # it uses the grouping every language's copy shares: a narrow no-break space.
            "daily_share": format_count(share),
            "app_email": str(current.get(CONF_APP_EMAIL, "")),
        }
        if current.get(CONF_APP_EMAIL):
            return self.async_show_menu(
                step_id="init_app",
                menu_options=["app_login", "app_disconnect", "daily_share"],
                description_placeholders=placeholders,
            )
        return self.async_show_menu(
            step_id="init",
            menu_options=["app_login", "daily_share"],
            description_placeholders=placeholders,
        )

    async def async_step_init_app(self, user_input: dict[str, Any] | None = None) -> Any:
        """Show the menu used while an app account is connected (only its copy differs)."""
        return await self.async_step_init()

    def _save(self, **changes: Any) -> Any:
        options = {**self.config_entry.options, **changes}
        return self.async_create_entry(data={k: v for k, v in options.items() if v is not None})

    async def async_step_daily_share(self, user_input: dict[str, Any] | None = None) -> Any:
        """How many of the account's daily requests this integration may use."""
        current = self.config_entry.options.get(CONF_DAILY_SHARE, DEFAULT_DAILY_SHARE)
        errors: dict[str, str] = {}
        if user_input is not None:
            current = user_input[CONF_DAILY_SHARE]
            if _share_in_range(current):
                return self._save(**{CONF_DAILY_SHARE: int(current)})
            errors[CONF_DAILY_SHARE] = "share_out_of_range"
        return self.async_show_form(
            step_id="daily_share",
            data_schema=self.add_suggested_values_to_schema(
                SHARE_SCHEMA, {CONF_DAILY_SHARE: current}
            ),
            errors=errors,
            description_placeholders=help_placeholders(self.hass.config.language),
        )

    async def async_step_app_login(self, user_input: dict[str, Any] | None = None) -> Any:
        """Connect or change the app account; tested live before it is saved."""
        if user_input is not None:
            self._login = {
                CONF_APP_EMAIL: str(user_input[CONF_APP_EMAIL]).strip(),
                CONF_APP_PASSWORD: str(user_input[CONF_APP_PASSWORD]),
            }
            return await self.async_step_app_connect()
        email = self._login.get(CONF_APP_EMAIL) or self.config_entry.options.get(CONF_APP_EMAIL, "")
        return self.async_show_form(
            step_id="app_login",
            data_schema=self.add_suggested_values_to_schema(APP_SCHEMA, {CONF_APP_EMAIL: email}),
            errors=self._take_errors(),
            description_placeholders=self._placeholders(),
        )

    async def async_step_app_connect(self, user_input: dict[str, Any] | None = None) -> Any:
        """Progress: one app login with the new values."""
        task = self._start(
            lambda: async_app_login(
                self.hass, self._login[CONF_APP_EMAIL], self._login[CONF_APP_PASSWORD]
            )
        )
        if not task.done():
            return self.async_show_progress(
                step_id="app_connect", progress_action="app_connecting", progress_task=task
            )
        ok, tokens = self._finish(app_error_key)
        if ok:
            self._tokens = tokens
        return self.async_show_progress_done(next_step_id="app_save" if ok else "app_login")

    async def async_step_app_save(self, user_input: dict[str, Any] | None = None) -> Any:
        """Save the tested app login: the email only, the tokens are already stored."""
        email = self._login[CONF_APP_EMAIL]
        # Stored only now: an abandoned dialog keeps the tokens of the account in use.
        await async_save_app_tokens(self.hass, email, self._tokens)
        if email == self.config_entry.options.get(CONF_APP_EMAIL):
            # Same email, new tokens: the update listener sees no change, so reload here.
            self.hass.config_entries.async_schedule_reload(self.config_entry.entry_id)
        return self._save(**{CONF_APP_EMAIL: email, CONF_APP_PASSWORD: None})

    async def async_step_app_disconnect(self, user_input: dict[str, Any] | None = None) -> Any:
        """Confirm, then forget the app account."""
        if user_input is not None:
            await async_remove_app_tokens(self.hass)
            return self._save(**{CONF_APP_EMAIL: None, CONF_APP_PASSWORD: None})
        return self.async_show_form(
            step_id="app_disconnect",
            data_schema=EMPTY_SCHEMA,
            description_placeholders={
                **help_placeholders(self.hass.config.language),
                "app_email": str(self.config_entry.options.get(CONF_APP_EMAIL, "")),
            },
        )
