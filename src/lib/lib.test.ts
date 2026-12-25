import { describe, expect, it } from "vitest";
import { accuracy } from "./accuracy";
import type { Outfit, Piece } from "./types";
import { mainColor, nameColor, namedColors } from "./vision/color";
import { decode, dedupe, type Detection } from "./vision/postprocess";
import { detectorGroups, groupOf, typesByGroup } from "./vision/taxonomy";

const det = (label: string, score: number, x: number, y: number, w: number, h: number): Detection => ({
  label, group: detectorGroups[label], score, box: { x, y, w, h },
});

describe("taxonomy", () => {
  it("gives every detected group at least one type, and each type one group", () => {
    for (const g of Object.values(detectorGroups)) expect(typesByGroup[g]?.length).toBeGreaterThan(0);
    const all = Object.values(typesByGroup).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(groupOf("jeans")).toBe("pants");
  });
});

describe("decode", () => {
  const labels = { 0: "pants", 1: "sleeve" };
  it("keeps confident garments and drops garment parts, weak hits and empty slots", () => {
    const logits = [9, 0, 0, /**/ 0, 9, 0, /**/ 0, 0, 9, /**/ 0.1, 0, 0.4];
    const boxes = [0.5, 0.5, 0.4, 0.4, ...Array(12).fill(0.5)];
    const out = decode(logits, boxes, 3, labels);
    expect(out).toHaveLength(1);
    expect(out[0].group).toBe("pants");
    expect(out[0].box.x).toBeCloseTo(0.3);
  });
  it("clips boxes to the image", () => {
    const [d] = decode([9, 0, 0], [0.1, 0.9, 0.4, 0.4], 3, labels);
    expect(d.box.x).toBe(0);
    expect(d.box.y + d.box.h).toBeCloseTo(1);
  });
});

describe("dedupe", () => {
  it("drops repeats of one garment but keeps a shirt under a jacket", () => {
    const out = dedupe([
      det("jacket", 0.9, 0.1, 0.2, 0.8, 0.6),
      det("jacket", 0.6, 0.12, 0.2, 0.78, 0.6),
      det("shirt, blouse", 0.7, 0.3, 0.2, 0.3, 0.6),
      det("tie", 0.8, 0.4, 0.3, 0.1, 0.4),
      det("tie", 0.5, 0.45, 0.35, 0.15, 0.4),
    ]);
    expect(out.map((d) => d.group).sort()).toEqual(["outerwear", "tie", "top"]);
  });
  it("keeps either a dress or separates, never both", () => {
    const run = (dress: number, skirt: number) =>
      dedupe([
        det("dress", dress, 0.3, 0.2, 0.4, 0.6),
        det("top, t-shirt, sweatshirt", 0.5, 0.3, 0.2, 0.4, 0.2),
        det("skirt", skirt, 0.3, 0.4, 0.4, 0.4),
      ]).map((d) => d.group);
    expect(run(0.8, 0.5)).toEqual(["dress"]);
    expect(run(0.5, 0.9)).toEqual(["top", "skirt"]);
  });
  it("joins two shoes into one pair", () => {
    const out = dedupe([det("shoe", 0.9, 0.3, 0.9, 0.1, 0.08), det("shoe", 0.8, 0.55, 0.88, 0.1, 0.08)]);
    expect(out).toHaveLength(1);
    expect(out[0].box.w).toBeCloseTo(0.35);
  });
});

describe("color", () => {
  it("names every reference color as itself", () => {
    for (const [name, hex] of Object.entries(namedColors)) expect(nameColor(hex)).toBe(name);
  });
  it("finds the main color despite a smaller second color", () => {
    const px = [
      ...Array(300).fill([196, 36, 44]),
      ...Array(120).fill([246, 246, 245]),
    ] as [number, number, number][];
    expect(nameColor(mainColor(px))).toBe("red");
    expect(mainColor([])).toMatch(/^#/);
  });
});

describe("accuracy", () => {
  it("counts wrong, missed and corrected pieces on checked photos only", () => {
    const facts = { group: "pants", type: "jeans", pattern: "solid", style: "casual", hex: "#000000", colorName: "black" };
    const p = (over: Partial<Piece>): Piece => ({
      ...facts, id: "x", box: null, material: "", suggested: facts, removed: false, ...over,
    });
    const o = (status: Outfit["status"], pieces: Piece[]) => ({ status, pieces }) as Outfit;
    const a = accuracy([
      o("checked", [p({}), p({ type: "chinos" }), p({ removed: true }), p({ suggested: null })]),
      o("review", [p({})]),
    ]);
    expect(a).toMatchObject({ photos: 1, suggested: 3, real: 2, wrong: 1, missed: 1, type: 1, color: 2 });
  });
});
