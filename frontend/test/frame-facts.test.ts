// @vitest-environment happy-dom
import { beforeAll, describe, expect, it } from "vitest";
import type { FrameEntry } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import "../src/views/frames/frame-detail";
import { detail, rig } from "./frames-rig";

beforeAll(() => setLanguage("de"));

describe("frame status line", () => {
  it("glues the states help to the last status fact so it never wraps onto a line of its own", async () => {
    const r = await rig();
    const entry = r.store.state.frames.find((f) => f.status?.online === true && typeof f.status?.battery === "number") as FrameEntry;
    const root = (await detail(r, entry)).shadowRoot!;
    const tail = root.querySelector(".facts > .fact-tail");
    expect(tail?.querySelector(':scope > af-help[topic="help.frames.states"]')).not.toBeNull();
    expect(tail?.querySelector(":scope > .fact")?.textContent).toMatch(/%/);
    expect(root.querySelectorAll('.facts af-help[topic="help.frames.states"]')).toHaveLength(1);
  });
});
