import type { Outfit, Piece, PieceFacts } from "./types";

/** Share of the board's height each kind of piece gets, so a coat looks bigger than a belt. */
const heights: Record<string, number> = {
  dress: 64, outerwear: 44, top: 34, pants: 48, skirt: 36, shorts: 26, shoes: 15, bag: 24,
  hat: 14, scarf: 28, tie: 28, legwear: 26, umbrella: 28, glasses: 8, gloves: 12, watch: 10,
  belt: 8, jewelry: 10, "hair accessory": 10,
};
export const heightOf = (group: string) => heights[group] ?? 16;

const ROOM = 84; // leaves space for names under the pieces
const BODY = ["top", "dress", "pants", "skirt", "shorts", "shoes"];

export type Placed = { piece: Piece; height: number };
export type Layout = { side: Placed[]; main: Placed[]; small: Placed[] };

/** Lays an outfit out the way it's worn: body down the middle, layers left, extras right. */
export function arrange(pieces: Piece[]): Layout {
  const body = BODY.flatMap((g) => pieces.filter((p) => p.group === g));
  const spareTops = body.filter((p) => p.group === "top").slice(1);
  let main = body.filter((p) => !spareTops.includes(p));
  let side = [...pieces.filter((p) => p.group === "outerwear"), ...spareTops];
  if (!main.some((p) => p.group === "top" || p.group === "dress")) {
    main = [...side.slice(0, 1), ...main];
    side = side.slice(1);
  }
  const small = pieces.filter((p) => !main.includes(p) && !side.includes(p));
  const fit = (list: Piece[]): Placed[] => {
    const total = list.reduce((s, p) => s + heightOf(p.group), 0) + list.length * 4;
    const scale = Math.min(1, ROOM / (total || 1));
    return list.map((piece) => ({ piece, height: +(heightOf(piece.group) * scale).toFixed(1) }));
  };
  return { side: fit(side), main: fit(main), small: fit(small) };
}

export type Swatch = { name: string; hex: string; count: number };

/** Colors across all pieces, most used first, each shown as the shade seen most recently. */
export function palette(pieces: PieceFacts[]): Swatch[] {
  const found = new Map<string, Swatch>();
  for (const p of pieces) {
    const s = found.get(p.colorName);
    if (s) s.count++;
    else found.set(p.colorName, { name: p.colorName, hex: p.hex, count: 1 });
  }
  return [...found.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** The next photo that still needs checking, looking forward first and then from the start. */
export function nextToCheck(outfits: Outfit[], id: string): string | null {
  const at = outfits.findIndex((o) => o.id === id);
  const order = [...outfits.slice(at + 1), ...outfits.slice(0, Math.max(0, at))];
  return order.find((o) => o.status === "review")?.id ?? null;
}
