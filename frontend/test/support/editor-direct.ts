import { ContextProvider } from "@lit/context";
import type { LitElement } from "lit";
import { vi } from "vitest";
import type { Rotation } from "../../src/api/contract";
import { buildFixture, type FixtureName } from "../../src/data/fixtures";
import { BATTERY } from "../../src/data/fixtures/battery";
import { sizeContext, type PanelSize } from "../../src/data/layout";
import "../../src/views/schedules/editor";
import type { AfScheduleEditor } from "../../src/views/schedules/editor";
import { PRESET_INTERVALS } from "../../src/views/frames/shows-logic";
import type { EditorDeps, Preview } from "../../src/views/schedules/editor-deps";
import { settle } from "./schedules-components";

export const NOW = Date.UTC(2026, 11, 10, 12);

export interface EditorOptions {
  name?: FixtureName;
  rotation?: Rotation | null;
  used?: number;
  size?: PanelSize;
  target?: string;
  battery?: boolean;
  /** Added to or replacing the calls the editor gets from its page. */
  deps?: Partial<EditorDeps>;
}

/** What the backend counts per preset interval: a picture every `minutes` on every frame, eleven requests per picture. */
export const perInterval = (frameIds: string[], intervals: number[]): NonNullable<Preview["per_interval"]> =>
  intervals.map((minutes) => ({
    minutes,
    changes_per_day: Object.fromEntries(frameIds.map((id) => [id, 1440 / minutes])),
    requests_per_day: Math.ceil((1440 / minutes) * frameIds.length) * 11,
    projected: 0,
    fits: true,
    dwell_minutes: Object.fromEntries(frameIds.map((id) => [id, 15])),
  }));

/** Renders the editor on fixture data, without the page around it, and returns it with the saves it made. */
export async function editor(opts: EditorOptions = {}) {
  const data = buildFixture(opts.name ?? "default", NOW);
  const b = data.bootstrap;
  const el = document.createElement("af-schedule-editor") as AfScheduleEditor;
  const saved: unknown[] = [];
  el.frames = b.frames;
  el.places = b.places;
  el.home = b.home ?? el.home;
  if (opts.target) el.target = { type: "frame", id: opts.target };
  el.albums = b.albums;
  el.rotations = b.rotations;
  el.usage = { ...b.usage, ...(opts.used !== undefined ? { used_today: opts.used } : {}) };
  el.rotation = opts.rotation ?? null;
  el.deps = {
    preview: async (draft) => ({
      projected: 0,
      share: b.usage.share,
      per_interval: perInterval(
        b.frames.slice(0, 1).map((f) => f.info.device_id),
        [...new Set([...PRESET_INTERVALS, draft.interval_minutes])],
      ),
      ...(opts.battery ? { battery: Object.fromEntries(b.frames.map((f) => [f.info.device_id, BATTERY.editorRows(NOW, f.info.device_id)])) } : {}),
    }),
    save: async (r) => {
      saved.push(r);
      return { ...r, id: "new1" } as Rotation;
    },
    cover: () => undefined,
    now: () => NOW,
    timeZone: "Europe/Berlin",
    ...opts.deps,
  };
  if (opts.size) {
    const host = document.createElement("div");
    document.body.append(host);
    new ContextProvider(host as unknown as LitElement, { context: sizeContext, initialValue: opts.size });
    host.append(el);
  } else {
    document.body.append(el);
  }
  el.open = true;
  await settle(el);
  await settle(el);
  return { el, saved, data };
}

/** Runs the test with the clock at an hour of 2026-12-10, the day the fixtures are made for. */
export const atHour = async <T>(run: () => Promise<T>, hour = 12): Promise<T> => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 10, hour, 0));
  try {
    return await run();
  } finally {
    vi.useRealTimers();
  }
};
