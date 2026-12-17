"""What the header of a photo says about when and where it was taken."""

from __future__ import annotations

import pytest

from custom_components.artframe_studio import library_intake, photo_facts
from tests.photo_support import encode, exif_of, jpeg, picture


def test_date_original_wins_over_digitized_and_datetime() -> None:
    exif = exif_of(
        taken="2026:06:27 14:32:05",
        digitized="2025:01:01 00:00:01",
        changed="2024:02:02 00:00:02",
        subsec="07",
    )
    facts = photo_facts.read(jpeg(exif=exif))
    assert (facts.taken_at, facts.taken_subsec) == ("2026-06-27T14:32:05", "07")
    facts = photo_facts.read(
        jpeg(exif=exif_of(digitized="2025:01:01 00:00:01", changed="2024:02:02 00:00:02"))
    )
    assert facts.taken_at == "2025-01-01T00:00:01"


def test_the_time_of_the_last_edit_is_no_capture_time() -> None:
    # An export of an old photo without its capture date carries only the minute of the export.
    assert photo_facts.read(jpeg(exif=exif_of(changed="2026:12:16 16:43:30"))).taken_at is None


@pytest.mark.parametrize(
    "stamp",
    [
        "0000:00:00 00:00:00",
        "1989:12:31 23:59:59",
        "2101:01:01 00:00:00",
        "2026:13:40 25:61:61",
        "yesterday",
        "",
    ],
)
def test_impossible_dates_are_none(stamp: str) -> None:
    assert photo_facts.read(jpeg(exif=exif_of(taken=stamp))).taken_at is None


def test_a_bad_original_date_falls_back_to_the_next_tag() -> None:
    exif = exif_of(taken="0000:00:00 00:00:00", digitized="2026:06:27 14:32:05")
    assert photo_facts.read(jpeg(exif=exif)).taken_at == "2026-06-27T14:32:05"


def test_gps_south_and_west_are_negative() -> None:
    north_east = exif_of(gps=("N", (52.0, 1.0, 48.0), "E", (8.0, 31.0, 57.0)))
    south_west = exif_of(gps=("S", (33.0, 52.0, 0.0), "W", (151.0, 12.0, 36.0)))
    assert photo_facts.read(jpeg(exif=north_east)).gps == pytest.approx((52.03, 8.5325))
    assert photo_facts.read(jpeg(exif=south_west)).gps == pytest.approx((-33.8667, -151.21))


@pytest.mark.parametrize(
    "gps",
    [
        ("N", (0.0, 0.0, 0.0), "E", (0.0, 0.0, 0.0)),
        ("N", (91.0, 0.0, 0.0), "E", (8.0, 0.0, 0.0)),
        ("N", (52.0, 0.0, 0.0), "E", (181.0, 0.0, 0.0)),
    ],
)
def test_gps_zero_zero_and_out_of_range_are_none(gps: tuple) -> None:
    assert photo_facts.read(jpeg(exif=exif_of(gps=gps))).gps is None


def test_facts_survive_the_80_megapixel_reduction(monkeypatch: pytest.MonkeyPatch) -> None:
    """fit_intake drops the EXIF block of a JPEG it reduces; the facts are read before."""
    monkeypatch.setattr("custom_components.artframe_studio.imaging.MAX_UPLOAD_PIXELS", 40_000)
    raw = jpeg((300, 200), exif=exif_of(taken="2026:06:27 14:32:05"))
    prepared = library_intake.prepare_upload(raw)
    assert prepared.scaled is not None
    assert prepared.taken_at == "2026-06-27T14:32:05"
    assert photo_facts.read(prepared.data).taken_at is None  # the reduced file lost its EXIF


def test_broken_exif_gives_empty_facts() -> None:
    broken = bytearray(jpeg(exif=exif_of(taken="2026:06:27 14:32:05")))
    start = broken.index(b"Exif\0\0") + 6
    broken[start : start + 40] = b"\xff" * 40
    assert photo_facts.read(bytes(broken)) == photo_facts.PhotoFacts()
    assert photo_facts.read(b"not an image") == photo_facts.PhotoFacts()


def test_read_from_path_opens_the_file_header(tmp_path) -> None:
    path = tmp_path / "a.jpg"
    path.write_bytes(encode(picture(), "JPEG", exif=exif_of(taken="2026:06:27 14:32:05")))
    assert photo_facts.read_from_path(path).taken_at == "2026-06-27T14:32:05"
    assert photo_facts.read_from_path(tmp_path / "gone.jpg") == photo_facts.PhotoFacts()
