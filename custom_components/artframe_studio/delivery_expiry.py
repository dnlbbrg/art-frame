"""Deliveries that must not run any more: expired ones and ones cancelled before a restart."""

from __future__ import annotations

from dataclasses import replace
from datetime import timedelta
from typing import TYPE_CHECKING, Any

from homeassistant.util import dt as dt_util

from .const import DELIVERY_EXPIRY_MINUTES
from .models import Delivery, DeliveryPhase

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant

    from .library import Library

PRE_UPLOAD = frozenset(
    {
        DeliveryPhase.QUEUED,
        DeliveryPhase.PREPARING,
        DeliveryPhase.BACKING_UP,
        DeliveryPhase.EVICTING,
    }
)


class ExpiryMixin:
    """Ends deliveries that waited too long or were cancelled while a restart came."""

    _hass: HomeAssistant
    _library: Library
    _deliveries: dict[str, Delivery]
    _ctx: dict[str, dict[str, Any]]
    _current_id: str | None

    if TYPE_CHECKING:

        async def _save(self) -> None: ...

        def _notify(self, delivery: Delivery) -> None: ...

        def _fire_finished(self, delivery: Delivery) -> None: ...

        def _after_ended(self, delivery: Delivery) -> None: ...

        async def _finish(
            self, delivery: Delivery, phase: DeliveryPhase, error: str | None = None
        ) -> None: ...

    async def _expire_stale(self) -> None:
        limit = dt_util.utcnow() - timedelta(minutes=DELIVERY_EXPIRY_MINUTES)
        expired: list[Delivery] = []
        for delivery in list(self._deliveries.values()):
            if delivery.phase not in PRE_UPLOAD or delivery.created_at >= limit:
                continue
            ctx = self._ctx.get(delivery.id, {})
            # A delivery that already sent its upload is reconciled, never expired.
            if (
                delivery.id != self._current_id
                and not ctx.get("upload_sent")
                and not ctx.get("confirming")
            ):
                self._deliveries[delivery.id] = replace(
                    delivery,
                    phase=DeliveryPhase.EXPIRED,
                    updated_at=dt_util.utcnow(),
                    error="expired",
                )
                self._library.unpin(delivery.image_id, delivery.id)
                expired.append(self._deliveries[delivery.id])
                self._after_ended(self._deliveries[delivery.id])
        if not expired:
            return
        # Persist the expiry before listeners and automations react to it (D:303).
        await self._save()
        for delivery in expired:
            self._notify(delivery)
            self._fire_finished(delivery)

    async def _finish_cancelled(self) -> None:
        """End what the user cancelled while it was running and a restart cut off.

        The mark is saved by ``cancel``; without this the delivery would resume first in the
        queue and send the picture that was reported as cancelled.
        """
        for delivery in list(self._deliveries.values()):
            ctx = self._ctx.get(delivery.id, {})
            if (
                ctx.get("cancel")
                and delivery.phase in PRE_UPLOAD
                and not ctx.get("upload_sent")
                and not ctx.get("confirming")
            ):
                await self._finish(delivery, DeliveryPhase.CANCELLED, "cancelled")
