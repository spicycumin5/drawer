"use client";
import type { ReactNode } from "react";
import { heightOf } from "@/lib/board";
import type { Outfit, PieceFacts, Picture } from "@/lib/types";
import { titles, useFilters } from "./Filters";
import { Garment } from "./Garment";

type Shown = { id: string; facts: PieceFacts & { cutout?: Picture | null }; lit?: boolean; onClick: () => void };

/** Garments laid out by kind, with filters above. */
export function Wall({ items, label, action }: { items: Shown[]; label: string; action?: ReactNode }) {
  const { shown, groups, kinds, strip } = useFilters(items, (x) => x.facts);
  return (
    <section className="table" aria-label={label}>
      <div className="filters">
        <div className="filter-row">{kinds}{action}</div>
        {strip}
      </div>
      {groups.map((g) => {
        const mine = shown.filter((x) => x.facts.group === g);
        return mine.length > 0 && (
          <section key={g} className="kind" aria-labelledby={`kind-${g}`}>
            <h2 id={`kind-${g}`}>{titles[g] ?? g}</h2>
            <div className="spread">
              {mine.map((x) => (
                <Garment key={x.id} piece={x.facts} height={Math.max(20, heightOf(g))} lit={x.lit} onClick={x.onClick} />
              ))}
            </div>
          </section>
        );
      })}
    </section>
  );
}

/** Every piece from every photo. */
export function PiecesView({ outfits, onOpen }: {
  outfits: Outfit[];
  onOpen: (outfitId: string, pieceId: string) => void;
}) {
  const items = outfits.flatMap((o) =>
    o.pieces.filter((p) => !p.removed).map((p) => ({ id: p.id, facts: p, onClick: () => onOpen(o.id, p.id) })));
  if (!items.length)
    return (
      <section className="table">
        <div className="message">
          <h2>No pieces yet</h2>
          <p>They appear here as soon as a photo has been read.</p>
        </div>
      </section>
    );
  return <Wall items={items} label="All pieces" />;
}
