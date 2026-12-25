import { describe, expect, it } from "vitest";
import { arrange, nextToCheck, palette } from "./board";
import type { Outfit, Piece } from "./types";

const p = (group: string, colorName = "black"): Piece => ({ id: `${group}-${colorName}`, group, colorName, hex: "#000000" }) as Piece;
const names = (l: { piece: Piece }[]) => l.map((x) => x.piece.group);

describe("arrange", () => {
  it("stacks the body in wearing order with layers and extras beside it", () => {
    const l = arrange([p("shoes"), p("bag"), p("pants"), p("outerwear"), p("top"), p("top", "red")]);
    expect(names(l.main)).toEqual(["top", "pants", "shoes"]);
    expect(names(l.side)).toEqual(["outerwear", "top"]);
    expect(names(l.small)).toEqual(["bag"]);
  });
  it("puts a jacket in the middle when nothing is under it", () => {
    expect(names(arrange([p("outerwear"), p("pants")]).main)).toEqual(["outerwear", "pants"]);
  });
  it("keeps every piece once and never overflows the board", () => {
    const all = ["dress", "pants", "skirt", "shorts", "shoes", "outerwear", "hat", "bag", "scarf", "belt", "tie", "legwear"].map((g) => p(g));
    const l = arrange(all);
    expect([...l.main, ...l.side, ...l.small]).toHaveLength(all.length);
    for (const c of [l.main, l.side, l.small]) expect(c.reduce((s, x) => s + x.height, 0)).toBeLessThanOrEqual(84);
    expect(arrange([])).toEqual({ side: [], main: [], small: [] });
  });
});

describe("palette", () => {
  it("counts colors, most used first", () => {
    expect(palette([p("top", "red"), p("top"), p("pants")]).map((s) => [s.name, s.count])).toEqual([["black", 2], ["red", 1]]);
  });
});

describe("nextToCheck", () => {
  const o = (id: string, status: Outfit["status"]) => ({ id, status }) as Outfit;
  it("looks ahead, wraps round, and stops when all are checked", () => {
    const list = [o("a", "review"), o("b", "review"), o("c", "checked"), o("d", "review")];
    expect(nextToCheck(list, "b")).toBe("d");
    expect(nextToCheck(list, "d")).toBe("a");
    expect(nextToCheck([o("a", "review"), o("b", "checked")], "a")).toBeNull();
  });
});
