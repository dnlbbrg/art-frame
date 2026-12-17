"""Errors of the library."""

from __future__ import annotations

from homeassistant.exceptions import HomeAssistantError


class LibraryError(HomeAssistantError):
    """A library operation was refused or the image does not exist."""


class AlbumNotFoundError(LibraryError):
    """An image was added to an album that does not exist (any more)."""


class DiskFullError(LibraryError):
    """Storing the image would leave less than DISK_RESERVE_BYTES free on the server."""


class EditConflictError(LibraryError):
    """Someone saved the image's recipe since the editor loaded it."""
