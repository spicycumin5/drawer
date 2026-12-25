"use client";
import { useState } from "react";
import { heightOf, palette } from "@/lib/board";
import type { Outfit } from "@/lib/types";
import { typesByGroup } from "@/lib/vision/taxonomy";
import { Garment } from "./Garment";

const titles: Record<string, string> = {
  top: "Tops", outerwear: "Jackets and coats", pants: "Pants", shorts: "Shorts", skirt: "Skirts",
  dress: "Dresses and jumpsuits", shoes: "Shoes", bag: "Bags", glasses: "Glasses", hat: "Hats",
  "hair accessory": "Hair accessories", tie: "Ties", gloves: "Gloves", watch: "Watches", belt: "Belts",
  legwear: "Socks and tights", scarf: "Scarves", jewelry: "Jewelry", umbrella: "Umbrellas",
};

/** Every piece from every photo, on one table, filtered by kind or color. */
export function PiecesView({ outfits, onOpen }: {
  outfits: Outfit[];
  onOpen: (outfitId: string, pieceId: string) => void;
}) {
  const [group, setGroup] = useState<string | null>(null);
  const [color, setColor] = useState<string | null>(null);
  const all = outfits.flatMap((o) => o.pieces.filter((p) => !p.removed).map((piece) => ({ piece, outfitId: o.id })));
  const groups = Object.keys(typesByGroup).filter((g) => all.some((x) => x.piece.group === g));
  const inGroup = all.filter((x) => !group || x.piece.group === group);
  const colors = palette(inGroup.map((x) => x.piece));
  // A color can vanish when the kind changes; then it simply stops filtering.
  const activeColor = colors.some((c) => c.name === color) ? color : null;
  const shown = inGroup.filter((x) => !activeColor || x.piece.colorName === activeColor);

  if (!all.length)
    return (
      <section className="table">
        <div className="message">
          <h2>No pieces yet</h2>
          <p>They appear here as soon as a photo has been read.</p>
        </div>
      </section>
    );

  return (
    <section className="table" aria-label="All pieces">
      <div className="filters">
        <div className="chips" role="group" aria-label="Kind">
          <button type="button" className="chip" aria-pressed={!group} onClick={() => setGroup(null)}>Everything <small>{all.length}</small></button>
          {groups.map((g) => (
            <button key={g} type="button" className="chip" aria-pressed={group === g} onClick={() => setGroup(group === g ? null : g)}>
              {titles[g] ?? g} <small>{all.filter((x) => x.piece.group === g).length}</small>
            </button>
          ))}
        </div>
        <div className="palette" role="group" aria-label="Color">
          {colors.map((c) => (
            <button
              key={c.name} type="button" aria-pressed={activeColor === c.name} data-dim={!!activeColor && activeColor !== c.name}
              aria-label={`${c.name}, ${c.count} ${c.count === 1 ? "piece" : "pieces"}`} title={`${c.name}, ${c.count}`}
              style={{ background: c.hex, flexGrow: c.count }} onClick={() => setColor(activeColor === c.name ? null : c.name)}
            />
          ))}
        </div>
        <p className="palette-note">
          {activeColor
            ? <>Showing {activeColor} <button type="button" className="text" onClick={() => setColor(null)}>Show all colors</button></>
            : `${colors.length} colors, sized by how many pieces use them`}
        </p>
      </div>
      {groups.map((g) => {
        const mine = shown.filter((x) => x.piece.group === g);
        return mine.length > 0 && (
          <section key={g} className="kind" aria-labelledby={`kind-${g}`}>
            <h2 id={`kind-${g}`}>{titles[g] ?? g}</h2>
            <div className="spread">
              {mine.map(({ piece, outfitId }) => (
                <Garment key={piece.id} piece={piece} height={Math.max(20, heightOf(g))} onClick={() => onOpen(outfitId, piece.id)} />
              ))}
            </div>
          </section>
        );
      })}
    </section>
  );
}
