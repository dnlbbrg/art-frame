"""What one frame sync tells the panel: its state, its progress and when it will try again."""

from __future__ import annotations

from datetime import datetime, timedelta
import time
from typing import TYPE_CHECKING, Any

from .api.errors import ApiBudgetError
from .const import FRAME_SYNC_RETRY_SECONDS
from .frame_dedupe import kept_frame_copy
from .frame_sync_pacer import next_midnight
from .models import FrameSyncState, FrameSyncStatus
from .runtime import async_notify_changed

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant

    from .coordinator import FrameCoordinator
    from .frame_sync_map import SyncMap
    from .library import Library

# A running pass tells the panel about its progress at most this often.
PROGRESS_EVERY_SECONDS = 1.0


class StatusMixin:
    """The status and panel notifications of ``FrameSync``."""

    _hass: HomeAssistant
    _coordinator: FrameCoordinator
    _library: Library
    _map: SyncMap
    _app: Any | None
    _signed_out: bool
    device_id: str
    _failed: int
    _failed_at: datetime | None
    _capped: bool
    _running: bool
    _done: int
    _total: int
    _seen_current: bool
    _album_done: bool
    _last_state: FrameSyncState | None
    _last_progress: float

    def _share_used_up(self) -> bool:
        coordinator = self._coordinator
        if coordinator.last_update_success:
            return False
        return isinstance(getattr(coordinator.last_exception, "__cause__", None), ApiBudgetError)

    def _state(self) -> FrameSyncState:
        if self._failed:
            return "failed"
        if self._capped or self._share_used_up():
            return "budget"
        if self._running:
            return "syncing"
        if not self._seen_current:
            return "waiting"
        if self._app is None:
            return "signed_out" if self._signed_out else "current_only"
        if not self._album_done:
            return "waiting"
        return "done"

    def status(self) -> FrameSyncStatus:
        """Return where this frame's copying stands."""
        state = self._state()
        retry_at = None
        if state == "failed" and self._failed_at is not None:
            retry_at = self._failed_at + timedelta(seconds=FRAME_SYNC_RETRY_SECONDS)
        elif state == "budget":
            retry_at = next_midnight()
        return FrameSyncStatus(
            state=state,
            done=self._done,
            total=self._total,
            imported=sum(1 for i in self._map.image_ids() if kept_frame_copy(self._library, i)),
            removed=self._map.removed_count(),
            failed=self._failed,
            synced_at=self._map.synced_at,
            retry_at=retry_at,
        )

    def _notify(self, *, force: bool = False) -> None:
        """Tell the panel: every state change at once, progress at most once a second."""
        state = self._state()
        now = time.monotonic()
        if (
            not force
            and state == self._last_state
            and now - self._last_progress < (PROGRESS_EVERY_SECONDS)
        ):
            return
        self._last_state = state
        self._last_progress = now
        async_notify_changed(self._hass, "frame_sync", {"device_id": self.device_id})
