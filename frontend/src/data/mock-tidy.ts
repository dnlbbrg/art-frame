/** The mock backend's library tidy: the three commands, a run that ticks through its phases, and the plan a check shows. */
import type { CommandMap, ImageEntry, LiveEvent, TidyGroup, TidyPhase, TidyStatus, TidySummary } from "../api/contract";
import { ApiError } from "./transport";

type Plan = NonNullable<TidyStatus["plan"]>;
type Handlers = Pick<
  { [K in keyof CommandMap]: (req: CommandMap[K]["req"]) => CommandMap[K]["res"] },
  "artframe_studio/library/tidy" | "artframe_studio/library/merge" | "artframe_studio/library/keep_apart"
>;

export const delay = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const PHASES: readonly TidyPhase[] = ["looking", "duplicates", "pixels", "titles"];
/** One picture per tick, like a library the backend works through (a lab waits on it). */
const TICK_MS = 80;

/** What the plan of a check promises besides its groups: forty pictures and a fifth of the space. */
const SUMMARY: TidySummary = { pictures: 40, bytes_before: 125_829_120, bytes_after: 26_214_400, smaller: 34, titled: 31, groups: 0, merged: 0, held: 0, failed: 0 };
const TITLES: [before: string, after: string][] = [
  ["IMG_0407", "Bielefeld · 27. Juni 2026 · 14:32"],
  ["IMG_0408", "Bielefeld · 27. Juni 2026 · 14:35"],
  ["20260628_IMG_2291", "Münster · 28. Juni 2026"],
  ["DSC_0042", "14. Juli 2026"],
  ["Screenshot 2026-08-02", "2. August 2026"],
];
/** How far apart the versions of the first, second and third group look (0 is the same file content). */
const DISTANCES = [0, 2, 3];

export const tidyIdle = (pending: number): TidyStatus => ({ state: "idle", phase: null, done: 0, total: 0, started_at: null, finished_at: null, error: null, pending, plan: null, result: null });

/**
 * The groups of copies in these pictures: the live pictures that show the same file are versions of one picture. The
 * version with the most pixels stays (then the older one), the others are its copies; three groups at most.
 */
function groupsOf(live: readonly ImageEntry[]): TidyGroup[] {
  const shown = new Map<string, ImageEntry[]>();
  for (const image of live) shown.set(image.thumb_url, [...(shown.get(image.thumb_url) ?? []), image]);
  return [...shown.values()]
    .filter((versions) => versions.length > 1)
    .slice(0, DISTANCES.length)
    .map((versions, n) => {
      const [keeper, ...others] = [...versions].sort((a, b) => b.width * b.height - a.width * a.height || a.created_at.localeCompare(b.created_at));
      return { keeper: keeper!, others, distance: DISTANCES[n] ?? 0 };
    });
}

/** The plan a check makes of these pictures. */
export function tidyPlanOf(images: readonly ImageEntry[], nowMs: number): Plan {
  const live = images.filter((i) => !i.trashed_at);
  const groups = groupsOf(live);
  const summary = { ...SUMMARY, groups: groups.length, merged: groups.reduce((sum, g) => sum + g.others.length, 0) };
  const titles = TITLES.flatMap(([before, after], n) => (live[n] ? [{ image_id: live[n].id, before, after }] : []));
  return { made_at: new Date(nowMs).toISOString(), summary, titles, groups };
}

export interface TidyMockHost {
  images: () => ImageEntry[];
  setImages: (images: ImageEntry[]) => void;
  emit: (event: LiveEvent) => void;
  now: () => number;
  /** 1 plays in real time, 0.1 ten times faster. */
  scale: number;
}

/** The handlers of `library/tidy`, `library/merge` and `library/keep_apart`; `initial` is the status the fixture starts with. */
export function mockTidy(host: TidyMockHost, initial: TidyStatus = tidyIdle(0)): Handlers {
  let status = initial;
  let run = 0;
  const apart = new Set<string>();
  const iso = (): string => new Date(host.now()).toISOString();
  const pairKey = (a: string, b: string): string => [a, b].sort().join("|");
  const push = (next: TidyStatus): void => {
    status = next;
    host.emit({ type: "tidy", status: current() });
  };
  /** A group a person kept apart is gone from the status, like the backend's. */
  function current(): TidyStatus {
    const plan = status.plan && {
      ...status.plan,
      groups: status.plan.groups.map((g) => ({ ...g, others: g.others.filter((o) => !apart.has(pairKey(g.keeper.id, o.id))) })).filter((g) => g.others.length),
    };
    return structuredClone({ ...status, plan });
  }

  /** Tick from `from` on through the phases; a stop (or a newer run) ends it where it stands. */
  async function tick(mine: number, final: TidyStatus["state"], from: { phase: number; done: number }): Promise<void> {
    const total = host.images().filter((i) => !i.trashed_at).length;
    for (let p = from.phase; p < PHASES.length; p += 1) {
      for (let done = p === from.phase ? from.done : 0; done <= total; done += 1) {
        await delay(TICK_MS * host.scale);
        if (run !== mine) return;
        push({ ...status, phase: PHASES[p]!, done, total });
      }
    }
    const plan = status.plan ?? tidyPlanOf(host.images(), host.now());
    const applied = final === "done";
    push({
      ...status,
      state: final,
      phase: null,
      done: 0,
      total: 0,
      finished_at: applied ? iso() : null,
      pending: applied ? 0 : status.pending,
      plan: applied ? status.plan : plan,
      result: applied ? plan.summary : null,
    });
  }

  const resume = (): { phase: number; done: number } => ({ phase: Math.max(0, PHASES.indexOf(status.phase ?? "looking")), done: status.done });

  return {
    "artframe_studio/library/tidy": ({ action }) => {
      const active = status.state === "checking" || status.state === "running";
      if (action === "check" && !active) {
        run += 1;
        push({ ...status, state: "checking", phase: "looking", done: 0, total: 0, started_at: iso(), finished_at: null, error: null, plan: null, result: null });
        void tick(run, "checked", { phase: 0, done: 0 });
      } else if (action === "apply" && !active) {
        const again = status.state === "paused";
        run += 1;
        push({
          ...status,
          state: "running",
          phase: again ? status.phase : "looking",
          done: again ? status.done : 0,
          started_at: again ? status.started_at : iso(),
          finished_at: null,
          error: null,
          result: null,
        });
        void tick(run, "done", again ? resume() : { phase: 0, done: 0 });
      } else if (action === "stop" && active) {
        run += 1;
        push(status.state === "checking" ? { ...status, state: "idle", phase: null, done: 0, total: 0, plan: null } : { ...status, state: "paused" });
      }
      return current();
    },
    "artframe_studio/library/merge": ({ image_ids }) => {
      const all = host.images();
      const picked = image_ids.map((id) => all.find((i) => i.id === id));
      if (picked.some((i) => !i)) throw new ApiError("Unknown picture", "not_found");
      const live = (picked as ImageEntry[]).filter((i) => !i.trashed_at);
      if (live.length < 2) throw new ApiError("Two pictures outside the trash needed", "invalid_format");
      // like the backend's keeper order: more pixels, then the older one
      const [keeper, ...lost] = [...live].sort((a, b) => b.width * b.height - a.width * a.height || a.created_at.localeCompare(b.created_at));
      const albums = [...new Set(live.flatMap((i) => i.albums))];
      const trashed = lost.map((i) => ({ ...i, trashed_at: iso() }));
      host.setImages(all.map((i) => (i.id === keeper!.id ? { ...i, albums } : (trashed.find((t) => t.id === i.id) ?? i))));
      host.emit({ type: "library", change: "trashed", images: trashed });
      return { keeper_id: keeper!.id, trashed_ids: lost.map((i) => i.id), held_ids: [] };
    },
    "artframe_studio/library/keep_apart": ({ image_ids }) => {
      apart.add(pairKey(image_ids[0], image_ids[1]));
      return null;
    },
  };
}
