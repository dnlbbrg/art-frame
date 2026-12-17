r"""Nearest town of a GPS position from the city list shipped with the integration.

The list is ``geo/cities.tsv.gz`` (scripts/build_cities.py): one row per place, no header,
``lat_e4 \t lon_e4 \t name \t name_de \t cc``, coordinates in 1/10,000 degree. Nothing here
reaches the network. Lookups are blocking: run them in the executor.
"""

from __future__ import annotations

from array import array
from dataclasses import dataclass
from functools import cache
import gzip
import logging
from math import cos, hypot, radians
from pathlib import Path
import zlib

_LOGGER = logging.getLogger(__name__)

MAX_PLACE_KM = 25.0
_EARTH_KM = 6371.0
_CELL = 10_000  # one degree in lat_e4 and lon_e4
DEFAULT_PATH = Path(__file__).parent / "geo" / "cities.tsv.gz"

type Cell = tuple[int, int]

_UNREADABLE: set[Path] = set()  # lists that failed to read, logged once each


@dataclass(frozen=True, slots=True)
class CityTable:
    """The places in memory: coordinates, names and a grid of one degree cells."""

    lats: array[int]
    lons: array[int]
    names: list[str]
    names_de: list[str]
    countries: list[str]
    grid: dict[Cell, list[int]]

    def nearest(self, lat: float, lon: float) -> dict[str, str] | None:
        """Return the closest place within MAX_PLACE_KM as ``{"de", "en", "cc"}``, else None."""
        lat_e4, lon_e4 = round(lat * _CELL), round(lon * _CELL)
        cell_lat, cell_lon = lat_e4 // _CELL, lon_e4 // _CELL
        best: int | None = None
        best_km = MAX_PLACE_KM
        # shortcut: the 3 x 3 cells hold 25 km of longitude only up to about 77 degrees latitude,
        # upgrade to a wider ring when a place near the poles must be found.
        for d_lat in (-1, 0, 1):
            for d_lon in (-1, 0, 1):
                cell = (cell_lat + d_lat, (cell_lon + d_lon + 180) % 360 - 180)
                for row in self.grid.get(cell, ()):
                    km = _km(lat, lon, self.lats[row] / _CELL, self.lons[row] / _CELL)
                    if km < best_km:
                        best, best_km = row, km
        if best is None:
            return None
        return {
            "de": self.names_de[best] or self.names[best],
            "en": self.names[best],
            "cc": self.countries[best],
        }


def _km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Return the equirectangular distance in km, good to a few metres within 25 km."""
    d_lon = (lon2 - lon1 + 180) % 360 - 180
    return _EARTH_KM * hypot(radians(d_lon) * cos(radians((lat1 + lat2) / 2)), radians(lat2 - lat1))


@cache
def _read(path: Path) -> CityTable:
    lats: array[int] = array("i")
    lons: array[int] = array("i")
    names: list[str] = []
    names_de: list[str] = []
    countries: list[str] = []
    grid: dict[Cell, list[int]] = {}
    with gzip.open(path, "rt", encoding="utf-8") as rows:
        for line in rows:
            if not line.strip():
                continue
            lat_e4, lon_e4, name, name_de, country = line.rstrip("\n").split("\t")
            grid.setdefault((int(lat_e4) // _CELL, int(lon_e4) // _CELL), []).append(len(names))
            lats.append(int(lat_e4))
            lons.append(int(lon_e4))
            names.append(name)
            names_de.append(name_de)
            countries.append(country)
    return CityTable(lats, lons, names, names_de, countries, grid)


def load(path: Path | None = None) -> CityTable:
    """Return the city table, read once per process and path."""
    return _read(path or DEFAULT_PATH)


def place_at(lat: float, lon: float) -> dict[str, str] | None:
    """Return the nearest town within 25 km, None at sea, in the wilderness or without the list.

    A list that is missing, truncated or broken answers None; the first failure is logged, the
    path is not read again until Home Assistant restarts (shortcut: a repaired file needs a
    restart, upgrade when the list becomes replaceable at runtime).
    """
    path = DEFAULT_PATH
    if path in _UNREADABLE:
        return None
    try:
        table = load(path)
    except (OSError, EOFError, ValueError, zlib.error) as err:  # OSError covers BadGzipFile
        _UNREADABLE.add(path)
        _LOGGER.warning("City list unreadable, photos get no place: %s", err)
        return None
    return table.nearest(lat, lon)
