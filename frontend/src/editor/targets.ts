import type { FrameEntry } from "../api/contract";
import { t } from "../i18n";
import { frameLook, geometryOf, type FrameLook } from "../data/frame-specs";
import "./strings";

export interface StudioTarget {
  id: string;
  name: string;
  orient: "portrait" | "landscape";
  /** Included when sending (only frames can be sent to). */
  send: boolean;
  /** Mat width of the frame in percent of the shorter side. */
  mat: number;
  /** A real frame (false for the generic portrait and landscape targets). */
  frame: boolean;
  /** The name a phone's top bar shows ("Querformat" for "Querformat allgemein"); the name when absent. */
  short?: string;
  /** The frame's colour token (`--af-frame-black`, `--af-frame-walnut`, ...); a generic target is `--af-frame-other`, an outline. */
  bezel: string;
  /** Generation, size and colour of the frame, drawn in true proportions around the crop; null for a generic target. */
  look: FrameLook | null;
}

/**
 * The custom properties that draw a target's frame in the minis and the loading skeleton: `--_bezel` its face,
 * `--_bezel-line` its edges, `--_bezel-mat` what lies between face and picture. A frame of unknown colour
 * (`--af-frame-other`) is an outline only, like af-frame draws it: no face, a line on the outer edge and on the
 * window. A Gen 1 (`board`) shows its white mat inside the thin black face, so it reads as a Gen 1 at thumbnail
 * size too. The stage draws the frame with af-frame itself.
 */
export function bezelVars(bezel: string, board = false): Record<"--_bezel" | "--_bezel-line" | "--_bezel-mat", string> {
  if (bezel === "--af-frame-other") return { "--_bezel": "transparent", "--_bezel-line": "var(--af-frame-other-line)", "--_bezel-mat": "transparent" };
  return { "--_bezel": `var(${bezel})`, "--_bezel-line": board ? `var(${bezel})` : "transparent", "--_bezel-mat": board ? "var(--af-frame-mat)" : `var(${bezel})` };
}

/** True when the target's frame holds a mat board: a Gen 1 in its own frame. */
export const hasBoard = (target: Pick<StudioTarget, "look">): boolean => target.look?.gen === 1 && target.look.color !== "other";

/** The same as an inline style attribute. */
export const bezelStyle = (bezel: string, board = false): string =>
  Object.entries(bezelVars(bezel, board))
    .map(([k, v]) => `${k}:${v}`)
    .join(";");

/** The frame a target is drawn in: its own, as it hangs for the target; a generic target has no frame, so it is an
 * outline of unknown colour right around the picture. */
export function stageLook(target: Pick<StudioTarget, "look" | "orient">): FrameLook {
  return { ...(target.look ?? { gen: 2, size: "13.3", color: "other", sizeAssumed: false }), orientation: target.orient };
}

/**
 * The frame around the editor's screen in true proportions: the window sits on the
 * screen (a `screenW` x `screenH` box, any unit), the outer frame is drawn from frame-specs around it. `scale` is
 * screen units per mm, `w` and `h` the outer box, centred on the screen. A real frame's window fits inside the
 * screen, so its face or mat covers the sliver the panel does not show; an outline (`other`) sits on the screen.
 */
export function stageFrame(look: FrameLook, screenW: number, screenH: number): { scale: number; w: number; h: number; holeW: number; holeH: number } {
  const g = geometryOf(look);
  // an outline has no face to cover a sliver with: it sits exactly on the screen, even where the window's own
  // aspect differs from the screen's (engine placeStage draws it as #outline, not with af-frame)
  if (look.color === "other") return { scale: Math.max(screenW / g.windowW, screenH / g.windowH), w: screenW, h: screenH, holeW: screenW, holeH: screenH };
  const scale = Math.min(screenW / g.windowW, screenH / g.windowH);
  return { scale, w: g.w * scale, h: g.h * scale, holeW: g.windowW * scale, holeH: g.windowH * scale };
}

/** Orientation a frame hangs in: 0 and 180 degrees portrait, 90 and 270 landscape. */
const orientOf = (f: FrameEntry): "portrait" | "landscape" => f.info.orientation ?? (f.info.mounting % 180 === 0 ? "portrait" : "landscape");

/**
 * Targets of one editing session: every frame plus the two generic orientations. Frames
 * named in `forIds` are ticked for sending; the first of them is active. Without a frame context the generic
 * target of the picture's own shape is active, so a portrait picture never opens cut to landscape; a square or
 * unmeasured picture takes the orientation most frames hang in (tie: portrait).
 */
export function studioTargets(
  frames: readonly FrameEntry[],
  forIds: readonly string[],
  picture?: { width?: number | null; height?: number | null },
): { targets: StudioTarget[]; active: string } {
  const generic = (orient: "portrait" | "landscape"): StudioTarget => ({
    id: orient,
    name: t(orient === "portrait" ? "studio.genericPortrait" : "studio.genericLandscape"),
    short: t(orient === "portrait" ? "studio.genericPortraitShort" : "studio.genericLandscapeShort"),
    orient,
    send: false,
    mat: 0,
    frame: false,
    // no frame: an outline right around the picture, in the minis as on the stage (stageLook)
    bezel: "--af-frame-other",
    look: null,
  });
  const frameTargets = frames.map<StudioTarget>((f) => ({
    id: f.info.device_id,
    name: f.info.name,
    orient: orientOf(f),
    send: forIds.includes(f.info.device_id),
    mat: f.info.mat_percent,
    frame: true,
    bezel: `--af-frame-${frameLook(f.info).color}`,
    look: frameLook(f.info),
  }));
  const targets = [generic("portrait"), generic("landscape"), ...frameTargets];
  const named = forIds.find((id) => targets.some((x) => x.id === id));
  if (named) return { targets, active: named };
  const w = picture?.width ?? 0;
  const h = picture?.height ?? 0;
  if (w > 0 && h > 0 && w !== h) return { targets, active: w > h ? "landscape" : "portrait" };
  const landscape = frameTargets.filter((x) => x.orient === "landscape").length;
  return { targets, active: landscape > frameTargets.length - landscape ? "landscape" : "portrait" };
}
