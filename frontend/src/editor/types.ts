/**
 * The shapes the editor engine passes around: sizes, views, the stage state it draws, a history step and the
 * gestures on the stage.
 */
import type { Rect, Vec } from "./geometry";
import type { Aspect, Recipe } from "./recipe";

export type Size = "wide" | "medium" | "narrow";
export type Tool = "crop" | "light" | "finish";
export type View = "photo" | "proof" | "split";
export type Guide = "thirds" | "golden" | "diag" | "off";
export type Compare = "original" | "crop" | null;

/** One drawn state of the stage (model px): crop rect, picture area, scale, anchor in O, angle. */
export interface Drawn {
  rect: Rect;
  /** The picture area inside the mat; equals rect under Füllen, holds the background around it under Einpassen. */
  pic: Rect;
  s: number;
  a: Vec;
  th: number;
  extra: number;
  mat: number;
  key: Aspect;
}
export interface Step {
  rec: Recipe;
  label: string;
  tool: Tool;
  target: string;
  ctl?: string | undefined;
}
export interface Layout {
  AW: number;
  AH: number;
  "3:4": { ppc: number; screen: Rect };
  "4:3": { ppc: number; screen: Rect };
}

/** What the pointers on the stage are doing. */
export type Gest =
  | { kind: "press" | "pan" | "compare"; x: number; y: number; t: number; holdT: number; vel: Vec; lt: number }
  | {
      kind: "pinch";
      d0: number;
      a0: number;
      last: Pinch;
      rot: boolean;
      zoomLocked: boolean;
      th0: number;
      over: boolean;
      aOff: number;
      hold: number | null;
      lastDa: number;
      /** The overview was open when the fingers landed, with the crop it showed; `closed` once a spread has left it. */
      wasOver: boolean;
      crop0: Recipe["crops"][Aspect];
      focal0: Vec;
      closed: boolean;
    }
  | { kind: "resize"; h: string; r0: Rect; s0: number; c0: Vec; rc0: Vec; x: number; y: number; lam?: number; alt?: boolean; limitTicked?: boolean }
  | { kind: "rotate"; cx: number; cy: number; a0: number; th0: number };
export interface Pinch {
  d: number;
  ang: number;
  mx: number;
  my: number;
}
