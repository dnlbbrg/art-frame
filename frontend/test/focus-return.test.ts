// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { focusQuietly } from "../src/styles/focus";

/* After a new album was typed and created with the mouse, "Neues Album" wore a black focus ring. */
describe("focus handed back to a control that was clicked", () => {
  afterEach(() => document.body.replaceChildren());
  const button = (): HTMLButtonElement => {
    const el = document.createElement("button");
    el.style.outline = "1px solid red";
    document.body.append(el);
    return el;
  };

  it("takes the focus without a ring and gets its own style back with the next key", () => {
    const el = button();
    focusQuietly(el);
    expect(document.activeElement).toBe(el);
    expect(el.style.outline).toContain("none");
    expect(el.style.boxShadow).toBe("none");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
    expect(el.style.outline).toContain("red");
    expect(el.style.boxShadow).toBe("");
  });

  it("gets its own style back when the focus leaves", () => {
    const el = button();
    focusQuietly(el);
    el.blur();
    expect(el.style.outline).toContain("red");
  });
});
