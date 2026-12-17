"""Tests for the nearest-town lookup against a tiny table and, once built, the shipped list."""

from __future__ import annotations

import gzip
from pathlib import Path

import pytest

from custom_components.artframe_studio import geo_places
from custom_components.artframe_studio.geo_places import DEFAULT_PATH, load, place_at

# (latitude, longitude, name, German name, country) of the tiny table.
ROWS = [
    (52.0211, 8.5347, "Bielefeld", "", "DE"),
    (48.1374, 11.5755, "Munich", "München", "DE"),
    (52.5244, 13.4105, "Berlin", "", "DE"),
    (52.0000, 9.9999, "Westcell", "", "DE"),
    (52.0000, 10.0001, "Eastcell", "", "DE"),
    (64.1355, -21.8954, "Reykjavik", "Reykjavík", "IS"),
    (-16.8, 179.9, "Eastern", "", "FJ"),
]


def write_table(path: Path, rows: list[tuple[float, float, str, str, str]] = ROWS) -> Path:
    """Write the rows sorted, the way scripts/build_cities.py does."""
    lines = sorted((round(lat * 10000), round(lon * 10000), *rest) for lat, lon, *rest in rows)
    text = "".join("\t".join(map(str, line)) + "\n" for line in lines)
    path.write_bytes(gzip.compress(text.encode("utf-8")))
    return path


@pytest.fixture
def table(tmp_path: Path) -> geo_places.CityTable:
    """Return the tiny table, loaded from a file."""
    return load(write_table(tmp_path / "tiny.tsv.gz"))


def test_nearest_place_within_25_km(table: geo_places.CityTable) -> None:
    assert table.nearest(52.0302, 8.5325) == {"de": "Bielefeld", "en": "Bielefeld", "cc": "DE"}
    # About 24 km south of Berlin's row still counts, the closest of the table wins.
    assert table.nearest(52.31, 13.41) == {"de": "Berlin", "en": "Berlin", "cc": "DE"}


def test_nothing_within_25_km_is_none(table: geo_places.CityTable) -> None:
    assert table.nearest(52.0211, 8.5347 + 0.45) is None  # about 30 km east of Bielefeld
    assert table.nearest(0.0, 0.0) is None
    assert table.nearest(48.1374, 14.0) is None


def test_point_on_a_cell_border_finds_the_neighbour_cell(table: geo_places.CityTable) -> None:
    # The two rows lie either side of 10 degrees east: 9.9999 and 10.0001 are in different cells.
    near_west = table.nearest(52.0, 9.99995)
    near_east = table.nearest(52.0, 10.00015)
    assert near_west is not None
    assert near_east is not None
    assert near_west["en"] == "Westcell"
    assert near_east["en"] == "Eastcell"


def test_the_date_line_is_no_border(table: geo_places.CityTable) -> None:
    # The town at 179.9 east is 16 km from a point at 179.9 west, across the date line.
    assert table.nearest(-16.8, -179.95) == {"de": "Eastern", "en": "Eastern", "cc": "FJ"}
    assert table.nearest(-16.8, 178.0) is None


def test_german_and_english_names(table: geo_places.CityTable) -> None:
    assert table.nearest(48.14, 11.57) == {"de": "München", "en": "Munich", "cc": "DE"}
    assert table.nearest(64.13, -21.9) == {"de": "Reykjavík", "en": "Reykjavik", "cc": "IS"}
    # Without a German name the English one stands for both.
    assert table.nearest(52.52, 13.41) == {"de": "Berlin", "en": "Berlin", "cc": "DE"}


def test_load_reads_a_path_once(tmp_path: Path) -> None:
    path = write_table(tmp_path / "once.tsv.gz")
    assert load(path) is load(path)


def test_place_at_without_the_list_is_none(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setattr(geo_places, "DEFAULT_PATH", tmp_path / "missing.tsv.gz")
    assert place_at(52.03, 8.53) is None


@pytest.mark.parametrize("damage", ["truncated", "not gzip", "bad row", "damaged body"])
def test_a_broken_list_answers_none_and_is_logged_once(
    damage: str,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Seen failing with only ``OSError`` caught, and with ``zlib.error`` left out."""
    path = write_table(tmp_path / f"{damage.replace(' ', '-')}.tsv.gz")
    match damage:
        case "truncated":
            path.write_bytes(path.read_bytes()[:-20])
        case "not gzip":
            path.write_bytes(b"this is not a gzip file")
        case "damaged body":
            # A valid header and trailer around a flipped deflate stream raises zlib.error.
            rows = [(50 + i / 1000, 8 + i / 1000, f"Town{i}", "", "DE") for i in range(2000)]
            raw = bytearray(write_table(path, rows).read_bytes())
            middle = len(raw) // 2
            for i in range(middle, middle + 40):
                raw[i] ^= 0xFF
            path.write_bytes(raw)
        case _:
            path.write_bytes(gzip.compress(b"52.0\tonly three\tfields\n"))
    monkeypatch.setattr(geo_places, "DEFAULT_PATH", path)
    monkeypatch.setattr(geo_places, "_UNREADABLE", set())
    assert place_at(52.03, 8.53) is None
    assert place_at(48.13, 11.57) is None
    assert len([r for r in caplog.records if "City list unreadable" in r.message]) == 1


needs_list = pytest.mark.skipif(not DEFAULT_PATH.exists(), reason="geo/cities.tsv.gz is not built")


@needs_list
def test_committed_file_is_sorted_well_formed_and_under_one_megabyte() -> None:
    assert DEFAULT_PATH.stat().st_size <= 1_000_000
    with gzip.open(DEFAULT_PATH, "rt", encoding="utf-8") as rows:
        previous = (-(10**9), -(10**9))
        count = 0
        for line in rows:
            lat, lon, name, name_de, country = line.rstrip("\n").split("\t")
            key = (int(lat), int(lon))
            assert key >= previous
            previous = key
            assert name
            assert name_de != name
            assert len(country) == 2
            count += 1
    assert count > 10_000
    assert (DEFAULT_PATH.parent / "LICENSE.txt").exists()


@needs_list
@pytest.mark.parametrize(
    ("lat", "lon", "de", "en"),
    [
        (52.0302, 8.5325, "Bielefeld", "Bielefeld"),
        (48.1372, 11.5756, "München", "Munich"),
        # A city centre never names a district.
        (52.5200, 13.4050, "Berlin", "Berlin"),
    ],
)
def test_city_centres_name_the_city(lat: float, lon: float, de: str, en: str) -> None:
    place = place_at(lat, lon)
    assert place is not None
    assert (place["de"], place["en"]) == (de, en)
