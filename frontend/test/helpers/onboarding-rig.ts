import { ContextProvider } from "@lit/context";
import { beforeAll } from "vitest";
import type { FixtureName } from "../../src/data/fixtures";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { setLanguage } from "../../src/i18n";
import { PROGRESS_KEY, type StepId } from "../../src/views/onboarding/logic";
import type { AfViewOnboarding } from "../../src/views/onboarding/onboarding-view";
import "../../src/views/onboarding/ob-journey";
import "../../src/views/onboarding/onboarding-view";

/** Shared rig of the first run tests: a mock store, and the onboarding view opened on one step. */
beforeAll(() => setLanguage("de"));

export async function rig(fixture: FixtureName): Promise<{ store: Store; host: HTMLElement }> {
  const store = new Store();
  await store.start(createMockTransport({ fixture, delayScale: 0 }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  document.body.append(host);
  return { store, host };
}

export async function view(fixture: FixtureName, step: StepId, connected = true): Promise<AfViewOnboarding> {
  localStorage.setItem(PROGRESS_KEY, JSON.stringify({ step, done: [], later: false, finished: false }));
  const { store, host } = await rig(fixture);
  // the shell drops the connection for the "lost" fixture; this rig has no shell, so it does that itself
  store.setConnected(connected);
  const el = document.createElement("af-view-onboarding");
  host.append(el);
  await el.updateComplete;
  return el;
}

export const text = (el: Element): string => (el.shadowRoot?.textContent ?? "").replace(/\s+/g, " ");
