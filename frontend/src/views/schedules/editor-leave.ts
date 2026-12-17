/** The discard question of the slideshow editor: leaving with changes asks first, leaving without any just leaves. */
import { html, type LitElement, type ReactiveController, type TemplateResult } from "lit";
import "../../components/af-confirm";
import type { Rotation } from "../../api/contract";
import { t } from "../../i18n";
import { emit } from "../../styles/base";
import "./conditions-strings";
import "./rules-strings";

type Draft = Omit<Rotation, "id">;

/** The draft as text, so two drafts are the same when their texts are: the lists in the order they are shown, exceptions included. */
function draftSignature(draft: Draft): string {
  return JSON.stringify(draft, (_key, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value,
  );
}

export class EditorLeave implements ReactiveController {
  open = false;
  private baseline = "";
  private after: (() => void) | undefined;
  /** The question a leave started by the page (a link, the browser's back) waits on, and its answer. */
  private asking: Promise<boolean> | null = null;
  private answer: (leave: boolean) => void = () => undefined;

  constructor(
    private readonly host: LitElement,
    private readonly draft: () => Draft,
  ) {
    host.addController(this);
  }

  hostConnected(): void {}

  /** The draft as it is now is the one to compare with: a new draft was begun or the saved one was kept. */
  mark(): void {
    this.baseline = draftSignature(this.draft());
    this.open = false;
  }

  isDirty(): boolean {
    return draftSignature(this.draft()) !== this.baseline;
  }

  /** Close the editor, through the question when there are changes; `then` runs once it is closed. */
  request(then?: () => void): void {
    if (!this.isDirty()) return this.close(then);
    this.after = then;
    this.open = true;
    this.host.requestUpdate();
  }

  /**
   * A leave the page started itself: true at once without changes, else after the question, true on "Verwerfen" (the
   * page goes on, nothing is closed here) and false on "Weiter bearbeiten". One question at a time.
   */
  ask(): Promise<boolean> {
    if (!this.isDirty()) return Promise.resolve(true);
    this.asking ??= new Promise<boolean>((resolve) => (this.answer = resolve));
    this.open = true;
    this.host.requestUpdate();
    return this.asking;
  }

  private settle(leave: boolean): void {
    const answer = this.answer;
    this.answer = () => undefined;
    this.asking = null;
    this.open = false;
    // discarded: the page leaves with this draft, so it must not ask again for the navigation that follows
    if (leave) this.mark();
    answer(leave);
    this.host.requestUpdate();
  }

  /**
   * The sheet's own `af-close` (Escape, scrim, close button, swipe). It bubbles out of the shadow root to the page, which would
   * leave at once, so it stops here: only `close` tells the page, and only after the question.
   */
  onClose(e: Event): void {
    e.stopPropagation();
    this.request();
  }

  private close(then?: () => void): void {
    this.open = false;
    // closed for good: the page's own leave guard must not ask again for the navigation this close starts
    this.mark();
    emit(this.host, "af-close");
    then?.();
    this.host.requestUpdate();
  }

  render(): TemplateResult {
    return html`<af-confirm
      ?open=${this.open}
      heading=${t("leave.question")}
      text=${t("leave.text")}
      confirm-label=${t("leave.discard")}
      cancel-label=${t("leave.keep")}
      @af-cancel=${() => {
        this.after = undefined;
        this.settle(false);
      }}
      @af-confirm=${() => (this.asking ? this.settle(true) : this.close(this.after))}
    ></af-confirm>`;
  }
}
