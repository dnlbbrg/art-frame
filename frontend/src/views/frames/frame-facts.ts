import { css, html, type TemplateResult } from "lit";
import type { FrameEntry } from "../../api/contract";
import { isStale } from "../../data/frame-state";
import { formatClock, formatPercent, t } from "../../i18n";
import { batteryIcon } from "../../components/af-icon";
import "../../components/af-help";
import "../../components/af-icon";
import { batteryLevel, offers, showsBattery } from "./logic";

/** The cloud has never reported an image for this frame and the library has none to show. */
export const neverReported = (entry: FrameEntry): boolean => Boolean(entry.status) && !entry.status?.reported && !entry.current_url;

/**
 * The status line under a frame's name: online, when it was last checked, the battery. The states help is glued to
 * the last fact, so the "?" never wraps onto a line of its own when the column is narrow.
 */
export function statusFacts(entry: FrameEntry, info: FrameEntry["info"], now: number): TemplateResult {
  const status = entry.status;
  const online = status?.online;
  const battery = status?.battery;
  // offline is the one alarm: age and battery stay neutral then
  const level = typeof battery === "number" && online !== false ? batteryLevel(battery) : "ok";
  const stale = status ? isStale(entry, now) : false;
  // the header names what was refreshed: the device status, as a clock time like every state line
  const ageText = status ? t("frames.checkedAt", { time: formatClock(status.observed_at) }) : "";
  const all: (TemplateResult | null)[] = [
    offers(info, "online_status") && typeof online === "boolean"
      ? html`<span class="fact ${online ? "" : "bad"}"
          ><i class="sq" style="--swatch:${online ? "var(--af-success)" : "var(--af-danger)"}"></i>${online ? t("frame.online") : t("frame.offline")}</span
        >`
      : null,
    ageText ? html`<span class="fact ${stale && online !== false ? "warn" : ""}">${ageText}</span>` : null,
    showsBattery(entry) && typeof battery === "number" && !neverReported(entry)
      ? html`<span class="fact ${level === "ok" ? "" : level}" title=${t("frame.battery", { percent: formatPercent(battery) })}
          ><af-icon name=${batteryIcon(battery)} size="18"></af-icon>${formatPercent(battery)}</span
        >`
      : null,
  ];
  const facts = all.filter((f): f is TemplateResult => f !== null);
  const help = html`<af-help topic="help.frames.states"></af-help>`;
  const last = facts.pop();
  return html`<div class="facts">${facts}${last ? html`<span class="fact-tail">${last}${help}</span>` : help}</div>`;
}

export const factsStyles = css`
  .facts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--af-space-1) var(--af-space-5);
    margin-top: var(--af-space-2);
    font: var(--af-type-ui);
    font-weight: var(--af-weight-regular);
    color: var(--af-text-2);
    font-variant-numeric: tabular-nums;
  }
  /* one column: the status line wraps as a whole (never the battery alone) and the description is meta type */
  .one .facts {
    gap: var(--af-space-1) var(--af-space-3);
    font: var(--af-type-meta);
  }
  .fact,
  .fact-tail {
    display: inline-flex;
    align-items: center;
    gap: var(--af-space-2);
  }
  .fact-tail {
    white-space: nowrap;
  }
  .fact.bad,
  .fact.low {
    color: var(--af-danger-text);
  }
  .fact.warn {
    color: var(--af-warning-text);
  }
`;
