/** The battery part of the slideshow editor: the warning for a low frame and the runtime at each interval of the forecast. */
import { html, nothing, type TemplateResult } from "lit";
import type { BatteryWhatIf, FrameEntry, Place, Rotation } from "../../api/contract";
import "../../components/af-help";
import { formatPercent, t } from "../../i18n";
import { batteryRows } from "./describe";
import { targetFrameIds } from "./logic";
import "./strings";

const LOW_BATTERY = 30;

export interface BatteryView {
  draft: Omit<Rotation, "id">;
  places: Place[];
  rotations: Rotation[];
  frames: FrameEntry[];
  /** The forecast rows per frame of the usage preview, none while it is unknown. */
  forecast: Record<string, BatteryWhatIf[]>;
}

export function renderBattery(v: BatteryView): TemplateResult | typeof nothing {
  const ids = targetFrameIds(v.draft, v.places, v.rotations);
  const mine = v.frames.filter((f) => ids.includes(f.info.device_id) && f.info.capabilities.battery !== "unsupported");
  const low = mine.filter((f) => f.status?.battery != null && f.status.battery < LOW_BATTERY);
  const warn = low.length
    ? html`<div class="helper warn">
        ${low.map((f) => t("sched.ed.battery", { frame: f.info.name, percent: f.status!.battery!, min: 30 })).join(" ")} <af-help topic="help.battery.dwell"></af-help>
      </div>`
    : nothing;
  const blocks = mine
    .filter((f) => (v.forecast[f.info.device_id] ?? []).length > 0)
    .map((f) => {
      const { rows, bounds } = batteryRows(v.forecast[f.info.device_id]!, v.draft.interval_minutes);
      const level = f.status?.battery;
      return html`<div class="bat-f">
        <h4>${f.info.name}${typeof level === "number" ? html`<span>${formatPercent(level)}</span>` : nothing}</h4>
        <ul class="wi">
          ${rows.map((r) => html`<li class=${r.picked ? "picked" : ""}><span>${r.label}${r.now ? html`<span class="now">${t("sched.ed.batteryNow")}</span>` : nothing}</span><span>${r.range}</span></li>`)}
        </ul>
        ${bounds ? html`<div class="helper">${t("sched.ed.batteryBounds")}</div>` : nothing}
      </div>`;
    });
  if (!blocks.length) return warn;
  return html`<fieldset class="battery">
    <legend>${t("sched.ed.batteryTitle")} <af-help topic="help.battery.dwell" about=${t("sched.ed.batteryTitle")}></af-help></legend>
    ${blocks}
    <div class="helper">${t("sched.ed.batteryNote")}</div>
    ${warn}
  </fieldset>`;
}
