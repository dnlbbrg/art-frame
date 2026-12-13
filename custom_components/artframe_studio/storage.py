"""One place for every store's version and its data migrations.

Each store has a major and a minor version here. A minor bump is a change an older
version can still read; its migration is a pure function of the stored data, run once by
Home Assistant's ``Store`` when it loads data with an older minor version. A file written
by a newer major version (after a downgrade) raises ``UnsupportedStorageVersionError``;
the setup turns that into a repair instead of a crash.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any, Final

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import DOMAIN

# Migrates the data of one store from an older minor version: (old_minor, data) -> data.
Migration = Callable[[int, Any], Any]

# Names that are a prefix: one file per frame, the slug follows.
PER_FRAME_PREFIXES: Final = ("deliveries_", "frame_sync_")

# Store name -> (major, minor). Bump the minor with a migration below, the major never
# without a plan for older versions that would then refuse the file.
STORE_VERSIONS: Final[dict[str, tuple[int, int]]] = {
    "app_tokens": (1, 1),
    "battery_readings": (1, 1),
    "deliveries_": (1, 1),
    "frame_dedupe": (1, 1),
    "frame_settings": (1, 1),
    "frame_sync_": (1, 1),
    "frame_sync_downloads": (1, 1),
    "library_index": (1, 1),
    "offline_since": (1, 1),
    "limiter": (1, 2),
    "places": (1, 2),
    "rotations": (1, 2),
    "shown_since": (1, 1),
    # The quiet hours move into sleep plans is no data-only migration (it reads and
    # rewrites the rotation store); the stored "migrated_quiet_hours" flag marks it.
    "sleep": (1, 1),
}

# Fallback names a place was stored with before it got the default_name marker.
LEGACY_DEFAULT_NAMES: Final = ("All frames", "Alle Rahmen")


def version_of(name: str) -> tuple[int, int]:
    """Return (major, minor) of a store name, per-frame names by their prefix."""
    if name in STORE_VERSIONS:
        return STORE_VERSIONS[name]
    for prefix in PER_FRAME_PREFIXES:
        if name.startswith(prefix) and name != "frame_sync_downloads":
            return STORE_VERSIONS[prefix]
    raise KeyError(name)


def _migrate_limiter(old_minor: int, data: Any) -> Any:
    """1.1 -> 1.2: a day stored with only a total gets it as status reads (mostly were)."""
    if (
        old_minor < 2
        and isinstance(data, dict)
        and not isinstance(data.get("by_kind"), dict)
        and "used" in data
    ):
        data = {**data, "by_kind": {"status": int(data.get("used") or 0)}}
    return data


def _migrate_places(old_minor: int, data: Any) -> Any:
    """1.1 -> 1.2: mark literal default names, and give name-only backgrounds a dict.

    Only a place stored before default_name existed can carry a fallback name; once the key
    is stored, a place with that name is one the user named so, and it keeps the name.
    """
    if old_minor >= 2 or not isinstance(data, dict):
        return data
    places = data.get("places")
    if isinstance(places, list):
        data = {
            **data,
            "places": [
                {**p, "name": "", "default_name": True}
                if isinstance(p, dict)
                and "default_name" not in p
                and p.get("name") in LEGACY_DEFAULT_NAMES
                else p
                for p in places
            ],
        }
    backgrounds = data.get("backgrounds")
    if isinstance(backgrounds, dict):
        data = {
            **data,
            "backgrounds": {
                bid: value if isinstance(value, dict) else {"name": value}
                for bid, value in backgrounds.items()
            },
        }
    return data


def _migrate_rotations(old_minor: int, data: Any) -> Any:
    """1.1 -> 1.2: a rotation gets source, album_ids, mode and replaces_place (same behaviour)."""
    if old_minor >= 2 or not isinstance(data, dict) or not isinstance(data.get("rotations"), list):
        return data
    return {
        **data,
        "rotations": [
            {
                "source": "albums",
                "album_ids": [r["album_id"]] if r.get("album_id") else [],
                "mode": "rotate",
                "replaces_place": False,
                **r,
            }
            if isinstance(r, dict)
            else r
            for r in data["rotations"]
        ],
    }


MIGRATIONS: Final[dict[str, Migration]] = {
    "limiter": _migrate_limiter,
    "places": _migrate_places,
    "rotations": _migrate_rotations,
}


class VersionedStore(Store[Any]):
    """A ``Store`` whose version comes from ``STORE_VERSIONS`` and that runs its migration."""

    def __init__(
        self,
        hass: HomeAssistant,
        name: str,
        *,
        key: str | None = None,
        atomic_writes: bool = False,
        private: bool = False,
    ) -> None:
        """Create the store ``artframe_studio.<name>`` (or ``key``) at its current version."""
        major, minor = version_of(name)
        super().__init__(
            hass,
            major,
            key or f"{DOMAIN}.{name}",
            private=private,
            atomic_writes=atomic_writes,
            minor_version=minor,
        )
        self.name = name

    async def _async_migrate_func(
        self, old_major_version: int, old_minor_version: int, old_data: Any
    ) -> Any:
        """Run this store's minor migration; an older major has none (there was none)."""
        if old_major_version != self.version:
            raise NotImplementedError
        prefix = next((p for p in PER_FRAME_PREFIXES if self.name.startswith(p)), self.name)
        migrate = MIGRATIONS.get(prefix)
        return migrate(old_minor_version, old_data) if migrate else old_data


__all__ = [
    "LEGACY_DEFAULT_NAMES",
    "MIGRATIONS",
    "STORE_VERSIONS",
    "VersionedStore",
    "version_of",
]
