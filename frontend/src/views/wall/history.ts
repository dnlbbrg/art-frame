import type { Placement } from "../../api/contract";

/** One undo step: the placements plus the mountings of the frames on them (turning changes both). */
export interface WallSnapshot {
  placements: Placement[];
  mountings: Record<string, number>;
}

/** Undo and redo for the wall editor: snapshots of the placement list, 50 steps per session. */
export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  constructor(private readonly limit = 50) {}

  get canUndo(): boolean {
    return this.past.length > 0;
  }
  get canRedo(): boolean {
    return this.future.length > 0;
  }

  /** Remember the state from before a change. A new change drops the redo branch. */
  record(before: T): void {
    this.past.push(before);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  undo(current: T): T | undefined {
    const prev = this.past.pop();
    if (prev === undefined) return undefined;
    this.future.push(current);
    return prev;
  }

  redo(current: T): T | undefined {
    const next = this.future.pop();
    if (next === undefined) return undefined;
    this.past.push(current);
    return next;
  }

  clear(): void {
    this.past = [];
    this.future = [];
  }
}

/**
 * The mountings the wall itself wrote. Undo and redo take back only what a wall step changed:
 * a frame turned in its settings meanwhile keeps its new orientation.
 */
export class WallTurns {
  private readonly written = new Map<string, number>();

  /** The wall turned this frame to `mounting`. */
  wrote(id: string, mounting: number): void {
    this.written.set(id, mounting);
  }

  /**
   * The mountings of a snapshot to set now: those that differ from the frame and that the wall wrote last.
   * A frame whose mounting is not the one the wall wrote was changed elsewhere since, so it stays.
   */
  restorable(snapshot: Record<string, number>, current: (id: string) => number | undefined): [string, number][] {
    return Object.entries(snapshot).filter(([id, mounting]) => {
      const now = current(id);
      return now !== undefined && now !== mounting && this.written.get(id) === now;
    });
  }
}
