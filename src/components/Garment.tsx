"use client";
import type { Piece } from "@/lib/types";
import { Photo } from "./Photo";

export const nameOf = (p: Piece) => `${p.colorName} ${p.type}`;

/** A cut-out garment lying directly on the table, with its name underneath. */
export function Garment({ piece, height, lit, onClick, onHover }: {
  piece: Piece;
  height: number;
  lit?: boolean;
  onClick: () => void;
  onHover?: (on: boolean) => void;
}) {
  return (
    <button
      type="button" className="garment" data-lit={lit} aria-pressed={lit}
      style={{ "--h": height } as React.CSSProperties}
      onClick={onClick} onMouseEnter={() => onHover?.(true)} onMouseLeave={() => onHover?.(false)}
    >
      {piece.cutout ? <Photo blob={piece.cutout} alt="" /> : <span className="cloth" style={{ background: piece.hex }} />}
      <span className="garment-name">{nameOf(piece)}</span>
    </button>
  );
}
