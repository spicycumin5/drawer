import type { ClosetItem, Outfit, Piece, PieceFacts } from "./types";

const families: Record<string, string[]> = {
  black: ["black", "charcoal"],
  grey: ["grey", "light grey"],
  white: ["white", "cream"],
  beige: ["beige", "tan", "khaki"],
  brown: ["brown", "dark brown"],
  green: ["green", "dark green", "olive", "sage"],
  teal: ["teal"],
  navy: ["navy"],
  blue: ["blue", "denim", "light blue"],
  purple: ["purple", "lavender"],
  red: ["red", "burgundy"],
  pink: ["pink", "hot pink", "coral"],
  orange: ["orange"],
  yellow: ["yellow", "mustard"],
};
const familyByColor = new Map(Object.entries(families).flatMap(([f, cs]) => cs.map((c) => [c, f] as const)));
export const familyOf = (color: string) => familyByColor.get(color) ?? color;

/** Pieces that would do the same job in an outfit, such as two pairs of white sneakers. */
const sameKind = (a: PieceFacts, b: PieceFacts) =>
  a.type === b.type && familyOf(a.colorName) === familyOf(b.colorName) && a.pattern === b.pattern;

/** Close enough to ask about: the same garment in another pattern, or its neighbor in the same color. */
const similar = (a: PieceFacts, b: PieceFacts) =>
  a.group === b.group && familyOf(a.colorName) === familyOf(b.colorName);

export type Match = { kind: "owned" | "similar"; item: ClosetItem } | null;

/** Whether the closet already covers a piece. What the person said always wins. */
export function matchInCloset(piece: Piece, closet: ClosetItem[]): Match {
  const said = closet.find((i) => i.id === piece.closetId);
  if (said) return { kind: "owned", item: said };
  const open = closet.filter((i) => !piece.notSame?.includes(i.id));
  const same = open.find((i) => sameKind(piece, i));
  if (same) return { kind: "owned", item: same };
  const near = open.find((i) => similar(piece, i) && i.type === piece.type) ?? open.find((i) => similar(piece, i));
  return near ? { kind: "similar", item: near } : null;
}

export type Spotted = { outfitId: string; pieceId: string };
export type Wanted = {
  key: string;
  piece: Piece; // the clearest example
  spotted: Spotted[];
  outfits: number;
  similar: ClosetItem | null;
};

const keyOf = (p: PieceFacts) => `${p.type}|${familyOf(p.colorName)}|${p.pattern}`;

/** The bigger a piece is in its photo, the better it shows what to look for. */
const clarity = (p: Piece) => (p.cutout ? 1 + (p.box ? p.box.w * p.box.h : 0) : 0);

/**
 * Pieces from saved outfits that aren't in the closet, merged and ranked by how many outfits use them.
 * Skipping a piece skips its lookalikes too, including ones saved later. Pass `skipped` to list those instead.
 */
export function watchList(outfits: Outfit[], closet: ClosetItem[], skipped = false): Wanted[] {
  const skips = new Set(outfits.flatMap((o) => o.pieces.filter((p) => p.skipped && !p.removed).map(keyOf)));
  const found = new Map<string, Wanted & { latest: number }>();
  for (const o of outfits)
    for (const piece of o.pieces) {
      const key = keyOf(piece);
      if (piece.removed || skips.has(key) !== skipped) continue;
      const match = matchInCloset(piece, closet);
      if (match?.kind === "owned") continue;
      const spot = { outfitId: o.id, pieceId: piece.id };
      const w = found.get(key);
      if (!w) {
        found.set(key, { key, piece, spotted: [spot], outfits: 1, similar: match?.item ?? null, latest: o.createdAt });
        continue;
      }
      if (!w.spotted.some((s) => s.outfitId === o.id)) w.outfits++;
      w.spotted.push(spot);
      w.similar ??= match?.item ?? null;
      w.latest = Math.max(w.latest, o.createdAt);
      if (clarity(piece) > clarity(w.piece)) w.piece = piece;
    }
  return [...found.values()]
    .sort((a, b) => b.outfits - a.outfits || b.latest - a.latest || a.key.localeCompare(b.key))
    .map(({ key, piece, spotted, outfits: n, similar: s }) => ({ key, piece, spotted, outfits: n, similar: s }));
}

/** Saved outfits that use something from the closet. */
export const outfitsUsing = (item: ClosetItem, outfits: Outfit[], closet: ClosetItem[]) =>
  outfits.filter((o) =>
    o.pieces.some((p) => {
      if (p.removed) return false;
      const m = matchInCloset(p, closet);
      return m?.kind === "owned" && m.item.id === item.id;
    }),
  );

/** A starting point for something added by hand. */
export const blank: PieceFacts = {
  group: "top", type: "t-shirt", pattern: "solid", style: "casual", hex: "#f6f6f5", colorName: "white",
};

export function toItem(from: PieceFacts & { material?: string; note?: string; cutout?: ClosetItem["cutout"] }): ClosetItem {
  const { group, type, pattern, style, hex, colorName, material = "", note, cutout = null } = from;
  return { id: crypto.randomUUID(), createdAt: Date.now(), group, type, pattern, style, hex, colorName, material, note, cutout };
}
