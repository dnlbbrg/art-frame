"""Translated error keys of the config flow."""

from __future__ import annotations

from .api.errors import (
    ApiAuthError,
    ApiBudgetError,
    ApiClockSkewError,
    ApiError,
    ApiLimitError,
    ApiTwoFactorError,
)


def openapi_error_key(err: BaseException) -> str:
    """Map an error of the token check to its translated error key."""
    if isinstance(err, ApiClockSkewError):
        return "clock_skew"
    if isinstance(err, ApiAuthError):
        return "invalid_auth"
    if isinstance(err, ApiLimitError) and err.cause != "429":
        # A 401 for a token that worked recently: the account limit, not a bad token.
        return "account_limit"
    if isinstance(err, ApiBudgetError):
        return "rate_limited"
    if isinstance(err, ApiError):
        return "cannot_connect"
    return "unknown"


def app_error_key(err: BaseException) -> str:
    """Map an error of the app login to its translated error key."""
    if isinstance(err, ApiTwoFactorError):
        return "app_two_factor"
    if isinstance(err, ApiAuthError):
        return "app_invalid_auth"
    if isinstance(err, ApiError):
        return "app_cannot_connect"
    return "unknown"


# The app reauth form has one field and no "finish without it": two errors read differently there.
REAUTH_APP_ERRORS = {
    "app_two_factor": "reauth_app_two_factor",
    "app_cannot_connect": "reauth_app_cannot_connect",
}
