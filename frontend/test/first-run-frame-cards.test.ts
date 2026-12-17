// @vitest-environment happy-dom
// The frame cards of the first run: a lone frame keeps the width of a card, and the cards of a row share their rows.
import { describe, expect, it } from "vitest";
import type { FrameEntry } from "../src/api/contract";
import type { AfObFrameSetup } from "../src/views/onboarding/ob-frame-setup";
import { rig, view } from "./helpers/onboarding-rig";

const cssOf = (ctor: unknown): string => ((ctor as { styles: { cssText?: string }[] }).styles ?? []).map((s) => s.cssText ?? "").join("");

describe("first run: frame cards", () => {
  it("keeps the columns of the grid when a room has fewer frames than columns (auto-fill, never auto-fit)", async () => {
    const el = await view("default", "frames");
    const css = cssOf(el.constructor);
    expect(css).toMatch(/\.cards \{[^}]*repeat\(auto-fill, minmax\(min\(100%, var\(--af-popover-max\)\), 1fr\)/);
    expect(css).not.toMatch(/\.cards \{[^}]*auto-fit/);
  });

  it("takes seven rows of the card grid as a subgrid, so the name, hang and size rows line up across a row of cards", () => {
    const css = cssOf(customElements.get("af-ob-frame-setup"));
    expect(css).toMatch(/:host \{[^}]*display: grid[^}]*grid-row: span 7[^}]*grid-template-rows: subgrid/);
    expect(css).toMatch(/article \{[^}]*grid-row: 1 \/ -1[^}]*grid-template-rows: subgrid/);
  });

  it("keeps exactly seven row children in the card, the notice sharing the last row with the saved line", async () => {
    const { store, host } = await rig("default");
    for (const offline of [false, true]) {
      const frame = structuredClone(store.state.frames[0]) as FrameEntry;
      frame.status = { ...frame.status!, online: !offline, observed_at: "2026-12-10T16:59:00" };
      const card = document.createElement("af-ob-frame-setup") as AfObFrameSetup;
      card.entry = frame;
      host.append(card);
      await card.updateComplete;
      const article = card.shadowRoot!.querySelector("article")!;
      expect(article.children, offline ? "offline card" : "online card").toHaveLength(7);
      expect(article.querySelector(":scope > .foot > p.hint") !== null).toBe(offline);
    }
  });
});
