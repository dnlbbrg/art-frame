// Lab states of the frames page's empty and error states, S B1, B2, B4b, B16, B17, B24 (`npm run lab -- --state-file empty-states-frames-list`).
// Page tier entries carry gate: { dead: true } for lab/empty-gate-run.mjs. An act that finds nothing throws.

// B17: the library stops answering, then the tray asks again and shows its inline error
const trayError = async (page) => {
  await page.waitForTimeout(1200);
  const ok = await page.evaluate(async () => {
    const find = (root, test) => {
      for (const el of root.querySelectorAll("*")) {
        if (test(el)) return el;
        const inner = el.shadowRoot && find(el.shadowRoot, test);
        if (inner) return inner;
      }
      return null;
    };
    const shell = find(document.querySelector("artframe-studio-panel").shadowRoot, (el) => "store" in el && "mockTransport" in el) ?? document.querySelector("artframe-studio-panel");
    const store = shell?.store;
    const transport = store?.transport;
    if (!transport) return false;
    const call = transport.call.bind(transport);
    transport.call = (type, payload) => (type === "artframe_studio/library/list" ? Promise.reject(new Error("socket closed")) : call(type, payload));
    store.invalidateLibrary();
    await store.loadLibrary({ view: "all" });
    return true;
  });
  if (!ok) throw new Error("empty-states-frames-list trayerror: the store was not found");
  await page.waitForTimeout(600);
};

export default [
  { name: "b1-no-frame", fixture: "empty", route: "frames", gate: { dead: true } },
  { name: "b1-no-frame-nonadmin", fixture: "wallNoFramesNonAdmin", route: "frames", gate: { dead: true } },
  { name: "b1-no-frame-rescan", fixture: "rescanNone", route: "frames", gate: { dead: true } },
  { name: "b2-all-offline", fixture: "framesAllOffline", route: "frames" },
  { name: "b4b-no-image", fixture: "framesNoImage", route: "frames" },
  { name: "b16-tray-empty", fixture: "nopictures", route: "frames" },
  { name: "b17-tray-error", fixture: "default", route: "frames", act: trayError },
  { name: "b24-no-schedule", fixture: "framesNoSchedule", route: "frames" },
  { name: "default", fixture: "default", route: "frames" },
];
