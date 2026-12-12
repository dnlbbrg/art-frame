// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { describe, expect, it, vi } from "vitest";
import { storeContext } from "../src/data/store";
import type { AfViewWall } from "../src/views/wall/wall-view";
import { all, hosts, mount, settle } from "./helpers/wall-view-rig";

describe("the narrow list's pick button and the selection ring", () => {
  it("gives 'Bild wählen' the library glyph, not the send glyph", async () => {
    const { view } = await mount("default", "narrow");
    await settle(view);
    const pick = view.shadowRoot!.querySelector("section.frames-here .row-head af-button")!;
    expect(pick.textContent?.trim()).toBe("Choose an image");
    expect(pick.getAttribute("icon")).toBe("library");
  });

  const rule = async (mod: Promise<Record<string, unknown>>, name: string, selector: string): Promise<string> => {
    const cls = (await mod)[name] as { styles: unknown };
    const cssText = [cls.styles]
      .flat(Infinity)
      .map((x) => (x as { cssText?: string }).cssText ?? "")
      .join("\n");
    const at = cssText.indexOf(`${selector} {`);
    return at < 0 ? "" : cssText.slice(at, cssText.indexOf("}", at));
  };

  it.each([
    ["a selected frame on the stage and in the list (the plate's ring)", "../src/components/af-frame", "AfFrame", ":host([selected]) .frame", "var(--af-space-1)"],
    ["a frame an image is dragged onto (the drop ring)", "../src/views/wall/wall-stage", "AfWallStage", ".slot.drop .lift::before", "0"],
  ] as const)("draws %s in the picture selection ink, never the red accent", async (_label, path, name, selector, offset) => {
    const body = await rule(import(/* @vite-ignore */ path), name, selector);
    expect(body).toMatch(/outline: (?:2px|var\(--af-rule-w\)) solid var\(--af-picture-select[,)]/);
    expect(body).toContain(`outline-offset: ${offset}`);
    expect(body).not.toContain("--af-accent");
  });

  it("marks only the selected frame's plate on the narrow stage and in the list", async () => {
    const { view } = await mount("default", "narrow");
    await settle(view);
    (view as unknown as { selectedId: string }).selectedId = "AA0000000003";
    await settle(view);
    const stage = view.shadowRoot!.querySelector("af-wall-stage")!;
    await (stage as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    const marked = (root: ParentNode): boolean[] => [...root.querySelectorAll("af-frame")].map((f) => f.hasAttribute("selected"));
    // the list marks the plate; the wall draws the chosen frame's ring around the slot
    expect([...stage.shadowRoot!.querySelectorAll(".slot")].map((s) => s.classList.contains("selected"))).toEqual([true, false]);
    expect(marked(view.shadowRoot!.querySelector(".row")!)).toEqual([true, false]);
  });

  it("keeps room above the clipping card row for the 2 px ring at 4 px", async () => {
    const { AfViewWall } = await import("../src/views/wall/wall-view");
    const cssText = [AfViewWall.styles]
      .flat(Infinity)
      .map((x) => (x as { cssText?: string }).cssText ?? "")
      .join("\n");
    const row = /\n\s*\.row \{([^}]*)\}/.exec(cssText)?.[1] ?? "";
    // the bottom keeps clear of the home indicator (safe area) as well
    expect(row).toContain("padding: var(--af-space-2) var(--af-gutter) calc(var(--af-page-end) + var(--af-safe-bottom))");
  });

  describe("dragging an image onto a frame", () => {
    type Picker = HTMLElement & { send: (imageId: string, deviceId: string) => Promise<void> };
    type Stage = HTMLElement & { updateComplete: Promise<boolean>; dropTarget: string };

    /** Lays the frames out side by side at known rects; the label of each hangs below its frame, outside every slot. */
    async function arrange(): Promise<{ view: AfViewWall; stage: Stage; picker: Picker; ids: string[]; centre: (id: string) => { x: number; y: number } }> {
      const { view } = await mount("default");
      await settle(view);
      const stage = all(view.shadowRoot!, "af-wall-stage")[0] as Stage;
      const picker = all(view.shadowRoot!, "af-wall-picker")[0] as Picker;
      const slots = [...stage.shadowRoot!.querySelectorAll<HTMLElement>(".slot")];
      expect(slots.length).toBeGreaterThan(1);
      slots.forEach((slot, i) => {
        slot.getBoundingClientRect = () => ({ left: i * 200, right: i * 200 + 100, top: 0, bottom: 100, width: 100, height: 100, x: i * 200, y: 0, toJSON: () => ({}) });
      });
      const ids = slots.map((s) => s.dataset.id!);
      // the labels are siblings of the slots in the same stage; a point on a label must not pick a frame
      expect(stage.shadowRoot!.querySelectorAll("af-wall-label").length).toBeGreaterThan(0);
      expect(stage.shadowRoot!.querySelector(".slot af-wall-label")).toBeNull();
      return { view, stage, picker, ids, centre: (id) => ({ x: ids.indexOf(id) * 200 + 50, y: 50 }) };
    }

    const drag = (picker: Picker, x: number, y: number, phase: "start" | "move" | "drop" | "cancel"): void =>
      void picker.dispatchEvent(new CustomEvent("wall-drag", { detail: { imageId: "img-1", x, y, phase }, bubbles: true, composed: true }));

    it("marks the frame under the pointer as the drop target and clears it away from every frame", async () => {
      const { view, stage, picker, ids, centre } = await arrange();
      const c = centre(ids[1]!);
      drag(picker, c.x, c.y, "move");
      await settle(view);
      const drop = [...stage.shadowRoot!.querySelectorAll(".slot.drop")].map((el) => (el as HTMLElement).dataset.id);
      expect(drop).toEqual([ids[1]]);
      // between two frames and under a frame (where its label hangs) there is no target
      drag(picker, 150, 50, "move");
      await settle(view);
      expect(stage.shadowRoot!.querySelectorAll(".slot.drop")).toHaveLength(0);
      drag(picker, c.x, 140, "move");
      await settle(view);
      expect(stage.shadowRoot!.querySelectorAll(".slot.drop")).toHaveLength(0);
      // the label hangs right under the frame (gap 4 to 6 px): its whole strip is no target, the frame's last pixel still is
      for (const y of [101, 103, 106]) {
        drag(picker, c.x, y, "move");
        await settle(view);
        expect(stage.shadowRoot!.querySelectorAll(".slot.drop"), `y=${y}`).toHaveLength(0);
      }
      drag(picker, c.x, 100, "move");
      await settle(view);
      expect(stage.shadowRoot!.querySelectorAll(".slot.drop")).toHaveLength(1);
    });

    it("sends the dragged image to the frame it was dropped on, and to none when dropped beside one", async () => {
      const { view, picker, ids, centre } = await arrange();
      const send = vi.spyOn(picker, "send").mockResolvedValue();
      const c = centre(ids[0]!);
      drag(picker, c.x, c.y, "drop");
      await settle(view);
      // the landing flight belongs to the drag engine (af-drag-ghost): the view only sends
      expect(send).toHaveBeenCalledWith("img-1", ids[0]);
      send.mockClear();
      drag(picker, 150, 50, "drop");
      await settle(view);
      expect(send).not.toHaveBeenCalled();
    });
  });

  it("gives the bar, the stage and the tray their own grid rows, with no second row of walls", async () => {
    const { view } = await mount("default");
    const css = (customElements.get("af-view-wall") as unknown as { elementStyles: { cssText: string }[] }).elementStyles.map((x) => x.cssText).join("");
    const rowOf = (selector: string): string => new RegExp(`${selector.replace(/[.>]/g, "\\$&")} \\{[^}]*grid-row: (\\d)`).exec(css)?.[1] ?? "";
    expect(rowOf(".page > .bar")).toBe("1");
    expect(css).not.toContain(".bar.walls");
    expect(rowOf(".page > .stage-area,\n  .page > .body")).toBe("2");
    expect(rowOf(".page > .tray-wrap,\n  .page > .place-empty")).toBe("3");
    expect(css).toContain("grid-template-rows: auto minmax(0, 1fr) auto");
    void view;
  });

  it("sends from the wall tray through the split send button that names the chosen frame", async () => {
    const { view, store } = await mount("default");
    await settle(view);
    const picker = all(view.shadowRoot!, "af-wall-picker")[0] as HTMLElement & { updateComplete: Promise<boolean>; frameId: string };
    picker.frameId = store.state.frames[0]!.info.device_id;
    await picker.updateComplete;
    const send = picker.shadowRoot!.querySelector("af-send-button") as (HTMLElement & { targets: { id: string; name: string }[] }) | null;
    expect(send).not.toBeNull();
    expect(send!.targets.map((x) => x.id)).toEqual([picker.frameId]);
    expect(send!.targets[0]!.name).toBe(store.frameName(picker.frameId));
    expect(picker.shadowRoot!.querySelector('af-button[variant="primary"][icon="send"]')).toBeNull();
  });

  it('says "Rests until" with the moon where the frame sleeps, instead of the next change', async () => {
    const { store } = await mount("default");
    const id = store.state.frames[0]!.info.device_id;
    await store.actions.upsertSleepPlan({
      name: null,
      origin_rotation_id: null,
      target_type: "frame",
      target_id: id,
      windows: [{ days: [0, 1, 2, 3, 4, 5, 6], start: "00:00", end: "00:00" }],
      enabled: true,
    });
    await import("../src/views/wall/wall-panels");
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    const detail = document.createElement("af-wall-frame-detail") as HTMLElement & { deviceId: string; updateComplete: Promise<boolean> };
    detail.deviceId = id;
    host.append(detail);
    document.body.append(host);
    hosts.push(host);
    await detail.updateComplete;
    const rest = detail.shadowRoot!.querySelector(".rest");
    expect(rest?.textContent?.trim()).toBe("Rests all day");
    expect(rest?.querySelector('af-icon[name="moon"]')).not.toBeNull();
    expect(detail.shadowRoot!.querySelector("af-frame")?.hasAttribute("dim")).toBe(false);
  });

  it("names a sleep hold in the frame panel, and the away hold with its return date", async () => {
    const { store } = await mount("default");
    const id = store.state.frames[0]!.info.device_id;
    await import("../src/views/wall/wall-panels");
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    const detail = document.createElement("af-wall-frame-detail") as HTMLElement & { deviceId: string; updateComplete: Promise<boolean> };
    detail.deviceId = id;
    host.append(detail);
    document.body.append(host);
    hosts.push(host);
    const hold = { id: "h", target_type: "home" as const, target_id: null, until: null, source: "switch" as const, created_at: new Date().toISOString() };
    const give = async (holds: unknown[]): Promise<string | undefined> => {
      (store as unknown as { set(p: object): void }).set({ sleep: { ...store.state.sleep, plans: [], holds } });
      await detail.updateComplete;
      return detail.shadowRoot!.querySelector(".rest")?.textContent?.trim();
    };
    expect(await give([hold])).toBe("Sleep until woken");
    const back = new Date(Date.now() + 5 * 86400000);
    expect(await give([{ ...hold, source: "away", until: back.toISOString() }])).toMatch(/^Away until /);
  });
});
