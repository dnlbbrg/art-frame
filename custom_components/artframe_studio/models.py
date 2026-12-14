"""Shared data model. Every other module and the panel contract build on these types."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field, replace
from datetime import datetime
from enum import StrEnum
import hashlib
import logging
from typing import Any, Literal

from .serializable import Serializable

_LOGGER = logging.getLogger(__name__)


def log_id(device_id: str) -> str:
    """Return how a frame appears in the log: a short hash, never its serial (MAC) or name."""
    return "frame-" + hashlib.sha256(device_id.encode()).hexdigest()[:8]


def stored_dict(data: Any, key: str) -> dict[str, Any]:
    """Return what a Store loaded as a dict; any other JSON value starts the store empty.

    Home Assistant moves a file that is not JSON aside itself. Valid JSON of another shape (a hand
    edit, a half restored backup) reaches the loaders, and one bad file must not stop the setup.
    """
    if isinstance(data, dict):
        return data
    if data is not None:
        _LOGGER.warning(
            "Ignoring the stored %s: it holds %s, not an object", key, type(data).__name__
        )
    return {}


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
# this angle (imaging.variant_geometry); the mounting decides the upload's shape and how the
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
        """Return True when both point at the same album entry or reported picture."""
        if self.device_id != other.device_id:
            return False
        if self.album_id is not None or other.album_id is not None:
            return self.album_id == other.album_id
        return self.object_key == other.object_key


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


@dataclass(frozen=True, slots=True)
class Album(Serializable):
    """A user album in the library."""

    id: str
    name: str
    cover_image_id: str | None
    image_ids: list[str]
    created_at: datetime


@dataclass(frozen=True, slots=True)
class Placement(Serializable):
    """A frame on a place's background, coordinates relative 0..1."""

    device_id: str
    x: float
    y: float
    width: float
    # Legacy and ignored for display: the frame's own mounting is the source of truth for its
    # orientation on every wall. Kept so stored places still load.
    rotation: int = 0


@dataclass(frozen=True, slots=True)
class Place(Serializable):
    """A wall or room with a background and frames on it."""

    id: str
    name: str
    background_id: str
    placements: list[Placement]
    order: int = 0
    # True for the overview, the place that always holds every frame: its name stays empty and
    # the panel shows "Übersicht" or "Overview" in the viewer's language. It is never renamed
    # or deleted.
    default_name: bool = False
    # Millimetres of wall the photo width shows: the one scale every frame on it is drawn at.
    # A shipped photo's width comes from its manifest entry. None for an own photo saved before
    # it existed; the panel then takes the first placement's scale.
    wall_width_mm: float | None = None
    # True once the user set the wall width by hand: a shipped photo then keeps it instead of
    # the manifest width.
    wall_width_set: bool = False
    # True once the frames on a shipped photo were fitted to its free areas (places.refit does it
    # once for a place stored before free areas existed; a new place starts fitted).
    free_areas_fit: bool = False


type RotationSource = Literal["albums", "library", "frame"]
type RotationMode = Literal["rotate", "static"]


@dataclass(frozen=True, slots=True)
class Rotation(Serializable):
    """Automatic image rotation for a frame or a place (a frame's own setting when it replaces)."""

    id: str
    target_type: Literal["frame", "place"]
    target_id: str
    album_id: str
    interval_minutes: int
    windows: list[dict[str, Any]]
    order: Literal["shuffle", "sequential"]
    enabled: bool
    # Optional own name; the panel falls back to the album name.
    name: str | None = None
    # Optional HA condition entity (D:140): the rotation runs only while its state is "on".
    only_when: str | None = None
    # Where the pictures come from. "albums" reads album_ids (album_id mirrors album_ids[0] for the
    # entities and older panels), "library" every live library picture, "frame" the frame's own
    # pictures through the vendor's next command (frame target and "sequential" only).
    source: RotationSource = "albums"
    album_ids: list[str] = field(default_factory=list)
    # "static" is stored but never run: the frame keeps its picture, the other fields wait.
    mode: RotationMode = "rotate"
    # A frame rotation with this flag is the frame's own setting: place rotations skip the frame.
    replaces_place: bool = False

    @property
    def runs(self) -> bool:
        """Return True when the scheduler acts on this rotation."""
        return self.enabled and self.mode == "rotate"


def normalized(rotation: Rotation) -> Rotation:
    """Return the rotation with album_ids, album_id and replaces_place made consistent."""
    album_ids = list(dict.fromkeys(rotation.album_ids))
    album_id = rotation.album_id
    if rotation.source != "albums":
        album_ids, album_id = [], ""
    elif album_ids:
        album_id = album_ids[0]
    elif album_id:
        album_ids = [album_id]
    return replace(
        rotation,
        album_ids=album_ids,
        album_id=album_id,
        replaces_place=rotation.replaces_place and rotation.target_type == "frame",
    )


@dataclass(frozen=True, slots=True)
class SleepPlan(Serializable):
    """A named list of weekly windows in which the frames it reaches get no scheduled change."""

    id: str
    name: str | None
    # The rotation whose old quiet hours this plan came from, None for a plan made in the panel.
    origin_rotation_id: str | None
    target_type: Literal["home", "place", "frame"]
    target_id: str | None
    windows: list[dict[str, Any]]
    enabled: bool = True


@dataclass(frozen=True, slots=True)
class SleepHold(Serializable):
    """Sleep without a weekly rhythm: away until a return date, or open until woken."""

    id: str
    target_type: Literal["home", "place", "frame"]
    target_id: str | None
    # UTC instant, None for an open hold.
    until: datetime | None
    source: Literal["away", "switch", "service"]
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
    "Place",
    "Placement",
    "ReportedImage",
    "Rotation",
    "RotationMode",
    "RotationSource",
    "Serializable",
    "SleepHold",
    "SleepPlan",
    "Support",
    "asdict",
    "mounting_for",
    "normalized",
    "orientation_of",
]
