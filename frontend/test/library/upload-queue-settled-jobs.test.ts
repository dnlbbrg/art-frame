import { describe, expect, it } from "vitest";
import type { ImageEntry } from "../../src/api/contract";
import { UploadQueue } from "../../src/views/library/uploads";

const file = (name: string, size = 10, type = "image/jpeg"): File => ({ name, size, type }) as File;
const image = (id: string, created = Date.now()): ImageEntry => ({ id, created_at: new Date(created).toISOString() }) as ImageEntry;

describe("upload queue memory", () => {
  const preview = () => {
    const revoked: string[] = [];
    return { revoked, createPreview: (f: File) => `blob:${f.name}`, revokePreview: (u: string) => void revoked.push(u) };
  };
  const held = (q: UploadQueue) => (q as unknown as { items: { run: unknown }[] }).items.map((i) => i.run);

  it("frees the preview and lets go of the file when an upload is cancelled", async () => {
    const p = preview();
    const q = new UploadQueue({ ...p, upload: (_f, c) => new Promise((_ok, no) => c.signal.addEventListener("abort", () => no(Object.assign(new Error("x"), { code: "aborted" })))) });
    q.addFiles([file("a.jpg"), file("b.jpg"), file("c.jpg"), file("d.jpg")], null); // the fourth one waits in the queue
    q.cancelAll();
    await new Promise((r) => setTimeout(r, 0));
    expect(p.revoked.sort()).toEqual(["blob:a.jpg", "blob:b.jpg", "blob:c.jpg", "blob:d.jpg"]);
    expect(q.jobs.map((j) => j.preview)).toEqual(["", "", "", ""]);
    expect(held(q)).toEqual([null, null, null, null]);
  });

  it("frees the preview and the file of a finished upload, once", async () => {
    const p = preview();
    const q = new UploadQueue({ ...p, upload: async () => image("a") });
    q.addFiles([file("a.jpg")], null);
    await new Promise((r) => setTimeout(r, 0));
    expect(q.jobs[0]!.state).toBe("done");
    q.remove(q.jobs[0]!.id);
    expect(p.revoked).toEqual(["blob:a.jpg"]);
    expect(held(q)).toEqual([]);
  });

  it("keeps the file of a failed upload for its retry", async () => {
    const p = preview();
    let fail = true;
    const q = new UploadQueue({
      ...p,
      upload: async () => {
        if (fail) throw Object.assign(new Error("x"), { code: "other" });
        return image("a");
      },
    });
    q.addFiles([file("a.jpg")], null);
    await new Promise((r) => setTimeout(r, 0));
    expect(q.jobs[0]).toMatchObject({ state: "error", preview: "blob:a.jpg" });
    expect(p.revoked).toEqual([]);
    fail = false;
    q.retry(q.jobs[0]!.id);
    await new Promise((r) => setTimeout(r, 0));
    expect(q.jobs[0]!.state).toBe("done");
    expect(p.revoked).toEqual(["blob:a.jpg"]);
  });
});

describe("upload queue answers for known pictures", () => {
  it("takes the backend's word that a picture was in the library, whatever its age", async () => {
    // the backend leaves `existing` out for a new picture and for a restored one, which keeps its old created_at
    const answers = [image("old", Date.now() - 60_000), { ...image("fresh"), existing: true }];
    const q = new UploadQueue({ upload: async () => answers.shift()! });
    q.addFiles([file("a.jpg"), file("b.jpg")], null);
    await new Promise((r) => setTimeout(r, 0));
    expect(q.jobs.map((j) => [j.title, j.state]).sort()).toEqual([
      ["a", "done"],
      ["b", "duplicate"],
    ]);
  });

  it("counts the pictures that arrived per album, not the known ones", async () => {
    const q = new UploadQueue({ upload: async (f) => ({ ...image(f.name), ...(f.name === "known.jpg" ? { existing: true } : {}) }) });
    q.addFiles([file("a.jpg"), file("known.jpg")], "trip");
    q.addFiles([file("b.jpg")], "walk");
    q.addFiles([file("c.jpg")], null);
    await new Promise((r) => setTimeout(r, 0));
    expect(q.takeRun()).toEqual({ uploaded: 3, failed: 0, albums: { trip: 1, walk: 1 } });
  });

  it("settles a picture restored from the trash as known, so it is not counted as arrived", async () => {
    const q = new UploadQueue({ upload: async () => ({ ...image("back", Date.now() - 86_400_000), restored: true }) });
    q.addFiles([file("back.jpg")], "trip");
    await new Promise((r) => setTimeout(r, 0));
    expect(q.jobs[0]).toMatchObject({ state: "duplicate" });
    expect(q.takeRun()).toEqual({ uploaded: 0, failed: 0, albums: {} });
  });

  it("settles an import by the backend's flags too, whatever its age", async () => {
    const q = new UploadQueue({ upload: async () => image("x") });
    q.addImport("old", "t", "trip", async () => image("old", Date.now() - 60_000));
    q.addImport("known", "t", "trip", async () => ({ ...image("known"), existing: true }));
    q.addImport("back", "t", "trip", async () => ({ ...image("back"), restored: true }));
    await new Promise((r) => setTimeout(r, 0));
    expect(q.jobs.map((j) => [j.title, j.state]).sort()).toEqual([
      ["back", "duplicate"],
      ["known", "duplicate"],
      ["old", "done"],
    ]);
    expect(q.takeRun()?.albums).toEqual({ trip: 1 });
  });
});
