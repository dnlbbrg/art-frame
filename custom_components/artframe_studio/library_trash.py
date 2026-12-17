"""Trash and purge: pins that hold an image back, the trash, restoring, deleting for good."""

from __future__ import annotations

from dataclasses import replace
from datetime import timedelta
import shutil

from homeassistant.util import dt as dt_util

from .const import FRAME_IMPORT_SOURCE, TRASH_RETENTION_DAYS
from .library_errors import LibraryError
from .library_index import LibraryIndex
from .models import LibraryImage


class LibraryTrash(LibraryIndex):
    """Images in the trash and the deliveries that keep them out of it."""

    def pin(self, image_id: str, holder: str) -> None:
        """Keep an image from being trashed while holder needs it."""
        self._pins.setdefault(image_id, set()).add(holder)

    def unpin(self, image_id: str, holder: str) -> None:
        """Release a pin."""
        holders = self._pins.get(image_id, set())
        holders.discard(holder)
        if not holders:
            self._pins.pop(image_id, None)

    async def trash(self, image_id: str, *, force: bool = False) -> None:
        """Move an image to the trash; refuses pinned and (unless forced) protected.

        A protected frame copy may go: it is the library's copy of a picture on a frame (a
        duplicate, a wrongly turned one), the trash keeps it restorable and never purges it by age.
        """
        async with self._lock:
            image = self._require(image_id)
            if self._pins.get(image_id):
                raise LibraryError("Image is in use by a delivery")
            if image.protected and image.source != FRAME_IMPORT_SOURCE and not force:
                raise LibraryError("Image is protected")
            async with self._rollback(image_id):
                self._images[image_id] = replace(image, trashed_at=dt_util.utcnow())
                await self._persist(image_id)

    async def restore(self, image_id: str) -> None:
        """Take an image out of the trash.

        A picture that was merged into another comes back as its own: the pair is kept apart (with
        every picture the keeper was merged into since), so neither the tidy nor the start merge
        folds them together again, and the keepers let go of its file hashes, so an upload of its
        file finds it and not them.

        shortcut: a hash the keeper holds from another copy with the same file is let go too, so
        an upload of that file finds this picture; upgrade when a hash records whose it is.
        """
        async with self._lock:
            image = self._require(image_id)
            keepers = self._keeper_chain(image)
            async with self._rollback(image_id, *keepers):
                own = {image.sha256, *image.received_sha256}
                for other in keepers:
                    self._apart.add((min(image_id, other), max(image_id, other)))
                    kept = self._images[other]
                    received = [h for h in kept.received_sha256 if h not in own]
                    self._images[other] = replace(kept, received_sha256=received)
                self._images[image_id] = replace(image, trashed_at=None, merged_into=None)
                self._rebuild_sha_map()
                await self._persist(image_id, *keepers)

    def _keeper_chain(self, image: LibraryImage) -> list[str]:
        """Return the ids this picture was merged into, each next one the keeper of the previous."""
        chain: list[str] = []
        other = image.merged_into
        while other and other in self._images and other != image.id and other not in chain:
            chain.append(other)
            other = self._images[other].merged_into
        return chain

    async def purge_trash(
        self,
        older_than: timedelta = timedelta(days=TRASH_RETENTION_DAYS),
        image_ids: list[str] | None = None,
    ) -> int:
        """Delete trashed images older than the retention (or exactly image_ids); return how many.

        Only images in the trash are ever deleted; pinned ones wait for their delivery. A
        protected image is never deleted by age: only an explicit ``image_ids`` purge removes it.
        """
        async with self._lock:
            limit = dt_util.utcnow() - older_than
            gone = [
                i
                for i in self._images.values()
                if i.trashed_at is not None
                and not self._pins.get(i.id)
                and (
                    i.id in image_ids
                    if image_ids is not None
                    else i.trashed_at <= limit and not i.protected
                )
            ]
            for image in gone:
                await self._hass.async_add_executor_job(shutil.rmtree, self._dir(image.id), True)
                self._set_albums(image.id, [])
                del self._images[image.id]
            if gone:
                self._rebuild_sha_map()
                await self._save_index()
            return len(gone)
