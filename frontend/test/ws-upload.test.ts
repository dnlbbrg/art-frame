import { afterEach, describe, expect, it, vi } from "vitest";
import type { HassLike } from "../src/api/contract";
import type { Decoded, ShrinkDeps } from "../src/data/shrink";
import { createWsTransport } from "../src/data/ws";

/** Answers the sends in order with the given status and body (the last one repeats); records what was sent. */
function fakeXhr(status: number, body: unknown, ...more: [number, unknown][]): File[] {
  const answers: [number, unknown][] = [[status, body], ...more];
  const sent: File[] = [];
  class Xhr {
    status = 0;
    responseText = "";
    upload = {};
    onload?: () => void;
    open(): void {}
    setRequestHeader(): void {}
    send(form: FormData): void {
      sent.push(form.get("file") as File);
      const [s, b] = answers.length > 1 ? answers.shift()! : answers[0]!;
      this.status = s;
      this.responseText = JSON.stringify(b);
      queueMicrotask(() => this.onload?.());
    }
  }
  vi.stubGlobal("XMLHttpRequest", Xhr);
  return sent;
}

/** Stand-in for the canvas: every picture decodes as 8000 x 6000 and encodes to 1000 bytes. */
const fakeShrink: ShrinkDeps = {
  decode: async (): Promise<Decoded> => ({ width: 8000, height: 6000 }),
  encode: async (): Promise<Blob> => new Blob([new Uint8Array(1000)]),
};
const transport = () => createWsTransport(() => ({}) as HassLike, fakeShrink);
const sized = (bytes: number, name = "a.png"): File => {
  const f = new File(["x"], name, { type: "image/png" });
  Object.defineProperty(f, "size", { value: bytes });
  return f;
};
const OK = { images: [{ id: "i1" }] };

const upload = (): Promise<unknown> =>
  createWsTransport(() => ({}) as HassLike)
    .upload(new File(["x"], "a.jpg"))
    .catch((e: unknown) => e);

describe("ws upload errors", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("takes the code of an error answer", async () => {
    fakeXhr(404, { error: "unknown_album", code: "unknown_album", message: "unknown_album" });
    expect(await upload()).toMatchObject({ code: "unknown_album" });
  });

  it("takes the per file code of a 415 answer, which has no top-level code", async () => {
    fakeXhr(415, { images: [], errors: [{ filename: "a.jpg", error: "invalid_image" }] });
    expect(await upload()).toMatchObject({ code: "invalid_image" });
  });
});

describe("ws upload scaling", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends a file of exactly 40000000 bytes unchanged", async () => {
    const sent = fakeXhr(200, OK);
    const entry = await transport().upload(sized(40_000_000));
    // FormData copies the file, so the name tells the original from a scaled copy (a.jpg).
    expect(sent.map((f) => f.name)).toEqual(["a.png"]);
    expect(entry).toEqual({ id: "i1" });
  });

  it("sends a scaled copy for 40000001 bytes and says so", async () => {
    const sent = fakeXhr(200, OK);
    const entry = await transport().upload(sized(40_000_001));
    expect(sent.map((f) => [f.name, f.size])).toEqual([["a.jpg", 1000]]);
    expect(entry.scaled).toEqual([4618, 3464]);
  });

  it("retries once with a scaled copy after too_many_pixels", async () => {
    const tooMany = { images: [], errors: [{ filename: "a.png", error: "too_many_pixels", megapixels: 120 }] };
    const sent = fakeXhr(415, tooMany, [200, OK]);
    const entry = await transport().upload(sized(1000));
    expect(sent.map((f) => f.name)).toEqual(["a.png", "a.jpg"]);
    expect(entry.scaled).toBeTruthy();
  });

  it("does not retry a second time and keeps the numbers", async () => {
    const tooMany = { images: [], errors: [{ filename: "a.png", error: "too_many_pixels", megapixels: 120 }] };
    const sent = fakeXhr(415, tooMany);
    const err = await transport()
      .upload(sized(1000))
      .catch((e: unknown) => e);
    expect(err).toMatchObject({ code: "too_many_pixels", details: { megapixels: 120 } });
    expect(sent).toHaveLength(2);
  });

  it("keeps the server's own scaling", async () => {
    fakeXhr(200, { images: [{ id: "i1", scaled: [9000, 8000] }] });
    expect((await transport().upload(sized(1000, "a.jpg"))).scaled).toEqual([9000, 8000]);
  });

  it("scales a background the same way", async () => {
    const sent = fakeXhr(200, { background: { id: "b1" } });
    await transport().uploadBackground(sized(40_000_001), "Flur");
    expect(sent.map((f) => f.name)).toEqual(["a.jpg"]);
  });
});

describe("ws upload formats", () => {
  afterEach(() => vi.unstubAllGlobals());
  /** Stand-in for the canvas with a 12 MP phone picture, below the pixel cap of a scaled copy. */
  const phone: ShrinkDeps = {
    decode: async (): Promise<Decoded> => ({ width: 3024, height: 4032 }),
    encode: async (): Promise<Blob> => new Blob([new Uint8Array(1000)]),
  };
  const file = (name: string, type: string): File => new File(["x"], name, { type });

  it.each([
    ["a.jpg", "image/jpeg"],
    ["a.png", "image/png"],
    ["a.webp", "image/webp"],
  ])("sends %s as it is", async (name, type) => {
    const sent = fakeXhr(200, OK);
    const entry = await createWsTransport(() => ({}) as HassLike, phone).upload(file(name, type));
    expect(sent.map((f) => f.name)).toEqual([name]);
    expect(entry.scaled).toBeUndefined();
  });

  it.each([
    ["IMG_1.heic", "image/heic"],
    ["IMG_1.heif", "image/heif"],
    ["IMG_1.HEIC", ""],
  ])("converts %s to a JPEG and, with its pixels kept, reports no scaling", async (name, type) => {
    const sent = fakeXhr(200, OK);
    const entry = await createWsTransport(() => ({}) as HassLike, phone).upload(file(name, type));
    expect(sent.map((f) => [f.name, f.type])).toEqual([["IMG_1.jpg", "image/jpeg"]]);
    expect(entry.scaled).toBeUndefined();
  });

  it("reports the size of a converted HEIC that had to be scaled down", async () => {
    fakeXhr(200, OK);
    const entry = await transport().upload(file("IMG_1.heic", "image/heic"));
    expect(entry.scaled).toEqual([4618, 3464]);
  });
});

describe("ws upload cancelling", () => {
  afterEach(() => vi.unstubAllGlobals());
  const tooMany = { images: [], errors: [{ filename: "a.png", error: "too_many_pixels", megapixels: 120 }] };

  /** Decodes only once the test lets it, so a cancel can come in the middle of the conversion. */
  function gatedShrink(): { deps: ShrinkDeps; release: () => void } {
    let release = (): void => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const deps: ShrinkDeps = {
      decode: async (): Promise<Decoded> => {
        await gate;
        return { width: 8000, height: 6000 };
      },
      encode: async (): Promise<Blob> => new Blob([new Uint8Array(1000)]),
    };
    return { deps, release };
  }

  const kinds: [string, (t: ReturnType<typeof createWsTransport>, f: File, signal: AbortSignal) => Promise<unknown>][] = [
    ["upload", (t, f, signal) => t.upload(f, { signal })],
    ["uploadBackground", (t, f, signal) => t.uploadBackground(f, "Flur", { signal })],
  ];

  it.each(kinds)("%s sends nothing when cancelled during the conversion", async (_name, run) => {
    const sent = fakeXhr(200, OK);
    const { deps, release } = gatedShrink();
    const ctrl = new AbortController();
    const pending = run(
      createWsTransport(() => ({}) as HassLike, deps),
      sized(40_000_001),
      ctrl.signal,
    ).catch((e: unknown) => e);
    ctrl.abort();
    release();
    expect(await pending).toMatchObject({ code: "aborted" });
    expect(sent).toHaveLength(0);
  });

  it.each(kinds)("%s sends no second copy when cancelled after too_many_pixels", async (_name, run) => {
    const ctrl = new AbortController();
    let sends = 0;
    class Xhr {
      status = 415;
      responseText = JSON.stringify(tooMany);
      upload = {};
      onload?: () => void;
      open(): void {}
      setRequestHeader(): void {}
      abort(): void {}
      send(): void {
        sends++;
        // the answer arrives and the user cancels before the retry starts
        queueMicrotask(() => {
          ctrl.abort();
          this.onload?.();
        });
      }
    }
    vi.stubGlobal("XMLHttpRequest", Xhr);
    const pending = run(transport(), sized(1000), ctrl.signal).catch((e: unknown) => e);
    expect(await pending).toMatchObject({ code: "aborted" });
    expect(sends).toBe(1);
  });
});
