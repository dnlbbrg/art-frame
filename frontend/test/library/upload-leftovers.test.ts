// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ImageEntry } from "../../src/api/contract";
import { setLanguage } from "../../src/i18n";
import { mountLibrary, picture, settle, type LibraryView } from "../support/library-rig";
import "../../src/views/library/strings";

beforeAll(async () => {
  setLanguage("de");
  await import("../../src/views/library/library-view");
});
afterEach(() => document.body.replaceChildren());

type Inside = LibraryView & { onJob(action: "retry", id: number): void };
const ok = (name: string): ImageEntry => ({ id: name, title: name, created_at: new Date().toISOString(), albums: [] }) as unknown as ImageEntry;
const notice = (view: LibraryView): string | undefined => view.shadowRoot!.querySelector("af-notice[rule]")?.getAttribute("text") ?? undefined;
const detail = (view: LibraryView): string | undefined => view.shadowRoot!.querySelector("af-notice[rule]")?.getAttribute("detail") ?? undefined;

describe("the rejected files notice after a retry", () => {
  /** a.png arrives, big.png is refused for good, flaky.png fails once and can be tried again. */
  async function threeFiles(retry: "arrives" | "refused") {
    const { view } = await mountLibrary("/library");
    let flaky = 0;
    view.queue.options.upload = async (file) => {
      if (file.name === "big.png") throw Object.assign(new Error("x"), { code: "too_large" });
      if (file.name === "flaky.png" && (flaky += 1) === 1) throw new Error("socket closed");
      if (file.name === "flaky.png" && retry === "refused") throw Object.assign(new Error("x"), { code: "too_large" });
      return ok(file.name);
    };
    view.addFiles([picture("a.png"), picture("big.png", 2), picture("flaky.png", 3)]);
    await settle(view, 15);
    expect(notice(view)).toBe("1 von 3 Dateien nicht hochgeladen");
    const job = view.jobs.find((j) => j.fileName === "flaky.png")!;
    (view as Inside).onJob("retry", job.id);
    await settle(view, 15);
    return view;
  }

  it("counts a retried file that arrives as arrived, the total stays the files of the run", async () => {
    const view = await threeFiles("arrives");
    expect(notice(view)).toBe("1 von 3 Dateien nicht hochgeladen");
    expect(detail(view)).toBe("Die anderen 2 sind angekommen und stehen vorn in der Bibliothek.");
  });

  it("counts a retried file that is refused as one more refusal of the same run", async () => {
    const view = await threeFiles("refused");
    expect(notice(view)).toBe("2 von 3 Dateien nicht hochgeladen");
    expect(detail(view)).toBe("Das andere ist angekommen und steht vorn in der Bibliothek.");
  });
});

describe("emptying the trash", () => {
  it("leaves no selection behind for pictures that are gone", async () => {
    const { view, store } = await mountLibrary("/library/trash");
    const trashed = store.library({ view: "trash" })!.images.map((i) => i.id);
    expect(trashed.length).toBeGreaterThan(0);
    view.selected = new Set(trashed.slice(0, 2));
    (view as unknown as { confirm: unknown }).confirm = { kind: "empty" };
    await settle(view, 3);
    view.shadowRoot!.querySelector("af-confirm")!.dispatchEvent(new CustomEvent("af-confirm"));
    await settle(view, 10);
    expect(store.library({ view: "trash" })!.images).toHaveLength(0);
    expect(view.selected.size).toBe(0);
    expect(view.shadowRoot!.querySelector(".selbar")).toBeNull();
  });
});
