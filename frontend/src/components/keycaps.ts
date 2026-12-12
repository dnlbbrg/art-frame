/**
 * One keycap grammar for every shortcut list of the panel (the `?` overlay of the shell and the
 * Bildstudio's Tastenkürzel). Every key is its own cap, caps of one combo sit 2 px apart, no plus
 * signs. Mac: glyphs in Apple's modifier order ⌥ ⇧ ⌘, then the key. Elsewhere: the printed key names
 * in the order Strg, Alt, Umschalt. Letters are capitals as printed on the key, so R and ⇧ R differ
 * by the modifier, never by case. A zero is a plain zero: a slashed one reads as the letter ø.
 */
import { css } from "lit";
import { t } from "../i18n";

export type KeyOs = "mac" | "pc";

/** A key in a combo: one of the named keys below, or the printed character ("R", "0", "?"). */
export type KeyId = "mod" | "shift" | "alt" | "enter" | "esc" | (string & {});

export interface Cap {
  /** What the cap shows. */
  text: string;
  /** Spoken name where the glyph alone says nothing to a screen reader ("" when the text is fine). */
  aria: string;
  /** A word on the cap (Strg, Umschalt, esc): set a little smaller. */
  word: boolean;
}

const MODS: Record<KeyOs, KeyId[]> = { mac: ["alt", "shift", "mod"], pc: ["mod", "alt", "shift"] };
const ARROWS = ["←", "→", "↑", "↓"];
/** Spoken names of glyphs; the i18n key under `keycap.`. */
const SPOKEN: Record<string, string> = {
  "⌘": "cmd",
  "⇧": "shift",
  "⌥": "option",
  "↩": "return",
  "←": "left",
  "→": "right",
  "↑": "up",
  "↓": "down",
  "−": "minus",
  "+": "plus",
  "?": "question",
  "\\": "backslash",
  "/": "slash",
  "[": "bracketOpen",
  "]": "bracketClose",
  "0": "zero",
};

/** The platform's grammar: Apple glyphs on Mac and iOS, printed key names elsewhere. */
export function keyOs(platform: string = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform || ""): KeyOs {
  return /Mac|iPhone|iPad|iPod/i.test(platform) ? "mac" : "pc";
}

function nameOf(id: KeyId, os: KeyOs): string {
  if (os === "mac") return ({ mod: "⌘", shift: "⇧", alt: "⌥", enter: "↩", esc: "esc" } as Record<string, string>)[id] ?? id;
  return ({ mod: t("keycap.ctrl"), shift: t("keycap.shiftKey"), alt: "Alt", enter: "Enter", esc: "Esc" } as Record<string, string>)[id] ?? id;
}

/** The caps of one combo, modifiers first in the platform's order. */
export function caps(ids: readonly KeyId[], os: KeyOs): Cap[] {
  const mods = MODS[os].filter((m) => ids.includes(m));
  const rest = ids.filter((k) => !MODS[os].includes(k));
  return [...mods, ...rest].map((id) => {
    const text = nameOf(id, os);
    const spoken = SPOKEN[text];
    return { text, aria: spoken ? t(`keycap.${spoken}`) : "", word: text.length > 1 && !ARROWS.includes(text) };
  });
}

const escHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A combo as markup, for the editor that builds its DOM from strings. */
export function comboHtml(ids: readonly KeyId[], os: KeyOs): string {
  const kbd = caps(ids, os).map((c) => `<kbd class="kc${c.word ? " kc-word" : ""}"${c.aria ? ` aria-label="${escHtml(c.aria)}"` : ""}>${escHtml(c.text)}</kbd>`);
  return `<span class="kc-combo">${kbd.join("")}</span>`;
}

/** The cap styles, shared by every shortcut list (Look v3 tokens only). */
export const keycapStyles = css`
  .kc-combo {
    display: inline-flex;
    gap: var(--af-space-0);
  }
  .kc {
    display: inline-grid;
    place-items: center;
    min-width: var(--af-icon-lg);
    height: var(--af-icon-lg);
    padding: 0 calc(var(--af-space-1) + var(--af-space-0));
    font: var(--af-type-tick);
    line-height: var(--af-lh-tight);
    color: var(--af-text);
    background: var(--af-surface-raised);
    border: var(--af-border);
    border-bottom-color: var(--af-line-strong);
    border-radius: var(--af-radius-sm);
    box-shadow: 0 var(--af-line-w) 0 var(--af-line);
  }
  /* the "close with" line in the foot of both shortcut lists: meta size, quiet grey */
  .kc-closehint {
    display: flex;
    align-items: center;
    gap: var(--af-space-1);
    margin: 0;
    font: var(--af-type-meta);
    color: var(--af-text-3);
  }
`;
