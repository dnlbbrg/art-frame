// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import "../src/views/mobile/m-actions";
import type { AfMActions } from "../src/views/mobile/m-actions";

afterEach(() => document.body.replaceChildren());

describe("af-m-actions rows", () => {
  it("renders every item as an af-list-item and emits its id when activated", async () => {
    const el = document.createElement("af-m-actions") as AfMActions;
    el.items = [
      { id: "a", label: "Alpha", icon: "info" },
      { id: "d", label: "Delete", destructive: true },
    ];
    document.body.append(el);
    await el.updateComplete;
    const rows = el.shadowRoot!.querySelectorAll("af-list-item");
    expect(rows).toHaveLength(2);
    expect(el.shadowRoot!.querySelector("button")).toBeNull();
    let got = "";
    el.addEventListener("af-action", (e) => (got = (e as CustomEvent<{ id: string }>).detail.id));
    rows[1]!.dispatchEvent(new CustomEvent("af-activate", { bubbles: true, composed: true }));
    expect(got).toBe("d");
  });
});
