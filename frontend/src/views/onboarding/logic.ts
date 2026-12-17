/**
 * Pure rules of the first run: the four chapters, when the panel opens the
 * first run on its own, the saved progress, mounting choices, the delivery steps told in plain
 * language and the quick schedule. No DOM in here, so the rules are tested in isolation.
 */
import type { DeliveryPhase, FrameEntry, Placement, Rotation } from "../../api/contract";
import type { House } from "../../data/house";
import { DEFAULT_SHAPE, heightFor, PHOTO_ASPECT, placeOrder, settle, type Rect, type Shape } from "../wall/geometry";

export const CHAPTERS = ["frames", "walls", "image", "automation"] as const;
export type ChapterId = (typeof CHAPTERS)[number];
/** The chapters plus the closing screen. */
export type StepId = ChapterId | "done";

export interface Progress {
  /** Where the user was last. */
  step: StepId;
  /** Chapters the user went through (moved on with the primary action). */
  done: ChapterId[];
  /** The user closed the first run with "Später": it does not open on its own any more. */
  later: boolean;
  /** The closing screen was reached. */
  finished: boolean;
}

export const FRESH: Progress = { step: "frames", done: [], later: false, finished: false };
/** Where this browser keeps the step and the chapters gone through. */
export const PROGRESS_KEY = "artframe_studio.onboarding";
/**
 * Key of Home Assistant's own per-user frontend data (frontend/get_user_data) that holds "Später" and
 * finished, so a new browser or phone of the same user does not offer the first run again.
 */
export const USER_DATA_KEY = "artframe_studio_onboarding";

type StorageLike = Pick<Storage, "getItem" | "setItem">;
type Remembered = Pick<Progress, "later" | "finished">;

/** Home Assistant's per-user frontend data, as the store reaches it through its transport. */
export interface UserData {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<unknown>;
}

// what the HA user decided, primed once per panel start so loadProgress() stays synchronous
let remembered: Remembered = { later: false, finished: false };
let userData: UserData | null = null;

function storage(): StorageLike | undefined {
  try {
    return globalThis.localStorage ?? undefined;
  } catch {
    return undefined;
  }
}

function rememberedOf(value: unknown): Remembered {
  const v = value && typeof value === "object" ? (value as Partial<Remembered>) : {};
  return { later: v.later === true, finished: v.finished === true };
}

/**
 * Read the user's first run decisions from Home Assistant before the panel turns ready. Never
 * rejects: without the user data (an old core, a lost connection) this browser's progress decides.
 */
export async function primeProgress(source: UserData): Promise<void> {
  userData = source;
  try {
    remembered = rememberedOf(await source.get(USER_DATA_KEY));
  } catch {
    remembered = { later: false, finished: false };
  }
}

/** This browser's step and chapters, with "Später" and finished from either this browser or the HA user. */
export function loadProgress(store: StorageLike | undefined = storage()): Progress {
  const local = ((): Progress => {
    try {
      const raw = store?.getItem(PROGRESS_KEY);
      const data: unknown = raw ? JSON.parse(raw) : null;
      if (!data || typeof data !== "object") return { ...FRESH };
      const d = data as Partial<Progress>;
      const steps: readonly string[] = [...CHAPTERS, "done"];
      return {
        step: typeof d.step === "string" && steps.includes(d.step) ? d.step : "frames",
        done: Array.isArray(d.done) ? d.done.filter((c): c is ChapterId => (CHAPTERS as readonly string[]).includes(c)) : [],
        later: d.later === true,
        finished: d.finished === true,
      };
    } catch {
      return { ...FRESH };
    }
  })();
  return { ...local, later: local.later || remembered.later, finished: local.finished || remembered.finished };
}

/** Keep the progress in this browser; "Später" and finished also go to the HA user when they change. */
export function saveProgress(progress: Progress, store: StorageLike | undefined = storage()): void {
  try {
    store?.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    /* private mode or full storage: progress only lasts for this session */
  }
  if (progress.later === remembered.later && progress.finished === remembered.finished) return;
  remembered = { later: progress.later, finished: progress.finished };
  // a failed write leaves this browser's copy; the next change tries again
  void userData?.set(USER_DATA_KEY, remembered).catch(() => undefined);
}

/** Mark a chapter as gone through and move to the next step. */
export function advance(progress: Progress, from: ChapterId): Progress {
  const done = progress.done.includes(from) ? progress.done : [...progress.done, from];
  const next = CHAPTERS[CHAPTERS.indexOf(from) + 1] ?? "done";
  return { ...progress, done, step: next, finished: progress.finished || next === "done" };
}

export interface FirstRunFacts {
  status: string;
  isAdmin: boolean;
  frames: number;
  rotations: number;
  deliveries: number;
  /** Places on the wall; the backend creates them on its own (by area, and the "Übersicht" of every frame). */
  places?: number;
  /** Every frame carries a name of its own, not the name its maker gave it. */
  named?: boolean;
}

/**
 * Whether a frame was given a name of its own (in the SwitchBot app or here) rather than the
 * maker's default, which starts with the model ("AI Art Frame 3C").
 * shortcut: judged by the name alone; upgrade when the API says whether a name was set by hand
 */
export function hasOwnName(info: { name: string; model: string; device_id: string }): boolean {
  const name = info.name.trim().toLowerCase();
  const model = info.model.trim().toLowerCase();
  return name !== "" && name !== info.device_id.toLowerCase() && !(model && name.startsWith(model));
}

/**
 * The first run opens on its own once after setup: for an admin, when frames exist but nothing was
 * ever sent or scheduled, and the user neither finished it nor put it off. A user who set the frames
 * up elsewhere (named frames on places, nothing sent from here, such as an owner of the SwitchBot
 * app) does not need it either.
 */
export function shouldAutoShow(facts: FirstRunFacts, progress: Progress): boolean {
  if (facts.status !== "ready" || !facts.isAdmin) return false;
  if (progress.later || progress.finished) return false;
  if ((facts.places ?? 0) > 0 && facts.named === true) return false;
  return facts.frames > 0 && facts.rotations === 0 && facts.deliveries === 0;
}

/* ------------------------------------------------------------------ mounting */

/** 0 portrait, 270 landscape; upside down: 180 portrait, 90 landscape (models.mounting_for). */
export function mountingFor(orientation: "portrait" | "landscape", upsideDown: boolean): number {
  if (orientation === "portrait") return upsideDown ? 180 : 0;
  return upsideDown ? 90 : 270;
}

export function isUpsideDown(mounting: number): boolean {
  return mounting === 90 || mounting === 180;
}

/** Degrees the preview turns from one mounting to the next, the short way round. */
export function turnDegrees(from: number, to: number): number {
  const d = (((to - from) % 360) + 360) % 360;
  return d > 180 ? d - 360 : d;
}

/* ------------------------------------------------------------------ walls */

/**
 * The wall a new place starts on: the preferred one, or the first shipped wall with a free slot for
 * every frame, so no frame lands on furniture (same rule as places.default_background).
 */
export function defaultBackground<T extends { id: string; shipped: boolean; default_slots: readonly unknown[] }>(backgrounds: readonly T[], preferredId: string, count: number): T | undefined {
  const preferred = backgrounds.find((b) => b.id === preferredId);
  if (preferred && count <= preferred.default_slots.length) return preferred;
  return backgrounds.find((b) => b.shipped && b.default_slots.length >= count) ?? preferred ?? backgrounds[0];
}

type Slot = { x: number; y: number; width: number };

const roundSlot = (s: Slot): Slot => {
  const r = (n: number): number => Math.round(n * 10_000) / 10_000;
  return { x: r(s.x), y: r(s.y), width: r(s.width) };
};

/**
 * A centred block of rows at mid height, for a photo without slots.
 * shortcut: an own photo has no known furniture, so the block may cover some; upgrade when an
 * upload can carry free wall slots.
 */
function looseBlock(count: number): Slot[] {
  const cols = Math.min(count, Math.max(4, Math.ceil(Math.sqrt(count))));
  const rows = Math.ceil(count / cols);
  const gap = 0.03;
  const gapY = gap * PHOTO_ASPECT;
  const width = Math.min(0.1, 0.9 / cols - gap, (0.9 - gapY * (rows - 1)) / rows / heightFor(1, DEFAULT_SHAPE));
  const h = heightFor(width, DEFAULT_SHAPE);
  const top = 0.5 - (rows * h + (rows - 1) * gapY) / 2;
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, count - row * cols);
    const left = 0.5 - (inRow * width + (inRow - 1) * gap) / 2;
    return { x: left + (i % cols) * (width + gap), y: top + row * (h + gapY), width };
  });
}

/**
 * Hang every frame at its real size on free wall, the least free frames on the first slots. The wall's scale is its
 * photo's width (`wallWidthMm`), never the frames'. Slots are the wanted centres: the frame with the least room
 * (placeOrder) wants the first slot's centre, the next one the second, frames beyond the slots start on the slots
 * again from the first. In that order each frame hangs on the nearest spot fully inside one free area (`areas`, none
 * means the whole photo) and clear of the frames before it; it is never shrunk. A photo without slots gets a centred
 * block. Same rule as places._default_placements.
 */
export function slotPlacements(deviceIds: readonly string[], slots: Slot[], shapeOf: (id: string) => Shape | undefined, wallWidthMm: number, areas: readonly Rect[] = []): Placement[] {
  if (!deviceIds.length) return [];
  const cells: Slot[] = slots.length ? slots : looseBlock(deviceIds.length);
  const sizes = deviceIds.map((id) => {
    const shape = shapeOf(id) ?? DEFAULT_SHAPE;
    const w = shape.w / wallWidthMm;
    return { w, h: heightFor(w, shape) };
  });
  const boxes: Rect[] = sizes.map(({ w, h }) => ({ x: 0, y: 0, w, h }));
  placeOrder(sizes, areas).forEach((i, rank) => {
    const cell = cells[rank % cells.length]!;
    const { w, h } = sizes[i]!;
    const slotH = heightFor(cell.width, DEFAULT_SHAPE);
    boxes[i] = { x: cell.x + cell.width / 2 - w / 2, y: cell.y + slotH / 2 - h / 2, w, h };
  });
  const settled = settle(
    boxes,
    boxes.map(() => true),
    areas,
  );
  return deviceIds.map((device_id, i) => ({ device_id, ...roundSlot({ x: settled[i]!.x, y: settled[i]!.y, width: settled[i]!.w }), rotation: 0 }));
}

/** Which plain sentence explains a failed wall photo upload, from the transport error code. */
export function wallPhotoProblem(err: unknown): "size" | "heic" | "diskFull" | "unreadable" | "network" | "aborted" | "other" {
  const code = (err as { code?: string } | null)?.code;
  if (code === "too_large" || code === "size" || code === "413") return "size";
  if (code === "heic") return "heic";
  if (code === "disk_full" || code === "507") return "diskFull";
  if (code === "unreadable" || code === "too_many_pixels" || code === "invalid_image" || code === "415") return "unreadable";
  if (code === "network") return "network";
  if (code === "aborted") return "aborted";
  return "other";
}

/* ------------------------------------------------------------------ first image */

/** The four lines a first delivery is told in. */
export const IMAGE_STEPS = ["prepare", "transfer", "pickup", "arrived"] as const;
export type ImageStep = (typeof IMAGE_STEPS)[number];

/** Index of the line the delivery is on; 4 once it arrived. */
export function imageStepIndex(phase: DeliveryPhase): number {
  switch (phase) {
    case "queued":
    case "preparing":
      return 0;
    case "backing_up":
    case "evicting":
    case "uploading":
      return 1;
    case "confirming":
    case "unconfirmed":
      return 2;
    case "shown":
    case "replaced":
      return 4;
    default:
      return 0;
  }
}

export type ImageOutcome = "running" | "shown" | "unconfirmed" | "failed";

export function imageOutcome(phase: DeliveryPhase): ImageOutcome {
  if (phase === "shown" || phase === "replaced") return "shown";
  if (phase === "unconfirmed") return "unconfirmed";
  if (phase === "failed" || phase === "cancelled" || phase === "expired") return "failed";
  return "running";
}

/* ------------------------------------------------------------------ quick schedule */

export const QUICK_HOURS = [6, 7, 8] as const;

/** "Every morning at 7 a new image from the album": one change a day in a short daily rule that starts on `today` (Home Assistant's date). */
export function dailyRotation(albumId: string, target: { type: Rotation["target_type"]; id: string }, hour: number, today: string): Omit<Rotation, "id"> {
  const pad = (n: number): string => String(n).padStart(2, "0");
  return {
    target_type: target.type,
    target_id: target.id,
    album_id: albumId,
    album_ids: albumId ? [albumId] : [],
    source: "albums",
    mode: "rotate",
    replaces_place: false,
    interval_minutes: 60,
    rules: [
      {
        id: "first",
        repeat: "daily",
        every: 1,
        weekdays: [],
        month_day: null,
        month_week: null,
        month_weekday: null,
        start_date: today,
        end_date: null,
        start: `${pad(hour)}:00`,
        end: `${pad(hour)}:30`,
        end_day: 0,
        skip: [],
        add: [],
        album_id: "",
      },
    ],
    outside: "hold",
    conditions: [],
    order: "shuffle",
    quiet_hours: null,
    enabled: true,
  };
}

/**
 * How the quick schedule names what it changes: a wall that holds every frame (like the one the
 * backend creates on its own, "Übersicht") by its frames, any other wall or a single frame by name.
 */
export function scheduleTargetPhrase(
  target: { type: Rotation["target_type"]; label: string; frames: number },
  totalFrames: number,
): { key: "ob.auto.onAll" | "ob.auto.onWall" | "ob.auto.onFrame"; name: string; count: number } {
  if (target.type === "frame") return { key: "ob.auto.onFrame", name: target.label, count: 1 };
  if (totalFrames > 1 && target.frames >= totalFrames) return { key: "ob.auto.onAll", name: target.label, count: target.frames };
  return { key: "ob.auto.onWall", name: target.label, count: target.frames };
}

/** Which sentence explains the quick schedule's cost: it fits, today gets tight, or today's budget is already used up. */
export function costNote(level: "ok" | "tight" | "over", exhausted: boolean): "fits" | "tight" | "out" {
  if (exhausted) return "out";
  return level === "ok" ? "fits" : "tight";
}

/** Swipe between chapters on narrow: far enough sideways and mostly horizontal. */
export function swipeDirection(dx: number, dy: number, threshold = 56): -1 | 0 | 1 {
  if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}

/** One room block of the frames chapter: a room (or the loose frames) with its frames. */
export interface SetupGroup {
  /** The room name, null for the one flat list of a house without rooms (no heading). */
  title: string | null;
  /** True for the frames without a room: the heading is the translated "Ohne Raum". */
  noRoom: boolean;
  frames: FrameEntry[];
}

/** A floor of the frames chapter with its rooms; the heading shows only when the house has floor headings. */
export interface SetupSection {
  /** "floor": heading is `floor`. "nofloor": the translated "Ohne Etage". null: no floor heading. */
  heading: "floor" | "nofloor" | null;
  floor: string;
  groups: SetupGroup[];
}

/** The frames chapter in the order of the house: floors, rooms under them, one flat group without rooms. */
export function setupGroups(house: House): SetupSection[] {
  if (!house.hasRooms) return [{ heading: null, floor: "", groups: [{ title: null, noRoom: false, frames: house.flat }] }];
  return house.sections.map<SetupSection>((section) => {
    if (section.kind === "noroom") return { heading: null, floor: "", groups: [{ title: null, noRoom: true, frames: section.frames }] };
    const heading = !house.floorHeadings ? null : section.kind === "floor" ? "floor" : "nofloor";
    return { heading, floor: section.floor?.name ?? "", groups: section.rooms.map((room) => ({ title: room.area.name, noRoom: false, frames: room.frames })) };
  });
}

/** What the frames chapter says about the rooms: how many rooms, and how many floors only when floor headings show (else 0). */
export function setupFacts(house: House): { rooms: number; floors: number } {
  return {
    rooms: house.sections.reduce((n, s) => n + s.rooms.length, 0),
    floors: house.floorHeadings ? house.sections.filter((s) => s.kind === "floor").length : 0,
  };
}
