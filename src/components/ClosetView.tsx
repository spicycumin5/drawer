"use client";
import { ImagePlus, Plus } from "lucide-react";
import { useEffect } from "react";
import { outfitsUsing } from "@/lib/closet";
import type { ClosetItem, Outfit } from "@/lib/types";
import { Photo } from "./Photo";
import { PieceForm } from "./PieceForm";
import { Wall } from "./PiecesView";

/** What the person owns, with a panel for the chosen item. */
export function ClosetView({ closet, outfits, selected, reading, onSelect, onChange, onRemove, onAddByHand, onAddPhotos, onOpenOutfit }: {
  closet: ClosetItem[];
  outfits: Outfit[];
  selected: string | null;
  reading: string | null;
  onSelect: (id: string | null) => void;
  onChange: (id: string, change: Partial<ClosetItem>) => void;
  onRemove: (item: ClosetItem) => void;
  onAddByHand: () => void;
  onAddPhotos: () => void;
  onOpenOutfit: (outfitId: string) => void;
}) {
  const item = closet.find((i) => i.id === selected);
  const used = item ? outfitsUsing(item, outfits, closet) : [];

  useEffect(() => {
    if (!item) return;
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, select, textarea")) return;
      if (e.key === "Escape") onSelect(null);
      if (e.key === "Delete" || e.key === "Backspace") onRemove(item);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [item, onSelect, onRemove]);

  const byHand = <button type="button" className="button" onClick={onAddByHand}><Plus />Add by hand</button>;
  return (
    <div className="closet" data-open={!!item}>
      <div className="closet-main">
        {reading && <p className="closet-reading" role="status">{reading}<span className="bar" aria-hidden /></p>}
        {closet.length ? (
          <Wall
            label="Your closet" action={byHand}
            items={closet.map((i) => ({ id: i.id, facts: i, lit: i.id === selected, onClick: () => onSelect(i.id === selected ? null : i.id) }))}
          />
        ) : (
          <div className="message">
            <h2>Hang up what you already own</h2>
            <p>Add photos of your clothes, on or off, and each piece is cut out for you. Or open an outfit and press I own this on a piece.</p>
            <div className="actions">
              <button type="button" className="button primary" onClick={onAddPhotos}><ImagePlus />Add photos</button>
              {byHand}
            </div>
          </div>
        )}
      </div>
      {item && (
        <aside className="panel" aria-label="Closet piece">
          <div className="panel-scroll">
            {item.cutout && <div className="item-picture"><Photo key={item.id} picture={item.cutout} alt="" /></div>}
            <PieceForm
              key={item.id} piece={item} removeLabel="Remove from closet" onBack={() => onSelect(null)}
              onRemove={() => onRemove(item)} onChange={(change) => onChange(item.id, change)}
            >
              <section className="used">
                <h3>{used.length ? `In ${used.length} saved ${used.length === 1 ? "outfit" : "outfits"}` : "Not in a saved outfit yet"}</h3>
                {used.length > 0 && (
                  <div className="thumbs">
                    {used.map((o, i) => (
                      <button key={o.id} type="button" aria-label={`Open outfit ${i + 1}`} onClick={() => onOpenOutfit(o.id)}><Photo picture={o.image} alt="" /></button>
                    ))}
                  </div>
                )}
              </section>
            </PieceForm>
          </div>
        </aside>
      )}
    </div>
  );
}
