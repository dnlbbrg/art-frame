"""The scheduler draws from the real library: trashed and missing pictures never come out."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import Album, LibraryImage

from .test_scheduler import (
    _make,
    _rotation,
    _unload_schedulers,  # noqa: F401
)


def _image(name: str, *, trashed: bool) -> LibraryImage:
    now = dt_util.utcnow()
    return LibraryImage(
        id=name,
        sha256=name * 8,
        title=name,
        description=None,
        albums=["a"],
        tags=[],
        source="upload",
        protected=False,
        width=3000,
        height=4000,
        focal=(0.5, 0.5),
        adjustments={},
        created_at=now,
        trashed_at=now if trashed else None,
    )


async def test_the_pick_skips_trashed_and_missing_pictures_of_the_real_library(
    hass: HomeAssistant,
    freezer: FrozenDateTimeFactory,
    tmp_path: Path,
    _unload_schedulers: None,  # noqa: F811
) -> None:
    library = Library(hass, tmp_path / "library")
    await library.load()
    library._images = {
        "live1": _image("live1", trashed=False),
        "live2": _image("live2", trashed=False),
        "gone": _image("gone", trashed=True),
    }
    # the album still names a picture that is not in the library any more ("lost")
    library._albums = {
        "a": Album("a", "A", None, ["live1", "gone", "lost", "live2"], dt_util.utcnow())
    }
    scheduler, queues = await _make(hass, freezer, library=library)
    await scheduler.upsert(_rotation(album_id="a", interval_minutes=15))
    for _ in range(12):
        await scheduler.tick()
        freezer.tick(timedelta(minutes=16))
    sent = {image_id for image_id, _priority, _source in queues["F1"].submitted}
    assert len(queues["F1"].submitted) == 12
    assert sent == {"live1", "live2"}
