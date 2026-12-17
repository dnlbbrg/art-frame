// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ContextProvider } from "@lit/context";
import { beforeAll, describe, expect, it } from "vitest";
import { sizeContext } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import type { AfFramePicker } from "../src/views/frames/frame-picker";
import "../src/views/frames/frame-picker";
import { cssRule, flatCss } from "./support/css-text";

(HTMLElement.prototype as { animate?: unknown }).animate = undefined;

const src = (path: string): string => readFileSync(join(__dirname, "../src", path), "utf8");

beforeAll(() => setLanguage("de"));

describe("the picker's picture grid keeps one row rhythm when a title wraps", () => {
  it("gives every caption the same band: two lines for the title, one for the state, whatever the text", () => {
    const css = flatCss(src("views/frames/picker-caption.ts"));
    expect(cssRule(css, ".cap .picture-title")).toMatch(/(^|; )height: 2lh;/);
    expect(cssRule(css, ".cap .picture-title")).toContain("overflow: hidden;");
    expect(cssRule(css, ".cap .state")).toMatch(/(^|; )height: 1lh;/);
    expect(cssRule(css, ".cap .state")).toContain("overflow: hidden;");
    expect(src("views/frames/frame-picker.ts")).toContain("pickerCaptionStyles,");
  });

  it("builds every tile with a title to fit and a state line, also for a picture in no album", async () => {
    const store = new Store();
    await store.start(createMockTransport({ delayScale: 0 }));
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
    document.body.append(host);
    const el = document.createElement("af-frame-picker") as AfFramePicker;
    el.deviceId = store.state.frames[0]!.info.device_id;
    host.append(el);
    el.open = true;
    for (let i = 0; i < 10; i += 1) {
      await el.updateComplete;
      await new Promise((ok) => setTimeout(ok, 0));
    }
    const caps = [...el.shadowRoot!.querySelectorAll<HTMLElement>(".tile .cap")];
    expect(caps.length).toBeGreaterThan(0);
    for (const cap of caps) {
      const title = cap.querySelector<HTMLElement>(".picture-title");
      expect(title?.dataset.title).toBeTruthy();
      expect(title?.textContent).toBe(title?.dataset.title);
      expect(cap.querySelector(".state")).toBeTruthy(); // present for a picture in no album too: the band keeps its height
    }
    el.remove();
    host.remove();
  });
});
