"use client";
import type { PieceFacts, Picture } from "@/lib/types";
import { Photo } from "./Photo";

export const nameOf = (p: PieceFacts) => `${p.colorName} ${p.type}`;

/** A cut-out garment lying directly on the table, with its name underneath. */
export function Garment({ piece, height, lit, onClick, onHover }: {
  piece: PieceFacts & { cutout?: Picture | null };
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
      {piece.cutout ? <Photo picture={piece.cutout} alt="" /> : <span className="cloth" style={{ background: piece.hex }} />}
      <span className="garment-name">{nameOf(piece)}</span>
    </button>
  );
}
