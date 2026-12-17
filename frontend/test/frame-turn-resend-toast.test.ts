// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import type { CommandName } from "../src/api/contract";
import { createMockTransport } from "../src/data/mock";
import { Store } from "../src/data/store";
import type { Transport } from "../src/data/transport";
import { setLanguage } from "../src/i18n";

const UPDATE = "artframe_studio/frame/update";

/** The mock backend, except that the update reply says what the backend queued after the turn. */
async function storeWith(turn: "portrait" | "landscape" | null | undefined): Promise<Store> {
  const base: Transport = createMockTransport({ delayScale: 0, fixture: "default" });
  const transport: Transport = {
    ...base,
    call: async <K extends CommandName>(type: K, payload: never) => {
      const res = await base.call(type, payload);
      if (type !== UPDATE) return res;
      const { turn_resend: _own, ...entry } = res as { turn_resend?: unknown };
      return (turn === undefined ? entry : { ...entry, turn_resend: turn }) as never;
    },
  };
  const store = new Store();
  await store.start(transport);
  return store;
}

describe("toast after a turn", () => {
  afterEach(() => setLanguage("en"));

  it.each([
    ["portrait", "Das Bild auf dem Rahmen kommt gleich im Hochformat neu."],
    ["landscape", "Das Bild auf dem Rahmen kommt gleich im Querformat neu."],
  ] as const)("says in German that the picture comes again in %s", async (shape, text) => {
    setLanguage("de");
    const store = await storeWith(shape);
    const id = store.state.frames[0]!.info.device_id;
    await store.actions.updateFrame(id, { orientation: shape });
    expect(store.state.toasts.map((toast) => toast.text)).toEqual([text]);
  });

  it("says it in English too", async () => {
    setLanguage("en");
    const store = await storeWith("landscape");
    await store.actions.updateFrame(store.state.frames[0]!.info.device_id, { orientation: "landscape" });
    expect(store.state.toasts.map((toast) => toast.text)).toEqual(["The image on the frame is sent again in landscape in a moment."]);
  });

  it.each([null, undefined])("stays quiet when the backend queued nothing (%s)", async (turn) => {
    const store = await storeWith(turn);
    await store.actions.updateFrame(store.state.frames[0]!.info.device_id, { orientation: "landscape" });
    expect(store.state.toasts).toEqual([]);
  });

  it("follows the backend reply of the mock: only a frame that shows a picture is sent it again", async () => {
    const store = new Store();
    await store.start(createMockTransport({ delayScale: 0, fixture: "default" }));
    const shown = store.state.frames.find((f) => f.current_image_id)!;
    const flipped = (shown.info.mounting + 180) % 360;
    await store.actions.updateFrame(shown.info.device_id, { mounting: flipped });
    expect(store.state.toasts).toEqual([]);
    await store.actions.updateFrame(shown.info.device_id, { orientation: shown.info.mounting % 180 === 0 ? "landscape" : "portrait" });
    expect(store.state.toasts).toHaveLength(1);
  });
});
