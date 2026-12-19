import { describe, expect, it } from "vitest";
import { deliveryHelp } from "../src/data/delivery-help";

describe("deliveryHelp", () => {
  it.each([
    ["queued", "help.send.phases"],
    ["preparing", "help.send.phases"],
    ["uploading", "help.send.phases"],
    ["backing_up", "help.frame.full"],
    ["evicting", "help.frame.full"],
    ["confirming", "help.send.confirm"],
    ["shown", "help.send.timing"],
    ["replaced", "help.send.replaced"],
    ["unconfirmed", "help.send.unconfirmed"],
    ["expired", "help.send.expired"],
    ["cancelled", "help.send.cancel"],
    ["failed", "help.send.notShown"],
    ["something_new", "help.send.phases"],
  ])("maps phase %s to %s", (phase, topic) => {
    expect(deliveryHelp(phase)).toBe(topic);
  });

  it.each([
    ["frame_full", "help.repair.frameFull"],
    ["variant_too_large", "help.send.tooLarge"],
    ["disk_full", "help.repair.storageLow"],
    ["other", "help.send.notShown"],
    [null, "help.send.notShown"],
  ])("maps a failed job with error %s to %s", (error, topic) => {
    expect(deliveryHelp("failed", error)).toBe(topic);
  });

  it("ignores the error of a phase that is not failed", () => {
    expect(deliveryHelp("shown", "frame_full")).toBe("help.send.timing");
  });
});
