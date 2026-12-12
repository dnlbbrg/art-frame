// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { restWords } from "../src/views/wall/wall-panels";
import type { AfWallFrameDetail } from "../src/views/wall/wall-panels";
import type { AfWallPresent } from "../src/views/wall/wall-present";
import { all, headline, picker, rig, settle } from "./helpers/empty-states-wall-rig";

describe("wall presentation and sending", () => {
  it("E9: presentation, no frame shows an image", async () => {
    const { host, store } = await rig("wallNoNewImage");
    const present = document.createElement("af-wall-present") as AfWallPresent;
    present.places = store.state.places;
    present.backgrounds = store.state.backgrounds;
    host.append(present);
    await settle(present);
    expect(headline(present.shadowRoot!)).toBe("Auf dieser Wand kommt gerade kein neues Bild an");
    const lines = [...present.shadowRoot!.querySelectorAll(".none p")].map((p) => p.textContent);
    expect(lines[0]).toBe("Sofa hat noch keins.");
    expect(lines[1]).toMatch(/^Flur ist seit .+ offline\.$/);
    expect(present.shadowRoot!.querySelector("af-wall-stage")).not.toBeNull();
    expect(present.shadowRoot!.querySelector(".none")).not.toBeNull();
    expect(present.shadowRoot!.querySelector(".exit")?.getAttribute("icon")).toBe("fullscreen-exit");
    let left = false;
    present.addEventListener("wall-present-exit", () => (left = true));
    (present.shadowRoot!.querySelector(".exit") as HTMLElement).click();
    expect(left).toBe(true);
    setLanguage("en", "24");
    await settle(present);
    expect(headline(present.shadowRoot!)).toBe("No new image reaches this wall right now");
  });

  it("E9: presentation shows the stage while a frame shows an image", async () => {
    const { host, store } = await rig("default");
    const present = document.createElement("af-wall-present") as AfWallPresent;
    present.places = store.state.places;
    present.backgrounds = store.state.backgrounds;
    host.append(present);
    await settle(present);
    expect(present.shadowRoot!.querySelector(".none")).toBeNull();
    expect(present.shadowRoot!.querySelector("af-wall-stage")).not.toBeNull();
  });

  it("E11: sending blocked, no connection", async () => {
    const { el, store } = await picker("default");
    store.setConnected(false);
    await settle(el);
    const notice = el.shadowRoot!.querySelector("af-notice")!;
    expect(notice.getAttribute("text")).toBe("Keine Verbindung zu Home Assistant. Senden geht wieder, sobald sie steht.");
    // one severity for one state: the shell's lost banner is yellow, so the tray notice warns, it does not alarm
    expect(notice.getAttribute("tone")).toBe("warning");
    expect(all(el.shadowRoot!, ".send af-button")).toHaveLength(0);
    setLanguage("en", "24");
    await settle(el);
    expect(notice.getAttribute("text")).toBe("No connection to Home Assistant. Sending works again once it is back.");
  });

  it("E12: chosen frame offline", async () => {
    const { host, store } = await rig("wallFrameOffline");
    const flur = store.state.frames.find((f) => f.info.name === "Flur")!;
    const detail = document.createElement("af-wall-frame-detail") as AfWallFrameDetail;
    detail.deviceId = flur.info.device_id;
    detail.canPick = true;
    host.append(detail);
    await settle(detail);
    const notice = detail.shadowRoot!.querySelector("af-notice")!;
    expect(notice.getAttribute("text")).toMatch(/^Flur ist seit .+ offline\. Ein Bild geht trotzdem raus und erscheint, sobald sich der Rahmen meldet\.$/);
    // sending stays possible
    expect(all(detail.shadowRoot!, 'af-button[variant="primary"]')).toHaveLength(1);
    expect((all(detail.shadowRoot!, 'af-button[variant="primary"]')[0] as HTMLElement).hasAttribute("disabled")).toBe(false);
    setLanguage("en", "24");
    await settle(detail);
    expect(notice.getAttribute("text")).toMatch(/^Flur has been offline since .+\. An image still goes out and appears as soon as the frame checks in\.$/);
  });

  it("sleep hold: a hold that ends at a clock time reads the wall's rest line", () => {
    expect(restWords({ until: "18:30", hold: "time" })).toBe("Ruht bis 18:30");
    setLanguage("en", "24");
    expect(restWords({ until: "18:30", hold: "time" })).toBe("Rests until 18:30");
  });
});
