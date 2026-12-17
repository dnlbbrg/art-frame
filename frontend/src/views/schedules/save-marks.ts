import type { ReactiveControllerHost } from "lit";

const without = (set: Set<string>, id: string): Set<string> => new Set([...set].filter((x) => x !== id));

/**
 * Which rows of a list are being saved and which one's last save failed, for the switches that save the moment they
 * flip (slideshow rows, sleep plan rows). One instance per list; every change re-renders the host with fresh sets.
 */
export class SaveMarks {
  private pendingIds = new Set<string>();
  private failedIds = new Set<string>();

  constructor(private readonly host: ReactiveControllerHost) {}

  /** The row's last change is still being saved. */
  busy = (id: string): boolean => this.pendingIds.has(id);
  /** The row's last change was not saved. */
  failed = (id: string): boolean => this.failedIds.has(id);

  /** Run `save` for the row: busy while it runs, marked failed when it throws. Resolves false on failure, never throws. */
  async run(id: string, save: () => Promise<unknown>): Promise<boolean> {
    this.pendingIds = new Set(this.pendingIds).add(id);
    this.failedIds = without(this.failedIds, id);
    this.host.requestUpdate();
    try {
      await save();
      return true;
    } catch {
      this.failedIds = new Set(this.failedIds).add(id);
      return false;
    } finally {
      this.pendingIds = without(this.pendingIds, id);
      // also puts a switch back that flipped before the save failed
      this.host.requestUpdate();
    }
  }
}
