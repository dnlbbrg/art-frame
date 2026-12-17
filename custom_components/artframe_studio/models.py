"""Shared data model. Every other module and the panel contract build on these types."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field, replace
from datetime import datetime
from enum import StrEnum
import hashlib
from typing import Any, Literal

from .serializable import Serializable


def log_id(device_id: str) -> str:
    """Return how a frame appears in the log: a short hash, never its serial (MAC) or name."""
    return "frame-" + hashlib.sha256(device_id.encode()).hexdigest()[:8]


class Capability(StrEnum):
    """Feature a frame model may or may not offer."""

    UPLOAD = "upload"
    NEXT_PREVIOUS = "next_previous"
    DELETE = "delete"
    ALBUM_LIST = "album_list"
    GALLERY_TITLES = "gallery_titles"
    BATTERY = "battery"
    FIRMWARE = "firmware"
    ONLINE_STATUS = "online_status"
    DISPLAY_MODE = "display_mode"
    UPLOAD_JOINS_ROTATION = "upload_joins_rotation"


class Support(StrEnum):
    """How sure we are a capability works on a given frame."""

    SUPPORTED = "supported"
    UNVERIFIED = "unverified"
    UNSUPPORTED = "unsupported"


class DeliveryPhase(StrEnum):
    """Lifecycle of one image delivery to one frame."""

    QUEUED = "queued"
    PREPARING = "preparing"
    BACKING_UP = "backing_up"
    EVICTING = "evicting"
    UPLOADING = "uploading"
    CONFIRMING = "confirming"
    SHOWN = "shown"
    REPLACED = "replaced"
    UNCONFIRMED = "unconfirmed"
    FAILED = "failed"
    CANCELLED = "cancelled"
    EXPIRED = "expired"

    @property
    def is_final(self) -> bool:
        """Return True when the delivery will not change any more."""
        return self in FINAL_PHASES


FINAL_PHASES = frozenset(
    {
        DeliveryPhase.SHOWN,
        DeliveryPhase.REPLACED,
        DeliveryPhase.UNCONFIRMED,
        DeliveryPhase.FAILED,
        DeliveryPhase.CANCELLED,
        DeliveryPhase.EXPIRED,
    }
)


type Orientation = Literal["portrait", "landscape"]

# Clockwise degrees a frame is physically turned, as set for it in the SwitchBot app. 0 and 180
# hang in portrait, 270 and 90 in landscape. Uploads go out upright and the cloud turns them by
# this angle (imaging_variant.variant_geometry); the mounting decides the upload's shape and how the
# panel turns the frame's stored buffer for its preview (imaging.upright).
MOUNTINGS = (0, 90, 180, 270)


def orientation_of(mounting: int) -> Orientation:
    """Return how a frame with this mounting hangs."""
    return "portrait" if mounting % 180 == 0 else "landscape"


def mounting_for(orientation: Orientation, mounting: int) -> int:
    """Return the mounting for an orientation, keeping an upside-down hang upside down."""
    if orientation_of(mounting) == orientation:
        return mounting
    flipped = mounting in (180, 90)
    if orientation == "landscape":
        return 90 if flipped else 270
    return 180 if flipped else 0


@dataclass(frozen=True, slots=True)
class FrameInfo(Serializable):
    """Static facts and user settings of one frame."""

    device_id: str
    name: str
    model: str
    generation: int | None
    firmware: str | None
    capabilities: dict[Capability, Support]
    mounting: int = 0
    mat_percent: float = 0.0
    contain_background: str = "blur"
    # Neither API reports size or frame colour; None means never set (frame_specs resolves it
    # to 13.3 in and the factory colour for the panel).
    size_class: str | None = None
    frame_color: str | None = None
    # Resolved from Home Assistant by house.py: where `name` came from ("ha" name_by_user,
    # "panel" legacy settings, "device" the SwitchBot name), the room and the label ids.
    name_source: str = "device"
    area_id: str | None = None
    label_ids: tuple[str, ...] = ()

    @property
    def orientation(self) -> Orientation:
        """Return portrait or landscape, as the frame is mounted."""
        return orientation_of(self.mounting)

    def to_dict(self) -> dict[str, Any]:
        """Return the stored fields plus the derived orientation."""
        return {**Serializable.to_dict(self), "orientation": self.orientation}

    @property
    def fetches_on_wake(self) -> bool:
        """Return True when an uploaded picture reaches the screen only at the frame's next wake.

        Read from the capability model: the frame takes uploads, but they do not join its
        rotation and its display mode cannot be read, which is what Gen 1 (FW V0.7-1.4) lacks.
        Evidence for leaving Gen 2 out: its uploads join the rotation and were confirmed 10 to
        61 s after the upload on both frames (design spec 2026-12-10, G1 and the API notes), and
        no fetch cycle was ever measured. Unknown models are unverified, so they keep the short
        confirm window instead of an open-ended wait.
        """
        caps = self.capabilities
        return (
            caps.get(Capability.UPLOAD) is Support.SUPPORTED
            and caps.get(Capability.UPLOAD_JOINS_ROTATION) is Support.UNSUPPORTED
            and caps.get(Capability.DISPLAY_MODE) is Support.UNSUPPORTED
        )

    def supports(self, capability: Capability) -> bool:
        """Return True when the capability is confirmed supported."""
        return self.capabilities.get(capability) is Support.SUPPORTED

    def offers(self, capability: Capability) -> bool:
        """Return True when the capability is supported or worth trying."""
        return self.capabilities.get(capability) in (Support.SUPPORTED, Support.UNVERIFIED)


@dataclass(frozen=True, slots=True)
class ReportedImage(Serializable):
    """Image the vendor cloud says the frame shows.

    `observed_at` is the poll that reported it. `shown_since` is when a change to this image
    was seen, None when it was already there at the first poll (the real start is unknown).
    """

    object_key: str
    url: str
    observed_at: datetime
    shown_since: datetime | None = None


@dataclass(frozen=True, slots=True)
class FrameStatus(Serializable):
    """One status observation of a frame.

    `offline_since` is the first poll that saw the frame offline, None while it is online
    or its state is unknown.
    """

    device_id: str
    online: bool | None
    battery: int | None
    display_mode: int | None
    firmware: str | None
    reported: ReportedImage | None
    observed_at: datetime
    offline_since: datetime | None = None


@dataclass(frozen=True, slots=True)
class AlbumEntry(Serializable):
    """One image in a frame's own album (app API)."""

    album_id: int
    image_index: int
    angle: int
    on_frame: bool
    thumb_url: str
    main_url: str
    title: str | None
    description: str | None
    created_by_api: bool


@dataclass(frozen=True, slots=True)
class Delivery(Serializable):
    """One image on its way to one frame."""

    id: str
    device_id: str
    image_id: str
    variant_key: str
    priority: int
    phase: DeliveryPhase
    created_at: datetime
    updated_at: datetime
    source: str
    fit: Literal["cover", "contain"] = "cover"
    temporary_seconds: int | None = None
    error: str | None = None
    timings: dict[str, float] = field(default_factory=dict)
    # When work started (the delivery left the queue), None while queued and on old records.
    work_started_at: datetime | None = None
    # When a parked wait for a sleeping frame gives up, frozen at park start; None otherwise.
    wait_until: datetime | None = None


@dataclass(frozen=True, slots=True)
class FrameOrigin(Serializable):
    """Where a library image was found on a frame: an album entry or the reported picture.

    `album_id` is set for an entry of the frame's own album (app API), `object_key` for the
    picture the cloud reported. `removed_at` is set once the entry left the frame's album.
    `mounting` is the mounting the stored copy was turned upright with; None on records from
    before it was kept (unknown, such a copy is never turned on a mounting change).
    """

    device_id: str
    album_id: int | None
    object_key: str | None
    added_at: datetime
    removed_at: datetime | None = None
    mounting: int | None = None

    def same_place(self, other: FrameOrigin) -> bool:
        """Return True when both are the same picture on the same frame.

        The identity is the frame plus the cloud object key: the album entry and the reported
        picture of one upload are one origin. Two album entries that differ in id stay apart,
        and records without a key (older ones) fall back to the album id.
        """
        if self.device_id != other.device_id:
            return False
        if self.album_id is not None and other.album_id is not None:
            return self.album_id == other.album_id
        if self.object_key is None or other.object_key is None:
            return self.album_id == other.album_id
        return self.object_key == other.object_key

    def merged_with(self, other: FrameOrigin) -> FrameOrigin:
        """Return one origin of two records of one place: the album entry, the earliest time.

        The mounting of ``self`` (the record already kept) wins when it is known.
        """
        base, rest = (self, other)
        if self.album_id is None and other.album_id is not None:
            base, rest = other, self
        return replace(
            base,
            object_key=base.object_key or rest.object_key,
            added_at=min(base.added_at, rest.added_at),
            mounting=self.mounting if self.mounting is not None else other.mounting,
        )


type FrameSyncState = Literal[
    "waiting", "syncing", "done", "current_only", "signed_out", "failed", "budget"
]


@dataclass(frozen=True, slots=True)
class FrameSyncStatus(Serializable):
    """How far copying one frame's pictures into the library got."""

    state: FrameSyncState
    done: int
    total: int
    imported: int
    removed: int
    failed: int
    synced_at: datetime | None
    retry_at: datetime | None


@dataclass(frozen=True, slots=True)
class ImageCredit(Serializable):
    """Who took a shipped picture and where it is published (the panel links both)."""

    name: str
    url: str
    site: str
    source_url: str


@dataclass(frozen=True, slots=True)
class LibraryImage(Serializable):
    """One image in the library."""

    id: str
    sha256: str
    title: str | None
    description: str | None
    albums: list[str]
    tags: list[str]
    source: str
    protected: bool
    width: int
    height: int
    focal: tuple[float, float]
    adjustments: dict[str, float]
    created_at: datetime
    trashed_at: datetime | None = None
    # Display hints from the thumbnail: average colour and a near-white edge.
    avg_color: str | None = None
    edge_light: bool = False
    # Bildstudio recipe v2; the original file is never changed.
    edit: dict[str, Any] | None = None
    # Frames this picture was found on; older sidecars load with none.
    origins: list[FrameOrigin] = field(default_factory=list)
    # Photographer credit of a starter picture; None for the user's own pictures.
    credit: ImageCredit | None = None
    # Uploaded file name or media path ("local/Urlaub/IMG_0042.jpg"); None before it was kept.
    original_name: str | None = None
    # PROCESSING_VERSION the thumbnail and display copy were made with; 0 for pictures of 0.1.7
    # and older, whose renders are rebuilt on first use when they lost colour data.
    render_version: int = 0
    # SHA-256 of every byte string received that this picture stands for and that differs from
    # `sha256`: the upload before optimisation, the pictures merged into it.
    received_sha256: list[str] = field(default_factory=list)
    # Perceptual hash (64 hex digits, library_intake.look_of); None for a flat picture.
    look: str | None = None
    # When the photo was taken (camera wall time, ISO without zone) and its EXIF sub-second digits.
    taken_at: str | None = None
    taken_subsec: str | None = None
    # {"de": ..., "en": ..., "cc": ...} nearest town of the GPS fix; coordinates are never stored.
    place: dict[str, str] | None = None
    # True when the integration wrote the current title (place and date, or frame and date).
    title_auto: bool = False
    # TIDY_VERSION the picture was processed at; 0 before.
    tidy: int = 0
    # Set on a picture moved to the trash as a duplicate: the id of the picture it was merged into.
    merged_into: str | None = None


@dataclass(frozen=True, slots=True)
class Album(Serializable):
    """A user album in the library."""

    id: str
    name: str
    cover_image_id: str | None
    image_ids: list[str]
    created_at: datetime


__all__ = [
    "FINAL_PHASES",
    "MOUNTINGS",
    "Album",
    "AlbumEntry",
    "Capability",
    "Delivery",
    "DeliveryPhase",
    "FrameInfo",
    "FrameOrigin",
    "FrameStatus",
    "FrameSyncState",
    "FrameSyncStatus",
    "LibraryImage",
    "Orientation",
    "ReportedImage",
    "Serializable",
    "Support",
    "asdict",
    "mounting_for",
    "orientation_of",
]
