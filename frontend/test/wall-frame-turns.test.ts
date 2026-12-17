// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Store } from "../src/data/store";
import type { AfViewWall } from "../src/views/wall/wall-view";
import { all, mount, settle } from "./helpers/wall-view-rig";

/** Edit mode with the first placed frame selected; returns what the tests press and read. */
async function editFirstFrame(): Promise<{ view: AfViewWall; store: Store; id: string; press: (key: string) => Promise<void>; button: (icon: "undo" | "redo") => HTMLElement }> {
  const { view, store } = await mount("default");
  const id = store.state.places[0]!.placements[0]!.device_id;
  (all(view.shadowRoot!, 'af-icon-button[icon="edit"]')[0] as HTMLElement).click();
  await settle(view);
  const stage = all(view.shadowRoot!, "af-wall-stage")[0] as HTMLElement;
  stage.dispatchEvent(new CustomEvent("wall-select", { detail: id, bubbles: true, composed: true }));
  await settle(view);
  const viewport = stage.shadowRoot!.querySelector(".viewport")!;
  const press = async (key: string): Promise<void> => {
    viewport.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, composed: true }));
    await settle(view);
  };
  const button = (icon: "undo" | "redo"): HTMLElement => all(view.shadowRoot!, `af-icon-button[icon="${icon}"]`)[0] as HTMLElement;
  return { view, store, id, press, button };
}

describe("wall turns of a frame", () => {
  afterEach(() => vi.restoreAllMocks());

  it("says that the picture on the frame comes again when the wall turns a frame that shows one", async () => {
    const { store, id, press } = await editFirstFrame();
    expect(store.frame(id)!.current_image_id).not.toBeNull();
    const start = store.frame(id)!.info.mounting;
    await press("r");
    await vi.waitFor(() => expect(store.frame(id)!.info.mounting).toBe((start + 90) % 360));
    expect(store.state.toasts.map((toast) => toast.text)).toEqual([
      start % 180 === 0 ? "The image on the frame is sent again in landscape in a moment." : "The image on the frame is sent again in portrait in a moment.",
    ]);
  });

  it("leaves an orientation changed in the frame settings meanwhile when it takes back a nudge", async () => {
    const { view, store, id, press, button } = await editFirstFrame();
    const start = store.frame(id)!.info.mounting;
    await press("ArrowRight");
    // the owner turns the frame in its settings while the wall is open
    await store.actions.updateFrame(id, { orientation: start % 180 === 0 ? "landscape" : "portrait" });
    const settings = store.frame(id)!.info.mounting;
    expect(settings).not.toBe(start);
    button("undo").click();
    await settle(view);
    await vi.waitFor(() => expect(button("redo").hasAttribute("disabled")).toBe(false));
    expect(store.frame(id)!.info.mounting).toBe(settings);
  });

  it("takes back a turn of the wall and does it again, and stops where the settings turned it since", async () => {
    const { view, store, id, press, button } = await editFirstFrame();
    const start = store.frame(id)!.info.mounting;
    await press("r");
    await vi.waitFor(() => expect(store.frame(id)!.info.mounting).toBe((start + 90) % 360));
    button("undo").click();
    await settle(view);
    await vi.waitFor(() => expect(store.frame(id)!.info.mounting).toBe(start));
    button("redo").click();
    await settle(view);
    await vi.waitFor(() => expect(store.frame(id)!.info.mounting).toBe((start + 90) % 360));
    // the settings turn it once more: undoing the wall's turn must not revert that
    await store.actions.updateFrame(id, { mounting: (start + 180) % 360 });
    button("undo").click();
    await settle(view);
    expect(store.frame(id)!.info.mounting).toBe((start + 180) % 360);
  });
});
