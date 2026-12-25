import { describe, expect, it } from "vitest";
import { clean, sample, separate, smooth, type Mask } from "./mask";

const make = (rows: string[], quality = 0.9): Mask => ({
  size: rows.length, quality, data: Float32Array.from(rows.join(""), (c) => (c === "#" ? 5 : -5)),
});
const show = (m: Mask) =>
  Array.from({ length: m.size }, (_, y) =>
    [...m.data.slice(y * m.size, (y + 1) * m.size)].map((v) => (v > 0 ? "#" : ".")).join(""),
  );

describe("separate", () => {
  const shirt = ["####", "####", "####", "####"];
  const tie = [".##.", ".##.", ".##.", "...."];
  it("takes the tie out of the shirt but leaves the tie whole", () => {
    const [a, b] = separate([make(shirt), make(tie)]);
    expect(show(a)).toEqual(["#..#", "#..#", "#..#", "####"]);
    expect(show(b)).toEqual(tie);
  });
  it("leaves a thin belt in place so the dress stays whole", () => {
    const dress = Array(10).fill("##########");
    const belt = [...Array(5).fill(".........."), "##########", ...Array(4).fill("..........")];
    expect(show(separate([make(dress), make(belt)])[0])).toEqual(dress);
  });
  it("ignores an unreliable mask on top", () => {
    expect(show(separate([make(shirt), make(tie, 0.2)])[0])).toEqual(shirt);
  });
});

describe("smooth", () => {
  it("fills a pinhole and removes a lone dot", () => {
    expect(show(smooth(make(["###", "#.#", "###"])))[1][1]).toBe("#");
    expect(show(smooth(make(["...", ".#.", "..."])))[1][1]).toBe(".");
  });
});

describe("clean", () => {
  it("drops specks but keeps both shoes", () => {
    const rows = Array.from({ length: 12 }, () => "#####..#####");
    rows[5] = "............";
    rows[6] = "......#.....";
    rows[7] = "............";
    const out = show(clean(make(rows)));
    expect(out[6]).toBe("............");
    expect(out[0]).toBe("#####..#####");
  });
  it("copes with an empty mask", () => {
    expect(show(clean(make(["..", ".."])))).toEqual(["..", ".."]);
  });
});

describe("sample", () => {
  it("blends between cells and stays inside the grid", () => {
    const m = make(["#.", "#."]);
    expect(sample(m, 0.25, 0.5)).toBe(5);
    expect(sample(m, 0.5, 0.5)).toBeCloseTo(0);
    expect(sample(m, 1, 1)).toBe(-5);
  });
});
