from __future__ import annotations

from datetime import UTC, datetime

from custom_components.artframe_studio.frame_specs import outer_mm, resolved
from custom_components.artframe_studio.models import (
    Album,
    AlbumEntry,
    Capability,
    Delivery,
    DeliveryPhase,
    FrameInfo,
    FrameStatus,
    LibraryImage,
    ReportedImage,
    Support,
)
from custom_components.artframe_studio.models_places import Place, Placement
from custom_components.artframe_studio.models_schedule import Rotation, SleepHold, SleepPlan

NOW = datetime(2026, 12, 10, 14, 0, tzinfo=UTC)


def _samples() -> list[object]:
    reported = ReportedImage("k/main.jpg", "https://x/k/main.jpg?sig=1", NOW)
    return [
        FrameInfo(
            "AA0000000003",
            "Gen 2 Living Room",
            "AI Art Frame 2",
            2,
            "V1.3-2.2",
            {Capability.UPLOAD: Support.SUPPORTED, Capability.DELETE: Support.UNVERIFIED},
            mounting=90,
            mat_percent=4.0,
        ),
        reported,
        FrameStatus("AA0000000003", True, 84, 0, "V1.3-2.2", reported, NOW),
        AlbumEntry(1, 135, 90, False, "t", "m", "Titel", "Beschreibung", True),
        Delivery(
            "d1",
            "AA0000000003",
            "img1",
            "vk",
            10,
            DeliveryPhase.CONFIRMING,
            NOW,
            NOW,
            "manual",
            temporary_seconds=300,
            timings={"upload": 2.5},
        ),
        LibraryImage(
            "img1",
            "ab",
            "T",
            None,
            ["a1"],
            ["tag"],
            "upload",
            False,
            1200,
            1600,
            (0.5, 0.4),
            {"contrast": 1.1},
            NOW,
            None,
        ),
        Album("a1", "Sommer", "img1", ["img1"], NOW),
        Placement("AA0000000003", 0.2, 0.3, 0.25, 90),
        Place("p1", "Wohnzimmer", "wand-akustik", [Placement("AA0000000003", 0.2, 0.3, 0.25)], 1),
        Rotation(
            "r1",
            "place",
            "p1",
            "a1",
            60,
            [{"days": [0, 1], "start": "07:00", "end": "09:00", "album_id": "a1"}],
            "shuffle",
            True,
        ),
        SleepPlan(
            "s1", "Night", "r1", "place", "p1", [{"days": [0], "start": "22:00", "end": "07:00"}]
        ),
        SleepHold("h1", "frame", "AA0000000003", NOW, "away", NOW),
        SleepHold("h2", "home", None, None, "switch", NOW),
    ]


def test_roundtrip_all_models() -> None:
    for sample in _samples():
        data = sample.to_dict()  # type: ignore[attr-defined]
        assert type(sample).from_dict(data) == sample  # type: ignore[attr-defined]


def test_house_fields_default_to_the_device_name_without_room_or_labels() -> None:
    frame = FrameInfo("F", "F", "AI Art Frame", 1, None, {})
    assert (frame.name_source, frame.area_id, frame.label_ids) == ("device", None, ())
    data = FrameInfo("F", "F", "AI Art Frame", 1, None, {}, label_ids=("a", "b")).to_dict()
    assert data["label_ids"] == ["a", "b"]
    assert FrameInfo.from_dict(data).label_ids == ("a", "b")
    # a stored record from before the house fields still loads
    old = {k: v for k, v in frame.to_dict().items() if k not in ("name_source", "area_id")}
    assert FrameInfo.from_dict(old) == frame


def test_size_class_and_frame_color_default_to_none() -> None:
    frame = FrameInfo("F", "F", "AI Art Frame", 1, None, {})
    assert frame.size_class is None
    assert frame.frame_color is None
    # a settings store written before the fields existed still loads
    assert FrameInfo.from_dict({**frame.to_dict(), "size_class": None}).frame_color is None


def test_wire_resolves_size_and_colour_to_the_factory_state_and_reports_them_unset() -> None:
    gen1 = FrameInfo("F", "F", "AI Art Frame", 1, None, {})
    assert resolved(gen1) == {
        "size_class": "13.3",
        "size_class_set": False,
        "frame_color": "black",
        "frame_color_set": False,
    }
    gen2 = FrameInfo("G", "G", "AI Art Frame 2", 2, None, {}, size_class="7.1", frame_color="other")
    assert resolved(gen2) == {
        "size_class": "7.1",
        "size_class_set": True,
        "frame_color": "other",
        "frame_color_set": True,
    }
    # outer size as it hangs: mounting 0 is portrait
    assert outer_mm(gen1) == (310, 410)
    # a swapped frame is an outline right around the picture: the 7.1 in display area
    assert outer_mm(gen2) == (106, 142)
    factory = FrameInfo("H", "H", "AI Art Frame 2", 2, None, {}, size_class="7.1")
    assert outer_mm(factory) == (172, 208)


def test_capability_values_stable() -> None:
    assert [c.value for c in Capability] == [
        "upload",
        "next_previous",
        "delete",
        "album_list",
        "gallery_titles",
        "battery",
        "firmware",
        "online_status",
        "display_mode",
        "upload_joins_rotation",
    ]
    assert [s.value for s in Support] == ["supported", "unverified", "unsupported"]


def test_final_phases() -> None:
    assert DeliveryPhase.SHOWN.is_final
    assert not DeliveryPhase.CONFIRMING.is_final
