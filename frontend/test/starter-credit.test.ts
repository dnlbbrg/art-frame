// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ImageEntry } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import type { LibViewer } from "../src/views/library/lib-viewer";
import "../src/views/library/strings";

beforeAll(async () => {
  setLanguage("de");
  await import("../src/views/library/lib-viewer");
});
afterEach(() => {
  document.body.replaceChildren();
  setLanguage("de");
});

const CREDIT = { name: "Ada Example", url: "https://example.com/@ada", site: "Unsplash", source_url: "https://example.com/photos/1" };

const image = (over: Partial<ImageEntry> = {}): ImageEntry =>
  ({
    id: "img-1",
    title: "Strand",
    albums: [],
    focal: [0.5, 0.5],
    width: 2400,
    height: 1600,
    created_at: "2026-11-01T10:00:00Z",
    trashed_at: null,
    image_url: "/p.jpg",
    thumb_url: "",
    avg_color: "#ccc",
    protected: false,
    source: "upload",
    ...over,
  }) as unknown as ImageEntry;

async function viewer(img: ImageEntry): Promise<LibViewer> {
  const v = document.createElement("lib-viewer") as LibViewer;
  v.image = img;
  v.admin = true;
  v.neighbours = { prev: null, next: null, index: 0, total: 1 };
  document.body.append(v);
  await v.updateComplete;
  return v;
}

const credit = (v: LibViewer): HTMLElement | null => v.shadowRoot!.querySelector(".credit");

describe("starter picture credit", () => {
  it("names the photographer and the photo page as links, in German", async () => {
    const v = await viewer(image({ source: "starter", credit: CREDIT }));
    const line = credit(v)!;
    expect(line.textContent?.replace(/\s+/g, " ").trim()).toBe("Foto: Ada Example auf Unsplash");
    const links = [...line.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("target")]);
    expect(links).toEqual([
      ["Ada Example", "https://example.com/@ada", "_blank"],
      ["Unsplash", "https://example.com/photos/1", "_blank"],
    ]);
    expect(v.shadowRoot!.querySelector(".meta")!.textContent).toContain("mitgeliefert");
  });

  it("reads in English", async () => {
    setLanguage("en");
    const v = await viewer(image({ source: "starter", credit: CREDIT }));
    expect(credit(v)!.textContent?.replace(/\s+/g, " ").trim()).toBe("Photo: Ada Example on Unsplash");
    expect(v.shadowRoot!.querySelector(".meta")!.textContent).toContain("included");
  });

  it("shows no credit for an own picture", async () => {
    const v = await viewer(image({ credit: null }));
    expect(credit(v)).toBeNull();
    expect(v.shadowRoot!.querySelector(".meta")!.textContent).toContain("hochgeladen am");
  });
});
