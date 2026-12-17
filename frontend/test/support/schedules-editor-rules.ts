import type { LitElement } from "lit";
import type { ConditionCandidate, Rotation } from "../../src/api/contract";
import { buildFixture } from "../../src/data/fixtures";
import { previewRules } from "../../src/data/mock-rules-serve";
import { editor, type EditorOptions, NOW } from "./editor-direct";
import { q, qa, settle } from "./schedules-components";

/** A slideshow of the `slideshowTimes` fixture by its name ("Kinderzimmer", "Gästezimmer", "Flur", "Sommer"). */
export const slideshowNamed = (name: string): Rotation => buildFixture("slideshowTimes", NOW).bootstrap.rotations.find((r) => r.name === name)!;

/** The editor on the `slideshowTimes` fixture, with the rule preview answered by the mock, for the slideshow `named` (null: a new one). */
export const rulesEditor = (named: string | null, opts: EditorOptions = {}) =>
  editor({
    name: "slideshowTimes",
    rotation: named ? slideshowNamed(named) : null,
    ...opts,
    deps: { previewRules: async (rules, _source, month, count, outside) => previewRules(rules, month, count ?? 5, NOW, "Europe/Berlin", outside), ...opts.deps },
  });

export const draftOf = (el: LitElement): Rotation => (el as unknown as { draft: Rotation }).draft;
export const when = (el: LitElement): LitElement => q<LitElement>(el, "af-schedule-when")!;
export const cards = (el: LitElement): (LitElement & { expanded: boolean; rule: Rotation["rules"][number] })[] => qa(when(el), "af-rule-card");

/** The preview waits 300 ms after an edit; this lets it answer and everything repaint. */
export async function answered(el: LitElement): Promise<void> {
  await new Promise((r) => setTimeout(r, 350));
  await settle(el);
  await settle(when(el));
}

/** Every element the cursor is inside of, outermost first, looking through the shadow roots. */
export function focusChain(): Element[] {
  const chain: Element[] = [];
  let el: Element | null = document.activeElement;
  while (el) {
    chain.push(el);
    el = el.shadowRoot?.activeElement ?? null;
  }
  return chain;
}

/** A person or switch Home Assistant offers for a condition. */
export const candidate = (entity_id: string, name: string, over: Partial<ConditionCandidate> = {}): ConditionCandidate => ({
  entity_id,
  name,
  area: null,
  state: "on",
  on_label: null,
  off_label: null,
  tracked: true,
  ...over,
});
