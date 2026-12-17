"""Queries over the library: filters, search and paging."""

from __future__ import annotations

import builtins
from collections.abc import Mapping
from typing import Literal

from .const import FRAME_IMPORT_SOURCE
from .library_index import LibraryIndex
from .library_text import fold, search_text
from .models import LibraryImage


def _sort_key(image: LibraryImage) -> str:
    return f"{image.created_at.isoformat()}|{image.id}"


class LibraryQueries(LibraryIndex):
    """Newest-first pages and counts of the images that match a view, album, frame and words."""

    def _matching(
        self,
        album: str | None,
        query: str | None,
        view: Literal["all", "imports", "trash"],
        frame: str | None = None,
        frame_names: Mapping[str, str] | None = None,
    ) -> builtins.list[LibraryImage]:
        terms = fold(query).split() if query else []
        rows = sorted(
            (
                i
                for i in self._images.values()
                if (i.trashed_at is not None) == (view == "trash")
                # "Von Rahmen" holds the pictures only a frame has; a matched original is not one.
                and (view != "imports" or i.source == FRAME_IMPORT_SOURCE)
                and (frame is None or any(o.device_id == frame for o in i.origins))
                and (album is None or album in i.albums)
            ),
            key=_sort_key,
            reverse=True,
        )
        if not terms:
            return rows
        names = frame_names or {}
        texts = ((i, search_text(i, self._albums, names)) for i in rows)
        # Every word has to appear, each in any field (fields are joined by line breaks).
        return [i for i, text in texts if all(t in text for t in terms)]

    async def list(
        self,
        cursor: str | None,
        limit: int = 60,
        album: str | None = None,
        query: str | None = None,
        view: Literal["all", "imports", "trash"] = "all",
        *,
        frame: str | None = None,
        frame_names: Mapping[str, str] | None = None,
    ) -> tuple[builtins.list[LibraryImage], str | None]:
        """Return a newest-first page and the cursor of the next page, if any.

        ``view`` picks the live library, the pictures only a frame has, or the trash.
        ``frame`` keeps the images found on that frame (by origin, never by source).
        ``query`` keeps the images that hold every word of it (case and accents ignored) in
        what the panel shows of them; ``frame_names`` lets it find frames by name.
        """
        rows = self._matching(album, query, view, frame, frame_names)
        if cursor:
            rows = [i for i in rows if _sort_key(i) < cursor]
        page = rows[:limit]
        more = len(rows) > limit
        return page, (_sort_key(page[-1]) if page and more else None)

    def count(
        self,
        album: str | None = None,
        query: str | None = None,
        view: Literal["all", "imports", "trash"] = "all",
        frame: str | None = None,
        frame_names: Mapping[str, str] | None = None,
    ) -> int:
        """Return how many images match, for headers like "128 images"."""
        return len(self._matching(album, query, view, frame, frame_names))
