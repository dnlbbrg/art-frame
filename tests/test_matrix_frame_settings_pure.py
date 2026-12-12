"""Pure algebra of mounting and orientation.

Property tests of the mounting helpers against the oracles of the frame settings matrix.
"""

from __future__ import annotations

from typing import Any

from hypothesis import HealthCheck, given, settings, strategies as st

from custom_components.artframe_studio.models import FrameInfo, mounting_for, orientation_of
from tests.test_matrix_frame_settings import DEV, SPEC_MOUNTINGS, SPEC_ORIENTATION, spec_turn

PURE = settings(
    max_examples=200,
    deadline=None,
    derandomize=True,
    database=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture, HealthCheck.too_slow],
)


@PURE
@given(st.sampled_from(SPEC_MOUNTINGS), st.sampled_from(["portrait", "landscape"]))
def test_mounting_for_algebra(mounting: int, orientation: Any) -> None:
    turned = mounting_for(orientation, mounting)
    assert turned == spec_turn(mounting, orientation)
    assert orientation_of(turned) == orientation
    assert mounting_for(orientation, turned) == turned  # idempotent
    assert (turned in (90, 180)) == (mounting in (90, 180))  # upside down stays upside down
    assert mounting_for(orientation_of(mounting), mounting) == mounting


@PURE
@given(st.integers(min_value=-40, max_value=40).map(lambda k: k * 90))
def test_orientation_of_is_periodic(mounting: int) -> None:
    assert orientation_of(mounting) == SPEC_ORIENTATION[mounting % 360]
    assert orientation_of(mounting + 180) == orientation_of(mounting)
    assert orientation_of(mounting + 90) != orientation_of(mounting)


@PURE
@given(
    st.sampled_from(SPEC_MOUNTINGS),
    st.floats(min_value=0, max_value=30, allow_nan=False),
    st.sampled_from(["blur", "black", "white", "#00ff7f"]),
    st.text(min_size=1, max_size=64),
)
def test_frame_info_to_dict_round_trip(mounting: int, mat: float, bg: str, name: str) -> None:
    frame = FrameInfo(DEV, name, "AI Art Frame 2", 2, None, {}, mounting, mat, bg)
    data = frame.to_dict()
    assert data["orientation"] == SPEC_ORIENTATION[mounting]
    assert FrameInfo.from_dict(data) == frame
