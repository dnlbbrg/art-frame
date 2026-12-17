"""Temporary show and restore timer of a delivery queue."""

from __future__ import annotations

from dataclasses import replace
from datetime import datetime, timedelta
import logging
from typing import TYPE_CHECKING, Any

from homeassistant.core import CALLBACK_TYPE
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.event import async_call_later
from homeassistant.util import dt as dt_util

from .api.errors import ApiLimitError
from .const import (
    DOMAIN,
    PRIORITY_MANUAL,
    REPLACED_POLLS,
    RESTORE_RECHECK_SECONDS,
    RESTORE_RETRIES,
    RESTORE_RETRY_SECONDS,
)
from .frame_sync_copy import FrameSyncError
from .library_errors import LibraryError
from .models import Delivery, DeliveryPhase, FrameInfo, log_id

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant

    from .coordinator import FrameCoordinator
    from .frame_sync import FrameSync

_LOGGER = logging.getLogger(__name__)

SOURCE_SCHEDULE = "schedule"
SOURCE_RESTORE = "restore"
# The shown picture sent again after the frame turned between portrait and landscape.
SOURCE_TURN = "turn"

# A delivery that ended after its upload reached the frame: its fit is the one the frame shows.
_REACHED_FRAME = (DeliveryPhase.SHOWN, DeliveryPhase.UNCONFIRMED, DeliveryPhase.REPLACED)


class RestoreMixin:
    """Remembers the image before a temporary show and restores it when the time is up.

    One token, no stack: a second temporary show keeps the picture the first one replaced.
    The token lives until the restore delivery ended, so a failed restore is tried again.
    """

    _hass: HomeAssistant
    _coordinator: FrameCoordinator
    _deliveries: dict[str, Delivery]
    _ctx: dict[str, dict[str, Any]]
    _shown_image_id: str | None
    _shown_fit: str
    _closed: bool
    _restore_token: dict[str, Any] | None
    _restore_unsub: CALLBACK_TYPE | None
    frame: FrameInfo
    sync: FrameSync

    if TYPE_CHECKING:

        async def _save(self) -> None: ...

        async def submit(
            self, image_id: str, *, fit: Any = ..., priority: int, source: str
        ) -> Delivery:
            """Queue an image for this frame."""
            ...

    def repoint_image(self, old: str, new: str) -> None:
        """Point the ended deliveries, the shown picture and the restore token at ``new``.

        A merge moves a duplicate (``old``) into its keeper. Never an active delivery: those pin
        their picture, so the merge leaves it alone. Synchronous on purpose, no await between
        reading and writing, so it cannot interleave with a step of this queue.

        shortcut: not saved here, the next regular save writes it; a restart before that reads the
        old id, a restore token then finds its picture in the trash and drops itself. Save here
        when merges become frequent.
        """
        for delivery_id, delivery in list(self._deliveries.items()):
            if delivery.image_id == old and delivery.phase.is_final:
                self._deliveries[delivery_id] = replace(delivery, image_id=new)
        if self._shown_image_id == old:
            self._shown_image_id = new
        if self._restore_token is not None and self._restore_token.get("image_id") == old:
            self._restore_token["image_id"] = new

    def temporary(self) -> tuple[datetime, str] | None:
        """Return when a running temporary show ends and the image it restores.

        None once the restore is on its way or waits for another try: the show is over then.
        """
        token = self._restore_token
        if token is None or not token.get("due") or not token.get("image_id"):
            return None
        if token.get("tries") or self._restore_delivery() is not None:
            return None
        return datetime.fromisoformat(str(token["due"])), str(token["image_id"])

    def _ensure_open(self) -> None:
        """Refuse work on a queue that was unloaded: a new one owns the frame now."""
        if self._closed:
            raise ServiceValidationError(translation_domain=DOMAIN, translation_key="not_loaded")

    def _live_temporary(self) -> bool:
        """Return True while a temporary show is still on its way to the frame."""
        return any(not d.phase.is_final and d.temporary_seconds for d in self._deliveries.values())

    def _restore_delivery(self) -> Delivery | None:
        """Return the restore delivery that has not ended yet."""
        return next(
            (
                d
                for d in self._deliveries.values()
                if d.source == SOURCE_RESTORE and not d.temporary_seconds and not d.phase.is_final
            ),
            None,
        )

    def _manual_choice_pending(self) -> bool:
        """Return True while a manual choice that ends a temporary show is still on its way."""
        return any(
            not d.phase.is_final
            and d.priority >= PRIORITY_MANUAL
            and not d.temporary_seconds
            and d.source != SOURCE_RESTORE
            for d in self._deliveries.values()
        )

    def _fit_of(self, image_id: str) -> str:
        """Return the fit the frame got that picture with: the user's choice is part of it."""
        if image_id == self._shown_image_id:
            return self._shown_fit
        sent = [d for d in self._deliveries.values() if d.image_id == image_id]
        reached = [d for d in sent if d.phase in _REACHED_FRAME]
        return max(reached, key=lambda d: d.updated_at).fit if reached else "cover"

    async def _remember_previous(self, delivery: Delivery) -> None:
        """Note the picture the frame shows before a temporary show replaces it.

        The library copy of what the frame reports wins over the last picture this queue
        delivered: the frame may have been changed in the app or rotated by itself since.
        """
        if not delivery.temporary_seconds or self._restore_token is not None:
            return
        key = self._coordinator.cached_key
        image_id = self.sync.image_for_key(key)
        if image_id is None and key is not None:
            # The copy of a new report is made in the background: finish it now (no request).
            try:
                await self.sync.import_current()
            except FrameSyncError as err:
                # The show goes on: the last picture this queue delivered is the fallback.
                _LOGGER.warning(
                    "Could not keep the picture of %s: %s", log_id(self.frame.device_id), err
                )
            image_id = self.sync.image_for_key(key)
        if image_id is not None:
            self._ctx[delivery.id].update(previous=image_id, previous_fit=self._fit_of(image_id))

    def _after_shown(self, delivery: Delivery) -> None:
        # Called before the queue notes this delivery as the one shown: those still hold the last.
        if delivery.temporary_seconds and self._manual_choice_pending():
            # A manual choice submitted while this show was on its way already replaced it.
            self._clear_restore()
        elif delivery.temporary_seconds:
            noted = self._ctx.get(delivery.id, {})
            previous = noted.get("previous") or self._shown_image_id
            if self._restore_token is None and previous and previous != delivery.image_id:
                fit = noted["previous_fit"] if noted.get("previous") else self._shown_fit
                self._restore_token = {
                    "image_id": previous,
                    "fit": fit,
                    "due": "",
                    "shown_key": None,
                }
            if (token := self._restore_token) is not None:
                reported = self._coordinator.data.reported if self._coordinator.data else None
                token["shown_key"] = reported.object_key if reported else None
                token["strays"] = token["tries"] = 0
                due = dt_util.utcnow() + timedelta(seconds=delivery.temporary_seconds)
                token["due"] = due.isoformat()
                self._arm_restore(due)
        elif delivery.source == SOURCE_TURN:
            # The same picture in another shape: a temporary show goes on with the key now reported.
            if (token := self._restore_token) is not None:
                reported = self._coordinator.data.reported if self._coordinator.data else None
                token["shown_key"] = reported.object_key if reported else None
        elif delivery.priority >= PRIORITY_MANUAL or delivery.source == SOURCE_RESTORE:
            # A later manual choice invalidates the restore token.
            self._clear_restore()

    def _after_ended(self, delivery: Delivery) -> None:
        """React to a delivery that ended failed, cancelled, expired or unconfirmed."""
        token = self._restore_token
        if token is None:
            return
        if delivery.source == SOURCE_RESTORE and not delivery.temporary_seconds:
            if delivery.phase in (DeliveryPhase.FAILED, DeliveryPhase.EXPIRED):
                self._retry_restore(token, delivery)
            else:
                self._clear_restore()
        elif delivery.source == SOURCE_TURN:
            if delivery.phase is DeliveryPhase.UNCONFIRMED:
                token["shown_key"] = None
        elif delivery.temporary_seconds:
            if delivery.phase is DeliveryPhase.UNCONFIRMED:
                # The frame may already show it: the old key must not read as somebody else.
                token["shown_key"] = None
            if not self._live_temporary() and self._past_due(token):
                # The timer fired while this show was on its way and left the token alone.
                self._arm_restore(dt_util.utcnow())

    def _retry_restore(self, token: dict[str, Any], delivery: Delivery) -> None:
        """Try a restore that failed again later, a bounded number of times."""
        token["tries"] = token.get("tries", 0) + 1
        if token["tries"] > RESTORE_RETRIES:
            _LOGGER.warning(
                "Giving up to restore the previous image on %s", log_id(self.frame.device_id)
            )
            self._clear_restore()
            return
        wait = max(RESTORE_RETRY_SECONDS, self._ctx.get(delivery.id, {}).get("retry_after") or 0)
        self._arm_restore(dt_util.utcnow() + timedelta(seconds=wait))

    def _note_retry_after(self, delivery: Delivery, err: Exception) -> None:
        """Keep how long the cloud asked for quiet, for the next try of a failed restore."""
        if isinstance(err, ApiLimitError) and delivery.id in self._ctx:
            self._ctx[delivery.id]["retry_after"] = err.retry_after

    @staticmethod
    def _past_due(token: dict[str, Any]) -> bool:
        return bool(token.get("due")) and datetime.fromisoformat(token["due"]) <= dt_util.utcnow()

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

    def _load_restore(self, token: dict[str, Any]) -> None:
        """Take over the persisted token (an older store has no fit and no counters)."""
        self._restore_token = {
            "image_id": token["image_id"],
            "fit": token.get("fit", "cover"),
            "due": token["due"],
            "shown_key": token.get("shown_key"),
            "strays": token.get("strays", 0),
            "tries": token.get("tries", 0),
        }
        self._arm_restore(datetime.fromisoformat(token["due"]))

    async def restore(self) -> Delivery | None:
        """Show the image from before the last temporary show, if that is still wanted.

        The token stays until the restore delivery ended. A restore already on its way is
        returned, never sent twice.
        """
        token = self._restore_token
        if token is None:
            return None
        if (pending := self._restore_delivery()) is not None:
            return pending
        self._ensure_open()
        self._clear_timer()
        try:
            return await self.submit(
                str(token["image_id"]),
                fit=token.get("fit", "cover"),
                priority=PRIORITY_MANUAL,
                source=SOURCE_RESTORE,
            )
        except LibraryError as err:
            await self._drop_restore()
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="image_not_found"
            ) from err
        except ServiceValidationError as err:
            if err.translation_key == "image_in_trash":
                await self._drop_restore()
            raise

    async def _drop_restore(self) -> None:
        """Forget a restore whose picture is gone: no restore button and no retry either."""
        self._clear_restore()
        await self._save()

    async def _restore_due(self, _now: datetime) -> None:
        self._restore_unsub = None
        token = self._restore_token
        if token is None or self._closed or self._live_temporary():
            # A temporary show still on its way sets the time again when it ends.
            return
        if self._manual_choice_pending():
            # A newer manual choice is still uploading or confirming: never restore over it.
            self._clear_restore()
            await self._save()
            return
        if token.get("shown_key") and not token.get("tries"):
            status = await self._coordinator.poll()
            if (
                self._closed
                or self._restore_token is not token
                or self._live_temporary()
                or not self._past_due(token)
            ):
                return
            if (
                status is not None
                and status.reported is not None
                and status.reported.object_key != token["shown_key"]
            ):
                # Other content: somebody else changed the frame since. One stray report is no
                # proof (Gen 1 points at another album picture for a poll): look again soon.
                # A frame that reports nothing (or a failed poll) is no such sign: restore.
                token["strays"] = token.get("strays", 0) + 1
                if token["strays"] >= REPLACED_POLLS:
                    self._clear_restore()
                else:
                    self._arm_restore(dt_util.utcnow() + timedelta(seconds=RESTORE_RECHECK_SECONDS))
                await self._save()
                return
            token["strays"] = 0
        try:
            await self.restore()
        except (ServiceValidationError, LibraryError) as err:
            _LOGGER.warning(
                "Could not restore the previous image on %s: %s", log_id(self.frame.device_id), err
            )
