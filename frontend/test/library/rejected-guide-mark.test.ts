// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../../src/i18n";
import { mountLibrary, picture, settle, type LibraryView } from "../support/library-rig";
import "../../src/views/library/strings";

beforeAll(async () => {
  setLanguage("de");
  await import("../../src/views/library/library-view");
});
afterEach(() => document.body.replaceChildren());

const pdf = (): File => new File(["%PDF"], "Rechnung.pdf", { type: "application/pdf" });

async function rejected(view: LibraryView, files: File[]): Promise<void> {
  view.queue.options.upload = async (file) => {
    if (file.name.startsWith("big")) throw Object.assign(new Error("x"), { code: "too_large" });
    throw Object.assign(new Error("x"), { code: "unreadable" });
  };
  view.addFiles(files);
  await settle(view, 30);
}

const heading = (view: LibraryView): Element => view.shadowRoot!.querySelector(".rejected af-notice[rule]")!;
const files = (view: LibraryView): Element[] => [...view.shadowRoot!.querySelectorAll(".rejected af-notice:not([rule])")];

describe("the list of refused files", () => {
  it("carries one guide mark for the whole list, after the heading sentence, and none on a file", async () => {
    const { view } = await mountLibrary("/library", { fixture: "uploadrejected" });
    await rejected(view, [picture("big1.png"), picture("big2.png"), pdf()]);
    expect(files(view)).toHaveLength(3);
    expect(view.shadowRoot!.querySelectorAll(".rejected af-help")).toHaveLength(0);
    for (const row of files(view)) {
      expect(row.hasAttribute("help")).toBe(false);
      expect(row.querySelector("af-help")).toBeNull();
    }
    expect(heading(view).hasAttribute("help")).toBe(true);
  });

  it("opens the guide of the reason when every file has the same one, else the formats", async () => {
    const same = await mountLibrary("/library", { fixture: "uploadrejected" });
    await rejected(same.view, [picture("big1.png"), picture("big2.png")]);
    expect(heading(same.view).getAttribute("help")).toBe("help.library.tooLarge");
    document.body.replaceChildren();
    const mixed = await mountLibrary("/library", { fixture: "uploadrejected" });
    await rejected(mixed.view, [picture("big1.png"), pdf()]);
    expect(heading(mixed.view).getAttribute("help")).toBe("help.library.formats");
  });

  it("keeps the one mark in the heading on a phone too, where the action stands under it", async () => {
    const { view } = await mountLibrary("/library", { fixture: "uploadrejected", size: "narrow" });
    await rejected(view, [picture("big1.png"), pdf()]);
    expect(heading(view).hasAttribute("help")).toBe(true);
    expect(view.shadowRoot!.querySelectorAll(".rejected af-help")).toHaveLength(0);
    expect(view.shadowRoot!.querySelector(".rejected > .act af-button")).not.toBeNull();
  });
});
