// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "../src/views/frames/ui";
import { DE, EN } from "../src/views/frames/strings";

describe("copyText fallback", () => {
  afterEach(() => vi.restoreAllMocks());

  it("copies through a hidden text node when the async clipboard fails and cleans up", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("denied")) }, configurable: true });
    let copied = "";
    document.execCommand = ((command: string) => {
      const area = document.querySelector("pre");
      copied = area?.textContent ?? "";
      return command === "copy" && area !== null;
    }) as typeof document.execCommand;
    expect(await copyText("device-id-1")).toBe(true);
    expect(copied).toBe("device-id-1");
    expect(document.body.children.length).toBe(0);
  });
});

describe("activity empty copy", () => {
  it("keeps the agreed wording", () => {
    expect(DE["activity.empty.text"]).toBe("Hier steht jedes Bild, das an einen Rahmen geht: wann, wohin und ob es angekommen ist.");
    expect(EN["activity.empty.text"]).toBe("Every image that goes to a frame shows here: when, where to and whether it arrived.");
  });
});
