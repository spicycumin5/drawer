"use client";
import { Check, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { accuracy } from "@/lib/accuracy";
import { arrange, type Placed } from "@/lib/board";
import { blank, matchInCloset } from "@/lib/closet";
import type { ClosetItem, Outfit, Piece } from "@/lib/types";
import { Garment, nameOf } from "./Garment";
import { Ownership, type OwnActions } from "./Ownership";
import { Photo } from "./Photo";
import { PieceForm } from "./PieceForm";

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest("input, select, textarea");

function Accuracy({ outfits, by = "device" }: { outfits: Outfit[]; by: Outfit["reader"] }) {
  // Each reader is scored on its own photos.
  const a = accuracy(outfits.filter((o) => (o.reader ?? "device") === by));
  if (!a.photos) return null;
  const rows = [["Type", a.type], ["Color", a.color], ["Pattern", a.pattern], ["Style", a.style]] as const;
  return (
    <details className="accuracy">
      <summary>{by === "claude" ? "Claude\u2019s accuracy" : "This PC\u2019s accuracy"}</summary>
      <p>
        {a.photos} checked {a.photos === 1 ? "photo" : "photos"}, {a.suggested} pieces found.
        {" "}{a.wrong} weren&rsquo;t there and {a.missed} {a.missed === 1 ? "was" : "were"} missed.
      </p>
      <dl>{rows.map(([name, n]) => <div key={name}><dt>{name}</dt><dd>{n} of {a.real} right</dd></div>)}</dl>
    </details>
  );
}

export function OutfitView({ outfit, outfits, closet, own, message, selected, onSelect, onUpdate, onRemovePiece, onDelete, onRead, onApprove }: {
  outfit: Outfit;
  outfits: Outfit[];
  closet: ClosetItem[];
  own: OwnActions;
  message?: string;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onUpdate: (change: (o: Outfit) => Outfit) => void;
  onRemovePiece: (piece: Piece) => void;
  onDelete: () => void;
  onRead: () => void;
  onApprove: () => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const pieces = outfit.pieces.filter((p) => !p.removed);
  const piece = pieces.find((p) => p.id === selected);
  const busy = outfit.status === "waiting" || outfit.status === "reading";
  const ready = outfit.status === "review" || outfit.status === "checked";
  const lit = hover ?? piece?.id;
  const layout = arrange(pieces);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      if (e.key === "Escape") onSelect(null);
      if ((e.key === "Delete" || e.key === "Backspace") && piece) onRemovePiece(piece);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onSelect, onRemovePiece, piece]);

  const addPiece = () => {
    const id = crypto.randomUUID();
    onUpdate((o) => ({
      ...o,
      pieces: [...o.pieces, {
        ...blank, id, box: null, cutout: null, style: pieces[0]?.style ?? blank.style, material: "", suggested: null, removed: false,
      }],
    }));
    onSelect(id);
  };

  const column = (name: string, list: Placed[]) =>
    list.length > 0 && (
      <div className={`column ${name}`}>
        {list.map(({ piece: p, height }) => (
          <Garment
            key={p.id} piece={p} height={height} lit={lit === p.id}
            onClick={() => onSelect(selected === p.id ? null : p.id)} onHover={(on) => setHover(on ? p.id : null)}
          />
        ))}
      </div>
    );

  return (
    <>
      <section className="board" aria-label="Outfit laid out">
        {ready && pieces.length > 0 && (
          <div className="lay">
            {column("side", layout.side)}
            {column("body", layout.main)}
            {column("small", layout.small)}
          </div>
        )}
        {ready && !pieces.length && (
          <div className="message">
            <h2>No clothes found in this photo</h2>
            <p>A photo with the whole outfit in view works best. You can also add pieces by hand.</p>
            <button type="button" className="button" onClick={addPiece}><Plus />Add a piece</button>
          </div>
        )}
        {busy && (
          <div className="reading">
            <Photo picture={outfit.image} alt="" />
            <p role="status">{message ?? "Waiting for the photos before it"}</p>
            <span className="bar" aria-hidden />
          </div>
        )}
        {outfit.status === "failed" && (
          <div className="message" role="alert">
            <h2>This photo couldn&rsquo;t be read</h2>
            <p>{outfit.error} Check your connection, then try again.</p>
            <button type="button" className="button primary" onClick={onRead}>Try again</button>
          </div>
        )}
      </section>

      <aside className="panel" aria-label="Details">
        <div className="panel-scroll">
          <div className="photo" data-small={!!piece} style={{ "--ratio": outfit.width / outfit.height } as React.CSSProperties}>
            <Photo picture={outfit.image} alt="Original outfit photo" />
            {pieces.map((p) => p.box && (
              <button
                key={p.id} type="button" className="spot" data-lit={lit === p.id} tabIndex={-1} aria-label={nameOf(p)}
                style={{ left: `${p.box.x * 100}%`, top: `${p.box.y * 100}%`, width: `${p.box.w * 100}%`, height: `${p.box.h * 100}%`, zIndex: Math.round(100 - p.box.w * p.box.h * 99) }}
                onClick={() => onSelect(p.id)} onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)}
              />
            ))}
          </div>

          {piece ? (
            <PieceForm
              key={piece.id} piece={piece} onBack={() => onSelect(null)} onRemove={() => onRemovePiece(piece)}
              onChange={(next) => onUpdate((o) => ({ ...o, pieces: o.pieces.map((p) => (p.id === piece.id ? { ...p, ...next } : p)) }))}
            >
              <Ownership spot={{ outfitId: outfit.id, pieceId: piece.id }} piece={piece} match={matchInCloset(piece, closet)} actions={own} />
            </PieceForm>
          ) : (
            <>
              {ready && (
                <ul className="list">
                  {pieces.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button" className="row" data-lit={lit === p.id} onClick={() => onSelect(p.id)}
                        onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)}
                      >
                        <i style={{ background: p.hex }} />
                        <span>{nameOf(p)}</span>
                        <small>{[p.pattern !== "solid" && p.pattern, p.material, matchInCloset(p, closet)?.kind === "owned" && "owned"].filter(Boolean).join(", ")}</small>
                      </button>
                    </li>
                  ))}
                  <li><button type="button" className="row add" onClick={addPiece}><Plus /><span>Add a missed piece</span></button></li>
                </ul>
              )}
              <div className="photo-actions">
                <button type="button" className="text" disabled={busy} onClick={onRead}><RotateCcw />Read again</button>
                <button type="button" className="text" onClick={onDelete}><Trash2 />Delete photo</button>
              </div>
              {ready && outfit.readerNote && <p className="reader-note">{outfit.readerNote}, so this PC read the photo. You can read it again later.</p>}
              <Accuracy outfits={outfits} by={outfit.reader} />
            </>
          )}
        </div>
        {ready && (
          <div className="panel-foot">
            {outfit.status === "review" ? (
              <button type="button" className="button primary wide" onClick={onApprove}>Looks right</button>
            ) : (
              <p role="status"><Check />Checked, and edits save as you go</p>
            )}
          </div>
        )}
      </aside>
    </>
  );
}
