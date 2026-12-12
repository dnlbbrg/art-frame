import type { LitElement } from "lit";
import { buildFixture } from "../../src/data/fixtures";

export const NOW = Date.UTC(2026, 11, 10, 12);
export const NB = " ";

export const settle = async (el: LitElement): Promise<void> => {
  await el.updateComplete;
  await new Promise((r) => setTimeout(r, 0));
  await el.updateComplete;
};
export const q = <T extends Element>(el: Element, sel: string): T | null => el.shadowRoot!.querySelector<T>(sel);
export const qa = <T extends Element>(el: Element, sel: string): T[] => [...el.shadowRoot!.querySelectorAll<T>(sel)];
export const day = (fill: Record<number, number>): number[] => Array.from({ length: 24 }, (_, i) => fill[i] ?? 0);
export const usage = buildFixture("default", NOW).bootstrap.usage;

export type Curve = LitElement & { hourly: number[]; hour: number; minute: number; share: number; kind: string };

export async function curve(hourly: number[], hour: number): Promise<Curve> {
  const el = document.createElement("af-day-curve") as Curve;
  Object.assign(el, { hourly, hour, share: 5000 });
  document.body.append(el);
  await settle(el);
  return el;
}

export const key = (el: Element, k: string): void => {
  el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, composed: true, cancelable: true }));
};
export const pointer = (el: Element, type: string, pointerType: string, clientX = 0): void => {
  const e = new MouseEvent(type, { bubbles: true, composed: true, clientX }) as MouseEvent & { pointerType: string };
  Object.defineProperty(e, "pointerType", { value: pointerType });
  el.dispatchEvent(e);
};
