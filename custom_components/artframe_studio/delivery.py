"""Per-frame delivery queue: one image at a time, honest about what really happened.

Every phase change is persisted before the side effect it announces, so a restart
reconciles through status and album instead of replaying a command blindly.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from dataclasses import replace
from datetime import datetime, timedelta
import logging
import math
import random
import re
from typing import TYPE_CHECKING, Any, Literal
import uuid

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .api.errors import (
    ApiAuthError,
    ApiBudgetError,
    ApiError,
    ApiPayloadTooLargeError,
    ApiUnavailableError,
    FrameFullError,
)
from .capabilities import reported_may_lag
from .const import (
    ALBUM_FRESHNESS_SECONDS,
    CONFIRM_DEADLINE_SECONDS,
    CONFIRM_JITTER,
    CONFIRM_POLL_TIMEOUT_SECONDS,
    CONFIRM_SCHEDULE,
    CONFIRM_STEP_TIMEOUT_SECONDS,
    DELIVERY_EXPIRY_MINUTES,
    DOMAIN,
    EVENT_DELIVERY_FINISHED,
    EVENT_IMAGE_SHOWN,
    FRAME_ALBUM_LIMIT,
    HISTORY_LENGTH,
    PRIORITY_MANUAL,
    WAKE_WAIT_CAP_SECONDS,
)
from .coordinator import fetch_bytes
from .delivery_restore import SOURCE_RESTORE, SOURCE_SCHEDULE, RestoreMixin
from .frame_sync import DiskFullSyncError, FrameSync, FrameSyncError
from .imaging import InvalidImageError, VariantTooLargeError, matching_turn
from .library import LibraryError
from .models import (
    AlbumEntry,
    Capability,
    Delivery,
    DeliveryPhase,
    FrameInfo,
    FrameStatus,
    stored_dict,
)
from .repairs import async_clear_frame_full, async_raise_frame_full
from .storage import VersionedStore

if TYPE_CHECKING:
    from homeassistant.config_entries import ConfigEntry

    from .api.app import AppClient
    from .api.openapi import OpenApiClient
    from .coordinator import FrameCoordinator
    from .library import Library

_LOGGER = logging.getLogger(__name__)

# One warning per frame about a mounting that differs from the app's, at most this often.
TURN_WARNING_INTERVAL = timedelta(hours=1)
# REPLACED needs this many polls in a row that showed other content.
REPLACED_POLLS = 2

# Finished deliveries whose bytes are in the frame's album (UNCONFIRMED and REPLACED only
# end after the upload was sent).
_UPLOADED_PHASES = frozenset(
    {DeliveryPhase.SHOWN, DeliveryPhase.UNCONFIRMED, DeliveryPhase.REPLACED}
)

_PRE_UPLOAD = frozenset(
    {
        DeliveryPhase.QUEUED,
        DeliveryPhase.PREPARING,
        DeliveryPhase.BACKING_UP,
        DeliveryPhase.EVICTING,
    }
)


async def _sleep(seconds: float) -> None:
    """Wait between confirmation polls (a module level hook so tests can skip it)."""
    await asyncio.sleep(seconds)


async def _wait_refresh(refreshed: asyncio.Event, seconds: float) -> bool:
    """Wait for the coordinator's next regular refresh (a hook so tests can skip it).

    Return False when ``seconds`` passed without one. Costs no request: it only listens.
    """
    try:
        async with asyncio.timeout(seconds):
            await refreshed.wait()
    except TimeoutError:
        return False
    return True


def wake_wait_end(started: datetime, rhythm: tuple[datetime, int] | None) -> datetime:
    """Return when a parked delivery gives up: the first wake after ``started`` plus one rhythm.

    Without a rhythm, and never later than that, WAKE_WAIT_CAP_SECONDS after ``started``. The
    result is frozen on the delivery (``wait_until``) when the wait starts; the panel reads that.
    """
    cap = started + timedelta(seconds=WAKE_WAIT_CAP_SECONDS)
    if rhythm is None:
        return cap
    last, every = rhythm
    if last >= started:
        first = last
    else:
        first = last + timedelta(
            seconds=every * math.ceil((started - last).total_seconds() / every)
        )
    return min(cap, first + timedelta(seconds=every))


class _Cancelled(Exception):
    """The delivery was cancelled before the upload started."""


class _BackupError(ApiError):
    """A frame image could not be copied into the library, so nothing may be deleted."""


class _DiskFullBackupError(_BackupError):
    """The server is below its disk reserve, so the frame backup and the delivery stop."""


class DeliveryQueue(RestoreMixin):
    """Serial queue that brings library images to one frame and confirms them."""

    # PLR0917: built in one place (setup) with named collaborators.
    def __init__(  # noqa: PLR0917
        self,
        hass: HomeAssistant,
        entry: ConfigEntry | None,
        frame: FrameInfo,
        coordinator: FrameCoordinator,
        openapi: OpenApiClient,
        app: AppClient | None,
        library: Library,
        sync: FrameSync | None = None,
    ) -> None:
        """Create the queue; call ``resume_after_restart`` once to load and reconcile.

        ``sync`` keeps the map of album entries already copied into the library; without
        one the queue makes its own (tests, a frame without a sync).
        """
        self._hass = hass
        self._entry = entry
        self.frame = frame
        self._coordinator = coordinator
        self._openapi = openapi
        self._app = app
        self._library = library
        slug = re.sub(r"[^a-z0-9]+", "_", frame.device_id.lower())
        self._store: Store[dict[str, Any]] = VersionedStore(
            hass, f"deliveries_{slug}", atomic_writes=True
        )
        self._deliveries: dict[str, Delivery] = {}
        self._ctx: dict[str, dict[str, Any]] = {}
        # Owns the album entry -> library image map, so a repeated backup downloads nothing twice.
        self.sync = sync or FrameSync(hass, coordinator, library, app)
        self.sync.queue = self
        self._shown_image_id: str | None = None
        self._restore_token: dict[str, str | None] | None = None
        self._restore_unsub: CALLBACK_TYPE | None = None
        self._current_id: str | None = None
        self._cancel_requested: set[str] = set()
        self._worker: asyncio.Task[None] | None = None
        self._listeners: list[Callable[[Delivery], None]] = []
        self._album_listed_at: datetime | None = None
        # Set by a regular status refresh and by a newer delivery, so a parked wait looks again.
        self._woken = asyncio.Event()
        # Late reconciliation (a frame that joins rotation): the listener and the last look.
        self._late_unsub: CALLBACK_TYPE | None = None
        self._late_seen: tuple[str, str] | None = None
        self._late_task: asyncio.Task[None] | None = None
        self._turn_warned: datetime | None = None

    # ------------------------------------------------------------------ public

    def current(self) -> Delivery | None:
        """Return the delivery being worked on right now."""
        return self._deliveries.get(self._current_id) if self._current_id else None

    def history(self) -> list[Delivery]:
        """Return the last deliveries, oldest first."""
        return sorted(self._deliveries.values(), key=lambda d: d.created_at)[-HISTORY_LENGTH:]

    def temporary(self) -> tuple[datetime, str] | None:
        """Return when a running temporary show ends and the image it restores."""
        token = self._restore_token
        if token is None or not token.get("due") or not token.get("image_id"):
            return None
        return datetime.fromisoformat(str(token["due"])), str(token["image_id"])

    @callback
    def async_add_listener(self, listener: Callable[[Delivery], None]) -> CALLBACK_TYPE:
        """Call ``listener`` with the new state on every delivery change."""
        self._listeners.append(listener)

        @callback
        def remove() -> None:
            if listener in self._listeners:
                self._listeners.remove(listener)

        return remove

    async def submit(
        self,
        image_id: str,
        *,
        fit: Literal["cover", "contain"] = "cover",
        priority: int,
        source: str,
        temporary_seconds: int | None = None,
    ) -> Delivery:
        """Queue an image for this frame."""
        if not self.frame.offers(Capability.UPLOAD):
            raise ServiceValidationError(
                translation_domain=DOMAIN,
                translation_key="cannot_receive",
                translation_placeholders={"frame": self.frame.name},
            )
        image = await self._library.get(image_id)
        if image.trashed_at is not None:
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="image_in_trash"
            )
        await self._expire_stale()
        for other in list(self._deliveries.values()):
            if other.phase is not DeliveryPhase.QUEUED or other.source != SOURCE_SCHEDULE:
                continue
            # A newer schedule tick replaces a pending one; a manual choice replaces all of them.
            if source == SOURCE_SCHEDULE or priority >= PRIORITY_MANUAL:
                await self._finish(other, DeliveryPhase.CANCELLED, "superseded")
        if priority >= PRIORITY_MANUAL and not temporary_seconds:
            # The choice is made at submit: a newer manual choice invalidates the restore
            # token now, so a restore that comes due while it is pending cannot override it.
            self._clear_restore()
        now = dt_util.utcnow()
        delivery = Delivery(
            id=uuid.uuid4().hex,
            device_id=self.frame.device_id,
            image_id=image_id,
            variant_key="",
            priority=priority,
            phase=DeliveryPhase.QUEUED,
            created_at=now,
            updated_at=now,
            source=source,
            fit=fit,
            temporary_seconds=temporary_seconds,
        )
        self._deliveries[delivery.id] = delivery
        self._ctx[delivery.id] = {}
        self._library.pin(image_id, delivery.id)
        await self._save()
        self._notify(delivery)
        self._ensure_worker()
        self._woken.set()
        return delivery

    async def cancel(self, delivery_id: str, *, error: str = "cancelled") -> bool:
        """Cancel a delivery that has not started uploading. Return True when it will stop.

        `error` is the reason recorded on a delivery that was still queued ("asleep" when the
        scheduler undoes it as the frame falls asleep).
        """
        delivery = self._deliveries.get(delivery_id)
        if delivery is None or delivery.phase not in _PRE_UPLOAD:
            return False
        if delivery.phase is DeliveryPhase.QUEUED:
            await self._finish(delivery, DeliveryPhase.CANCELLED, error)
        else:
            self._cancel_requested.add(delivery_id)
        return True

    async def restore(self) -> Delivery | None:
        """Show the image from before the last temporary show, if that is still wanted."""
        token = self._restore_token
        if token is None:
            return None
        self._clear_restore()
        await self._save()
        return await self.submit(
            str(token["image_id"]), priority=PRIORITY_MANUAL, source=SOURCE_RESTORE
        )

    async def resume_after_restart(self) -> None:
        """Load the persisted state and reconcile unfinished deliveries."""
        data = stored_dict(await self._store.async_load(), self._store.key)
        self._deliveries = {
            d["delivery"]["id"]: Delivery.from_dict(d["delivery"])
            for d in data.get("deliveries", [])
        }
        self._ctx = {d["delivery"]["id"]: d.get("ctx", {}) for d in data.get("deliveries", [])}
        # The album map moved into the frame sync; an older store hands it over once.
        await self.sync.async_load()
        await self.sync.adopt(data.get("imported", {}))
        self._shown_image_id = data.get("shown_image_id")
        token = data.get("restore")
        if token:
            self._restore_token = {
                "image_id": token["image_id"],
                "due": token["due"],
                "shown_key": token.get("shown_key"),
            }
            self._arm_restore(datetime.fromisoformat(token["due"]))
        await self._expire_stale()
        for delivery in self._deliveries.values():
            if not delivery.phase.is_final:
                self._library.pin(delivery.image_id, delivery.id)
        await self._save()
        # The entities were added before this load: tell them the latest delivery, or the
        # state sensor reads unknown after a restart until the next delivery changes.
        if self._deliveries:
            self._notify(max(self._deliveries.values(), key=lambda d: d.updated_at))
        if any(not d.phase.is_final for d in self._deliveries.values()):
            self._ensure_worker()
        if not self.frame.fetches_on_wake and self._late_unsub is None:
            # Costs no request: it only looks at the regular refreshes that happen anyway.
            self._late_unsub = self._coordinator.async_add_listener(self._on_refresh)

    async def async_unload(self) -> None:
        """Cancel the worker and timers and flush state."""
        self._clear_timer()
        if self._late_unsub is not None:
            self._late_unsub()
            self._late_unsub = None
        late, self._late_task = self._late_task, None
        if late is not None and not late.done():
            late.cancel()
            await asyncio.gather(late, return_exceptions=True)
        worker, self._worker = self._worker, None
        if worker is not None:
            worker.cancel()
            await asyncio.gather(worker, return_exceptions=True)
        await self._save()

    # ------------------------------------------------------------- persistence

    def _data(self) -> dict[str, Any]:
        keep = sorted(self._deliveries.values(), key=lambda d: d.created_at)
        finals = [d for d in keep if d.phase.is_final][-HISTORY_LENGTH:]
        live = [d for d in keep if not d.phase.is_final]
        return {
            "deliveries": [
                {"delivery": d.to_dict(), "ctx": self._ctx.get(d.id, {})} for d in finals + live
            ],
            "shown_image_id": self._shown_image_id,
            "restore": self._restore_token,
        }

    async def _save(self) -> None:
        data = self._data()
        keep = {d["delivery"]["id"] for d in data["deliveries"]}
        for delivery_id in list(self._deliveries):
            if delivery_id not in keep:
                self._deliveries.pop(delivery_id)
                self._ctx.pop(delivery_id, None)
        await self._store.async_save(data)

    def _notify(self, delivery: Delivery) -> None:
        for listener in list(self._listeners):
            try:
                listener(delivery)
            except Exception:
                _LOGGER.exception("Delivery listener failed")

    async def _set(self, delivery: Delivery, **changes: Any) -> Delivery:
        """Persist a phase change (before its side effect) and tell listeners."""
        ctx_changes = changes.pop("ctx", None)
        if ctx_changes:
            self._ctx[delivery.id].update(ctx_changes)
        updated = replace(delivery, updated_at=dt_util.utcnow(), **changes)
        self._deliveries[delivery.id] = updated
        await self._save()
        self._notify(updated)
        return updated

    def _timing(self, delivery: Delivery, name: str, since: datetime) -> dict[str, float]:
        seconds = (dt_util.utcnow() - since).total_seconds()
        return {**self._deliveries[delivery.id].timings, name: round(seconds, 3)}

    # ------------------------------------------------------------------ worker

    async def _expire_stale(self) -> None:
        limit = dt_util.utcnow() - timedelta(minutes=DELIVERY_EXPIRY_MINUTES)
        expired: list[Delivery] = []
        for delivery in list(self._deliveries.values()):
            if delivery.phase not in _PRE_UPLOAD or delivery.created_at >= limit:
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
        if not expired:
            return
        # Persist the expiry before listeners and automations react to it (D:303).
        await self._save()
        for delivery in expired:
            self._notify(delivery)
            self._fire_finished(delivery)

    async def _pick(self) -> Delivery | None:
        await self._expire_stale()
        pending = [d for d in self._deliveries.values() if not d.phase.is_final]
        if not pending:
            return None
        # Interrupted deliveries (resumed after a restart) go first, then priority, then age.
        return min(
            pending,
            key=lambda d: (d.phase is DeliveryPhase.QUEUED, -d.priority, d.created_at),
        )

    def _ensure_worker(self) -> None:
        if self._worker is None or self._worker.done():
            self._worker = self._hass.async_create_background_task(
                self._run_worker(), f"{DOMAIN} delivery {self.frame.device_id}"
            )

    async def _run_worker(self) -> None:
        while (delivery := await self._pick()) is not None:
            self._current_id = delivery.id
            try:
                await self._process(delivery)
            finally:
                self._current_id = None
        self._worker = None

    async def _process(self, delivery: Delivery) -> None:
        try:
            await self._process_once(delivery)
        finally:
            # Whatever ended the delivery, the coordinator no longer waits for its picture.
            self._coordinator.expect(None)

    async def _process_once(self, delivery: Delivery) -> None:
        try:
            await self._deliver(delivery)
        except _Cancelled:
            await self._finish(self._deliveries[delivery.id], DeliveryPhase.CANCELLED, "cancelled")
        except FrameFullError:
            async_raise_frame_full(self._hass, self.frame.device_id, self.frame.name)
            await self._finish(self._deliveries[delivery.id], DeliveryPhase.FAILED, "frame_full")
        except ApiBudgetError as err:
            await self._finish(
                self._deliveries[delivery.id], DeliveryPhase.FAILED, f"budget: {err}"
            )
        except ApiAuthError as err:
            await self._finish(self._deliveries[delivery.id], DeliveryPhase.FAILED, f"auth: {err}")
        except ApiPayloadTooLargeError:
            # The imaging code guarantees MAX_VARIANT_BYTES, so a 413 means that guarantee broke.
            _LOGGER.error(
                "The cloud refused the upload of %s as too large although the variant fits "
                "the budget",
                delivery.id,
            )
            await self._finish(
                self._deliveries[delivery.id], DeliveryPhase.FAILED, "variant_too_large"
            )
        except VariantTooLargeError:
            # Raised while preparing, before any cloud request: a local reason, not a vendor answer.
            await self._finish(
                self._deliveries[delivery.id], DeliveryPhase.FAILED, "variant_too_large"
            )
        except _DiskFullBackupError:
            await self._finish(self._deliveries[delivery.id], DeliveryPhase.FAILED, "disk_full")
        except (ApiError, LibraryError, InvalidImageError, OSError) as err:
            await self._finish(self._deliveries[delivery.id], DeliveryPhase.FAILED, str(err))
        except asyncio.CancelledError:
            raise
        except Exception as err:
            _LOGGER.exception("Delivery %s crashed", delivery.id)
            await self._finish(self._deliveries[delivery.id], DeliveryPhase.FAILED, repr(err))

    def _checkpoint(self, delivery: Delivery) -> None:
        if delivery.id in self._cancel_requested:
            raise _Cancelled

    # ---------------------------------------------------------------- pipeline

    async def _deliver(self, delivery: Delivery) -> None:
        ctx = self._ctx[delivery.id]
        resumed_confirm = bool(ctx.get("upload_sent") or ctx.get("confirming"))
        if resumed_confirm:
            # Upload was (possibly) sent before a restart: never send it again, and never show
            # PREPARING again. Only the bytes to compare are needed, bounded so a hung read
            # cannot keep the delivery alive for good.
            try:
                async with asyncio.timeout(CONFIRM_STEP_TIMEOUT_SECONDS):
                    image = await self._library.get(delivery.image_id)
                    _key, variant = await self._library.variant(image, self.frame, delivery.fit)
            except TimeoutError:
                _LOGGER.warning("Resuming %s timed out reading its picture", delivery.id)
                await self._finish(delivery, DeliveryPhase.UNCONFIRMED)
                return
            await self._confirm_and_finish(delivery, variant)
            return
        image = await self._library.get(delivery.image_id)
        t0 = dt_util.utcnow()
        delivery = await self._set(delivery, phase=DeliveryPhase.PREPARING, work_started_at=t0)
        key, variant = await self._library.variant(image, self.frame, delivery.fit)
        delivery = await self._set(
            delivery, variant_key=key, timings=self._timing(delivery, "prepare", t0)
        )
        if await self._frame_shows(variant, delivery):
            delivery = await self._set(delivery, timings={**delivery.timings, "skipped": 1})
            await self._finish(delivery, DeliveryPhase.SHOWN)
            return
        self._checkpoint(delivery)
        if self._can_evict():
            delivery = await self._make_room_if_full(delivery, force=False)
        self._checkpoint(delivery)
        try:
            delivery = await self._upload(delivery, variant)
        except FrameFullError:
            if not self._can_evict() or self._ctx[delivery.id].get("evicted"):
                raise
            # 402 although the last listing looked free: the listing was stale, make room.
            delivery = await self._make_room_if_full(delivery, force=True)
            self._checkpoint(delivery)
            delivery = await self._upload(delivery, variant)
        await self._confirm_and_finish(delivery, variant)

    def _can_evict(self) -> bool:
        """Return True when the app exists and the frame may list and delete."""
        return (
            self._app is not None
            and self.frame.supports(Capability.DELETE)
            and self.frame.supports(Capability.ALBUM_LIST)
        )

    async def _upload(self, delivery: Delivery, variant: bytes) -> Delivery:
        t0 = dt_util.utcnow()
        reported = self._coordinator.data.reported if self._coordinator.data else None
        delivery = await self._set(
            delivery,
            phase=DeliveryPhase.UPLOADING,
            ctx={"upload_sent": True, "baseline_key": reported.object_key if reported else None},
        )
        self._coordinator.expect(variant)
        try:
            await self._openapi.upload(self.frame.device_id, variant)
        except FrameFullError:
            self._ctx[delivery.id]["upload_sent"] = False
            raise
        except ApiUnavailableError:
            # The reply was lost; the frame may have the image. Reconcile by confirming.
            _LOGGER.debug("Upload reply lost for %s, confirming instead", delivery.id)
        except ApiAuthError, ApiBudgetError, ApiError:
            self._ctx[delivery.id]["upload_sent"] = False
            raise
        return await self._set(delivery, timings=self._timing(delivery, "upload", t0))

    # ---------------------------------------------------------- backup + evict

    async def _list_album(self) -> list[AlbumEntry]:
        assert self._app is not None
        entries = await self._app.list_album(self.frame.device_id)
        self._album_listed_at = dt_util.utcnow()
        return entries

    async def _same(self, variant: bytes, copy: bytes, base: int | None = None) -> bool:
        """Return True when a frame copy shows the variant, at the configured mounting or another.

        ``copy`` is a frame buffer turned upright for ``base`` (default: the configured
        mounting; 0 for a copy already turned). The configured turn is tried first. A match at
        another quarter turn counts as shown, but the app's mounting differs from the panel
        setting: that is logged (once an hour per frame) and never changed automatically.
        """
        configured = self.frame.mounting if base is None else base
        turn = await self._hass.async_add_executor_job(matching_turn, variant, copy, configured)
        if turn is None:
            return False
        if turn != configured % 360:
            self._warn_turn((self.frame.mounting + turn - configured) % 360)
        return True

    def _warn_turn(self, measured: int) -> None:
        now = dt_util.utcnow()
        if self._turn_warned is not None and now - self._turn_warned < TURN_WARNING_INTERVAL:
            return
        self._turn_warned = now
        _LOGGER.warning(
            "%s reports its picture turned by %s degrees but the mounting is set to %s: "
            "the delivery counts as shown, check the mounting in the frame settings",
            self.frame.name,
            measured,
            self.frame.mounting % 360,
        )

    async def _frame_shows(self, variant: bytes, delivery: Delivery) -> bool:
        """Return True when the picture the frame reports now is the variant.

        Only a report not older than the delivery counts (the same instant only happens under a
        frozen test clock), and never one of a frame
        whose report may lag (capabilities.reported_may_lag): those go through upload and
        confirm. The cloud stores an upload turned by the mounting, so the copy is compared
        upright (see ``_same``).
        """
        status = self._coordinator.data
        if (
            status is None
            or status.reported is None
            or status.observed_at < delivery.created_at
            or reported_may_lag(self.frame.generation, status.display_mode)
        ):
            return False
        try:
            raw = self._coordinator.cached
            return raw is not None and await self._same(variant, raw)
        except InvalidImageError:
            return False

    async def delivered_image_for(self, upright_copy: bytes) -> str | None:
        """Return the library image of a recent delivery that looks like a frame copy, if any.

        ``upright_copy`` is the frame's buffer turned upright for its mounting. Walks the
        newest deliveries whose upload reached the album (as many as an album holds) and
        compares their variant with it, the same comparison the skip check makes. SHOWN,
        UNCONFIRMED and REPLACED all end after the upload was sent
        (a Gen 1 frame never reports what it shows, and a replaced picture stays in the
        album); FAILED, CANCELLED and EXPIRED never count.
        """
        uploaded = [d for d in reversed(self.history()) if d.phase in _UPLOADED_PHASES]
        for delivery in uploaded[:FRAME_ALBUM_LIMIT]:
            try:
                image = await self._library.get(delivery.image_id)
                _key, variant = await self._library.variant(image, self.frame, delivery.fit)
                if await self._same(variant, upright_copy, 0):
                    return image.id
            except LibraryError, InvalidImageError, OSError:
                continue
        return None

    async def _make_room_if_full(self, delivery: Delivery, *, force: bool) -> Delivery:
        """Free one album slot when the album is full, deleting only backed up images."""
        entries = await self._list_album()
        ctx = self._ctx[delivery.id]
        before = ctx.get("album_before")
        if before is not None and not ctx.get("evicted") and len(entries) < before:
            # A delete before the restart (or with a lost reply) already took effect.
            ctx["evicted"] = True
            return delivery
        if len(entries) < FRAME_ALBUM_LIMIT and not force:
            return delivery
        t0 = dt_util.utcnow()
        delivery = await self._set(delivery, phase=DeliveryPhase.BACKING_UP)
        for _ in range(2):
            await self._back_up(entries)
            self._checkpoint(delivery)
            fresh = dt_util.utcnow() - (self._album_listed_at or dt_util.utcnow())
            if fresh <= timedelta(seconds=ALBUM_FRESHNESS_SECONDS):
                break
            entries = await self._list_album()
        else:
            raise _BackupError("the album listing stayed stale")
        before = len(entries)
        delivery = await self._set(
            delivery,
            phase=DeliveryPhase.EVICTING,
            timings=self._timing(delivery, "backup", t0),
            ctx={"album_before": before},
        )
        t1 = dt_util.utcnow()
        try:
            await self._openapi.delete(self.frame.device_id, "oldest")
        except ApiUnavailableError:
            _LOGGER.debug("Delete reply lost for %s, relisting", delivery.id)
        after = await self._list_album()
        if len(after) >= before:
            raise _BackupError("the frame did not delete an image")
        self._ctx[delivery.id]["evicted"] = True
        return await self._set(delivery, timings=self._timing(delivery, "evict", t1))

    async def _back_up(self, entries: list[AlbumEntry]) -> None:
        """Copy every album image into the library, verified by sha256.

        The frame sync does the copying (unpaced, since the listing must stay fresh) and
        saves its map after every entry.
        """
        try:
            await self.sync.import_entries(entries, strict=True)
        except DiskFullSyncError as err:
            raise _DiskFullBackupError(str(err)) from err
        except FrameSyncError as err:
            raise _BackupError(str(err)) from err

    # ----------------------------------------------------------------- confirm

    async def _confirm_and_finish(self, delivery: Delivery, variant: bytes) -> None:
        t0 = dt_util.utcnow()
        ctx = self._ctx[delivery.id]
        # The deadline survives a restart: the persisted start counts, not the resume.
        started = ctx.get("confirm_started")
        started_at = datetime.fromisoformat(started) if started else t0
        deadline = started_at + timedelta(seconds=CONFIRM_DEADLINE_SECONDS)
        delivery = await self._set(
            delivery,
            phase=DeliveryPhase.CONFIRMING,
            ctx={"confirming": True, "confirm_started": started_at.isoformat()},
        )
        self._coordinator.expect(variant)
        baseline = self._ctx[delivery.id].get("baseline_key")
        previous = 0
        others = 0
        for offset in CONFIRM_SCHEDULE:
            remaining = max((deadline - dt_util.utcnow()).total_seconds(), 0)
            wait = (offset - previous) * random.uniform(1 - CONFIRM_JITTER, 1 + CONFIRM_JITTER)
            previous = offset
            await _sleep(min(wait, remaining))
            outcome = await self._confirm_poll(variant, baseline)
            if outcome is True:
                delivery = await self._set(delivery, timings=self._timing(delivery, "confirm", t0))
                await self._finish(delivery, DeliveryPhase.SHOWN)
                return
            others = others + 1 if outcome is False else 0
            if dt_util.utcnow() >= deadline:
                break
        if self.frame.fetches_on_wake:
            shown, others = await self._park_until_wake(
                delivery, variant, baseline, started_at, others
            )
            # The park froze its end on the stored delivery: keep it through the next _set.
            delivery = self._deliveries[delivery.id]
            if shown:
                delivery = await self._set(delivery, timings=self._timing(delivery, "confirm", t0))
                await self._finish(delivery, DeliveryPhase.SHOWN)
                return
        delivery = await self._set(delivery, timings=self._timing(delivery, "confirm", t0))
        if others >= REPLACED_POLLS:
            # Other content showed in the last polls: somebody else chose it.
            await self._finish(delivery, DeliveryPhase.REPLACED)
        else:
            # A Gen 1 upload joins the album without being shown: say so when it landed,
            # but never claim a display nobody saw.
            landed = await self._landed(variant)
            await self._finish(delivery, DeliveryPhase.UNCONFIRMED, "landed" if landed else None)

    async def _park_until_wake(
        self,
        delivery: Delivery,
        variant: bytes,
        baseline: str | None,
        started_at: datetime,
        others: int,
    ) -> tuple[bool, int]:
        """Keep a delivery to a sleeping frame confirming without polling the cloud.

        The frame fetches the picture at its next wake, which can be many minutes after the
        active window. Only the coordinator's regular refresh (its normal interval, already
        in the request budget) looks at the status; each one is compared here. Ends when the
        picture shows, when a newer delivery waits behind this one, or at ``wake_wait_end``,
        after one last poll then. The end is frozen on the delivery (``wait_until``) and
        reused after a restart. Returns whether it showed and how many of the latest polls in a
        row showed other content.
        """
        end = delivery.wait_until
        if end is None:
            end = wake_wait_end(started_at, self._coordinator.wake_rhythm())
            await self._set(delivery, wait_until=end)
        newer_waits = False
        unsub = self._coordinator.async_add_listener(self._woken.set)
        try:
            while (left := (end - dt_util.utcnow()).total_seconds()) > 0:
                if any(d.phase is DeliveryPhase.QUEUED for d in self._deliveries.values()):
                    newer_waits = True
                    break
                self._woken.clear()
                if not await _wait_refresh(self._woken, left):
                    break
                outcome = await self._compare_reported(
                    self._coordinator.data if self._coordinator.last_update_success else None,
                    variant,
                    baseline,
                )
                if outcome is True:
                    return True, others
                others = others + 1 if outcome is False else 0
        finally:
            unsub()
        if not newer_waits:
            # The regular refresh may not have fallen between the wake and the end: look once.
            outcome = await self._confirm_poll(variant, baseline)
            if outcome is True:
                return True, others
            others = others + 1 if outcome is False else 0
        return False, others

    async def _confirm_poll(self, variant: bytes, baseline: str | None) -> bool | None:
        """Poll once for the variant.

        True when the frame shows it, False when other new content shows, None when there is
        nothing new or the poll failed or hung.
        """
        try:
            async with asyncio.timeout(CONFIRM_POLL_TIMEOUT_SECONDS):
                status = await self._coordinator.poll(confirm=True)
        except TimeoutError:
            _LOGGER.warning("A confirmation poll for %s timed out", self.frame.device_id)
            return None
        return await self._compare_reported(status, variant, baseline)

    async def _compare_reported(
        self, status: FrameStatus | None, variant: bytes, baseline: str | None
    ) -> bool | None:
        """Compare the reported picture of a fresh status with the variant (see _confirm_poll).

        A reported key equal to the baseline counts as nothing new. Gen 1 can keep reporting
        an old key after it showed the picture (capabilities.reported_may_lag); that is not a
        wrong outcome: the delivery then ends unconfirmed, with "landed" when the album holds
        the picture (_landed), and never as replaced, because no other content was seen.
        """
        if status is None or status.reported is None or status.reported.object_key == baseline:
            return None
        raw = self._coordinator.cached
        if raw is None:
            return None
        # A changed key alone proves nothing: on Gen 1 the key can briefly point at
        # another album picture. Keep looking until ours shows up.
        try:
            return await self._same(variant, raw)
        except InvalidImageError:
            return None

    def _late_candidate(self) -> Delivery | None:
        """Return the newest delivery when it ended UNCONFIRMED recently and nothing runs."""
        if any(not d.phase.is_final for d in self._deliveries.values()):
            return None
        history = self.history()
        newest = history[-1] if history else None
        if newest is None or newest.phase is not DeliveryPhase.UNCONFIRMED:
            return None
        age = (dt_util.utcnow() - newest.updated_at).total_seconds()
        return newest if age <= WAKE_WAIT_CAP_SECONDS else None

    @callback
    def _on_refresh(self) -> None:
        """Look at a regular refresh once for a picture that arrived after its delivery gave up."""
        if self._late_task is not None and not self._late_task.done():
            return
        if self._late_candidate() is None:
            return
        self._late_task = self._hass.async_create_background_task(
            self._reconcile_late(), f"{DOMAIN} late look {self.frame.device_id}"
        )

    async def _reconcile_late(self) -> None:
        """Mark the newest UNCONFIRMED delivery SHOWN when a regular refresh shows its picture.

        A Gen 2 frame can be offline past the confirm deadline and show the picture when it
        is back. The marker ``late`` keeps this wait out of the confirm statistics.
        """
        status = self._coordinator.data if self._coordinator.last_update_success else None
        delivery = self._late_candidate()
        if delivery is None or status is None or status.reported is None:
            return
        look = (delivery.id, status.reported.object_key)
        if look == self._late_seen:
            return
        try:
            image = await self._library.get(delivery.image_id)
            _key, variant = await self._library.variant(image, self.frame, delivery.fit)
            baseline = self._ctx.get(delivery.id, {}).get("baseline_key")
            shown = await self._compare_reported(status, variant, baseline)
        except (LibraryError, InvalidImageError, OSError) as err:
            _LOGGER.debug("Late look at %s failed: %s", delivery.id, err)
            return
        if shown is None and self._coordinator.cached_key != look[1]:
            # The picture of this report is not cached yet: look at it again next time.
            return
        self._late_seen = look
        # A newer delivery may have been queued while the variant was read.
        if shown is not True or self._late_candidate() is not self._deliveries[delivery.id]:
            return
        delivery = await self._set(delivery, timings={**delivery.timings, "late": 1})
        await self._finish(delivery, DeliveryPhase.SHOWN)

    async def _landed(self, variant: bytes) -> bool:
        """Return True when the newest picture the API put in the frame's album is ours."""
        if self._app is None or not self.frame.offers(Capability.ALBUM_LIST):
            return False
        try:
            async with asyncio.timeout(CONFIRM_STEP_TIMEOUT_SECONDS):
                entries = await self._list_album()
                newest = next((e for e in entries if e.created_by_api), None)
                if newest is None:
                    return False
                raw = await fetch_bytes(self._hass, newest.main_url)
                return await self._same(variant, raw)
        except ApiError, InvalidImageError, TimeoutError:
            return False

    # ------------------------------------------------------------------ finish

    def _fire_finished(self, delivery: Delivery) -> None:
        self._hass.bus.async_fire(
            EVENT_DELIVERY_FINISHED,
            {
                "device_id": delivery.device_id,
                "delivery_id": delivery.id,
                "image_id": delivery.image_id,
                "phase": delivery.phase.value,
                "source": delivery.source,
                "error": delivery.error,
            },
        )

    async def _finish(
        self, delivery: Delivery, phase: DeliveryPhase, error: str | None = None
    ) -> None:
        delivery = replace(delivery, phase=phase, error=error, updated_at=dt_util.utcnow())
        self._deliveries[delivery.id] = delivery
        self._cancel_requested.discard(delivery.id)
        self._library.unpin(delivery.image_id, delivery.id)
        previous = self._shown_image_id
        if phase is DeliveryPhase.SHOWN:
            self._shown_image_id = delivery.image_id
            async_clear_frame_full(self._hass, self.frame.device_id)
            self._after_shown(delivery, previous)
        elif phase is DeliveryPhase.REPLACED:
            # Somebody else chose newer content: never restore over it.
            self._shown_image_id = None
            self._clear_restore()
        await self._save()
        self._notify(delivery)
        if phase is DeliveryPhase.SHOWN:
            self._hass.bus.async_fire(
                EVENT_IMAGE_SHOWN,
                {
                    "device_id": delivery.device_id,
                    "delivery_id": delivery.id,
                    "image_id": delivery.image_id,
                    "source": delivery.source,
                },
            )
        self._fire_finished(delivery)
