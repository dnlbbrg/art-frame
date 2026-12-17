/**
 * Static tables of the editor: the tools with their keys, the rows of the shortcut overview and the guide section
 * of each console item.
 */
import { comboHtml, type KeyId, type KeyOs } from "../components/keycaps";
import type { HelpKey } from "../data/help";
import { t } from "../i18n";
import { esc, MINUS } from "./controls";
import type { Tool } from "./types";

const L = (key: string, params?: Record<string, string | number>): string => t(`studio.${key}`, params);

export const TOOLS: { id: Tool; key: string }[] = [
  { id: "crop", key: "c" },
  { id: "light", key: "l" },
  { id: "finish", key: "m" },
];
/** One row of the shortcut overview: label, alternative combos, an optional hint of words and combos. */
export interface KeyRow {
  l: string;
  keys: KeyId[][];
  hint?: (string | KeyId[])[];
  /** Works only while single key shortcuts are on. */
  single?: boolean;
  /** Separator between alternative combos: "" for a pair of opposite keys like [ ], "oder" otherwise. */
  sep?: "";
  /** A modifier held while dragging: the caps read "⌥ halten". */
  drag?: boolean;
}

/* the overview mirrors the keydown handler below, grouped by task */
export const KEY_GROUPS: { g: string; rows: KeyRow[] }[] = [
  {
    g: "k.groupGeneral",
    rows: [
      { l: "k.send", keys: [["mod", "enter"]] },
      { l: "k.save", keys: [["mod", "S"]] },
      { l: "k.undo", keys: [["mod", "Z"]] },
      { l: "k.redo", keys: [["shift", "mod", "Z"]] },
      { l: "k.esc", keys: [["esc"]] },
      { l: "k.help", keys: [["?"]], single: true },
    ],
  },
  {
    g: "k.groupModes",
    rows: TOOLS.map((x) => ({ l: `tool.${x.id}`, keys: [[x.key.toUpperCase()]], single: true })),
  },
  {
    g: "k.groupZoom",
    rows: [
      { l: "k.zoomInOut", keys: [["+"], [MINUS]], sep: "", single: true },
      { l: "k.fill", keys: [["0"]], single: true },
      { l: "k.pixel", keys: [["1"]], single: true },
      { l: "k.whole", keys: [["shift", "1"]], single: true },
    ],
  },
  {
    g: "k.groupView",
    rows: [
      { l: "k.view", keys: [["P"]], hint: ["k.backWith", ["shift"]], single: true },
      { l: "k.original", keys: [["\\"], ["Y"]], hint: ["k.whileHeld"], single: true },
      { l: "k.compareCrop", keys: [["shift", "\\"]], hint: ["k.whileHeld"], single: true },
      { l: "k.guides", keys: [["O"]], single: true },
      { l: "k.safe", keys: [["G"]], single: true },
      { l: "k.hide", keys: [["H"]], single: true },
    ],
  },
  {
    g: "k.groupCrop",
    rows: [
      { l: "k.move", keys: [["←", "↑", "↓", "→"]], hint: ["k.with", ["shift"], "k.moveFine", "k.with", ["alt"], "k.moveFiner"] },
      { l: "k.straighten", keys: [["["], ["]"]], sep: "", hint: ["k.straightenStep", "k.with", ["shift"], "k.straightenBig"], single: true },
      { l: "k.auto", keys: [["A"]], single: true },
      { l: "k.rotRight", keys: [["R"]], single: true },
      { l: "k.rotLeft", keys: [["shift", "R"]], single: true },
      { l: "k.flip", keys: [["F"]], single: true },
      { l: "k.flipV", keys: [["shift", "F"]], single: true },
      { l: "k.aspect", keys: [["X"]], single: true },
      { l: "k.alt", keys: [["alt"]], drag: true, hint: ["k.altHint"] },
    ],
  },
];

/**
 * A row's hint split into phrases that never break inside ("mit ⇧ 10 %," then "mit ⌥ 0,1 %"): a line
 * may only wrap after a comma, so a figure never lands on its own line under the label.
 */
export function hintPhrases(h: readonly (string | KeyId[])[]): (string | KeyId[])[][] {
  const out: (string | KeyId[])[][] = [[]];
  for (const p of h) {
    out[out.length - 1]!.push(p);
    if (typeof p === "string" && L(p).trimEnd().endsWith(",")) out.push([]);
  }
  return out.filter((x) => x.length);
}

/** The caps of one overview row: alternatives joined by "oder" (or nothing for an opposite pair), "halten" after a drag modifier. */
export function keyRowKeys(r: KeyRow, os: KeyOs): string {
  const or = `<span class="ks-or">${esc(L("k.or"))}</span>`;
  return r.keys.map((k) => comboHtml(k, os)).join(r.sep ?? or) + (r.drag ? `<span class="ks-or">${esc(L("k.hold"))}</span>` : "");
}

/** The guide section of each console item: the head line of level 3 links to it. The tone sliders fall back to the light and colour section. */
export const ITEM_HELP: Record<string, HelpKey> = {
  straighten: "help.editor.straighten",
  persp: "help.editor.straighten",
  rotate: "help.editor.crop",
  flip: "help.editor.crop",
  guides: "help.editor.crop",
  zoom: "help.editor.resolution",
  pos: "help.editor.resolution",
  helper: "help.editor.tone",
  amount: "help.editor.tone",
  fit: "help.editor.fit",
  aspect: "help.editor.fit",
  bg: "help.editor.fit",
  mat: "help.editor.border",
  matcolor: "help.editor.border",
  mount: "help.editor.border",
};
