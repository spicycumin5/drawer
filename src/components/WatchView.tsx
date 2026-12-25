"use client";
import { useState } from "react";
import { watchList, type Spotted, type Wanted } from "@/lib/closet";
import type { ClosetItem, Outfit } from "@/lib/types";
import { useFilters } from "./Filters";
import { nameOf } from "./Garment";
import type { OwnActions } from "./Ownership";
import { Photo } from "./Photo";

const THUMBS = 5;

/** Pieces to look out for, most used first. */
export function WatchView({ outfits, closet, own, onSkip, onOpen }: {
  outfits: Outfit[];
  closet: ClosetItem[];
  own: OwnActions;
  onSkip: (wanted: Wanted, skipped: boolean) => void;
  onOpen: (outfitId: string, pieceId: string) => void;
}) {
  const [showSkipped, setShowSkipped] = useState(false);
  const skipped = watchList(outfits, closet, true);
  const seeing = showSkipped && skipped.length > 0;
  const { shown, kinds } = useFilters(seeing ? skipped : watchList(outfits, closet), (w) => w.piece);
  const imageOf = new Map(outfits.map((o) => [o.id, o.image]));
  const toggle = skipped.length > 0 && (
    <button type="button" className="text" onClick={() => setShowSkipped(!seeing)}>
      {seeing ? "Back to the watch list" : `${skipped.length} skipped`}
    </button>
  );

  if (!shown.length)
    return (
      <section className="table">
        <div className="message">
          <h2>Nothing to look out for</h2>
          <p>Pieces from your saved outfits that you don&rsquo;t own yet are listed here, with the most used first.</p>
          {toggle}
        </div>
      </section>
    );

  return (
    <section className="table" aria-label={seeing ? "Skipped pieces" : "Watch list"}>
      <div className="filters"><div className="filter-row">{kinds}{toggle}</div></div>
      <ol className="watch">
        {shown.map((w) => {
          // One photo per outfit, even if the piece appears in it twice.
          const spots = [...new Map(w.spotted.map((s): [string, Spotted] => [s.outfitId, s])).values()];
          return (
            <li key={w.key}>
              <div className="watch-picture">
                {w.piece.cutout ? <Photo picture={w.piece.cutout} alt="" /> : <span className="cloth" style={{ background: w.piece.hex }} />}
              </div>
              <div className="watch-text">
                <h2>{nameOf(w.piece)}</h2>
                <p>In {w.outfits} {w.outfits === 1 ? "outfit" : "outfits"}{w.piece.pattern !== "solid" && `, ${w.piece.pattern}`}</p>
                {w.piece.note && <p className="note">{w.piece.note}</p>}
                {w.similar && !seeing && (
                  <p className="watch-similar">
                    You have {nameOf(w.similar)}
                    <button type="button" className="text" onClick={() => own.same(w.spotted, w.similar!)}>Same piece</button>
                  </p>
                )}
              </div>
              <div className="thumbs">
                {spots.slice(0, THUMBS).map((s, i) => (
                  <button key={s.outfitId} type="button" aria-label={`Open outfit ${i + 1} with ${nameOf(w.piece)}`} onClick={() => onOpen(s.outfitId, s.pieceId)}>
                    <Photo picture={imageOf.get(s.outfitId)!} alt="" />
                  </button>
                ))}
                {spots.length > THUMBS && <span>+{spots.length - THUMBS}</span>}
              </div>
              <div className="actions">
                {seeing ? (
                  <button type="button" className="button" onClick={() => onSkip(w, false)}>Put back</button>
                ) : (
                  <>
                    <button type="button" className="button" onClick={() => own.add(w.spotted, w.piece)}>I own this</button>
                    <button type="button" className="text" onClick={() => onSkip(w, true)}>Skip</button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
