import { vi } from "vitest";

/**
 * A session history for tests: happy-dom keeps no entries to go back to. Entries live in a list, the address and the
 * state on screen are the document's real ones, and a step back arrives later with a popstate, as in a browser.
 * `follow` stands in for Home Assistant's router: it runs on popstate and on location-changed.
 */
export function historyRig(start: string, follow: () => void = () => undefined) {
  const show = history.replaceState.bind(history);
  const entries: { url: string; state: unknown }[] = [{ url: start, state: null }];
  let at = 0;
  show(null, "", start);
  vi.spyOn(history, "pushState").mockImplementation((state, _title, url) => {
    entries.splice(at + 1, Infinity, { url: String(url), state });
    at += 1;
    show(state, "", String(url));
  });
  vi.spyOn(history, "replaceState").mockImplementation((state, _title, url) => {
    entries[at] = { url: url ? String(url) : entries[at]!.url, state };
    show(state, "", entries[at]!.url);
  });
  const go = (by: number): void => {
    setTimeout(() => {
      if (!entries[at + by]) return;
      at += by;
      show(entries[at]!.state, "", entries[at]!.url);
      window.dispatchEvent(new Event("popstate"));
    }, 0);
  };
  const back = vi.spyOn(history, "back").mockImplementation(() => go(-1));
  window.addEventListener("popstate", follow);
  window.addEventListener("location-changed", follow);
  return {
    back,
    /** The addresses in the history, the one on screen marked. */
    list: (): string[] => entries.map((e, i) => (i === at ? `> ${e.url}` : e.url)),
    /** The user's own back, until it arrived. */
    goBack: async (): Promise<void> => {
      go(-1);
      await new Promise((r) => setTimeout(r, 5));
    },
    dispose: (): void => {
      window.removeEventListener("popstate", follow);
      window.removeEventListener("location-changed", follow);
      vi.restoreAllMocks();
      history.replaceState(null, "", "/");
    },
  };
}
