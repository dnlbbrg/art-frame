/**
 * Wire contract between the panel and the Python backend.
 *
 * Model types mirror custom_components/artframe_studio/models.py (`to_dict()` output, datetimes as
 * ISO strings, tuples as arrays). Wire records add the URLs and display hints the backend signs for
 * the panel. Websocket commands are typed in `CommandMap`; `COMMANDS` is the runtime list the mock
 * is checked against (test `mock and contract stay in sync`).
 */
import type { RecipeV2 } from "../editor/recipe";
import type {
  BatteryReply,
  BatteryWhatIf,
  FrameSleep,
  NeverRuns,
  SleepEntityIds,
  SleepHold,
  SleepPlan,
  SleepState,
} from "./contract-sleep";

export type * from "./contract-sleep";

type Iso = string;

export type Capability =
  | "upload"
  | "next_previous"
  | "delete"
  | "album_list"
  | "gallery_titles"
  | "battery"
  | "firmware"
  | "online_status"
  | "display_mode"
  | "upload_joins_rotation";
export type Support = "supported" | "unverified" | "unsupported";

export type DeliveryPhase =
  | "queued"
  | "preparing"
  | "backing_up"
  | "evicting"
  | "uploading"
  | "confirming"
  | "shown"
  | "replaced"
  | "unconfirmed"
  | "failed"
  | "cancelled"
  | "expired";

export const DELIVERY_PHASES: readonly DeliveryPhase[] = [
  "queued",
  "preparing",
  "backing_up",
  "evicting",
  "uploading",
  "confirming",
  "shown",
  "replaced",
  "unconfirmed",
  "failed",
  "cancelled",
  "expired",
];
export const FINAL_PHASES: ReadonlySet<DeliveryPhase> = new Set([
  "shown",
  "replaced",
  "unconfirmed",
  "failed",
  "cancelled",
  "expired",
]);

export type SizeClass = "7.1" | "7.3" | "13.3" | "31.5";
/** `black` and `walnut` are the factory frames of Gen 1 and Gen 2; `other` is a swapped frame of unknown colour. */
export type FrameColor = "black" | "walnut" | "other";

export interface FrameInfo {
  device_id: string;
  name: string;
  model: string;
  generation: number | null;
  firmware: string | null;
  capabilities: Partial<Record<Capability, Support>>;
  mounting: number;
  mat_percent: number;
  contain_background: string;
  /** Derived from mounting: 0 and 180 hang in portrait, 90 and 270 in landscape. */
  orientation?: "portrait" | "landscape";
  /** Size class in inches. No API reports it: resolved to 13.3 until the user sets it (`size_class_set`). */
  size_class: SizeClass;
  size_class_set: boolean;
  /** The frame around the panel. No API reports it: resolved to the factory frame until set. */
  frame_color: FrameColor;
  frame_color_set: boolean;
  /**
   * Where `name` comes from: "ha" (the device's name_by_user), "panel" (legacy frame_settings), "device" (the
   * SwitchBot name). The three house fields are always sent; they are optional here only because the fixtures
   * that predate them stay byte for byte as they were (fixtures-loader hash test).
   */
  name_source?: "ha" | "panel" | "device";
  /** The room (a Home Assistant area) the frame is in, null for none. */
  area_id?: string | null;
  /** Ids of `Home.labels` the frame carries. */
  label_ids?: string[];
}

/** A Home Assistant floor, in HA's own order. */
export interface HomeFloor {
  floor_id: string;
  name: string;
  icon: string | null;
  level: number | null;
}

/** A Home Assistant area (a room), in HA's global area order. */
export interface HomeArea {
  area_id: string;
  name: string;
  icon: string | null;
  /** Only an `/api/image/serve/…/256x256` URL, else null (the icon stands in). */
  picture: string | null;
  floor_id: string | null;
}

/** A label used by at least one frame (colour is deliberately not sent). */
interface HomeLabel {
  label_id: string;
  name: string;
  icon: string | null;
}

/** Floors, areas and used labels as Home Assistant keeps them; the backend never sorts them. */
export interface Home {
  floors: HomeFloor[];
  areas: HomeArea[];
  labels: HomeLabel[];
}

interface ReportedImage {
  object_key: string;
  url: string;
  /** The poll that reported it. */
  observed_at: Iso;
  /** When a change to this image was seen; null when it was already there at the first poll. */
  shown_since: Iso | null;
}

interface FrameStatus {
  device_id: string;
  online: boolean | null;
  battery: number | null;
  display_mode: number | null;
  firmware: string | null;
  reported: ReportedImage | null;
  observed_at: Iso;
  /** The first poll that saw the frame offline; null while online or unknown. */
  offline_since: Iso | null;
}

export interface AlbumEntry {
  album_id: number;
  image_index: number;
  angle: number;
  on_frame: boolean;
  title: string | null;
  description: string | null;
  created_by_api: boolean;
}

interface Delivery {
  id: string;
  device_id: string;
  image_id: string;
  variant_key: string;
  priority: number;
  phase: DeliveryPhase;
  created_at: Iso;
  updated_at: Iso;
  source: string;
  fit: "cover" | "contain";
  temporary_seconds: number | null;
  error: string | null;
  timings: Record<string, number>;
}

/** Delivery as sent to the panel: model plus what a ticket needs to show the picture. */
export interface DeliveryEntry extends Delivery {
  image_title: string | null;
  /** Signed 400 px thumbnail of the picture being sent. */
  image_thumb_url: string | null;
  image_avg_color: string | null;
  /**
   * The backend's frozen end of waiting for a sleeping frame, set when the delivery parks. The panel uses it
   * instead of recomputing the end from the live rhythm; absent or null on older backends and unparked jobs.
   */
  wait_until?: Iso | null;
  /** When the delivery left the queued phase; the stuck check and the ticket timer count from here. Absent on older backends (created_at then). */
  work_started_at?: Iso | null;
}

interface LibraryImage {
  id: string;
  sha256: string;
  title: string | null;
  description: string | null;
  albums: string[];
  tags: string[];
  source: string;
  protected: boolean;
  width: number;
  height: number;
  focal: [number, number];
  adjustments: Record<string, number>;
  created_at: Iso;
  trashed_at: Iso | null;
  /** Frames this picture was found on (album entry or reported picture); empty for own uploads never shown. */
  origins: FrameOrigin[];
  /** Photographer credit of a starter picture (source "starter"); null for own pictures, absent in older fixtures. */
  credit?: ImageCredit | null;
}

/** Who took a shipped picture and where it is published. */
export interface ImageCredit {
  name: string;
  url: string;
  site: string;
  source_url: string;
}

/** Where a library picture was found on a frame. */
interface FrameOrigin {
  device_id: string;
  /** Entry of the frame's own album (app account), null for the picture the cloud reported. */
  album_id: number | null;
  object_key: string | null;
  added_at: Iso;
  /** Set once the entry left the frame's album; the library copy stays. */
  removed_at: Iso | null;
  /** The mounting the stored copy was turned upright with; absent on older records. */
  mounting?: number | null;
}

/** How far copying one frame's pictures into the library got. */
export type FrameSyncState = "waiting" | "syncing" | "done" | "current_only" | "signed_out" | "failed" | "budget";

export interface FrameSyncStatus {
  state: FrameSyncState;
  /** Downloads finished and planned in the running pass. */
  done: number;
  total: number;
  /** Library copies of this frame's pictures. */
  imported: number;
  /** Copies whose album entry left the frame. */
  removed: number;
  /** Entries that could not be copied in the last pass. */
  failed: number;
  synced_at: Iso | null;
  /** When a failed pass is tried again, or when the daily limit ends. */
  retry_at: Iso | null;
}

export interface Album {
  id: string;
  name: string;
  cover_image_id: string | null;
  image_ids: string[];
  created_at: Iso;
}

export interface Placement {
  device_id: string;
  x: number;
  y: number;
  width: number;
  /**
   * Legacy, ignored: the frame's own mounting decides how it is drawn on every wall. The panel writes 0; the backend still accepts 0, 90, 180 or 270.
   */
  rotation: number;
}

/** The background id of the plain wall ("Ohne Foto"): a place without a photo (`PLAIN_BACKGROUND` in the backend `places.py`). */
export const PLAIN_BACKGROUND = "plain";

export interface Place {
  id: string;
  name: string;
  background_id: string;
  placements: Placement[];
  order: number;
  /** The place for frames without an area: `name` is empty and the panel shows its own default name until a rename. */
  default_name?: boolean;
  /** Millimetres of wall the photo width shows: the one scale of every frame on it. A shipped photo's width; null for an own photo until it was saved once. */
  wall_width_mm?: number | null;
  /** The user set the wall's width by hand: a shipped photo then keeps it instead of its own `width_mm`. */
  wall_width_set?: boolean;
}

export interface RotationWindow {
  days: number[];
  start: string;
  end: string;
  album_id: string;
}

export type RotationSource = "albums" | "library" | "frame";
type RotationMode = "rotate" | "static";

export interface Rotation {
  id: string;
  target_type: "frame" | "place";
  target_id: string;
  /** Mirrors album_ids[0] for an albums source, "" for the library or the frame. */
  album_id: string;
  interval_minutes: number;
  windows: RotationWindow[];
  order: "shuffle" | "sequential";
  /** Gone from the wire: the backend turned quiet hours into sleep plans and no longer sends this. Optional until the views drop their reads. */
  quiet_hours?: [string, string] | null;
  enabled: boolean;
  /** Optional own name; the list falls back to the album name. */
  name?: string;
  only_when?: string | null;
  source: RotationSource;
  /** The albums in the user's order (in order mode: this order, then each album's order). */
  album_ids: string[];
  /** "static" is stored but never run. */
  mode: RotationMode;
  /** A frame rotation that replaces the rotations of the frame's walls for this frame. */
  replaces_place: boolean;
}

/** What a draft sends: the new fields are optional, the backend fills its defaults. */
export type RotationDraft = Omit<Rotation, "id" | "source" | "album_ids" | "mode" | "replaces_place"> &
  Partial<Pick<Rotation, "id" | "source" | "album_ids" | "mode" | "replaces_place">>;

/** The cost of one preset interval for a draft (`rotation/preview_usage`). */
export interface IntervalCost {
  minutes: number;
  changes_per_day: Record<string, number>;
  requests_per_day: number;
  projected: number;
  fits: boolean;
  dwell_minutes: Record<string, number>;
}

export interface RotationPreview {
  projected: number;
  base_load: number;
  limit: number;
  share: number;
  battery: Record<string, BatteryWhatIf[]>;
  calls_per_change: number;
  per_interval: IntervalCost[];
}

/* ---------------------------------------------------------------- wire records */

/** Library image as sent to the panel: model plus signed URLs and display hints. */
export interface ImageEntry extends LibraryImage {
  /** Signed 400 px WebP thumbnail. */
  thumb_url: string;
  /** Signed 1200 px display variant. */
  image_url: string;
  /** Average colour (`#rrggbb`) shown until the image has loaded. */
  avg_color: string;
  /** True when the image edge is near white (draws a hairline ring). */
  edge_light: boolean;
}

/** Upload and import answers: an image entry plus the size of the stored copy when it was scaled. */
export type UploadedEntry = ImageEntry & { scaled?: [number, number] };

export interface ConfirmStats {
  /** Median seconds from upload to confirmation, from history. */
  median_s: number;
  /** 90th percentile of the same. */
  p90_s: number;
  /**
   * Set for a frame that sleeps between changes (Gen 1): it fetches an uploaded picture only when it wakes.
   * The two rhythm figures are null while no rhythm is backed; `cap_s` is the longest the backend keeps waiting.
   */
  wake?: { last_at: Iso | null; every_s: number | null; cap_s: number } | null;
}

/** One frame as sent to the panel. */
export interface FrameEntry {
  info: FrameInfo;
  status: FrameStatus | null;
  /** Signed URL of the cached image the frame reported (null when none yet). */
  current_url: string | null;
  /** Average colour of the current image. */
  avg_color: string | null;
  /** Title of the library image the frame shows, when it is one of ours. */
  current_title: string | null;
  /** Library copy of the picture the frame reports (or the last delivery shown), null when none. */
  current_image_id: string | null;
  confirm_stats: ConfirmStats | null;
  next_change: { at: Iso; title: string | null } | null;
  /** Set while a temporary show is running. */
  temporary: { until: Iso; restores_title: string | null } | null;
  /** Set while a manual send holds the frame's schedules back; they continue at `until` by themselves. */
  schedule_paused: { until: Iso } | null;
  /** Seconds between status polls right now (stale detection uses 3x). */
  poll_interval_s: number;
  /** The frame's own slideshow may show something else than the cloud reports (Gen 1, or displayMode 1). */
  reported_may_lag: boolean;
}

export interface BackgroundEntry {
  id: string;
  name: string | Record<string, string>;
  shipped: boolean;
  url: string;
  default_slots: { x: number; y: number; width: number }[];
  /** Millimetres of wall a shipped photo shows across, estimated from its furniture; null for an own photo. */
  width_mm?: number | null;
  /**
   * Plain wall of a shipped photo where frames can hang (photo fractions, possibly overlapping): an automatic position
   * lies fully inside one of them. Empty for an own photo, which counts as free all over.
   */
  free_areas?: { x: number; y: number; w: number; h: number }[];
  /** An own photo: the uploaded photo before its crop (the crop step shows it). */
  original_url?: string;
  /** An own photo: its 3 : 2 part of the original, as fractions; null when stored before photos could be cropped. */
  crop?: BackgroundBox | null;
  /** An own photo: the line of known length on it that gives `width_mm`; null until measured. */
  measure?: BackgroundMeasure | null;
}

/** A rectangle on a photo, as fractions of its width and height. */
export interface BackgroundBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A line on the 3 : 2 photo (fractions) that is `mm` long on the wall. */
export interface BackgroundMeasure {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  mm: number;
}

export interface Usage {
  used_today: number;
  /** Request share per day for this integration. */
  share: number;
  /** Requests held back for other integrations. */
  reserve: number;
  projected: number | null;
  /** Detail the instrument draws when present; each block hides without it. */
  by_kind?: { status: number; confirm: number; command: number };
  /** Calls of the SwitchBot app account (own limit); present only while that account is connected. */
  app_calls?: number;
  /** Used requests per local hour, 24 entries. */
  hourly?: number[];
  /** Requests of today per device id. Calls that name no frame (the device list) are in used_today only, so the sum can be lower. */
  by_device?: Record<string, number>;
  /** The finished days before today, at most seven and fewer on a young install, oldest first. */
  history?: { day: string; used: number; share: number }[];
}

/** Facts for Settings: version, links and what the integration stores on the server. */
export interface SystemInfo {
  version: string;
  docs_url?: string;
  issues_url?: string;
  /** Base of the album ZIP download; the album id is appended. */
  zip_url?: string;
  /** Admin only: signed ZIP download per album id (a plain link carries no login). */
  zip_urls?: Record<string, string>;
  /** Sizes in bytes. */
  /** `free` is the free disk space on the server; it is not part of `total`. */
  storage?: {
    total: number;
    originals: number;
    variants: number;
    thumbs: number;
    trash: number;
    free: number;
    path: string;
    /** How many things each part holds: pictures for originals and trash, files for variants and thumbnails. */
    counts?: { originals: number; variants: number; thumbs: number; trash: number };
  };
}

export type AppConnectionState = "none" | "ok" | "needs_login";

export interface Bootstrap {
  /** False when the integration has no config entry. */
  configured: boolean;
  /** The config entry id (Home Assistant's own reload service needs it); null while no entry exists. */
  entry_id?: string | null;
  is_admin: boolean;
  /** Admin only: the SwitchBot app login failed (repair issue `app_auth_failed`). */
  app_auth_failed: boolean;
  /** Admin only: "none" without an app account, "needs_login" while a new login is due. */
  app_connection: AppConnectionState;
  frames: FrameEntry[];
  places: Place[];
  albums: Album[];
  backgrounds: BackgroundEntry[];
  rotations: Rotation[];
  /** Recent deliveries, live and finished, newest first (last 50). */
  deliveries: DeliveryEntry[];
  usage: Usage;
  /** Per frame: copying its pictures into the library (empty when not configured). */
  frame_sync: Record<string, FrameSyncStatus>;
  /** Optional only for the fixtures that predate it; the backend always sends it. */
  home?: Home;
  system?: SystemInfo;
  /** Optional only for the fixtures that predate it; the backend always sends it. */
  sleep?: SleepState;
}

interface LibraryPage {
  images: ImageEntry[];
  next_cursor: string | null;
  /** Total matching images (for headers like "128 Bilder"). */
  total: number;
}

export interface FrameAlbum {
  /**
   * `image_id` is the picture's copy in the library (null while it is not copied yet); `in_trash` says that
   * copy lies in the trash: the trash takes it out of the library only, the picture stays on the frame.
   */
  entries: (AlbumEntry & { proxied_thumb_url: string; image_id?: string | null; in_trash?: boolean })[];
  capacity: number;
}

/** Live updates pushed by `artframe_studio/subscribe`. */
export type LiveEvent =
  | { type: "frame"; entry: FrameEntry }
  | { type: "delivery"; delivery: DeliveryEntry }
  | { type: "library"; change: "upsert" | "trashed" | "restored"; images: ImageEntry[] }
  /** Gone for good: only the ids, so the panel drops them. */
  | { type: "library"; change: "deleted"; images: { id: string }[] }
  | { type: "albums"; albums: Album[] }
  | { type: "places"; places: Place[] }
  | { type: "rotations"; rotations: Rotation[] }
  /** Plans, holds or a frame's sleep figures changed. */
  | { type: "sleep"; sleep: SleepState }
  | { type: "usage"; usage: Usage }
  | { type: "app_auth"; failed: boolean }
  | { type: "app_connection"; state: AppConnectionState }
  | { type: "frame_sync"; device_id: string; status: FrameSyncStatus }
  /** Floors, areas or labels changed in Home Assistant; the frames whose name or room changed follow as "frame" events. */
  | { type: "home"; home: Home };

/* ---------------------------------------------------------------- commands */

export interface SendRequest {
  image_ids: string[];
  targets: string[];
  fit: "cover" | "contain";
  temporary_seconds?: number | null;
}

/** Reply of the edit commands: the stored recipe and its revision (0 before the first save). */
interface EditReply {
  recipe: RecipeV2 | null;
  rev: number;
  /** Display name of whoever saved the recipe last, when Home Assistant knows the user. */
  updated_by_name?: string | null;
}

export interface CommandMap {
  "artframe_studio/bootstrap": { req: Record<string, never>; res: Bootstrap };
  "artframe_studio/library/list": {
    req: { cursor?: string | null; limit?: number; album?: string | null; query?: string | null; view?: "all" | "imports" | "trash"; frame?: string | null };
    res: LibraryPage;
  };
  "artframe_studio/library/update": {
    req: { image_id: string; title?: string | null; description?: string | null; albums?: string[]; tags?: string[]; focal?: [number, number]; adjustments?: Record<string, number> };
    res: ImageEntry;
  };
  /** Bildstudio recipe v2; `recipe` is null when the image was never edited. */
  "artframe_studio/library/get_edit": { req: { image_id: string }; res: EditReply };
  /** Fails with `edit_conflict` when someone saved since `base_rev`. */
  "artframe_studio/library/save_edit": { req: { image_id: string; recipe: RecipeV2; base_rev?: number | null }; res: EditReply };
  "artframe_studio/library/clear_edit": { req: { image_id: string }; res: EditReply };
  "artframe_studio/library/trash": { req: { image_ids: string[] }; res: { trashed: string[] } };
  "artframe_studio/library/restore": { req: { image_ids: string[] }; res: { restored: string[] } };
  /** Panel extension: delete forever from the trash (admin). */
  "artframe_studio/library/purge": { req: { image_ids: string[] | "all" }; res: { purged: number } };
  "artframe_studio/album/create": { req: { name: string; image_ids?: string[] }; res: Album };
  "artframe_studio/album/update": { req: { album_id: string; name?: string; image_ids?: string[]; cover_image_id?: string | null }; res: Album };
  "artframe_studio/album/delete": { req: { album_id: string; with_images?: boolean }; res: Record<string, never> };
  "artframe_studio/send": { req: SendRequest; res: { deliveries: DeliveryEntry[] } };
  "artframe_studio/delivery/cancel": { req: { delivery_id: string }; res: { cancelled: boolean } };
  /** Panel extension: re-poll once, restore after a temporary show, end a schedule pause, next and previous image. */
  "artframe_studio/frame/command": {
    req: { device_id: string; command: "next" | "previous" | "restore" | "resume_schedule" | "recheck" };
    res: Record<string, never>;
  };
  "artframe_studio/frame/update": {
    req: {
      device_id: string;
      /** Writes the device's name_by_user in Home Assistant; an empty string clears it. */
      name?: string;
      /** The frame's room in Home Assistant, null for none; an unknown id is refused. */
      area_id?: string | null;
      mounting?: number;
      /** Shorthand that turns the mounting by 90 degrees, keeping an upside-down hang. */
      orientation?: "portrait" | "landscape";
      mat_percent?: number;
      contain_background?: string;
      /** Must exist for the frame's generation (`SIZE_CLASSES` and `colorsFor` in data/frame-specs). */
      size_class?: SizeClass;
      frame_color?: FrameColor;
    };
    res: FrameEntry;
  };
  /** `fresh: false` (panel extension) signs the album the backend already holds anew, without an app request. */
  "artframe_studio/frame/album": { req: { device_id: string; fresh?: boolean }; res: FrameAlbum };
  /** Panel extension: delete one image on the frame after backing its album up to the library (admin). */
  "artframe_studio/frame/delete": {
    req: { device_id: string; which: "oldest" | "newest" | "random" };
    res: { deleted_index: number | null; remaining: number | null };
  };
  /** Copy the frames' pictures again now, after a failure or a reached daily limit (admin). */
  "artframe_studio/frame_sync/retry": { req: { device_id?: string }; res: { frame_sync: Record<string, FrameSyncStatus> } };
  "artframe_studio/place/create": { req: { name: string; background_id: string }; res: Place };
  "artframe_studio/place/update": { req: { place_id: string; name?: string; background_id?: string; order?: number }; res: Place };
  "artframe_studio/place/delete": { req: { place_id: string }; res: Record<string, never> };
  "artframe_studio/place/placements": { req: { place_id: string; placements: Placement[]; wall_width_mm?: number }; res: Place };
  "artframe_studio/background/update": { req: { background_id: string; name?: string; crop?: BackgroundBox; measure?: BackgroundMeasure | null; free_area?: BackgroundBox | null }; res: { background: BackgroundEntry } };
  "artframe_studio/background/delete": { req: { background_id: string }; res: { moved: string[]; places: Place[] } };
  "artframe_studio/rotation/upsert": { req: { rotation: RotationDraft }; res: Rotation };
  "artframe_studio/rotation/delete": { req: { rotation_id: string }; res: Record<string, never> };
  "artframe_studio/rotation/enable": { req: { rotation_id: string; enabled: boolean }; res: Rotation };
  "artframe_studio/rotation/preview_usage": { req: { rotation: RotationDraft }; res: RotationPreview };
  /** The integration's daily share of the account's requests (admin); 1 000 to 9 500 as in the options flow, applied without a reload. */
  "artframe_studio/usage/set_share": { req: { share: number }; res: Usage };
  "artframe_studio/battery_runtime": { req: { device_id: string }; res: BatteryReply };
  "artframe_studio/sleep/plan_upsert": { req: { plan: Omit<SleepPlan, "id"> & { id?: string } }; res: { plan: SleepPlan; never_runs: NeverRuns[] } };
  "artframe_studio/sleep/plan_preview": { req: { plan: Omit<SleepPlan, "id"> & { id?: string } }; res: { frames: FrameSleep[]; never_runs: NeverRuns[] } };
  "artframe_studio/sleep/plan_delete": { req: { plan_id: string }; res: Record<string, never> };
  "artframe_studio/sleep/plan_enable": { req: { plan_id: string; enabled: boolean }; res: Record<string, never> };
  /** `until` an ISO time puts the whole home to sleep until then, null ends that away hold. */
  "artframe_studio/sleep/away": { req: { until: string | null }; res: { hold?: SleepHold } };
  /** Ends every hold that reaches the frame or place; with neither, the whole home. Plans stay. */
  "artframe_studio/sleep/wake": { req: { device_id?: string; place_id?: string }; res: Record<string, never> };
  /** The ids Home Assistant registered for the sleep entities; null (or no plan key) while one is not registered. */
  "artframe_studio/sleep/entity_ids": { req: Record<string, never>; res: SleepEntityIds };
  "artframe_studio/import_media": { req: { media_content_id: string; album_id?: string | null }; res: UploadedEntry };
  /* Home Assistant's own service call (core websocket command), never an integration endpoint. */
  call_service: { req: { domain: string; service: string; service_data?: Record<string, unknown> }; res: unknown };
  /* Home Assistant's own per-user frontend data (core frontend component), not this integration's. */
  "frontend/get_user_data": { req: { key: string }; res: { value: unknown } };
  "frontend/set_user_data": { req: { key: string; value: unknown }; res: null };
}

export type CommandName = keyof CommandMap;
export const COMMANDS = [
  "artframe_studio/bootstrap",
  "artframe_studio/library/list",
  "artframe_studio/library/update",
  "artframe_studio/library/get_edit",
  "artframe_studio/library/save_edit",
  "artframe_studio/library/clear_edit",
  "artframe_studio/library/trash",
  "artframe_studio/library/restore",
  "artframe_studio/library/purge",
  "artframe_studio/album/create",
  "artframe_studio/album/update",
  "artframe_studio/album/delete",
  "artframe_studio/send",
  "artframe_studio/delivery/cancel",
  "artframe_studio/frame/command",
  "artframe_studio/frame/update",
  "artframe_studio/frame/album",
  "artframe_studio/frame/delete",
  "artframe_studio/frame_sync/retry",
  "artframe_studio/place/create",
  "artframe_studio/place/update",
  "artframe_studio/place/delete",
  "artframe_studio/place/placements",
  "artframe_studio/background/update",
  "artframe_studio/background/delete",
  "artframe_studio/rotation/upsert",
  "artframe_studio/rotation/delete",
  "artframe_studio/rotation/enable",
  "artframe_studio/rotation/preview_usage",
  "artframe_studio/usage/set_share",
  "artframe_studio/battery_runtime",
  "artframe_studio/sleep/plan_upsert",
  "artframe_studio/sleep/plan_preview",
  "artframe_studio/sleep/plan_delete",
  "artframe_studio/sleep/plan_enable",
  "artframe_studio/sleep/away",
  "artframe_studio/sleep/wake",
  "artframe_studio/sleep/entity_ids",
  "artframe_studio/import_media",
  "call_service",
  "frontend/get_user_data",
  "frontend/set_user_data",
] as const satisfies readonly CommandName[];
export const SUBSCRIBE_COMMAND = "artframe_studio/subscribe";

/** Upload endpoint (multipart, streamed to a temp file on the server). */
export const UPLOAD_URL = "/api/artframe_studio/upload";
/** Own wall photo upload (multipart: `name` or `background_id` to replace, then `file`; admin only). Answers `{ background }`. */
export const BACKGROUND_UPLOAD_URL = "/api/artframe_studio/background";

/** Minimal slice of Home Assistant's `hass` object the panel uses. */
export interface HassLike {
  language?: string;
  locale?: { language: string; time_format?: string };
  /** `theme` is the instance default, `themes` the loaded theme names (public frontend state). */
  themes?: { darkMode?: boolean; theme?: string; themes?: Record<string, unknown> };
  /** The theme the user picked in their profile, if any. */
  selectedTheme?: { theme?: string } | null;
  user?: { is_admin: boolean; name?: string };
  connected?: boolean;
  connection?: {
    subscribeMessage<T>(cb: (msg: T) => void, msg: Record<string, unknown>): Promise<() => Promise<void> | void>;
    sendMessagePromise<T>(msg: Record<string, unknown>): Promise<T>;
  };
  callWS?<T>(msg: Record<string, unknown>): Promise<T>;
  auth?: { data?: { access_token?: string }; accessToken?: string; refreshAccessToken?(): Promise<void> };
}

/* ---------------------------------------------------------------- runtime key lists */
/* Used by tests to keep the mock fixtures honest: every key of the wire type, no more, no fewer. */

type AllKeys<T, K extends readonly (keyof T)[]> = [Exclude<keyof T, K[number]>] extends [never] ? true : never;

export const FRAME_ENTRY_KEYS = [
  "info",
  "status",
  "current_url",
  "avg_color",
  "current_title",
  "current_image_id",
  "confirm_stats",
  "next_change",
  "temporary",
  "schedule_paused",
  "poll_interval_s",
  "reported_may_lag",
] as const satisfies readonly (keyof FrameEntry)[];
export const IMAGE_ENTRY_KEYS = [
  "id",
  "sha256",
  "title",
  "description",
  "albums",
  "tags",
  "source",
  "protected",
  "width",
  "height",
  "focal",
  "adjustments",
  "created_at",
  "trashed_at",
  "origins",
  "credit",
  "thumb_url",
  "image_url",
  "avg_color",
  "edge_light",
] as const satisfies readonly (keyof ImageEntry)[];
export const DELIVERY_KEYS = [
  "image_title",
  "image_thumb_url",
  "image_avg_color",
  "id",
  "device_id",
  "image_id",
  "variant_key",
  "priority",
  "phase",
  "created_at",
  "updated_at",
  "source",
  "fit",
  "temporary_seconds",
  "error",
  "timings",
  "wait_until",
  "work_started_at",
] as const satisfies readonly (keyof DeliveryEntry)[];
export const BOOTSTRAP_KEYS = [
  "configured",
  "entry_id",
  "is_admin",
  "app_auth_failed",
  "app_connection",
  "frames",
  "places",
  "albums",
  "backgrounds",
  "rotations",
  "deliveries",
  "usage",
  "frame_sync",
  "home",
  "system",
  "sleep",
] as const satisfies readonly (keyof Bootstrap)[];

// Compile-time exhaustiveness: adding a field to a wire type without listing it above fails the type check.
export const KEYS_ARE_EXHAUSTIVE: [
  AllKeys<FrameEntry, typeof FRAME_ENTRY_KEYS>,
  AllKeys<ImageEntry, typeof IMAGE_ENTRY_KEYS>,
  AllKeys<DeliveryEntry, typeof DELIVERY_KEYS>,
  AllKeys<Bootstrap, typeof BOOTSTRAP_KEYS>,
] = [true, true, true, true];
