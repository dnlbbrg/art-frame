// @vitest-environment node
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM lab module without types
import { withoutExpected } from "../lab/expected-failures.mjs";

const missing = "404 http://127.0.0.1:5241/artframe_studio_static/not-an-image.jpg";
const console404 = "Failed to load resource: the server responded with a status of 404 (Not Found)";

describe("a lab state that fails a request on purpose", () => {
  it("drops the named request and its one console error, nothing else", () => {
    const other = "404 http://127.0.0.1:5241/artframe_studio_static/other.jpg";
    const out = withoutExpected([missing, other], [console404, console404, "TypeError: x is undefined"], ["/not-an-image.jpg"]);
    expect(out.failedRequests).toEqual([other]);
    expect(out.consoleErrors).toEqual([console404, "TypeError: x is undefined"]);
  });

  it("keeps everything when the state names nothing", () => {
    const out = withoutExpected([missing], [console404]);
    expect(out).toEqual({ failedRequests: [missing], consoleErrors: [console404] });
  });

  it("keeps a failed request whose address the state did not name", () => {
    const out = withoutExpected([missing], [console404], ["/verschwunden.jpg"]);
    expect(out.failedRequests).toEqual([missing]);
    expect(out.consoleErrors).toEqual([console404]);
  });
});
