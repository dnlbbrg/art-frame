// Registered in vite.config.ts for every test file. A Store started on the mock transport keeps an interval and a
// subscription, and lit hosts keep updating: when a test leaves them running, a late callback lands after the
// happy-dom environment is gone and vitest reports an unhandled ReferenceError (window/document not defined).
// After each test: stop every store that was started, take every appended node away, and let pending 0 ms work run.
import { afterEach } from "vitest";
import { Store } from "../src/data/store";

const started = new Set<Store>();
const start = Store.prototype.start;
Store.prototype.start = function (this: Store, ...args: Parameters<Store["start"]>) {
  started.add(this);
  return start.apply(this, args);
};

// happy-dom's ShadowRoot.activeElement climbs past the document and throws when the focus is not inside that root, for
// example when the focused element's own root is asked. A browser answers null there.
if (typeof ShadowRoot !== "undefined") {
  const native = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, "activeElement")!.get!;
  Object.defineProperty(ShadowRoot.prototype, "activeElement", {
    configurable: true,
    get(this: ShadowRoot) {
      try {
        return native.call(this) as Element | null;
      } catch {
        return null;
      }
    },
  });
}

afterEach(async () => {
  for (const store of started) store.stop();
  started.clear();
  if (typeof document === "undefined") return;
  document.body.replaceChildren();
  await new Promise((r) => setTimeout(r, 0));
});
