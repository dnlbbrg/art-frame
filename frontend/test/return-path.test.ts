import { describe, expect, it } from "vitest";
import { parseRoute } from "../src/nav";
import { MAX_FROM_LENGTH, cleanFrom, fromOf, hereOf, returnHref, samePage, withFrom } from "../src/return-path";

const BASE = "/artframe-studio";
const FALLBACK = `${BASE}/library`;
/** The route the panel parses when it opens `href` (an address with the panel's prefix). */
const open = (href: string) => parseRoute(href.slice(BASE.length));

describe("the way back in a link", () => {
  it("a picture opened from a frame goes back to that frame", () => {
    const picture = withFrom(`${BASE}/library/image/img-1`, "/frames/AA1");
    expect(picture).toBe(`${BASE}/library/image/img-1?from=%2Fframes%2FAA1`);
    expect(returnHref(BASE, open(picture), FALLBACK)).toBe(`${BASE}/frames/AA1`);
  });

  it("nests: wall, frame, picture and back step by step", () => {
    const frame = open(withFrom(`${BASE}/frames/AA1`, "/wall/place-1"));
    const picture = open(withFrom(`${BASE}/library/image/img-1`, hereOf(frame)));
    const back = returnHref(BASE, picture, FALLBACK);
    expect(samePage(BASE, back, `${BASE}${hereOf(frame)}`)).toBe(true);
    expect(returnHref(BASE, open(back), `${BASE}/frames`)).toBe(`${BASE}/wall/place-1`);
  });

  it("joins a link that has a query already and keeps the query of the page it came from", () => {
    const studio = open(withFrom(`${BASE}/library/image/a/studio?for=AA1&return=frame`, "/activity/AA1?delivery=d1"));
    expect(studio.query).toMatchObject({ for: "AA1", return: "frame" });
    expect(fromOf(studio)).toBe("/activity/AA1?delivery=d1");
  });

  it("a page opened from nowhere names only itself and goes back where it always did", () => {
    expect(hereOf(open(`${BASE}/frames/AA1`))).toBe("/frames/AA1");
    expect(withFrom(`${BASE}/frames/AA1`, null)).toBe(`${BASE}/frames/AA1`);
    expect(returnHref(BASE, open(`${BASE}/library/image/a`), FALLBACK)).toBe(FALLBACK);
    expect(returnHref(BASE, undefined, FALLBACK)).toBe(FALLBACK);
  });

  it("a page that names itself has no way back of its own", () => {
    expect(fromOf(parseRoute("/library/image/a?from=/library/image/a"))).toBeNull();
    expect(fromOf(parseRoute("/library/image/a?from=/library/image/b"))).toBe("/library/image/b");
  });
});

describe("a hostile or broken from falls back", () => {
  const nest = (levels: number): string => Array.from({ length: levels }).reduce<string>((inner) => `/frames/AA1?from=${encodeURIComponent(inner)}`, "/wall");
  it.each([
    ["another host", "//evil.example/frames"],
    ["another host with backslashes", "/\\evil.example/frames"],
    ["a script", "javascript:alert(1)"],
    ["a full address", "https://evil.example/frames"],
    ["no leading slash", "frames/AA1"],
    ["a double slash inside", "/frames//evil.example"],
    ["a parent segment", "/../config"],
    ["a parent segment inside", "/frames/../../config"],
    ["an encoded parent segment", "/frames/%2e%2e/config"],
    ["an encoded slash", "/frames/..%2f..%2fconfig"],
    ["an encoded backslash", "/frames/a%5cb"],
    ["an encoded line break", "/frames/a%0ab"],
    ["a line break", "/frames/a\nb"],
    ["a broken percent sign", "/frames/%zz"],
    ["a page of Home Assistant", "/config/integrations"],
    ["an unknown section", "/nope"],
    ["the component kit", "/kit"],
    ["only a slash", "/"],
    ["a fragment", "/frames#x"],
    ["two queries", "/frames/a?b=1?c=2"],
    ["a hostile way back inside", `/frames/AA1?from=${encodeURIComponent("//evil.example")}`],
    ["a very long one", `/frames/${"a".repeat(MAX_FROM_LENGTH)}`],
    ["nested too deep", nest(3)],
    ["nothing", ""],
  ])("%s", (_name, from) => {
    expect(cleanFrom(from)).toBeNull();
    const route = { path: "/library/image/a", query: { from } };
    expect(returnHref(BASE, route, FALLBACK)).toBe(FALLBACK);
    expect(withFrom(`${BASE}/library/image/a`, from)).toBe(`${BASE}/library/image/a`);
  });

  it("the deepest nesting the panel reads still works", () => {
    expect(cleanFrom(nest(2))).toBe(nest(2));
  });
});

describe("the same page", () => {
  it.each([
    [`${BASE}`, `${BASE}/wall`, true],
    [`${BASE}/wall/`, `${BASE}/wall`, true],
    [`${BASE}/frames/a?x=1&y=2`, `${BASE}/frames/a?y=2&x=1`, true],
    [`${BASE}/frames/a?from=%2Fwall`, `${BASE}/frames/a?from=/wall`, true],
    [`${BASE}/frames/a?from=%2Fwall`, `${BASE}/frames/a`, false],
    [`${BASE}/frames/a`, `${BASE}/frames/b`, false],
    ["/lovelace", "/lovelace", false],
    ["/artframe-studio-two/wall", `${BASE}/wall`, false],
  ])("%s and %s: %s", (a, b, same) => {
    expect(samePage(BASE, a, b)).toBe(same);
  });
});
