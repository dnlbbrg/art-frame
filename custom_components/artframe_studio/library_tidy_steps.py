"""The steps of the library tidy: what one picture or one group goes through in each phase.

``LibraryTidy`` (library_tidy.py) runs them in order, a few at a time; each step is one atomic
change of the library, so a run that stops between two steps leaves every picture whole.
"""

from __future__ import annotations

from dataclasses import dataclass, replace
import logging
from typing import TYPE_CHECKING

from . import library_dupes, photo_facts
from .const import FRAME_IMPORT_SOURCE, STARTER_SOURCE, TIDY_VERSION
from .decode_gate import pixel_count, run_gated
from .geo_places import place_at
from .library_errors import DiskFullError, LibraryError
from .library_intake import look_distance
from .library_merge import merge_pictures
from .library_tidy_status import Data, item_of, live_groups
from .library_titles import look_of_bytes, plan_library_titles
from .models import LibraryImage

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant

    from .library import Library
    from .runtime import ArtFrameRuntime

_LOGGER = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class Facts:
    """What the looking phase found out about one picture (kept in memory by a check)."""

    look: str | None
    taken_at: str | None
    taken_subsec: str | None
    place: dict[str, str] | None


def _spread(ids: list[str], looks: dict[str, str | None]) -> int:
    """Return how far the pictures of a group differ from its best one, in look bits."""
    best = looks[ids[0]]
    return max(
        (look_distance(best, other) for i in ids[1:] if best and (other := looks[i])), default=0
    )


class TidyStop(Exception):
    """A person stopped the run; it ends after the pictures in hand."""


class TidySteps:
    """The per picture and per group steps; the run state they read and write lives in the tidy."""

    _hass: HomeAssistant
    _rt: ArtFrameRuntime
    _library: Library
    _data: Data
    _facts: dict[str, Facts]
    _stopping: bool

    def _mark(self, kind: str, image_id: str) -> None:
        if image_id not in self._data["progress"][kind]:
            self._data["progress"][kind].append(image_id)

    async def _live(self) -> list[LibraryImage]:
        """Return the live pictures still to tidy, oldest first (no starter, none tidied)."""
        return [
            i
            for i in await self._library.live_images()
            if i.source != STARTER_SOURCE and i.tidy < TIDY_VERSION
        ]

    def _with_facts(self, image: LibraryImage) -> LibraryImage:
        """Return the picture with the facts a check found, which are not stored yet."""
        found = self._facts.get(image.id)
        if found is None:
            return image
        return replace(
            image,
            look=found.look,
            taken_at=found.taken_at,
            taken_subsec=found.taken_subsec,
            place=found.place,
        )

    async def _look(self, image_id: str, *, write: bool) -> None:
        """Read capture time, place and look of one picture; store them when ``write``."""
        library = self._library
        try:
            image = library.image(image_id)
        except LibraryError:
            return  # deleted for good since the phase listed it
        item_of(self._data["plan"], image_id, image.sha256)
        if (image.look if write else self._facts.get(image_id)) is not None:
            return
        try:
            facts = await self._hass.async_add_executor_job(
                photo_facts.read_from_path, await library.original_path(image_id)
            )
            display = await library.display_bytes(image_id)
            look = await run_gated(self._hass, pixel_count(display), look_of_bytes, display)
            place = (
                await self._hass.async_add_executor_job(place_at, *facts.gps) if facts.gps else None
            )
        except Exception as err:  # one unreadable picture never ends the run
            _LOGGER.warning("The tidy could not read %s: %s", image_id, err)
            self._mark("failed", image_id)
            return
        # A resumed run reads an original that an earlier step already stripped: what the file no
        # longer says never replaces what the record kept.
        found = Facts(
            look,
            facts.taken_at or image.taken_at,
            facts.taken_subsec or image.taken_subsec,
            place or image.place,
        )
        self._facts[image_id] = found
        if write:
            await library.set_facts(
                image_id,
                look=look,
                taken_at=found.taken_at,
                taken_subsec=found.taken_subsec,
                place=found.place,
            )

    async def _make_groups(self) -> list[Data]:
        """Return the duplicate groups among the live pictures, best picture first.

        Every live picture takes part, tidied ones too: a copy a delivery held (or one uploaded
        since) must find the keeper that was tidied earlier. A group with nothing left to tidy
        was settled before and stays out.
        """
        live = [
            self._with_facts(i)
            for i in await self._library.live_images()
            if i.source != STARTER_SOURCE
        ]
        looks = {i.id: i.look for i in live}
        found: list[list[str]] = await self._hass.async_add_executor_job(
            library_dupes.groups,
            [library_dupes.dupe_input(i) for i in live],
            self._library.apart_pairs(),
        )
        todo = {i.id for i in live if i.tidy < TIDY_VERSION}
        return [
            {"keeper": ids[0], "others": ids[1:], "distance": _spread(ids, looks)}
            for ids in found
            if todo.intersection(ids)
        ]

    async def _merge_group(self, group: Data) -> None:
        try:
            result = await merge_pictures(
                self._hass,
                self._rt,
                [group["keeper"], *group["others"]],
                keeper_id=group["keeper"],
                auto=True,
            )
        except LibraryError as err:
            _LOGGER.warning("The tidy left a duplicate group alone: %s", err)
            return
        progress = self._data["progress"]
        progress["merged"].extend(i for i in result.trashed_ids if i not in progress["merged"])
        for image_id in result.held_ids:
            self._mark("held", image_id)

    async def _shrink(self, image_id: str, *, write: bool) -> None:
        """Store one original smaller (or work out how much smaller it would be)."""
        try:
            done = await self._library.optimise_stored(image_id, write=write)
        except DiskFullError:
            raise
        except Exception as err:  # an unreadable original stays as it is
            _LOGGER.warning("The tidy could not re-encode %s: %s", image_id, err)
            self._mark("failed", image_id)
            return
        if done is None:
            self._mark("held", image_id)
            return
        sha = self._library.image(image_id).sha256
        item_of(self._data["plan"], image_id, sha).update(
            action="reencode" if done.after < done.before else "keep",
            bytes_before=done.before,
            bytes_after=done.after,
        )
        if write:
            self._mark("encoded", image_id)

    async def _pixel_ids(self) -> list[str]:
        """Return the pictures whose original may be stored smaller.

        Not a duplicate to go, and not one the looking phase failed on: re-encoding strips the
        EXIF block, which would lose the date and place of a picture that was never read.
        """
        skip = {i for g in live_groups(self._data["plan"], self._library) for i in g["others"]}
        skip.update(self._data["progress"]["failed"])
        return [
            i.id for i in await self._live() if i.source != FRAME_IMPORT_SOURCE and i.id not in skip
        ]

    async def _title_changes(self, *, losers: set[str]) -> dict[str, str]:
        live = [i for i in await self._library.live_images() if i.id not in losers]
        images = [self._with_facts(i) for i in live]
        return plan_library_titles(images, self._rt.frames, self._data["plan"]["language"])

    async def _retry_held(self) -> None:
        """Try the pictures a delivery held once more; the ones still held wait for the next run."""
        progress = self._data["progress"]
        held, progress["held"] = list(progress["held"]), []
        losers = {i: g for g in live_groups(self._data["plan"], self._library) for i in g["others"]}
        for image_id in held:
            if self._stopping:
                raise TidyStop
            if group := losers.get(image_id):
                await self._merge_group({**group, "others": [image_id]})
            else:
                await self._shrink(image_id, write=True)

    async def _set_title(self, change: tuple[str, str]) -> None:
        image_id, title = change
        try:
            image = self._library.image(image_id)
            item_of(self._data["plan"], image_id, image.sha256).update(
                title_before=image.title, title_after=title
            )
            written = await self._library.set_auto_title(image_id, title)
        except LibraryError:
            return  # deleted for good since the phase listed it
        if written.title == title and written.title_auto:  # a title typed meanwhile is not ours
            self._mark("titled", image_id)
