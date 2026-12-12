import { describe, expect, it, vi } from "vitest";

vi.mock("../src/data/shrink", () => ({ MAX_UPLOAD_BYTES: 25_000_000, MAX_UPLOAD_PIXELS: 50_000_000 }));

import { rejectionReason } from "../src/data/upload-errors";
import "../src/views/library/strings";

describe("rejection reasons name the real upload limits", () => {
  it("takes size and pixels from the shared constants", () => {
    expect(rejectionReason({ code: "too_large" }, "a.png")).toContain("25 MB");
    expect(rejectionReason({ code: "too_many_pixels" }, "a.png")).toContain("50");
  });
});
