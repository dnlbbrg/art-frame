r"""Build the city list the integration ships: geo/cities.tsv.gz from GeoNames.

    .venv/bin/python scripts/build_cities.py --cache <dir> \
        --out custom_components/artframe_studio/geo/cities.tsv.gz

Run by hand on a developer machine, never in a test and never at runtime. Downloads
cities5000.zip and alternateNamesV2.zip into --cache when they are not there yet, keeps every
populated place with more than 5,000 inhabitants except sections of a city and historical or
destroyed places, picks the German name and writes one sorted row per place:
``lat_e4 \t lon_e4 \t name \t name_de \t cc``. Fails instead of writing when the file would
pass the size budget: raise the population threshold, never truncate.
"""

from __future__ import annotations

import argparse
from collections.abc import Iterator
import gzip
from pathlib import Path
import sys
from urllib.request import urlretrieve
from zipfile import ZipFile

DUMP_URL = "https://download.geonames.org/export/dump/"
CITIES_ZIP = "cities5000.zip"
NAMES_ZIP = "alternateNamesV2.zip"
BUDGET_BYTES = 1_000_000
# Sections of a city and historical, abandoned or destroyed places.
DROPPED_CODES = frozenset({"PPLX", "PPLH", "PPLQ", "PPLW", "PPLCH"})
LICENSE_TEXT = (
    "Place names: GeoNames (https://www.geonames.org), licensed under CC BY 4.0 "
    "(https://creativecommons.org/licenses/by/4.0/). Reduced to places with more than 5,000 "
    "inhabitants, coordinates rounded to four decimals.\n"
)


def _fetch(name: str, cache: Path) -> Path:
    path = cache / name
    if not path.exists():
        cache.mkdir(parents=True, exist_ok=True)
        urlretrieve(DUMP_URL + name, path)  # fixed https URL
    return path


def _rows(archive: Path, member: str) -> Iterator[list[str]]:
    with ZipFile(archive) as zipped, zipped.open(member) as raw:
        for line in raw:
            yield line.decode("utf-8").rstrip("\n").split("\t")


def read_places(archive: Path) -> dict[str, tuple[int, int, str, str]]:
    """Return geonameid to (lat_e4, lon_e4, name, country) of the places worth keeping."""
    places: dict[str, tuple[int, int, str, str]] = {}
    for row in _rows(archive, CITIES_ZIP.replace(".zip", ".txt")):
        if row[7] in DROPPED_CODES:
            continue
        places[row[0]] = (
            round(float(row[4]) * 10000),
            round(float(row[5]) * 10000),
            row[1],
            row[8],
        )
    return places


def read_german_names(archive: Path, wanted: set[str]) -> dict[str, str]:
    """Return geonameid to its German name: the preferred one, not historic, colloquial or short."""
    chosen: dict[str, tuple[bool, str]] = {}
    for row in _rows(archive, NAMES_ZIP.replace(".zip", ".txt")):
        if len(row) < 8 or row[2] != "de" or row[1] not in wanted:
            continue
        if row[5] == "1" or row[6] == "1" or row[7] == "1":
            continue
        preferred = row[4] == "1"
        if row[1] not in chosen or (preferred and not chosen[row[1]][0]):
            chosen[row[1]] = (preferred, row[3])
    return {geonameid: name for geonameid, (_, name) in chosen.items()}


def build(cache: Path, out: Path, budget: int = BUDGET_BYTES) -> int:
    """Write the city list to `out` and its LICENSE.txt beside it, return the file size."""
    places = read_places(_fetch(CITIES_ZIP, cache))
    german = read_german_names(_fetch(NAMES_ZIP, cache), set(places))
    rows = sorted(
        (lat, lon, name, "" if german.get(gid, name) == name else german[gid], country)
        for gid, (lat, lon, name, country) in places.items()
    )
    text = "".join(f"{lat}\t{lon}\t{name}\t{de}\t{cc}\n" for lat, lon, name, de, cc in rows)
    data = gzip.compress(text.encode("utf-8"), compresslevel=9, mtime=0)
    if len(data) > budget:
        raise SystemExit(
            f"{len(data)} bytes pass the budget of {budget}: raise the population threshold"
        )
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
    (out.parent / "LICENSE.txt").write_text(LICENSE_TEXT, encoding="utf-8")
    return len(data)


def main(argv: list[str]) -> None:
    """Parse the arguments and build."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)
    print(f"wrote {args.out}: {build(args.cache, args.out)} bytes")


if __name__ == "__main__":
    main(sys.argv[1:])
