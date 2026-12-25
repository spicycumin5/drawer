import { describe, expect, it } from "vitest";
import { familyOf, matchInCloset, outfitsUsing, watchList } from "./closet";
import type { ClosetItem, Outfit, Piece } from "./types";
import { namedColors } from "./vision/color";

let n = 0;
const p = (type: string, colorName: string, over: Partial<Piece> = {}): Piece => ({
  id: `p${n++}`, group: over.group ?? "shoes", type, colorName, pattern: "solid", style: "casual", hex: "#000000",
  box: null, material: "", suggested: null, removed: false, ...over,
});
const item = (type: string, colorName: string, over: Partial<ClosetItem> = {}): ClosetItem =>
  ({ ...p(type, colorName), id: `c${n++}`, createdAt: 0, cutout: null, ...over }) as ClosetItem;
const o = (id: string, createdAt: number, ...pieces: Piece[]) => ({ id, createdAt, pieces }) as Outfit;

it("puts every named color in a family", () => {
  for (const c of Object.keys(namedColors)) expect(familyOf(c)).toBeTruthy();
  expect(familyOf("cream")).toBe(familyOf("white"));
  expect(familyOf("navy")).not.toBe(familyOf("black"));
});

describe("matchInCloset", () => {
  const mine = item("sneakers", "white");
  it("counts the same garment in the same color family as owned", () => {
    expect(matchInCloset(p("sneakers", "cream"), [mine])).toEqual({ kind: "owned", item: mine });
  });
  it("asks about close calls and ignores the rest", () => {
    expect(matchInCloset(p("loafers", "white"), [mine])?.kind).toBe("similar");
    expect(matchInCloset(p("sneakers", "white", { pattern: "striped" }), [mine])?.kind).toBe("similar");
    expect(matchInCloset(p("sneakers", "red"), [mine])).toBeNull();
  });
  it("lets the person overrule it either way", () => {
    expect(matchInCloset(p("sneakers", "white", { notSame: [mine.id] }), [mine])).toBeNull();
    expect(matchInCloset(p("sneakers", "red", { closetId: mine.id }), [mine])?.kind).toBe("owned");
    expect(matchInCloset(p("sneakers", "red", { closetId: "deleted" }), [mine])).toBeNull();
  });
});

describe("watchList", () => {
  it("merges across outfits and ranks by how many use the piece", () => {
    const list = watchList(
      [
        o("a", 1, p("sneakers", "white"), p("jeans", "denim", { group: "pants" })),
        o("b", 2, p("sneakers", "cream"), p("sneakers", "white")),
        o("c", 3, p("beret", "red", { group: "hat" })),
      ],
      [],
    );
    expect(list.map((w) => [w.piece.type, w.outfits])).toEqual([["sneakers", 2], ["beret", 1], ["jeans", 1]]);
    expect(list[0].spotted).toHaveLength(3);
  });
  it("leaves out owned, removed and skipped pieces", () => {
    const outfits = [o("a", 1, p("sneakers", "white"), p("sandals", "tan", { removed: true }), p("loafers", "black", { skipped: true }))];
    expect(watchList(outfits, [item("sneakers", "white")])).toEqual([]);
  });
  it("skips lookalikes saved later and can list what was skipped", () => {
    const outfits = [o("a", 1, p("loafers", "black", { skipped: true })), o("b", 2, p("loafers", "charcoal"))];
    expect(watchList(outfits, [])).toEqual([]);
    expect(watchList(outfits, [], true)[0].spotted).toHaveLength(2);
  });
  it("shows the biggest example", () => {
    const seen = (w: number) => p("sunglasses", "black", { group: "glasses", cutout: { path: `${w}` }, box: { x: 0, y: 0, w, h: 0.1 } });
    expect(watchList([o("a", 2, seen(0.05)), o("b", 1, seen(0.4))], [])[0].piece.box!.w).toBe(0.4);
  });
  it("prefers an example with a picture and mentions similar things owned", () => {
    const cutout = { path: "x" };
    const mine = item("loafers", "white");
    const [w] = watchList([o("a", 1, p("sneakers", "white")), o("b", 2, p("sneakers", "white", { cutout }))], [mine]);
    expect(w.piece.cutout).toBe(cutout);
    expect(w.similar).toBe(mine);
  });
});

it("finds the outfits that use a closet item", () => {
  const mine = item("sneakers", "white");
  const list = [o("a", 1, p("sneakers", "white")), o("b", 2, p("sneakers", "red")), o("c", 3, p("sneakers", "white", { removed: true }))];
  expect(outfitsUsing(mine, list, [mine]).map((x) => x.id)).toEqual(["a"]);
});
