"use client";
import { Check } from "lucide-react";
import type { Match, Spotted } from "@/lib/closet";
import type { ClosetItem, Piece } from "@/lib/types";
import { nameOf } from "./Garment";
import { Photo } from "./Photo";

export type OwnActions = {
  add: (spots: Spotted[], piece: Piece) => void;
  same: (spots: Spotted[], item: ClosetItem) => void;
  notSame: (spot: Spotted, piece: Piece, item: ClosetItem) => void;
  show: (itemId: string) => void;
};

/** Says whether a piece is in the closet, and lets the person correct that. */
export function Ownership({ spot, piece, match, actions }: {
  spot: Spotted;
  piece: Piece;
  match: Match;
  actions: OwnActions;
}) {
  if (!match)
    return <button type="button" className="button wide" onClick={() => actions.add([spot], piece)}>I own this</button>;
  const { item, kind } = match;
  return (
    <div className="own">
      <button type="button" className="own-item" onClick={() => actions.show(item.id)}>
        {item.cutout ? <Photo picture={item.cutout} alt="" /> : <span className="cloth" style={{ background: item.hex }} />}
        <span>
          {kind === "owned" ? <strong><Check />In your closet</strong> : <strong>You have something similar</strong>}
          <small>{nameOf(item)}</small>
        </span>
      </button>
      <div className="own-actions">
        {kind === "similar" && <button type="button" className="button" onClick={() => actions.same([spot], item)}>Same piece</button>}
        {kind === "similar" && <button type="button" className="button" onClick={() => actions.add([spot], piece)}>I own this too</button>}
        <button type="button" className="text" onClick={() => actions.notSame(spot, piece, item)}>Not the same</button>
      </div>
    </div>
  );
}
