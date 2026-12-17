import { describe, expect, it } from "vitest";
import type { DeliveryEntry, ImageEntry } from "../../src/api/contract";
import { SIZE } from "../../src/styles/sizes";
import { setLanguage } from "../../src/i18n";
import "../../src/views/library/strings";
import {
  ALL_SCOPE,
  albumMenuItems,
  scopeHeader,
  selectionActions,
  checkUpload,
  MAX_UPLOAD_BYTES,
  containFit,
  coverCrop,
  cropStyle,
  cellRect,
  fitShares,
  fitWord,
  cropHint,
  formatOf,
  joinList,
  justifyRows,
  keepOn,
  mixCounts,
  mixSummary,
  shownAspect,
  idRange,
  isTransferring,
  indexAt,
  indicesInRect,
  innerAspect,
  moveFocus,
  parseLibraryRoute,
  planSend,
  scopeHref,
  secondsUntilMidnight,
  sortImages,
  trashDaysLeft,
  visibleWindow,
} from "../../src/views/library/logic";

const img = (id: string, created: string, title: string | null): ImageEntry => ({ id, created_at: created, title }) as ImageEntry;

describe("library routes", () => {
  it("parses scopes and image routes", () => {
    expect(parseLibraryRoute([])).toEqual({ kind: "list", scope: { view: "all", album: null, source: null } });
    expect(parseLibraryRoute(["album", "a1"])).toMatchObject({ kind: "list", scope: { album: "a1" } });
    expect(parseLibraryRoute(["trash"])).toMatchObject({ scope: { view: "trash" } });
    expect(parseLibraryRoute(["imports"])).toMatchObject({ scope: { view: "imports" } });
    expect(parseLibraryRoute(["source", "upload"])).toMatchObject({ scope: { source: "upload" } });
    expect(parseLibraryRoute(["source", "bogus"])).toMatchObject({ scope: { source: null } });
    expect(parseLibraryRoute(["image", "x"])).toEqual({ kind: "viewer", id: "x" });
    expect(parseLibraryRoute(["image", "x", "studio"])).toEqual({ kind: "studio", id: "x" });
    expect(parseLibraryRoute(["nonsense"])).toMatchObject({ kind: "list" });
  });

  it("builds hrefs that parse back", () => {
    for (const params of [["album", "a b"], ["trash"], ["imports"], ["source", "media_source"], []]) {
      const route = parseLibraryRoute(params);
      if (route.kind !== "list") throw new Error("list expected");
      const href = scopeHref("/p", route.scope);
      const back = parseLibraryRoute(href.replace("/p/library", "").split("/").filter(Boolean).map(decodeURIComponent));
      expect(back).toEqual(route);
    }
  });
});

/** Pictures of every format in a fixed order: portrait, landscape, square, panorama, strip. */
const MIXED = [0.75, 1.5, 0.75, 1, 2.4, 0.66, 1.33, 0.75, 0.75, 1.78, 0.5, 1.5, 0.8, 1, 3, 0.75, 1.5, 0.75, 1.2, 0.75, 0.75, 1.33, 0.9, 1.6];
const WIDTHS: [number, boolean][] = [
  [1440, false],
  [768, false],
  [390, true],
];
const aspectsOf = (n: number, a = 0.75): number[] => Array.from({ length: n }, () => a);

describe("justified rows", () => {
  it("lays a portrait only library out three per row at 42 % target on the phone (today's phone grid)", () => {
    const l = justifyRows(aspectsOf(12), { width: 390, narrow: true });
    expect(l.target).toBe(Math.round(390 * SIZE.rowTargetNarrow));
    expect(l.rows.every((r) => r.cells.length === 3)).toBe(true);
    expect(l.captionH).toBe(0);
    expect(l.gap).toBe(SIZE.gapNarrow);
  });

  it("takes target, gap and caption band from SIZE", () => {
    expect(justifyRows(aspectsOf(30), { width: 1440, narrow: false }).target).toBe(SIZE.rowTarget);
    expect(justifyRows(aspectsOf(30), { width: 768, narrow: false }).target).toBe(SIZE.rowTargetMedium);
    const l = justifyRows(aspectsOf(30), { width: 1440, narrow: false });
    expect([l.gap, l.captionH, l.rowGap]).toEqual([SIZE.gap, SIZE.tileCaption, SIZE.stripGap]);
    expect(justifyRows(aspectsOf(30), { width: 390, narrow: true, pinch: true }).target).toBe(Math.round(390 * SIZE.rowTargetPinch));
  });

  for (const [width, narrow] of WIDTHS) {
    it(`every full row ends flush with both edges at ${width}`, () => {
      const l = justifyRows(MIXED, { width, narrow });
      l.rows.slice(0, -1).forEach((r, i) => {
        if (r.cells.length < 2 && r.pano) return;
        const sum = r.cells.reduce((n, c) => n + c.w, 0) + l.gap * (r.cells.length - 1);
        // a row before a panorama or the last row of a run may end early; all others are flush
        const flush = sum === width;
        const early = r.cells.every((c) => c.h === l.target);
        expect(flush || early, `row ${i}`).toBe(true);
      });
      expect(l.rows.filter((r) => r.cells.reduce((n, c) => n + c.w, 0) + l.gap * (r.cells.length - 1) === width).length).toBeGreaterThan(0);
    });

    it(`the last row is never stretched above the target and keeps its height at ${width}`, () => {
      for (const n of [1, 2, 5, 9]) {
        const l = justifyRows(MIXED.slice(0, n), { width, narrow });
        const last = l.rows[l.rows.length - 1]!;
        expect(last.h).toBeLessThanOrEqual(Math.round(l.target * (narrow ? 1.4 : 1.3)));
      }
      const one = justifyRows([0.75], { width, narrow });
      expect(one.rows[0]!.h).toBe(one.target);
      expect(one.rows[0]!.cells[0]!.w).toBeLessThan(width);
    });

    it(`no row exceeds target times stretch at ${width}`, () => {
      const l = justifyRows(MIXED, { width, narrow });
      const limit = l.target * (narrow ? 1.4 : 1.3);
      for (const r of l.rows) if (!r.pano) expect(r.h).toBeLessThanOrEqual(Math.ceil(limit));
    });
  }

  it("allows a taller row only when the run has no other break (two 1:2 pictures alone)", () => {
    const l = justifyRows([0.5, 0.5], { width: 390, narrow: false });
    expect(l.rows).toHaveLength(1);
    expect(l.rows[0]!.cells).toHaveLength(2);
  });

  it("on the phone a panorama has a row of its own at 0.85 to 1.15 times the target", () => {
    const l = justifyRows([0.75, 0.75, 0.75, 2.4, 0.75, 0.75, 0.75, 3, 0.75, 0.75], { width: 390, narrow: true });
    const pano = l.rows.filter((r) => r.pano);
    expect(pano).toHaveLength(2);
    for (const r of pano) {
      expect(r.cells).toHaveLength(1);
      expect(r.cells[0]!.w).toBe(390);
      expect(r.h).toBeGreaterThanOrEqual(Math.floor(l.target * 0.85));
      expect(r.h).toBeLessThanOrEqual(Math.ceil(l.target * 1.15));
    }
  });

  it("a panorama behind a single open picture moves down by at most two places, nothing else changes order", () => {
    const aspects = [0.75, 2.4, 0.75, 0.75, 0.75, 0.75];
    const l = justifyRows(aspects, { width: 390, narrow: true });
    const order = l.cells.map((c) => c.index);
    expect([...order].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(order.indexOf(1) - 1).toBeGreaterThan(0);
    expect(order.indexOf(1) - 1).toBeLessThanOrEqual(2);
    expect(order.filter((i) => i !== 1)).toEqual([0, 2, 3, 4, 5]);
  });

  it("does not reorder at all on wide grids", () => {
    const l = justifyRows(MIXED, { width: 1440, narrow: false });
    expect(l.cells.map((c) => c.index)).toEqual(MIXED.map((_, i) => i));
  });
});

describe("shown ratio and format", () => {
  it("clamps the shown ratio to 1 : 2 and 3.2 : 1", () => {
    expect(shownAspect({ width: 100, height: 500 })).toBe(0.5);
    expect(shownAspect({ width: 400, height: 100 })).toBe(3.2);
    expect(shownAspect({ width: 300, height: 400 })).toBeCloseTo(0.75);
    expect(shownAspect({})).toBeCloseTo(0.75);
  });

  it("calls a tall strip portrait and only 2 : 1 or wider a panorama", () => {
    expect(formatOf(0.4)).toBe("portrait");
    expect(formatOf(2.4)).toBe("pano");
    expect(formatOf(2)).toBe("pano");
    expect(formatOf(1.5)).toBe("landscape");
    expect(formatOf(1)).toBe("square");
    expect(formatOf(0.9)).toBe("square");
    expect(formatOf(0.75)).toBe("portrait");
  });
});

describe("fit", () => {
  it("shows the share of the picture a frame screen keeps", () => {
    expect(keepOn(3, "landscape")).toBeCloseTo(0.44, 2);
    expect(keepOn(3 / 4, "portrait")).toBe(1);
    expect(keepOn(1, "portrait")).toBeCloseTo(0.75);
    expect(keepOn(4 / 3, "landscape")).toBe(1);
  });

  it("returns only the orientations some frame hangs in", () => {
    const frame = (mounting: number) => ({ info: { mounting } });
    expect(fitShares(1.5, [frame(0), frame(180)]).map((s) => s.orientation)).toEqual(["portrait"]);
    expect(fitShares(1.5, [frame(90)]).map((s) => s.orientation)).toEqual(["landscape"]);
    expect(fitShares(1.5, [frame(0), frame(90)]).map((s) => s.orientation)).toEqual(["portrait", "landscape"]);
    expect(fitShares(0.75, [frame(0), frame(90)]).map((s) => s.fits)).toEqual([true, false]);
    expect(fitShares(1.5, [])).toEqual([]);
  });

  it("names the mix of a selection with a final und and never a comma next to it", () => {
    setLanguage("de");
    expect(mixSummary({ portrait: 1, landscape: 2, square: 0, pano: 0 })).toBe("1 hoch und 2 quer");
    expect(mixSummary({ portrait: 1, landscape: 1, square: 0, pano: 1 })).toBe("1 hoch, 1 quer und 1 Panorama");
    expect(mixSummary({ portrait: 0, landscape: 0, square: 0, pano: 2 })).toBe("2 Panoramen");
    expect(mixCounts([0.75, 1.5, 2.4, 0.4])).toEqual({ portrait: 2, landscape: 1, square: 0, pano: 1 });
  });

  it("hints at a crop on the tile only when every frame crops the picture hard", () => {
    const frame = (mounting: number) => ({ info: { mounting } });
    const mixed = [frame(0), frame(90), frame(0)];
    setLanguage("de");
    // a portrait and a landscape picture each suit some frame: no hint, even though the other orientation crops them
    expect(cropHint(0.75, mixed)).toBe("");
    expect(cropHint(1.5, mixed)).toBe("");
    expect(cropHint(1.5, [frame(90), frame(270)])).toBe("");
    expect(cropHint(1.5, [])).toBe("");
    // a square crops a quarter on either orientation, a panorama much more
    expect(cropHint(1, mixed)).toBe("Auf allen 3\u00a0Rahmen beschnitten");
    expect(cropHint(3, [frame(90)])).toBe("Auf deinem Rahmen beschnitten");
    expect(cropHint(0.75, [frame(90), frame(270)])).toBe("Auf allen 2\u00a0Rahmen beschnitten");
    setLanguage("en");
    expect(cropHint(1, mixed)).toBe("Cropped on all 3 frames");
    expect(cropHint(3, [frame(90)])).toBe("Cropped on your frame");
    expect(cropHint(0.75, mixed)).toBe("");
    setLanguage("de");
  });

  it("names what one orientation shows of a picture in words", () => {
    setLanguage("de");
    expect(fitWord(0.75, "portrait")).toBe("Ganz zu sehen");
    expect(fitWord(1.5, "landscape")).toBe("Fast ganz zu sehen");
    expect(fitWord(1.5, "portrait")).toBe("Beschnitten");
    setLanguage("en");
    expect(fitWord(0.75, "portrait")).toBe("All of it shows");
    expect(fitWord(1.5, "portrait")).toBe("Cropped");
    setLanguage("de");
  });

  it("joins a list without a comma next to und", () => {
    setLanguage("de");
    expect(joinList(["A", "B", "C"])).toBe("A, B und C");
    expect(joinList(["A", "B"])).toBe("A und B");
    expect(joinList(["A"])).toBe("A");
  });
});

describe("keyboard and pointer on rows", () => {
  const l = justifyRows(MIXED, { width: 1440, narrow: false });

  it("moves Left and Right in order and stays at the ends", () => {
    expect(moveFocus(l, 0, "ArrowLeft")).toBe(0);
    expect(moveFocus(l, 3, "ArrowRight")).toBe(4);
    expect(moveFocus(l, l.cells.length - 1, "ArrowRight")).toBe(l.cells.length - 1);
    expect(moveFocus(l, 7, "Home")).toBe(0);
    expect(moveFocus(l, 7, "End")).toBe(l.cells.length - 1);
  });

  it("moves Down to the cell below whose centre is nearest, and Up on the first row stays", () => {
    const first = l.rows[0]!;
    const from = first.cells[0]!;
    const below = l.rows[1]!;
    const centre = from.x + from.w / 2;
    const nearest = below.cells.reduce((a, c) => (Math.abs(c.x + c.w / 2 - centre) < Math.abs(a.x + a.w / 2 - centre) ? c : a));
    expect(moveFocus(l, from.pos, "ArrowDown")).toBe(nearest.pos);
    expect(moveFocus(l, from.pos, "ArrowUp")).toBe(from.pos);
    expect(l.cells[moveFocus(l, nearest.pos, "ArrowUp")]!.row).toBe(0);
  });

  it("maps points and rectangles to cells, row first", () => {
    const c0 = l.cells[0]!;
    expect(indexAt(l, c0.x + 1, c0.y + 1)).toBe(0);
    expect(indexAt(l, c0.x + c0.w + 1, c0.y + 1)).toBe(-1); // gap
    expect(indexAt(l, c0.x + 1, c0.y + c0.h + 5)).toBe(-1); // caption
    expect(indexAt(l, -5, 5)).toBe(-1);
    expect(indexAt(l, 5, l.total + 100)).toBe(-1);
  });

  it("returns exactly the cells a rectangle over two rows intersects", () => {
    const r0 = l.rows[0]!;
    const r1 = l.rows[1]!;
    const rect = { x: 0, y: r0.top + r0.h - 2, w: 1, h: r1.top - r0.top - r0.h + 4 + 1 };
    const hit = indicesInRect(l, rect).sort((a, b) => a - b);
    expect(hit).toEqual([r0.cells[0]!.pos, r1.cells[0]!.pos].sort((a, b) => a - b));
    expect(indicesInRect(l, { x: -50, y: -50, w: 10, h: 10 })).toEqual([]);
  });
});

describe("virtualised window over rows", () => {
  const many = Array.from({ length: 500 }, (_, i) => MIXED[i % MIXED.length]!);
  const l = justifyRows(many, { width: 1440, narrow: false });

  it("renders every row up to the threshold", () => {
    const small = justifyRows(MIXED.slice(0, 20), { width: 1440, narrow: false });
    expect(visibleWindow(small, 5000, 800)).toEqual({ start: 0, end: small.rows.length, topPad: 0, bottomPad: 0 });
  });

  it("renders only rows within two screens of the viewport over 500 mixed items", () => {
    const top = l.total / 2;
    const w = visibleWindow(l, top, 800);
    expect(w.end - w.start).toBeLessThan(l.rows.length / 2);
    const first = l.rows[w.start]!;
    const last = l.rows[w.end - 1]!;
    expect(first.top).toBeLessThanOrEqual(top - 800 * 2 + l.target + l.captionH + l.rowGap);
    expect(last.top + last.h).toBeGreaterThanOrEqual(top + 800 * 3 - l.target - l.captionH);
  });

  it("keeps the total height constant while scrolling and covers the viewport", () => {
    for (const top of [0, 1, 777, 5000, 20_000, l.total, l.total * 2]) {
      const w = visibleWindow(l, top, 800);
      const rendered = l.rows.slice(w.start, w.end);
      const band = rendered.length ? rendered[rendered.length - 1]!.top + rendered[rendered.length - 1]!.h + l.captionH - rendered[0]!.top : 0;
      expect(w.topPad + band + w.bottomPad).toBeCloseTo(l.total, 3);
      if (top < l.total) {
        expect(l.rows[w.start]!.top).toBeLessThanOrEqual(top);
        expect(l.rows[w.end - 1]!.top + l.rows[w.end - 1]!.h).toBeGreaterThanOrEqual(Math.min(top + 800, l.total - l.captionH));
      }
    }
  });

  it("renders nothing for an empty grid", () => {
    expect(visibleWindow(justifyRows([], { width: 1440, narrow: false }), 0, 800)).toEqual({ start: 0, end: 0, topPad: 0, bottomPad: 0 });
  });

  it("places cells on the same rows the window uses", () => {
    const c = l.cells[300]!;
    const r = cellRect(l, 300);
    expect(r.y).toBe(l.rows[c.row]!.top);
    expect(indexAt(l, r.x + 1, r.y + 1)).toBe(300);
  });
});

describe("selection", () => {
  it("selects ranges in either direction", () => {
    const ids = ["a", "b", "c", "d", "e"];
    expect(idRange(ids, "b", "d")).toEqual(["b", "c", "d"]);
    expect(idRange(ids, "d", "b")).toEqual(["b", "c", "d"]);
    expect(idRange(ids, "zz", "b")).toEqual(["b"]);
  });
});

describe("sorting", () => {
  const list = [img("1", "2026-01-02T00:00:00Z", "Zebra"), img("2", "2026-03-01T00:00:00Z", "apfel"), img("3", "2026-02-01T00:00:00Z", null)];
  it("orders by date and title", () => {
    expect(sortImages(list, "newest").map((i) => i.id)).toEqual(["2", "3", "1"]);
    expect(sortImages(list, "oldest").map((i) => i.id)).toEqual(["1", "3", "2"]);
    expect(sortImages(list, "title").map((i) => i.id)).toEqual(["2", "1", "3"]);
  });
  it("orders by the last time an image was shown", () => {
    const d = (image_id: string, updated_at: string): DeliveryEntry => ({ image_id, updated_at, phase: "shown" }) as DeliveryEntry;
    expect(sortImages(list, "shown", [d("1", "2026-05-01T00:00:00Z"), d("3", "2026-06-01T00:00:00Z")]).map((i) => i.id)).toEqual(["3", "1", "2"]);
  });
  it("counts trash days down from 30", () => {
    const now = Date.parse("2026-12-10T12:00:00Z");
    expect(trashDaysLeft("2026-12-08T12:00:00Z", now)).toBe(28);
    expect(trashDaysLeft("2026-10-01T00:00:00Z", now)).toBe(0);
  });
});

describe("crop", () => {
  it("centres on the focal point and stays inside the image", () => {
    const c = coverCrop(4000, 3000, 3 / 4, [0.5, 0.5]);
    expect(c.h).toBe(1);
    expect(c.w).toBeCloseTo(3 / 4 / (4 / 3));
    expect(c.x + c.w / 2).toBeCloseTo(0.5);
    const edge = coverCrop(4000, 3000, 3 / 4, [0, 0.5]);
    expect(edge.x).toBe(0);
    const zoomed = coverCrop(3000, 4000, 3 / 4, [1, 1], 2);
    expect(zoomed.w).toBeCloseTo(0.5);
    expect(zoomed.x + zoomed.w).toBeCloseTo(1);
    expect(zoomed.y + zoomed.h).toBeCloseTo(1);
  });
  it("fits whole images and shrinks the picture area by the mat", () => {
    expect(containFit(4000, 3000, 3 / 4)).toEqual({ w: 1, h: expect.closeTo(0.5625) });
    expect(innerAspect("portrait", 0)).toBeCloseTo(0.75);
    expect(innerAspect("portrait", 10)).toBeLessThan(0.75);
  });
});

describe("send plan", () => {
  it("sends one image to every target", () => {
    expect(planSend(["a"], ["f1", "f2"]).pairs).toEqual([
      { imageId: "a", deviceId: "f1" },
      { imageId: "a", deviceId: "f2" },
    ]);
  });
  it("pairs several images in order and refuses more images than frames", () => {
    expect(planSend(["a", "b"], ["f1", "f2", "f3"]).pairs).toEqual([
      { imageId: "a", deviceId: "f1" },
      { imageId: "b", deviceId: "f2" },
    ]);
    expect(planSend(["a", "b", "c"], ["f1", "f2"])).toMatchObject({ ok: false, reason: "too-many-images" });
    expect(planSend(["a"], [])).toMatchObject({ ok: false, reason: "no-targets" });
  });
  it("computes the time to midnight", () => {
    expect(secondsUntilMidnight(new Date(2026, 11, 10, 23, 0, 0))).toBe(3600);
  });
});

describe("upload checks", () => {
  it("accepts the four formats and rejects the rest", () => {
    expect(checkUpload({ name: "a.jpg", type: "image/jpeg", size: 10 })).toBeNull();
    expect(checkUpload({ name: "a.HEIC", type: "", size: 10 })).toBeNull();
    expect(checkUpload({ name: "a.gif", type: "image/gif", size: 10 })).toEqual({ code: "type" });
    // Size is no refusal here any more: the transport scales a large file (data/shrink.ts).
    expect(checkUpload({ name: "a.png", type: "image/png", size: 52 * 1024 * 1024 })).toBeNull();
    expect(checkUpload({ name: "a.txt", type: "text/plain", size: 10 })).toEqual({ code: "type" });
  });

  it("uses the server's byte limit of 40000000", () => {
    expect(MAX_UPLOAD_BYTES).toBe(40_000_000);
  });
});

describe("send replace warning", () => {
  it("warns about replacing only while a picture is on its way", () => {
    for (const phase of ["preparing", "backing_up", "evicting", "uploading", "confirming"]) expect(isTransferring(phase)).toBe(true);
    for (const phase of ["queued", "shown", "failed", "cancelled", "unconfirmed", "replaced", "expired"]) expect(isTransferring(phase)).toBe(false);
  });
});

describe("crop and focal point maths", () => {
  it("never leaves the image for any focal point and zoom", () => {
    for (const focal of [
      [0, 0],
      [1, 1],
      [0.5, 0.5],
      [0.1, 0.9],
      [-1, 2],
    ] as const) {
      for (const zoom of [1, 1.5, 3, 0.2, 10]) {
        const c = coverCrop(4000, 3000, 3 / 4, focal, zoom);
        expect(c.x).toBeGreaterThanOrEqual(0);
        expect(c.y).toBeGreaterThanOrEqual(0);
        expect(c.x + c.w).toBeLessThanOrEqual(1 + 1e-9);
        expect(c.y + c.h).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
  });
  it("treats zoom below 1 as 1 and shrinks the window as zoom grows", () => {
    expect(coverCrop(4000, 3000, 3 / 4, [0.5, 0.5], 0.2)).toEqual(coverCrop(4000, 3000, 3 / 4, [0.5, 0.5], 1));
    const one = coverCrop(4000, 3000, 3 / 4, [0.5, 0.5], 1);
    const two = coverCrop(4000, 3000, 3 / 4, [0.5, 0.5], 2);
    expect(two.w).toBeCloseTo(one.w / 2);
    expect(two.h).toBeCloseTo(one.h / 2);
  });
  it("keeps the box aspect: the cropped pixels have the frame ratio", () => {
    for (const aspect of [3 / 4, 4 / 3, 1, 0.6]) {
      const c = coverCrop(4000, 3000, aspect, [0.3, 0.7], 1.7);
      expect((c.w * 4000) / (c.h * 3000)).toBeCloseTo(aspect);
    }
  });
  it("moves the window with the focal point on the long side only", () => {
    const left = coverCrop(4000, 3000, 3 / 4, [0.2, 0.5]);
    const right = coverCrop(4000, 3000, 3 / 4, [0.8, 0.5]);
    expect(right.x).toBeGreaterThan(left.x);
    expect(left.y).toBe(right.y);
    const tall = coverCrop(3000, 4000, 1, [0.5, 0.8]);
    expect(tall.x).toBe(0);
    expect(tall.y).toBeGreaterThan(0);
  });
  it("turns a crop into the CSS box that places the full image", () => {
    expect(cropStyle({ x: 0, y: 0, w: 1, h: 1 })).toBe("width:100.000%;height:100.000%;left:0.000%;top:-0.000%".replace("top:-0", "top:0"));
    expect(cropStyle({ x: 0.25, y: 0, w: 0.5, h: 1 })).toBe("width:200.000%;height:100.000%;left:-50.000%;top:0.000%");
  });
  it("fits a wide image into a tall box with bars above and below", () => {
    const f = containFit(4000, 2000, 3 / 4);
    expect(f.w).toBe(1);
    expect(f.h).toBeCloseTo(3 / 8);
    const tall = containFit(1000, 4000, 1);
    expect(tall.h).toBe(1);
    expect(tall.w).toBeCloseTo(0.25);
  });
});

describe("library header and selection bar", () => {
  it("names the open scope and reports what its fact line needs", () => {
    expect(scopeHeader(ALL_SCOPE, false)).toEqual({ title: "library", fact: "library" });
    // an album shows its own name and count at once, also when it is empty
    expect(scopeHeader({ view: "all", album: "album-urlaub", source: null }, false)).toEqual({ title: "album", fact: "count" });
    expect(scopeHeader({ view: "trash", album: null, source: null }, false)).toEqual({ title: "trash", fact: "trash" });
    expect(scopeHeader({ view: "imports", album: null, source: null }, false)).toEqual({ title: "imports", fact: "imports" });
    expect(scopeHeader({ view: "all", album: null, source: "upload" }, false)).toEqual({ title: "upload", fact: "count" });
    expect(scopeHeader(ALL_SCOPE, true)).toEqual({ title: "library", fact: "hits" });
  });

  it("offers send, album and trash in the library and restore and purge in the trash", () => {
    expect(selectionActions(false, true)).toEqual(["send", "album", "trash"]);
    expect(selectionActions(false, false)).toEqual(["send", "album"]);
    expect(selectionActions(true, true)).toEqual(["restore", "purge"]);
  });

  it("offers a non-admin nothing in the trash: restore is an admin command on the server", () => {
    expect(selectionActions(true, false)).toEqual([]);
  });
});

describe("album menu", () => {
  it("renames with the pencil like every other rename, not the editor's move cross", () => {
    expect(albumMenuItems(true, false).find((i) => i.id === "rename")?.icon).toBe("pencil");
  });
});
