// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { AfWallLabel, stripAreaPrefix } from "../src/components/af-wall-label";

afterEach(() => {
  document.body.innerHTML = "";
});

async function label(props: Partial<AfWallLabel>): Promise<AfWallLabel> {
  const el = document.createElement("af-wall-label") as AfWallLabel;
  Object.assign(el, props);
  document.body.append(el);
  await el.updateComplete;
  return el;
}
const q = (el: AfWallLabel, sel: string): HTMLElement | null => el.shadowRoot!.querySelector<HTMLElement>(sel);

describe("af-wall-label (wall labels)", () => {
  it("shows the room with the floor only when the home has more than one floor", async () => {
    expect(q(await label({ name: "Rahmen 1", area: "Büro", floor: "Erdgeschoss", floors: 2 }), ".room")?.textContent).toBe("Büro, Erdgeschoss");
    expect(q(await label({ name: "Rahmen 1", area: "Büro", floor: "Erdgeschoss", floors: 1 }), ".room")?.textContent).toBe("Büro");
  });

  it("has no room line without an area", async () => {
    expect(q(await label({ name: "Rahmen 1", floor: "Erdgeschoss", floors: 2 }), ".room")).toBeNull();
  });

  it("names a state only when something is going on", async () => {
    expect(q(await label({ name: "Rahmen 1" }), ".state")).toBeNull();
    const busy = await label({ name: "Rahmen 1", kind: "sending", text: "Hochladen" });
    expect(q(busy, ".state.sending")?.textContent).toContain("Hochladen");
    expect(q(busy, ".state .sq")).toBeTruthy();
  });

  it("marks offline with the wifi-off icon, not a square", async () => {
    const off = await label({ name: "Bett", kind: "offline", text: "Offline seit 3:27" });
    expect(q(off, ".state.offline af-icon[name='offline']")).toBeTruthy();
    expect(q(off, ".state.offline .sq")).toBeNull();
  });

  it("drops the area from the start of the name", async () => {
    expect(stripAreaPrefix("Büro Rahmen links", "Büro")).toBe("Rahmen links");
    expect(stripAreaPrefix("Büroleuchte", "Büro")).toBe("Büroleuchte");
    expect(stripAreaPrefix("Büro ", "Büro")).toBe("Büro ");
    expect(q(await label({ name: "Büro Rahmen links", area: "Büro" }), ".name")?.textContent).toBe("Rahmen links");
  });

  it("reflects tone and mixed, and hides itself from assistive technology", async () => {
    const el = await label({ name: "Rahmen 1", tone: "paper", mixed: true });
    expect(el.getAttribute("tone")).toBe("paper");
    expect(el.hasAttribute("mixed")).toBe(true);
    expect(el.getAttribute("aria-hidden")).toBe("true");
  });
});
