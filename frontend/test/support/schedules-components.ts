import type { LitElement } from "lit";

export const settle = async (el: LitElement): Promise<void> => {
  await el.updateComplete;
  await new Promise((r) => setTimeout(r, 0));
  await el.updateComplete;
};
export const q = <T extends Element>(el: Element, sel: string): T | null => el.shadowRoot!.querySelector<T>(sel);
export const qa = <T extends Element>(el: Element, sel: string): T[] => [...el.shadowRoot!.querySelectorAll<T>(sel)];
export const text = (el: Element): string => el.shadowRoot!.textContent ?? "";
export const lineOf = (el: Element, sel: string): string => (q(el, sel)?.textContent ?? "").replace(/[\t\n ]+/g, " ").trim();
