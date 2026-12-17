"""Tests for scripts/build_cities.py against tiny GeoNames zips written in the test."""

from __future__ import annotations

import gzip
import importlib.util
from pathlib import Path
from types import ModuleType
from zipfile import ZipFile

import pytest

SCRIPT = Path(__file__).parent.parent / "scripts" / "build_cities.py"


@pytest.fixture(scope="module")
def build_cities() -> ModuleType:
    """Load the script as a module (scripts/ is not a package)."""
    spec = importlib.util.spec_from_file_location("build_cities", SCRIPT)
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def city(geonameid: str, name: str, lat: str, lon: str, code: str, country: str = "DE") -> str:
    """Return one row of cities5000.txt (19 columns, only the used ones filled)."""
    cols = [geonameid, name, name, "", lat, lon, "P", code, country, *[""] * 10]
    return "\t".join(cols)


def alternate(
    geonameid: str,
    language: str,
    name: str,
    *,
    preferred: bool = False,
    short: bool = False,
    colloquial: bool = False,
    historic: bool = False,
) -> str:
    """Return one row of alternateNamesV2.txt."""
    flags = ["1" if flag else "" for flag in (preferred, short, colloquial, historic)]
    return "\t".join(["1", geonameid, language, name, *flags, "", ""])


def cache_with(tmp_path: Path, cities: list[str], names: list[str]) -> Path:
    """Write both zips into a cache directory, so the script never downloads."""
    cache = tmp_path / "cache"
    cache.mkdir()
    with ZipFile(cache / "cities5000.zip", "w") as zipped:
        zipped.writestr("cities5000.txt", "\n".join(cities) + "\n")
    with ZipFile(cache / "alternateNamesV2.zip", "w") as zipped:
        zipped.writestr("alternateNamesV2.txt", "\n".join(names) + "\n")
    return cache


def read_rows(path: Path) -> list[list[str]]:
    """Return the rows of a built list."""
    return [line.split("\t") for line in gzip.decompress(path.read_bytes()).decode().splitlines()]


def test_build_drops_sections_and_historic_places(tmp_path: Path, build_cities: ModuleType) -> None:
    cache = cache_with(
        tmp_path,
        [
            city("1", "Munich", "48.13743", "11.57549", "PPLA"),
            city("2", "Schwabing", "48.16", "11.58", "PPLX"),
            city("3", "Old Town", "50.0", "8.0", "PPLH"),
            city("4", "Gone", "50.1", "8.1", "PPLQ"),
            city("5", "Flooded", "50.2", "8.2", "PPLW"),
            city("6", "Church", "50.3", "8.3", "PPLCH"),
            city("7", "Bielefeld", "52.02", "8.53", "PPL"),
        ],
        [alternate("1", "de", "München")],
    )
    out = tmp_path / "geo" / "cities.tsv.gz"

    build_cities.build(cache, out)

    # Sorted by latitude, coordinates in 1/10,000 degree, the German name only when it differs.
    assert read_rows(out) == [
        ["481374", "115755", "Munich", "München", "DE"],
        ["520200", "85300", "Bielefeld", "", "DE"],
    ]
    assert (out.parent / "LICENSE.txt").read_text().startswith("Place names: GeoNames")


def test_build_picks_the_preferred_german_name(tmp_path: Path, build_cities: ModuleType) -> None:
    cache = cache_with(
        tmp_path,
        [
            city("1", "Cologne", "50.93333", "6.95", "PPLA2"),
            city("2", "Berlin", "52.5", "13.4", "PPLC"),
            city("3", "Hamburg", "53.55", "10.0", "PPLA"),
            city("4", "Aachen", "50.77", "6.08", "PPLA3"),
        ],
        [
            alternate("1", "de", "Cöln", historic=True),
            alternate("1", "de", "Kölle", colloquial=True),
            alternate("1", "de", "Kö", short=True),
            alternate("1", "de", "Colonia Agrippina"),
            alternate("1", "de", "Köln", preferred=True),
            alternate("1", "fr", "Kolonja", preferred=True),
            alternate("2", "de", "Berlin"),
            alternate("3", "de", "Hamburch", colloquial=True),
            alternate("3", "de", "Hammaburg", historic=True),
            alternate("3", "de", "Hansestadt Hamburg"),
            alternate("4", "de", "Öcher", colloquial=True),
            alternate("4", "de", "Aken", short=True),
        ],
    )
    out = tmp_path / "cities.tsv.gz"

    build_cities.build(cache, out)

    rows = {row[2]: row for row in read_rows(out)}
    assert rows["Cologne"][3] == "Köln"
    assert rows["Berlin"][3] == ""
    # Without a preferred name the first plain one wins, and a place with only excluded names
    # keeps its own name for both languages.
    assert rows["Hamburg"][3] == "Hansestadt Hamburg"
    assert rows["Aachen"][3] == ""


def test_build_refuses_a_file_over_budget(tmp_path: Path, build_cities: ModuleType) -> None:
    cache = cache_with(tmp_path, [city("1", "Munich", "48.1", "11.6", "PPLA")], [])
    out = tmp_path / "cities.tsv.gz"

    with pytest.raises(SystemExit, match="budget"):
        build_cities.build(cache, out, budget=10)

    assert not out.exists()
    assert not (tmp_path / "LICENSE.txt").exists()
