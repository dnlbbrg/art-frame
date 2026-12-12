import { describe, expect, it } from "vitest";
import { dialScale } from "../../src/editor/controls";

const signed = { min: -100, max: 100, ppu: () => 5, ticks: { minor: 5, mid: 10, major: 50 } };
const floor = { min: 0, max: 100, ppu: () => 3, ticks: { minor: 5, mid: 25, major: 50 } };
const zoom = { min: 100, max: 400, ppu: () => 2, ticks: { minor: 10, mid: 50, major: 100 } };

describe("dial scale", () => {
  it("lays a scale with a floor fixed across the full width, the needle travelling along it", () => {
    const at0 = dialScale(floor, 628, 0);
    const at50 = dialScale(floor, 628, 50);
    const at100 = dialScale(floor, 628, 100);
    expect(at0.fixed).toBe(true);
    expect(at0.ppu).toBe(6);
    expect([at0.cx, at50.cx, at100.cx]).toEqual([14, 314, 614]);
    expect([at50.from, at50.to]).toEqual([0, 100]);
  });

  it("starts a zoom scale at 100 %", () => {
    const s = dialScale(zoom, 328, 100);
    expect(s.fixed).toBe(true);
    expect(s.cx).toBe(14);
    expect(dialScale(zoom, 328, 400).cx).toBe(314);
  });

  it("keeps the needle on the scale for values outside it", () => {
    expect(dialScale(floor, 628, -5).cx).toBe(14);
    expect(dialScale(floor, 628, 120).cx).toBe(614);
  });

  it("slides a signed scale under a centred needle", () => {
    const s = dialScale(signed, 680, 20);
    expect(s.fixed).toBe(false);
    expect(s.cx).toBe(340);
    expect(s.ppu).toBe(5);
    expect(s.from).toBe(-50);
    expect(s.to).toBe(88);
  });

  it("shrinks a signed scale on a narrow dial so a major tick stays in sight on each side", () => {
    const s = dialScale(signed, 300, 0);
    expect(s.ppu).toBeCloseTo((150 - 56) / 50);
    expect(s.cx).toBe(150);
  });
});
