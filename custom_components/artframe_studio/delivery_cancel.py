"""Cancelling a delivery that has not started uploading."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from .delivery_expiry import PRE_UPLOAD
from .models import Delivery, DeliveryPhase


class Cancelled(Exception):
    """The delivery was cancelled before the upload started."""


class CancelMixin:
    """The user's (or the scheduler's) cancel and the checkpoints where the worker obeys it."""

    _deliveries: dict[str, Delivery]
    _ctx: dict[str, dict[str, Any]]
    _current_id: str | None

    if TYPE_CHECKING:

        async def _save(self) -> None: ...

        async def _finish(
            self, delivery: Delivery, phase: DeliveryPhase, error: str | None = None
        ) -> None: ...

    async def cancel(self, delivery_id: str, *, error: str = "cancelled") -> bool:
        """Cancel a delivery that has not started uploading. Return True when it will stop.

        `error` is the reason recorded on the cancelled delivery ("asleep" when the scheduler
        undoes it as the frame falls asleep).
        """
        delivery = self._deliveries.get(delivery_id)
        if delivery is None or delivery.phase not in PRE_UPLOAD:
            return False
        if delivery.phase is DeliveryPhase.QUEUED and delivery_id != self._current_id:
            await self._finish(delivery, DeliveryPhase.CANCELLED, error)
        else:
            # The worker already holds it (its stored phase stays queued while it reads the
            # picture), so it stops at its next checkpoint with the reason given here. Saved
            # before the answer: a restart before then must not resume it.
            self._ctx[delivery_id]["cancel"] = error
            await self._save()
        return True

    def _checkpoint(self, delivery: Delivery) -> None:
        if self._ctx[delivery.id].get("cancel"):
            raise Cancelled

    def _cancel_reason(self, delivery: Delivery) -> str:
        """Return the reason saved with the cancel (a mark an older version saved is True)."""
        reason = self._ctx[delivery.id].get("cancel")
        return reason if isinstance(reason, str) else "cancelled"
