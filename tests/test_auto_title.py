"""Tests for the titles the integration writes: place and date, time on busy days, frame copies."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from custom_components.artframe_studio.auto_title import (
    TitleInput,
    base_title,
    is_auto_title,
    plan_titles,
)

CREATED = datetime(2026, 12, 1, 9, 0, tzinfo=UTC)
BIELEFELD = {"de": "Bielefeld", "en": "Bielefeld", "cc": "DE"}
MUNICH = {"de": "München", "en": "Munich", "cc": "DE"}


def pic(image_id: str = "a", **over: Any) -> TitleInput:
    """Return an upload taken on 27 June 2026 at 14:32:05 with the file name as its title."""
    values: dict[str, Any] = {
        "id": image_id,
        "title": "IMG_0407",
        "title_auto": False,
        "original_name": "IMG_0407.jpg",
        "source": "upload",
        "taken_at": "2026-06-27T14:32:05",
        "taken_subsec": None,
        "place": None,
        "frame_name": None,
        "found_at": None,
        "created_at": CREATED,
    }
    values.update(over)
    return TitleInput(**values)


def test_place_and_date_in_german() -> None:
    assert base_title(pic(place=BIELEFELD), "de") == "Bielefeld · 27. Juni 2026"
    assert base_title(pic(place=MUNICH, taken_at="2026-03-04T08:00:00"), "de") == (
        "München · 4. März 2026"
    )


def test_place_and_date_in_english() -> None:
    assert base_title(pic(place=MUNICH), "en") == "Munich · 27 June 2026"


def test_date_alone_without_place() -> None:
    assert base_title(pic(), "de") == "27. Juni 2026"
    assert base_title(pic(), "en") == "27 June 2026"


def test_without_taken_at_the_title_stays() -> None:
    nameless = pic(taken_at=None)
    assert base_title(nameless, "de") is None
    assert base_title(pic(taken_at="not a date"), "de") is None
    assert plan_titles([nameless], "de") == {}


def test_typed_title_never_changes() -> None:
    typed = pic(title="Omas Garten", place=BIELEFELD)
    assert not is_auto_title(typed)
    assert plan_titles([typed], "de") == {}
    # A typed title also stays out of the time rule of a busy day.
    busy = [typed, pic("b", title="IMG_2", original_name="IMG_2.jpg", place=BIELEFELD)]
    assert plan_titles(busy, "de") == {"b": "Bielefeld · 27. Juni 2026"}


def test_file_stem_title_counts_as_auto() -> None:
    assert is_auto_title(pic())
    assert is_auto_title(pic(title="  IMG_0407 "))
    assert is_auto_title(pic(title=None))
    assert is_auto_title(pic(title=""))
    assert is_auto_title(pic(title="written by the integration", title_auto=True))
    # The same word typed with a combining accent still equals the stem.
    assert is_auto_title(pic(title="Brücke", original_name="Brücke.png"))
    assert not is_auto_title(pic(title="IMG_0407", original_name=None))


def test_same_day_gets_minutes_then_seconds_then_a_counter() -> None:
    def shot(image_id: str, taken_at: str, **over: Any) -> TitleInput:
        return pic(image_id, taken_at=taken_at, place=BIELEFELD, **over)

    plan = plan_titles(
        [
            shot("alone", "2026-06-27T09:15:00"),
            shot("m1", "2026-06-27T14:32:05"),
            shot("m2", "2026-06-27T14:32:41"),
            shot("s1", "2026-06-27T16:00:10", taken_subsec="40"),
            shot("s2", "2026-06-27T16:00:10", taken_subsec="4", created_at=CREATED.replace(day=3)),
            shot(
                "s3", "2026-06-27T16:00:10", taken_subsec="400", created_at=CREATED.replace(day=2)
            ),
            shot("other", "2026-06-28T14:32:05"),
        ],
        "de",
    )

    day = "Bielefeld · 27. Juni 2026"
    assert plan == {
        "alone": f"{day} · 09:15",
        "m1": f"{day} · 14:32:05",
        "m2": f"{day} · 14:32:41",
        # Sub seconds read as fractions (".4" equals ".40"), then the older picture comes first.
        "s1": f"{day} · 16:00:10",
        "s3": f"{day} · 16:00:10 (2)",
        "s2": f"{day} · 16:00:10 (3)",
        "other": "Bielefeld · 28. Juni 2026",
    }


def test_frame_copy_gets_frame_and_found_day() -> None:
    copy = pic(
        source="frame_import",
        title=None,
        original_name=None,
        taken_at=None,
        frame_name="Hallway",
        found_at=datetime(2026, 12, 13, 18, 30),
    )
    assert base_title(copy, "de") == "Hallway · 13. Dezember 2026"
    assert base_title(copy, "en") == "Hallway · 13 December 2026"


def test_frame_copies_of_one_frame_and_day_get_the_time_found() -> None:
    def found(image_id: str, hour: int) -> TitleInput:
        return pic(
            image_id,
            source="frame_import",
            title=None,
            original_name=None,
            taken_at=None,
            frame_name="Hallway",
            found_at=datetime(2026, 12, 13, hour, 30),
        )

    assert plan_titles([found("a", 18), found("b", 19)], "en") == {
        "a": "Hallway · 13 December 2026 · 18:30",
        "b": "Hallway · 13 December 2026 · 19:30",
    }


def test_frame_copy_without_frame_name_gets_the_date() -> None:
    copy = pic(
        source="frame_import",
        title=None,
        original_name=None,
        taken_at=None,
        found_at=datetime(2026, 12, 13, 18, 30),
    )
    assert base_title(copy, "de") == "13. Dezember 2026"


def test_frame_copy_with_a_title_from_the_frame_keeps_it() -> None:
    copy = pic(
        source="frame_import",
        title="Sonnenuntergang",
        original_name=None,
        taken_at=None,
        frame_name="Hallway",
        found_at=datetime(2026, 12, 13, 18, 30),
    )
    assert plan_titles([copy], "de") == {}


def test_starter_pictures_are_never_titled() -> None:
    starter = pic(source="starter", title=None, original_name=None)
    assert base_title(starter, "de") is None
    assert plan_titles([starter], "de") == {}


def test_plan_lists_only_changes() -> None:
    done = pic("done", title="Bielefeld · 27. Juni 2026", title_auto=True, place=BIELEFELD)
    fresh = pic("fresh", taken_at="2026-07-01T10:00:00")
    plan = plan_titles([done, fresh], "de")
    assert plan == {"fresh": "1. Juli 2026"}
    # A second pass over the written titles changes nothing.
    written = pic("fresh", title="1. Juli 2026", title_auto=True, taken_at="2026-07-01T10:00:00")
    assert plan_titles([done, written], "de") == {}


def test_a_language_change_writes_the_auto_title_again() -> None:
    old = pic(title="Munich · 27 June 2026", title_auto=True, place=MUNICH)
    assert plan_titles([old], "de") == {"a": "München · 27. Juni 2026"}
