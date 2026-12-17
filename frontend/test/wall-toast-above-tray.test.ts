// @vitest-environment happy-dom
/**
 * A toast on the wide wall stands above the tray (and so above the dock that floats over it), never 16 px into the
 * strip or over the delivery bar. The shell adds the lift to the strip the wide dock covers (`--af-dock-reserve`), so
 * the toast ends up 24 px above the bar; the shot of the removed-frame toast shows the boxes.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { WallLift } from "../src/views/wall/wall-lift";
import { all, mount, settle } from "./helpers/wall-view-rig";

afterEach(() => vi.restoreAllMocks());

function trayHeight(px: number): void {
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.localName === "af-wall-picker" ? px : 0;
  });
}

describe("the toast lift of the wide wall", () => {
  it.each(["wide", "medium"] as const)("is the height of the tray on %s, and given back with it", async (size) => {
    trayHeight(104);
    const asked: string[] = [];
    vi.spyOn(WallLift.prototype, "toastsAbove").mockImplementation((lift: string) => void asked.push(lift));
    const { view } = await mount("default", size);
    await settle(view);
    expect(asked.at(-1)).toBe("104px");
    const edit = all(view.shadowRoot!, 'af-icon-button[icon="edit"]')[0] as HTMLElement;
    edit.click();
    await settle(view);
    expect(asked.at(-1), "the tray folds away while editing").toBe("");
  });

  it("is nothing on a phone without an edit bar, where the toast already clears the bottom navigation", async () => {
    trayHeight(104);
    const asked: string[] = [];
    vi.spyOn(WallLift.prototype, "toastsAbove").mockImplementation((lift: string) => void asked.push(lift));
    const { view } = await mount("default", "narrow");
    await settle(view);
    expect(asked.filter((a) => a !== "")).toEqual([]);
  });
});
