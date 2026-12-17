/** What the slideshow editor asks of the backend about its draft: the cost (`preview_usage`) and the rules (`preview_rules`), one debounce for both. */
import type { LitElement } from "lit";
import type { Rotation, RulesPreview } from "../../api/contract";
import type { EditorDeps, Preview } from "./editor-deps";
import { PREVIEW_DEBOUNCE_MS } from "./rule-draft";

type Draft = Omit<Rotation, "id"> & { id?: string };

export class EditorPreview {
  usage: Preview | null = null;
  rules: RulesPreview | null = null;
  /** The answer about the rules: on its way, here, or lost. */
  rulesState: "loading" | "ready" | "failed" = "ready";
  /** Something is being asked: the figures are stale. */
  pending = false;
  /** The month the open rule card's grid shows, "YYYY-MM". */
  month = "";
  private timer = 0;
  private seq = 0;

  constructor(
    private readonly host: LitElement,
    private readonly deps: () => EditorDeps,
    private readonly draft: () => Draft,
  ) {}

  /** A new draft: nothing is known about it yet. */
  reset(month: string): void {
    this.usage = null;
    this.rules = null;
    this.rulesState = "ready";
    this.month = month;
  }

  stop(): void {
    window.clearTimeout(this.timer);
  }

  /** Ask again after the debounce, or at once (a month change, a tap in the month view, a new draft). */
  queue(immediate = false): void {
    window.clearTimeout(this.timer);
    this.pending = true;
    if (this.draft().rules.length > 0 && this.deps().previewRules) this.rulesState = "loading";
    this.timer = window.setTimeout(() => void this.run(), immediate ? 0 : PREVIEW_DEBOUNCE_MS);
  }

  private async run(): Promise<void> {
    const seq = ++this.seq;
    const draft = this.draft();
    const deps = this.deps();
    const asked = draft.rules.length > 0 && deps.previewRules ? deps.previewRules(draft.rules, draft.source, this.month, undefined, draft.outside) : null;
    const [usage, rules] = await Promise.allSettled([deps.preview(draft), asked ?? Promise.resolve(null)]);
    if (seq !== this.seq) return;
    // the local estimate keeps the budget readable when the usage preview fails
    this.usage = usage.status === "fulfilled" ? usage.value : null;
    this.rules = rules.status === "fulfilled" ? rules.value : null;
    this.rulesState = rules.status === "rejected" ? "failed" : "ready";
    this.pending = false;
    this.host.requestUpdate();
  }
}
