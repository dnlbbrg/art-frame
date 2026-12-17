// @vitest-environment happy-dom
/**
 * The plain wall of a member (frames, no wall yet): the statement starts on the content edge, start aligned, and the
 * frame row under it stands on the same edge. The rules that put them there are asserted here; the shot of the state
 * (`lab/states/empty-states-wall.mjs`, e2) shows the result.
 */
import { describe, expect, it } from "vitest";
import { wallViewStylesRows } from "../src/views/wall/wall-view-styles-rows";
import { mount, settle } from "./helpers/wall-view-rig";

const flat = (styles: unknown): string =>
  [styles]
    .flat(Infinity)
    .map((s) => (s as { cssText?: string }).cssText ?? "")
    .join(" ")
    .replace(/\s+/g, " ");
const rows = flat(wallViewStylesRows);

describe("the statement of the plain wall", () => {
  it("asks for the start edge and brings the gutter once, not twice", async () => {
    expect(rows).toMatch(/\.empty-wrap\.top \{[^}]*padding-inline: 0/);
    expect(rows).toMatch(/\.empty-wrap\.top af-empty \{[^}]*padding: var\(--af-space-8\) var\(--af-gutter\) 0/);
    const { view } = await mount("wallNoneNonAdmin", "wide");
    await settle(view);
    expect(view.shadowRoot!.querySelector(".empty-wrap.wide.top > af-empty[start]"), "the statement sits in the top wrap").not.toBeNull();
    expect(view.shadowRoot!.querySelector(".empty-wrap.top .plain-wall .row-head"), "the frames follow under it").not.toBeNull();
  });
});
