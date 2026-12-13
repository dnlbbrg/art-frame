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

afterEach(async () => {
  for (const store of started) store.stop();
  started.clear();
  if (typeof document === "undefined") return;
  document.body.replaceChildren();
  await new Promise((r) => setTimeout(r, 0));
});
