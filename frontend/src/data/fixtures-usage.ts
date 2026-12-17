/** The usage figures of the mock fixtures, split from fixtures.ts. */
import type { FrameEntry, Usage } from "../api/contract";

/** Usage with the detail the budget instrument draws (by kind, per hour, per frame, last seven days). */
export function usageFor(used: number, name: string, frames: FrameEntry[], nowMs: number): Usage {
  const hour = new Date(nowMs).getHours();
  const weights = Array.from({ length: 24 }, (_, h) => (h > hour ? 0 : 30 + Math.round(26 * Math.sin(h / 3.2)) + (h % 5) * 7));
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const hourly = weights.map((w) => Math.floor((w / sum) * used));
  hourly[hour] = (hourly[hour] ?? 0) + used - hourly.reduce((a, b) => a + b, 0);
  const status = Math.round(used * 0.82);
  const confirm = Math.round(used * 0.11);
  const share = [3, 2, 3, 1];
  const shareSum = frames.reduce((a, _f, i) => a + (share[i % share.length] ?? 1), 0) || 1;
  const by_device: Record<string, number> = {};
  // the device-list calls belong to no frame, as in the backend, so the rows add up to less than used
  const left0 = used - Math.round(used * 0.03);
  let left = left0;
  frames.forEach((f, i) => {
    const n = i === frames.length - 1 ? left : Math.floor((left0 * (share[i % share.length] ?? 1)) / shareSum);
    by_device[f.info.device_id] = n;
    left -= n;
  });
  const past = [3120, 3480, 2890, 4210, 3650, 2410];
  // the backend holds finished days only (limiter _roll appends the previous day), so today is never in it
  const history = past.map((u, i) => ({ day: new Date(nowMs - (past.length - i) * 86_400_000).toISOString().slice(0, 10), used: u, share: 5000 }));
  return {
    used_today: used,
    share: 5000,
    reserve: 500,
    projected: name === "budget85" ? 5600 : name === "budget100" ? 5000 : name === "empty" ? 0 : 2900,
    by_kind: { status, confirm, command: used - status - confirm },
    app_calls: 212,
    hourly,
    by_device,
    history,
  };
}
