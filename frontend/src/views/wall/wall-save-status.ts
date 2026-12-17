import { html, nothing, type TemplateResult } from "lit";
import { t } from "../../i18n";
import "../../components/af-button";
import "./strings";

/**
 * The save state of the wall as a small status. `markOnly`: the phone bar has no room for "Gespeichert", so only the mark
 * shows until the save fails (the word stays for screen readers). A retry beside a failed save only where `onRetry` is
 * given: the wide row's slot keeps its width, so its way out stands in the hint band (`saveFailedHint`).
 */
export function saveStatus(state: string, reason: string, { markOnly = false, onRetry }: { markOnly?: boolean; onRetry?: () => void } = {}): TemplateResult | typeof nothing {
  if (state === "idle") return nothing;
  const failed = state === "error";
  const text = state === "saving" ? t("wall.saving") : failed ? t("wall.saveFailed") : t("wall.saved");
  return html`<span class="save ${state}" role="status" title=${failed ? t("wall.saveError", { reason }) : nothing} aria-live="polite">
    <span class="swatch" aria-hidden="true"></span><span class=${markOnly && !failed ? "sr-only" : nothing}>${text}</span>
    ${failed && onRetry ? html`<af-button variant="link" size="sm" @click=${onRetry}>${t("wall.saveRetry")}</af-button>` : nothing}
  </span>`;
}

/** What a failed save says in the hint band of the wide edit mode: the reason, then the way out. */
export function saveFailedHint(cls: string, reason: string, onRetry: () => void): TemplateResult {
  return html`<p class="hint ${cls} failed" role="note">${t("wall.saveError", { reason })}<af-button variant="link" size="sm" @click=${onRetry}>${t("wall.saveRetry")}</af-button></p>`;
}
