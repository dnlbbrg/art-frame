"""Near duplicates: the look rule, complete groups and the keeper order (pure, no library)."""

from __future__ import annotations

from dataclasses import replace
from datetime import UTC, datetime, timedelta

import pytest

from custom_components.artframe_studio.library_dupes import (
    NEAR_MAX_DISTANCE,
    DupeInput,
    groups,
    keeper_order,
    near,
)

DAY = datetime(2026, 6, 27, 12, 0, tzinfo=UTC)


def _look(*bits: int) -> str:
    """A 256 bit look with exactly the given bits set."""
    return f"{sum(1 << b for b in bits):064x}"


def _pic(id_: str, look: str | None = "0" * 64, **changes: object) -> DupeInput:
    base = DupeInput(id_, look, None, None, False, False, 2400 * 1800, DAY)
    return replace(base, **changes)  # type: ignore[arg-type]


def test_near_at_10_bits() -> None:
    assert NEAR_MAX_DISTANCE == 10
    assert near(_pic("a"), _pic("b", _look(*range(10))), set()) == 10


def test_not_near_at_11_bits() -> None:
    assert near(_pic("a"), _pic("b", _look(*range(11))), set()) is None


def test_a_picture_without_a_look_is_never_near() -> None:
    assert near(_pic("a", None), _pic("b"), set()) is None
    assert near(_pic("a"), _pic("a"), set()) is None


def test_burst_shots_with_different_times_are_not_near() -> None:
    first = _pic("a", taken_at="2026-06-27T14:32:05")
    second = _pic("b", taken_at="2026-06-27T14:32:06")
    assert near(first, second, set()) is None
    assert near(first, replace(second, taken_at="2026-06-27T14:32:05"), set()) == 0


def test_different_subseconds_are_not_near() -> None:
    first = _pic("a", taken_at="2026-06-27T14:32:05", taken_subsec="07")
    second = replace(first, id="b", taken_subsec="41")
    assert near(first, second, set()) is None
    assert near(first, replace(second, taken_subsec="07"), set()) == 0


def test_frame_copy_and_upload_are_near_by_look_alone() -> None:
    upload = _pic("a", taken_at="2026-06-27T14:32:05", taken_subsec="07")
    copy = _pic("b", _look(1, 2, 3), frame_copy=True)
    assert near(upload, copy, set()) == 3


def test_a_pair_kept_apart_is_never_near() -> None:
    assert near(_pic("a"), _pic("b"), {("a", "b")}) is None
    assert near(_pic("b"), _pic("a"), {("a", "b")}) is None
    assert near(_pic("a"), _pic("b"), {("a", "c")}) == 0


def test_groups_are_complete_and_never_chain() -> None:
    a, b, c = _pic("a"), _pic("b", _look(*range(8))), _pic("c", _look(*range(8, 16)))
    # a-b and a-c are 8 bits apart, b-c 16: a and b group first, c is near a but not near b.
    assert near(a, b, set()) == 8 and near(a, c, set()) == 8 and near(b, c, set()) is None
    assert groups([a, b, c], set()) == [["a", "b"]]


def test_groups_hold_every_near_picture_best_first_and_skip_loners() -> None:
    items = [
        _pic("copy", _look(1), frame_copy=True),
        _pic("up", _look(2)),
        _pic("lone", _look(*range(40))),
    ]
    assert groups(items, set()) == [["up", "copy"]]
    assert groups(items, {("copy", "up")}) == []


@pytest.mark.parametrize(
    ("worse", "better"),
    [
        pytest.param({"frame_copy": True}, {}, id="not a frame copy first"),
        pytest.param({}, {"edited": True}, id="edited first"),
        pytest.param({}, {"pixels": 3000 * 2000}, id="more pixels first"),
        pytest.param({}, {"created_at": DAY - timedelta(days=1), "id": "z"}, id="older first"),
        pytest.param({"id": "z"}, {"id": "a"}, id="smaller id first"),
    ],
)
def test_keeper_order(worse: dict[str, object], better: dict[str, object]) -> None:
    low = _pic("m", **worse)
    high = _pic("m", **better)
    # The rule above this one decides first: the better picture loses on every rule before it.
    assert keeper_order([low, high])[0] is high
    assert keeper_order([high, low])[0] is high


def test_an_earlier_rule_beats_a_later_one() -> None:
    upload = _pic("u", pixels=100)
    big_copy = _pic("c", frame_copy=True, edited=True, pixels=10**7)
    assert keeper_order([big_copy, upload])[0] is upload
