import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs tool without type declarations
import { buildReport, exitCode, findClipped, findOverflow, readLogin, redact } from "../lab/live-ha-core.mjs";

const login = { url: "http://ha.test:8123", user: "hauser7", password: "p4ss-w0rd-xyz", token: "tok_ABCDEF123456" };
const viewport = { width: 390, height: 844 };

describe("exitCode", () => {
  it("is 0 for a clean report", () => {
    expect(exitCode(buildReport([], login))).toBe(0);
  });
  it("is 1 for one console error from our code", () => {
    expect(exitCode(buildReport([{ kind: "console", text: "boom", ours: true }], login))).toBe(1);
  });
  it("ignores a console error from Home Assistant itself", () => {
    expect(exitCode(buildReport([{ kind: "console", text: "ha noise", ours: false }], login))).toBe(0);
  });
  it("is 1 for a failed request other than frame/album", () => {
    expect(exitCode(buildReport([{ kind: "request", url: "http://ha.test/api/x", status: 500 }], login))).toBe(1);
  });
  it("is 0 when only frame/album failed", () => {
    expect(exitCode(buildReport([{ kind: "request", url: "http://ha.test/api/artframe/frame/album", status: 500 }], login))).toBe(0);
  });
  it("is 1 for one overflow, one clipped, one outside and one failed check record", () => {
    for (const kind of ["overflow", "clipped", "outside", "check"]) {
      expect(exitCode(buildReport([{ kind, view: "wall", name: "x" }], login))).toBe(1);
    }
  });
});

describe("layout checks", () => {
  it("findOverflow keeps rects that reach past the viewport", () => {
    const rects = [
      { name: "document", left: 0, right: 390 },
      { name: "wide", left: 0, right: 520 },
      { name: "left", left: -30, right: 100 },
    ];
    expect(findOverflow(rects, viewport).map((r: { name: string }) => r.name)).toEqual(["wide", "left"]);
  });
  it("findClipped keeps text boxes whose content is larger than the box", () => {
    const boxes = [
      { name: "fits", scrollWidth: 100, clientWidth: 100, scrollHeight: 20, clientHeight: 20 },
      { name: "wide", scrollWidth: 140, clientWidth: 100, scrollHeight: 20, clientHeight: 20 },
      { name: "tall", scrollWidth: 100, clientWidth: 100, scrollHeight: 40, clientHeight: 20 },
    ];
    expect(findClipped(boxes).map((b: { name: string }) => b.name)).toEqual(["wide", "tall"]);
  });
});

describe("login handling", () => {
  it("reads the key=value file and rejects a missing key", () => {
    const dir = mkdtempSync(join(tmpdir(), "live-ha-"));
    const file = join(dir, "login");
    writeFileSync(file, "url=http://ha.test:8123\nuser=a\npassword=b=c\n");
    expect(readLogin(file)).toEqual({ url: "http://ha.test:8123", user: "a", password: "b=c" });
    writeFileSync(file, "url=http://ha.test:8123\nuser=a\n");
    expect(() => readLogin(file)).toThrow(/password/);
  });
  it("redact masks user, password and token, also URL encoded", () => {
    const text = `${login.user} ${login.password} ${login.token} ${encodeURIComponent("a b c")}`;
    const out = redact(text, { ...login, password: "a b c" });
    expect(out).not.toContain(login.user);
    expect(out).not.toContain("a b c");
    expect(out).not.toContain("a%20b%20c");
    expect(out).not.toContain(login.token);
  });
  it("buildReport masks a URL encoded password in a request url", () => {
    const report = buildReport(
      [{ kind: "request", url: `http://ha.test/auth?pw=${encodeURIComponent("a b&c")}`, status: 401 }],
      { ...login, password: "a b&c" },
    );
    const text = JSON.stringify(report);
    expect(text).not.toContain("a%20b%26c");
    expect(text).not.toContain("a b&c");
  });
  it("the serialized report contains none of the three values", () => {
    const report = buildReport(
      [
        { kind: "console", text: `login failed for ${login.user} with ${login.password}`, ours: true },
        { kind: "request", url: `http://ha.test/auth?token=${login.token}&user=${login.user}`, status: 401 },
      ],
      login,
    );
    const text = JSON.stringify(report);
    expect(text).not.toContain(login.user);
    expect(text).not.toContain(login.password);
    expect(text).not.toContain(login.token);
    expect(report.console).toHaveLength(1);
  });
});

describe("redaction edge cases", () => {
  const l = { url: "http://ha.test", user: "hauser7", password: "secret-pw" };
  const prefixes = (s: string) => Array.from({ length: s.length - 2 }, (_, i) => s.slice(0, i + 3));

  it("redacts before truncating, so a secret straddling char 300 leaves no prefix", () => {
    const text = "x".repeat(296) + l.password + "tail";
    for (const kind of [{ kind: "console", text, ours: true }, { kind: "request", url: text, status: 500 }]) {
      const out = JSON.stringify(buildReport([kind], l));
      for (const prefix of prefixes(l.password)) expect(out.endsWith(`${prefix}"}`) || out.includes(prefix)).toBe(false);
    }
  });
  it("still truncates text and url to 300 characters", () => {
    const report = buildReport([{ kind: "console", text: "y".repeat(500), ours: true }], l);
    expect(report.console[0].text).toHaveLength(300);
  });
  it("ignores values shorter than 4 characters", () => {
    const short = { url: "http://ha.test", user: "ab", password: "xyz" };
    expect(redact("ab xyz stays", short)).toBe("ab xyz stays");
  });
  it("masks the plus-for-space form", () => {
    const p = { url: "http://ha.test", user: "hauser7", password: "a b&c d" };
    expect(redact("pw=a+b%26c+d", p)).not.toMatch(/a\+b/);
  });
  it("masks the base64 of user:password", () => {
    const b64 = Buffer.from(`${l.user}:${l.password}`).toString("base64");
    expect(redact(`Authorization: Basic ${b64}`, l)).not.toContain(b64);
  });
});

describe("findClipped with visually hidden elements", () => {
  const srOnly = { name: "h1.sr-only", scrollWidth: 120, clientWidth: 1, scrollHeight: 20, clientHeight: 1, clip: "rect(0px, 0px, 0px, 0px)", clipPath: "none", width: 1, height: 1 };
  const insetCut = { ...srOnly, name: "h2.vh", clip: "auto", clipPath: "inset(50%)", width: 1, height: 1 };
  const real = { name: "p.note", scrollWidth: 300, clientWidth: 200, scrollHeight: 20, clientHeight: 20, clip: "auto", clipPath: "none", width: 200, height: 20 };
  it("skips the sr-only pattern but keeps a really clipped box", () => {
    expect(findClipped([srOnly, insetCut, real])).toEqual([real]);
  });
  it("skips a 1 px box without any clip", () => {
    const tiny = { ...srOnly, name: "h3.tiny", clip: "auto", clipPath: "none" };
    expect(findClipped([tiny])).toEqual([]);
  });
  it("keeps a box that is 1 px in one direction only", () => {
    const thin = { ...real, name: "p.thin", width: 1, height: 20 };
    const flat = { ...real, name: "p.flat", width: 200, height: 1 };
    expect(findClipped([thin, flat])).toEqual([thin, flat]);
  });
  it("keeps a visible clipped box with a decorative clip-path", () => {
    const round = { ...real, name: "p.round", clipPath: "inset(0px round 8px)" };
    const circle = { ...real, name: "p.circle", clipPath: "circle(50% at 50% 50%)" };
    expect(findClipped([round, circle])).toEqual([round, circle]);
  });
});
