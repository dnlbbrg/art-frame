/** Library tidy wire types (`library/tidy`, `library/merge` and the `tidy` live event), split from contract.ts (re-exported there). */
import type { ImageEntry } from "./contract";

type Iso = string;

export type TidyState = "idle" | "checking" | "checked" | "running" | "paused" | "done" | "failed";
export type TidyPhase = "looking" | "duplicates" | "pixels" | "titles";

export interface TidySummary {
  /** Live pictures the run looked at. */
  pictures: number;
  /** Their originals before. */
  bytes_before: number;
  /** Their originals after (a check estimates it by encoding in memory). */
  bytes_after: number;
  /** Pictures stored smaller. */
  smaller: number;
  /** Titles set. */
  titled: number;
  /** Duplicate groups. */
  groups: number;
  /** Pictures moved to the trash as duplicates. */
  merged: number;
  /** Skipped: a delivery holds them. */
  held: number;
  /** Unreadable, left as they are. */
  failed: number;
}

export interface TidyTitle {
  image_id: string;
  before: string | null;
  after: string;
}

export interface TidyGroup {
  keeper: ImageEntry;
  others: ImageEntry[];
  distance: number;
}

export interface TidyStatus {
  state: TidyState;
  phase: TidyPhase | null;
  done: number;
  total: number;
  started_at: Iso | null;
  finished_at: Iso | null;
  /** Machine reason of a failed run: "disk_full" | "internal". */
  error: string | null;
  /** Live pictures not at the current tidy version, starter pictures not counted. */
  pending: number;
  /** The first five title changes (newest first) and every duplicate group; `summary.titled` counts all titles. */
  plan: { made_at: Iso; summary: TidySummary; titles: TidyTitle[]; groups: TidyGroup[] } | null;
  result: TidySummary | null;
}

/** The answer of `library/merge`. */
export interface MergeResult {
  keeper_id: string;
  trashed_ids: string[];
  /** A delivery holds them: nothing changed for these. */
  held_ids: string[];
}
