// @vitest-environment happy-dom
// The SwitchBot app account row of the settings and the copy buttons of the settings and the sleep section, on a plain
// http origin (no async clipboard) as well as on a secure one.
import { ContextProvider } from "@lit/context";
import type { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FixtureName } from "../src/data/fixtures";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import "../src/views/schedules/settings-view";
import { mount as mountSchedules, q as qs, qa as qas, settle as settleSchedules } from "./support/schedules-editor-mount";
import { q, qa, settle, text } from "./support/schedules-components";

const NOW = Date.UTC(2026, 11, 10, 12);

beforeAll(() => {
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  setLanguage("de", "24");
  document.body.innerHTML = "";
  Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
});

async function settings(name: FixtureName) {
  setLanguage("de", "24");
  const store = new Store({ now: () => NOW });
  await store.start(createMockTransport({ delayScale: 0, fixture: name, now: () => NOW }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  const view = document.createElement("af-view-settings") as LitElement;
  host.append(view);
  document.body.append(host);
  await settle(view);
  return { view, store };
}

const appRow = (view: LitElement): HTMLElement | undefined => qa<HTMLElement>(view, ".fact").find((r) => r.textContent!.includes("SwitchBot-App-Konto"));
const noClipboard = (copy: boolean): void => {
  Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
  document.execCommand = (() => copy) as typeof document.execCommand;
};

describe("settings, the SwitchBot app account row", () => {
  it("says Nicht verbunden with a link to the integration options when an admin has no account, and stays neutral", async () => {
    const { view } = await settings("noapp");
    const row = appRow(view)!;
    expect(row.textContent).toContain("Nicht verbunden");
    expect(row.textContent).not.toContain("Verbunden.");
    const link = row.querySelector("a")!;
    expect(link.getAttribute("href")).toBe("/config/integrations/integration/artframe_studio");
    expect(link.textContent).toBe("In den Integrationsoptionen verbinden");
    expect(row.querySelector("af-help")).not.toBeNull();
    expect(row.querySelector(".warn")).toBeNull();
    expect(q(view, "af-list-item b")!.textContent).toBe("Alles verbunden");
  });

  it("says Verbunden for a connected account", async () => {
    const { view } = await settings("albumerror");
    expect(appRow(view)!.querySelector(".r")!.textContent!.replace(/\s+/g, " ").trim()).toBe("Verbunden");
  });

  it("says Abgemeldet with the sign in link for an account that needs a login", async () => {
    const { view } = await settings("appauth");
    const row = appRow(view)!;
    expect(row.querySelector(".r.warn")!.textContent).toContain("Abgemeldet.");
    expect(row.querySelector("a")!.textContent).toBe("Neu anmelden");
  });

  it("leaves the row out for a reader without admin rights, whose state the backend does not send", async () => {
    const { view } = await settings("nonadmin");
    expect(appRow(view)).toBeUndefined();
    expect(text(view)).not.toContain("SwitchBot-App-Konto");
  });
});

describe("copy buttons without the async clipboard", () => {
  it("copies the storage path through the selection and says so", async () => {
    const { view, store } = await settings("default");
    noClipboard(true);
    (q(view, "af-icon-button[label='Pfad kopieren']") as HTMLElement).click();
    await settle(view);
    expect(store.state.toasts.at(-1)).toMatchObject({ text: "Pfad kopiert" });
    expect(store.state.toasts.at(-1)!.tone).not.toBe("red");
  });

  it("says that copying the storage path failed when the browser refuses it too", async () => {
    const { view, store } = await settings("default");
    noClipboard(false);
    (q(view, "af-icon-button[label='Pfad kopieren']") as HTMLElement).click();
    await settle(view);
    expect(store.state.toasts.at(-1)).toMatchObject({ text: "Kopieren nicht möglich", tone: "red" });
  });

  const copyEntityId = async (copy: boolean) => {
    const { view, store } = await mountSchedules("sleepautomation");
    const section = qs<LitElement>(view, "af-sleep-section")!;
    await settleSchedules(section);
    noClipboard(copy);
    const row = qas(section, ".row.plain af-list-item")[0]!;
    qs(row, "button.row")!.click();
    await settleSchedules(section);
    const sheet = qs<LitElement>(section, "af-sleep-automation")!;
    await settleSchedules(sheet);
    qas<HTMLElement>(sheet, "af-icon-button[icon='copy']")[0]!.click();
    await settleSchedules(sheet);
    return store.state.toasts.at(-1)!;
  };

  it("copies an entity id of the sleep section through the selection and says so", async () => {
    expect(await copyEntityId(true)).toMatchObject({ text: "Kopiert" });
  });

  it("says that copying an entity id failed when the browser refuses it too", async () => {
    expect(await copyEntityId(false)).toMatchObject({ text: "Kopieren nicht möglich", tone: "red" });
  });
});
