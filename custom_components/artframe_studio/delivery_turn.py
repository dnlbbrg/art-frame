"""A frame turned between portrait and landscape gets its shown picture again in the new shape."""

from __future__ import annotations

from datetime import datetime
import logging
from typing import TYPE_CHECKING, Any

from homeassistant.core import CALLBACK_TYPE, HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.event import async_call_later

from .const import FRAME_IMPORT_SOURCE, PRIORITY_SCHEDULE, TURN_SETTLE_SECONDS
from .delivery_restore import SOURCE_TURN
from .library_errors import LibraryError
from .models import Delivery, FrameInfo, Orientation, log_id, orientation_of

if TYPE_CHECKING:
    from .library import Library
    from .models import LibraryImage

_LOGGER = logging.getLogger(__name__)


class TurnMixin:
    """Notes turns of the frame and sends the shown picture again once they settled.

    The variant of a delivery is made for the mounting the frame had at that moment. A turn
    between portrait and landscape after that leaves the frame with a picture in the wrong
    shape, so the queue sends the library picture it shows once more, with the fit it had.
    Several quick turns count once; a turn back to where it started sends nothing.
    """

    _hass: HomeAssistant
    _library: Library
    _deliveries: dict[str, Delivery]
    _ctx: dict[str, dict[str, Any]]
    _shown_image_id: str | None
    _shown_fit: str
    # The mounting the shown picture's variant was made for; None when stored before it was noted.
    _shown_mounting: int | None
    _closed: bool
    # The mounting before the first turn not yet settled, the fallback for an unnoted shown one.
    _turn_from: int | None
    _turn_unsub: CALLBACK_TYPE | None
    _turn_waiting: bool
    frame: FrameInfo

    if TYPE_CHECKING:

        async def _set(self, delivery: Delivery, **changes: Any) -> Delivery: ...

        async def submit(
            self, image_id: str, *, fit: Any = ..., priority: int, source: str
        ) -> Delivery:
            """Queue an image for this frame."""
            ...

    def note_turn(self, before: int) -> None:
        """Remember a turn from ``before``; the picture follows when the turns settled."""
        if self._turn_from is None:
            self._turn_from = before
        self._clear_turn_timer()
        self._turn_unsub = async_call_later(self._hass, TURN_SETTLE_SECONDS, self._turn_due)

    def turn_resend(self) -> Orientation | None:
        """Return the shape the shown picture is queued to go out in again, None when nothing is."""
        if (self._turn_unsub is None and not self._turn_waiting) or self._turn_image() is None:
            return None
        return orientation_of(self.frame.mounting)

    def _clear_turn_timer(self) -> None:
        if self._turn_unsub is not None:
            self._turn_unsub()
            self._turn_unsub = None

    def _turn_image(self) -> str | None:
        """Return the library picture to send again, None when the frame shows the right shape."""
        image_id = self._shown_image_id
        made_for = self._shown_mounting if self._shown_mounting is not None else self._turn_from
        if image_id is None or made_for is None:
            return None
        if orientation_of(made_for) == orientation_of(self.frame.mounting):
            return None
        try:
            image = self._library.image(image_id)
        except LibraryError:
            return None
        # A copy of what the frame held has no original to make another shape from.
        if image.trashed_at is not None or image.source == FRAME_IMPORT_SOURCE:
            return None
        return image_id

    async def _turn_due(self, _now: datetime) -> None:
        self._turn_unsub = None
        self._turn_waiting = True
        # A delivery on its way carries the new shape or is judged when it ended: the worker asks
        # again once nothing is pending.
        if not any(not d.phase.is_final for d in self._deliveries.values()):
            await self._resend_turned()

    async def _resend_turned(self) -> bool:
        """Queue the shown picture again when the turn left it in the wrong shape.

        Return True when a delivery was queued.
        """
        if not self._turn_waiting or self._closed:
            return False
        self._turn_waiting = False
        image_id = self._turn_image()
        self._turn_from = None
        if image_id is None:
            return False
        try:
            await self.submit(
                image_id, fit=self._shown_fit, priority=PRIORITY_SCHEDULE, source=SOURCE_TURN
            )
        except (ServiceValidationError, LibraryError) as err:
            _LOGGER.debug(
                "No picture sent again after turning %s: %s", log_id(self.frame.device_id), err
            )
            return False
        return True

    async def _remake_for_turn(
        self, delivery: Delivery, image: LibraryImage, variant: bytes
    ) -> tuple[Delivery, bytes]:
        """Make the variant again while the frame was turned since it was made."""
        while self._ctx[delivery.id].get("mounting") != self.frame.mounting:
            frame = self.frame
            key, variant = await self._library.variant(image, frame, delivery.fit)
            delivery = await self._set(delivery, variant_key=key, ctx={"mounting": frame.mounting})
        return delivery, variant
