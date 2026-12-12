"""Temporary show and restore timer of a delivery queue."""

from __future__ import annotations

from datetime import datetime, timedelta
import logging
from typing import TYPE_CHECKING

from homeassistant.core import CALLBACK_TYPE
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.event import async_call_later
from homeassistant.util import dt as dt_util

from .const import PRIORITY_MANUAL
from .library import LibraryError
from .models import Delivery, FrameInfo, log_id

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant

    from .coordinator import FrameCoordinator

_LOGGER = logging.getLogger(__name__)

SOURCE_SCHEDULE = "schedule"
SOURCE_RESTORE = "restore"


class RestoreMixin:
    """Remembers the image before a temporary show and restores it when the time is up."""

    _hass: HomeAssistant
    _coordinator: FrameCoordinator
    _deliveries: dict[str, Delivery]
    _restore_token: dict[str, str | None] | None
    _restore_unsub: CALLBACK_TYPE | None
    frame: FrameInfo

    if TYPE_CHECKING:

        async def _save(self) -> None: ...

        async def restore(self) -> Delivery | None:
            """Restore the previous image."""
            ...

    def _manual_choice_pending(self) -> bool:
        """Return True while a manual choice that ends a temporary show is still on its way."""
        return any(
            not d.phase.is_final
            and d.priority >= PRIORITY_MANUAL
            and not d.temporary_seconds
            and d.source != SOURCE_RESTORE
            for d in self._deliveries.values()
        )

    def _after_shown(self, delivery: Delivery, previous: str | None) -> None:
        if delivery.temporary_seconds and self._manual_choice_pending():
            # A manual choice submitted while this show was on its way already replaced it.
            self._clear_restore()
        elif delivery.temporary_seconds:
            if self._restore_token is None and previous and previous != delivery.image_id:
                self._restore_token = {"image_id": previous, "due": "", "shown_key": None}
            if self._restore_token is not None:
                reported = self._coordinator.data.reported if self._coordinator.data else None
                self._restore_token["shown_key"] = reported.object_key if reported else None
                due = dt_util.utcnow() + timedelta(seconds=delivery.temporary_seconds)
                self._restore_token["due"] = due.isoformat()
                self._arm_restore(due)
        elif delivery.priority >= PRIORITY_MANUAL or delivery.source == SOURCE_RESTORE:
            # A later manual choice invalidates the restore token.
            self._clear_restore()

    def _clear_timer(self) -> None:
        if self._restore_unsub is not None:
            self._restore_unsub()
            self._restore_unsub = None

    def _clear_restore(self) -> None:
        self._clear_timer()
        self._restore_token = None

    def _arm_restore(self, due: datetime) -> None:
        self._clear_timer()
        delay = max((due - dt_util.utcnow()).total_seconds(), 0)
        self._restore_unsub = async_call_later(self._hass, delay, self._restore_due)

    async def _restore_due(self, _now: datetime) -> None:
        self._restore_unsub = None
        token = self._restore_token
        if token is not None and self._manual_choice_pending():
            # A newer manual choice is still uploading or confirming: never restore over it.
            self._clear_restore()
            await self._save()
            return
        if token is not None and token.get("shown_key"):
            status = await self._coordinator.poll()
            if (
                status is not None
                and status.reported is not None
                and status.reported.object_key != token["shown_key"]
            ):
                # Somebody else changed the frame since: never restore over a newer choice.
                # A frame that reports nothing (or a failed poll) is no such sign: restore
                # (MATRIX-delivery-1).
                self._clear_restore()
                await self._save()
                return
        try:
            await self.restore()
        except (ServiceValidationError, LibraryError) as err:
            _LOGGER.warning(
                "Could not restore the previous image on %s: %s", log_id(self.frame.device_id), err
            )
