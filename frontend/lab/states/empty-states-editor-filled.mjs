// the image studio with its picture, S I4 to I9 (`npm run lab -- --state-file empty-states-editor-filled`). The grey judging
// stage and the console are the tool, not an empty state, so these are shot but not run through the empty state layout gate.
import { inStudio, ROUTE } from "./empty-states-editor.mjs";

const zoomLimit = inStudio("I4", (studio) => {
  const dbg = studio.debug;
  if (!dbg?.zoomAt) return false;
  const [x, y] = [0, 0];
  dbg.zoomAt(1e6, x, y, { snap: false });
  return true;
});

const sendFailed = inStudio("I5", async (studio, panel, deepFind) => {
  const transport = panel.store?.transport ?? deepFind(panel.shadowRoot, (el) => "store" in el && "mockTransport" in el)?.store?.transport;
  const send = studio.shadowRoot.querySelector("#btnSend");
  if (!transport || !send) return false;
  const call = transport.call.bind(transport);
  transport.call = (type, payload) => (type === "artframe_studio/send" ? Promise.reject(new Error("socket closed")) : call(type, payload));
  send.dispatchEvent(new CustomEvent("af-send"));
  await new Promise((ok) => setTimeout(ok, 300));
  send.dispatchEvent(new CustomEvent("af-send"));
  return true;
});

// a browser without WebGL 2 (the engine falls back to WebGL 1, so both are refused), then the studio opens another picture
const noWebgl = inStudio("I7", (studio) => {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    return type === "webgl2" || type === "webgl" ? null : get.call(this, type, ...rest);
  };
  const next = Object.values(studio.store.value.state.libraries)[0]?.images.find((i) => i.id !== studio.image.id);
  if (!next) return false;
  studio.image = next;
  return true;
});

const noTilt = inStudio("I8", (studio) => {
  const dbg = studio.debug;
  if (!dbg?.autoStraighten) return false;
  dbg.autoStraighten();
  return true;
});

export default [
  { name: "i4-zoom-limit", fixture: "default", route: ROUTE, act: zoomLimit },
  { name: "i5-send-failed", fixture: "default", route: `${ROUTE}?for=AA0000000001`, act: sendFailed },
  { name: "i7-no-webgl", fixture: "default", route: ROUTE, act: noWebgl },
  { name: "i8-no-tilt", fixture: "default", route: ROUTE, act: noTilt },
  { name: "i9-nothing-to-undo", fixture: "default", route: ROUTE },
];
