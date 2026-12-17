// @vitest-environment happy-dom
/**
 * The wall on a phone held sideways (844 x 390): the panel is wide, but a tray and the dock reserve would leave the photo
 * a sliver, so the wall flows and scrolls like the narrow one: the frame row under the photo, no tray, no stage padding for the dock.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { SHORT_VIEWPORT } from "../src/data/layout";
import { mount, settle, toolIcons } from "./helpers/wall-view-rig";

afterEach(() => vi.unstubAllGlobals());

const short = (matches: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === SHORT_VIEWPORT && matches, media: query, addEventListener() {}, removeEventListener() {} }));

describe("the wall on a short viewport", () => {
  it("shows the narrow layout: the frame row instead of the tray, a stage without dock padding", async () => {
    short(true);
    const { view } = await mount("default", "wide");
    await settle(view);
    expect(view.getAttribute("size")).toBe("narrow");
    expect(view.shadowRoot!.querySelector("af-wall-picker.tray, .tray-wrap"), "no tray under the photo").toBeNull();
    expect(view.shadowRoot!.querySelector(".frames-here .row .card"), "the frames stand in a row below the photo").not.toBeNull();
    expect(view.shadowRoot!.querySelector<HTMLElement>(".stage-area")!.getAttribute("style") ?? "", "no strip kept clear for the dock").not.toContain("padding-bottom");
  });

  it("keeps the wide layout on a viewport that is tall enough", async () => {
    short(false);
    const { view } = await mount("default", "wide");
    await settle(view);
    expect(view.getAttribute("size")).toBe("wide");
    expect(view.shadowRoot!.querySelector(".tray-wrap")).not.toBeNull();
    expect(view.shadowRoot!.querySelector<HTMLElement>(".stage-area")!.getAttribute("style")).toContain("padding-bottom");
  });

  it("keeps edit, present and more in the place bar, since the wide shell shows no toolbar actions", async () => {
    short(true);
    const specs: ({ actions: { id: string }[] } | null)[] = [];
    document.addEventListener("af-toolbar-set", (e) => specs.push((e as CustomEvent).detail), { once: true });
    const { view } = await mount("default", "wide");
    await settle(view);
    expect(toolIcons(view), "the tools stand in the place bar").toEqual(["edit", "fullscreen", "more"]);
    expect(specs.at(-1) ?? null, "nothing is handed to a toolbar that would drop it").toBeNull();
  });

  it("keeps handing the tools to the toolbar when the panel itself is narrow, short or not", async () => {
    for (const matches of [false, true]) {
      short(matches);
      const specs: { actions: { id: string }[] }[] = [];
      document.addEventListener("af-toolbar-set", (e) => specs.push((e as CustomEvent).detail), { once: true });
      const { view } = await mount("default", "narrow");
      await settle(view);
      expect(specs.at(-1)?.actions.map((a) => a.id)).toEqual(["edit", "present", "more"]);
      expect(toolIcons(view)).toEqual([]);
    }
  });

  it("shows the phone edit bar, not the place bar tools, while editing on a short viewport", async () => {
    short(true);
    const { view } = await mount("default", "wide");
    await settle(view);
    view.shadowRoot!.querySelector<HTMLElement>('.bar .tools af-icon-button[icon="edit"]')!.click();
    await settle(view);
    expect(view.shadowRoot!.querySelector(".bar .edit-tools, .bar .tools"), "no second set of edit tools in the place bar").toBeNull();
    expect(view.shadowRoot!.querySelector(".edit-bar, .phone-edit"), "the narrow edit bar").not.toBeNull();
  });
});
