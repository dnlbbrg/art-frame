/**
 * Upload queue: at most three transfers at once, one job per file (or per imported media item),
 * observable state per job. The view renders each job as a tile.
 */
import type { UploadedEntry } from "../../api/contract";
import { problemOf, type UploadErrorProblem } from "../../data/upload-errors";
import { checkUpload, titleFromFile, type UploadProblem } from "./logic";

export const UPLOAD_PARALLEL = 3;

export type JobState = "queued" | "uploading" | "processing" | "done" | "duplicate" | "error" | "cancelled";
export type JobProblem = UploadProblem | UploadErrorProblem;

/**
 * Problems a second try cannot fix: the same request fails the same way again (the file's type, size,
 * pixels, format or content, a request without a file, or an album that no longer exists).
 */
const FINAL_PROBLEMS: ReadonlySet<string> = new Set([
  "type",
  "size",
  "too_large",
  "too_many_pixels",
  "unreadable",
  "invalid_image",
  "no_file",
  "unknown_album",
  "heic",
  "unsupported_format",
  "disk_full",
]);

export function canRetry(problem: JobProblem | null): boolean {
  return !!problem && !FINAL_PROBLEMS.has(problem.code);
}

/** A job whose album vanished can still go to the library without an album. */
export function canSendToLibrary(job: Pick<UploadJob, "state" | "problem" | "albumId">): boolean {
  return job.state === "error" && job.problem?.code === "unknown_album" && job.albumId !== null;
}

/** A failed job no second try and no other album can fix: its file is named in the notice above the grid. */
export function finalRejection(job: Pick<UploadJob, "state" | "problem" | "albumId">): boolean {
  return !canRetry(job.problem) && !canSendToLibrary(job);
}

export interface JobContext {
  albumId: string | null;
  onProgress: (fraction: number) => void;
  signal: AbortSignal;
}

export interface UploadJob {
  id: number;
  kind: "upload" | "import";
  title: string;
  /** The file name as picked, extension included (uploads only), so a failed tile names the file. */
  fileName?: string;
  state: JobState;
  /** 0..1 while uploading. */
  progress: number;
  /** Object URL of the local file, or the media thumbnail. */
  preview: string;
  problem: JobProblem | null;
  image: UploadedEntry | null;
  albumId: string | null;
}

interface Internal {
  job: UploadJob;
  /** The transfer, which holds the file; null once the job is over, so a settled job keeps no file in memory. */
  run: ((ctx: JobContext) => Promise<UploadedEntry>) | null;
  abort: AbortController;
  revoke: boolean;
}

export interface QueueOptions {
  upload: (file: File, ctx: JobContext) => Promise<UploadedEntry>;
  createPreview?: (file: File) => string;
  revokePreview?: (url: string) => void;
  onChange?: (jobs: readonly UploadJob[]) => void;
  /** Called once per finished job (done, duplicate, error or cancelled). */
  onSettled?: (job: UploadJob) => void;
}

/** What a run came to: pictures that arrived, files that failed, and the arrivals per album (a new picture only). */
export interface RunOutcome {
  uploaded: number;
  failed: number;
  albums: Record<string, number>;
}

export class UploadQueue {
  private items: Internal[] = [];
  private seq = 0;
  private running = 0;
  /** Outcomes of the current run (jobs started since the queue was last idle), for one summary toast. */
  private run: RunOutcome | null = null;

  constructor(private readonly options: QueueOptions) {}

  get jobs(): readonly UploadJob[] {
    return this.items.map((i) => i.job);
  }

  /** Queue files. Files that fail the client check become error jobs at once. */
  addFiles(files: readonly File[], albumId: string | null): UploadJob[] {
    const run = this.openRun();
    const added = files.map((file) => {
      const problem = checkUpload(file);
      const preview = problem ? "" : (this.options.createPreview?.(file) ?? "");
      const item = this.make("upload", titleFromFile(file.name), preview, albumId, (ctx) => this.options.upload(file, ctx), true);
      item.job = { ...item.job, fileName: file.name, ...(problem ? { state: "error" as const, problem } : {}) };
      if (problem) run.failed += 1;
      return item;
    });
    this.items = [...added, ...this.items];
    this.emit();
    this.pump();
    // a file the client refused is settled at once: without this a run of only refused files never ends
    for (const item of added) if (item.job.state === "error") this.options.onSettled?.(item.job);
    return added.map((i) => i.job);
  }

  /** Queue an import from a media source; `run` resolves to the new library image. */
  addImport(title: string, thumb: string, albumId: string | null, run: (ctx: JobContext) => Promise<UploadedEntry>): UploadJob {
    this.openRun();
    const item = this.make("import", title, thumb, albumId, run, false);
    this.items = [item, ...this.items];
    this.emit();
    this.pump();
    return item.job;
  }

  private make(kind: UploadJob["kind"], title: string, preview: string, albumId: string | null, run: NonNullable<Internal["run"]>, revoke: boolean): Internal {
    return {
      job: { id: ++this.seq, kind, title, state: "queued", progress: 0, preview, problem: null, image: null, albumId },
      run,
      abort: new AbortController(),
      revoke,
    };
  }

  private find(id: number): Internal | undefined {
    return this.items.find((i) => i.job.id === id);
  }

  /** A job that is over (done, duplicate, cancelled) frees its local preview and lets go of the file. */
  private release(item: Internal): void {
    if (item.revoke && item.job.preview) this.options.revokePreview?.(item.job.preview);
    if (item.revoke) item.job = { ...item.job, preview: "" };
    item.run = null;
  }

  private update(item: Internal, patch: Partial<UploadJob>): void {
    item.job = { ...item.job, ...patch };
    this.emit();
  }

  private emit(): void {
    this.options.onChange?.(this.jobs);
  }

  private pump(): void {
    while (this.running < UPLOAD_PARALLEL) {
      const next = this.items.filter((i) => i.job.state === "queued").sort((a, b) => a.job.id - b.job.id)[0];
      if (!next) return;
      this.running += 1;
      void this.start(next);
    }
  }

  private async start(item: Internal): Promise<void> {
    this.update(item, { state: "uploading", progress: 0 });
    try {
      const image = await item.run!({
        albumId: item.job.albumId,
        signal: item.abort.signal,
        onProgress: (f) => {
          if (item.job.state !== "uploading" && item.job.state !== "processing") return;
          // Every byte sent but no answer yet: the server decodes and makes thumbnails.
          this.update(item, f >= 1 ? { state: "processing", progress: 1 } : { state: "uploading", progress: f });
        },
      });
      if (item.job.state === "cancelled") return;
      // the backend names a picture it held already (`existing`) or took out of the trash (`restored`), for uploads and imports alike
      const duplicate = image.existing === true || image.restored === true;
      this.release(item);
      this.update(item, { state: duplicate ? "duplicate" : "done", progress: 1, image });
      if (!duplicate && this.run) {
        this.run.uploaded += 1;
        const album = item.job.albumId;
        if (album) this.run.albums[album] = (this.run.albums[album] ?? 0) + 1;
      }
    } catch (err) {
      if (item.job.state !== "cancelled") {
        const problem = problemOf(err);
        this.update(item, problem.code === "aborted" ? { state: "cancelled", problem } : { state: "error", problem });
        if (problem.code !== "aborted" && this.run) this.run.failed += 1;
      }
    } finally {
      this.running -= 1;
      this.options.onSettled?.(item.job);
      this.pump();
    }
  }

  cancel(id: number): void {
    const item = this.find(id);
    if (!item || !["queued", "uploading", "processing"].includes(item.job.state)) return;
    const wasQueued = item.job.state === "queued";
    item.abort.abort();
    this.release(item);
    this.update(item, { state: "cancelled", problem: { code: "aborted" } });
    if (wasQueued) this.options.onSettled?.(item.job);
  }

  cancelAll(): void {
    for (const i of this.items) this.cancel(i.job.id);
  }

  /** Try an errored job again with a fresh abort signal. */
  retry(id: number): void {
    const item = this.find(id);
    if (!item || item.job.state !== "error" || !canRetry(item.job.problem)) return;
    this.openRun();
    item.abort = new AbortController();
    this.update(item, { state: "queued", progress: 0, problem: null });
    this.pump();
  }

  /** Upload a job whose album is gone again, this time into the library without an album. */
  toLibrary(id: number): void {
    const item = this.find(id);
    if (!item || !canSendToLibrary(item.job)) return;
    this.openRun();
    item.abort = new AbortController();
    this.update(item, { state: "queued", progress: 0, problem: null, albumId: null });
    this.pump();
  }

  /** Drop a settled job from the list (and free its preview). */
  remove(id: number): void {
    const item = this.find(id);
    if (!item || ["queued", "uploading", "processing"].includes(item.job.state)) return;
    if (item.revoke && item.job.preview) this.options.revokePreview?.(item.job.preview);
    this.items = this.items.filter((i) => i !== item);
    this.emit();
  }

  private busy(): boolean {
    return this.items.some((i) => ["queued", "uploading", "processing"].includes(i.job.state));
  }

  /** The run new jobs join: the current one while jobs are active, else a fresh one. */
  private openRun(): RunOutcome {
    if (!this.run || !this.busy()) this.run = { uploaded: 0, failed: 0, albums: {} };
    return this.run;
  }

  /**
   * The outcome of a run once nothing is active any more, exactly once per run (null while jobs are active
   * or after it was taken). Counts only jobs of this run: finished jobs leave the list, older failures stay.
   */
  takeRun(): RunOutcome | null {
    if (!this.run || this.busy()) return null;
    const run = this.run;
    this.run = null;
    return run;
  }
}
