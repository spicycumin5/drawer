"use client";
import { Check, ClipboardPaste, ImagePlus, LogOut, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { nextToCheck } from "@/lib/board";
import { blank, toItem, type Wanted } from "@/lib/closet";
import { readClipboard, readTransfer, toImages, type Pasted } from "@/lib/pasted";
import type { Store } from "@/lib/store/types";
import type { ClosetItem, Outfit, Piece } from "@/lib/types";
import { ClosetView } from "./ClosetView";
import { nameOf } from "./Garment";
import { OutfitView } from "./OutfitView";
import type { OwnActions } from "./Ownership";
import { Photo, PictureSource } from "./Photo";
import { PiecesView } from "./PiecesView";
import { useDrawer } from "./useDrawer";
import { WatchView } from "./WatchView";

type View = "photos" | "pieces" | "closet" | "watch";
const tabs: [View, string][] = [["photos", "Outfits"], ["pieces", "Pieces"], ["closet", "Closet"], ["watch", "Watch list"]];

const statusText: Record<Outfit["status"], string> = {
  waiting: "Waiting", reading: "Reading", review: "To check", checked: "Checked", failed: "Not read",
};

export function Workspace({ store, account }: { store: Store; account?: { email: string; signOut: () => void } }) {
  const {
    outfits, closet, loadError, load, progress, closetReading, notice, setNotice, add, addOwned,
    update, remove, restore, read, saveItem, updateItem, removeItem, mark,
  } = useDrawer(store);
  const [item, setItem] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<View>("photos");
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const current = outfits?.find((o) => o.id === chosen) ?? outfits?.[0];
  const toCheck = outfits?.filter((o) => o.status === "review").length ?? 0;

  const unread = outfits?.filter((o) => o.status !== "review" && o.status !== "checked").length ?? 0;

  const open = useCallback((id: string | null, piece: string | null = null) => {
    setChosen(id);
    setSelected(piece);
    setView("photos");
  }, []);

  const pickFiles = useCallback(
    async (files: File[]) => {
      // In the closet, photos are of clothes the person owns.
      if (view === "closet") {
        const id = await addOwned(files);
        if (id) setItem(id);
        return;
      }
      const first = await add(files);
      if (first) open(first);
    },
    [add, addOwned, open, view],
  );

  const take = useCallback(
    async (pasted: Pasted) => {
      try {
        await pickFiles(await toImages(pasted));
      } catch (e) {
        setNotice({ text: e instanceof Error ? e.message : String(e) });
      }
    },
    [pickFiles, setNotice],
  );

  const pasteFromButton = async () => {
    let pasted: Pasted;
    try {
      pasted = await readClipboard();
    } catch {
      return setNotice({ text: "This browser didn't allow access to what you copied. Press Ctrl+V instead." });
    }
    await take(pasted);
  };

  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea")) return;
      e.preventDefault();
      void take(readTransfer(e.clipboardData));
    };
    const over = (e: DragEvent) => { e.preventDefault(); setDragging(true); };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setDragging(false); };
    const drop = (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
      void take(readTransfer(e.dataTransfer));
    };
    window.addEventListener("paste", paste);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("paste", paste);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, [take]);

  // Arrow keys move between photos.
  useEffect(() => {
    if (view !== "photos" || !outfits?.length || !current) return;
    const key = (e: KeyboardEvent) => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!step || (e.target instanceof HTMLElement && e.target.closest("input, select, textarea, summary"))) return;
      const next = outfits[outfits.indexOf(current) + step];
      if (!next) return;
      e.preventDefault();
      open(next.id);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [view, outfits, current, open]);

  useEffect(() => {
    document.querySelector('.rail [aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [current?.id, view]);

  const deletePhoto = (outfit: Outfit) => {
    remove(outfit.id);
    setSelected(null);
    setNotice({ text: "Photo deleted", undo: () => { restore(outfit); open(outfit.id); } });
  };

  const readAgain = (outfit: Outfit) => {
    setSelected(null);
    void read(outfit);
    if (outfit.status === "review" || outfit.status === "checked")
      setNotice({ text: "Reading again, which replaces your edits", undo: () => restore(outfit) });
  };

  const removePiece = useCallback(
    (outfitId: string, piece: Piece) => {
      const set = (removed: boolean) =>
        update(outfitId, (o) => ({ ...o, pieces: o.pieces.map((p) => (p.id === piece.id ? { ...p, removed } : p)) }));
      set(true);
      setSelected(null);
      setNotice({ text: `Removed ${nameOf(piece)}`, undo: () => set(false) });
    },
    [setNotice, update],
  );
  const currentId = current?.id;
  const removeFromCurrent = useCallback(
    (piece: Piece) => { if (currentId) removePiece(currentId, piece); },
    [currentId, removePiece],
  );

  const showItem = useCallback((id: string) => {
    setItem(id);
    setView("closet");
  }, []);

  const own: OwnActions = useMemo(() => ({
    add: (spots, piece) => {
      const made = toItem(piece);
      saveItem(made);
      const undoMark = mark(spots, { closetId: made.id, skipped: false });
      setNotice({ text: `${nameOf(piece)} is in your closet`, undo: () => { undoMark(); removeItem(made.id); } });
    },
    same: (spots, it) => {
      const undo = mark(spots, { closetId: it.id, skipped: false });
      setNotice({ text: `Matched to your ${nameOf(it)}`, undo });
    },
    notSame: (spot, piece, it) => {
      const undo = mark([spot], { closetId: undefined, notSame: [...(piece.notSame ?? []), it.id] });
      setNotice({ text: `Not matched to your ${nameOf(it)}`, undo });
    },
    show: showItem,
  }), [mark, removeItem, saveItem, setNotice, showItem]);

  const skip = (w: Wanted, skipped: boolean) => {
    const undo = mark(w.spotted, { skipped });
    setNotice({ text: skipped ? `Skipped ${nameOf(w.piece)}` : `${nameOf(w.piece)} is back on the watch list`, undo });
  };

  const removeOwned = useCallback((it: ClosetItem) => {
    removeItem(it.id);
    setItem(null);
    setNotice({ text: `Removed ${nameOf(it)} from your closet`, undo: () => { saveItem(it); setItem(it.id); } });
  }, [removeItem, saveItem, setNotice]);

  const addByHand = () => {
    const made = toItem(blank);
    saveItem(made);
    setItem(made.id);
  };

  const approve = (outfit: Outfit) => {
    const next = nextToCheck(outfits ?? [], outfit.id);
    update(outfit.id, (o) => ({ ...o, status: "checked" }));
    if (next) open(next);
    else {
      setSelected(null);
      setNotice({ text: unread ? "Checked. Others are still being read" : "All photos are checked" });
    }
  };

  return (
    <PictureSource value={store.picture}>
    <div className="app">
      <header className="top">
        <h1>Drawer</h1>
        {outfits && (
          <nav className="tabs" aria-label="View">
            {tabs.map(([v, name]) => (
              <button key={v} type="button" aria-current={view === v ? "page" : undefined} onClick={() => { setView(v); if (!notice?.action) setNotice(null); }}>{name}</button>
            ))}
          </nav>
        )}
        <div className="top-actions">
          <button type="button" className="button" onClick={pasteFromButton}><ClipboardPaste />Paste</button>
          <button type="button" className="button primary" onClick={() => input.current?.click()}><ImagePlus />{view === "closet" ? "Add clothes" : "Add photos"}</button>
          {account && (
            <button type="button" className="icon" aria-label={`Sign out ${account.email}`} title={`Sign out ${account.email}`} onClick={account.signOut}><LogOut /></button>
          )}
        </div>
        <input
          ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
          onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; void pickFiles(files); }}
        />
      </header>

      {!outfits && (
        <main className="full">
          {loadError ? (
            <div className="message" role="alert">
              <h2>Your outfits couldn&rsquo;t be opened</h2>
              <p>{loadError}</p>
              <button type="button" className="button primary" onClick={() => void load()}>Try again</button>
            </div>
          ) : <p className="opening" role="status">Opening your drawer</p>}
        </main>
      )}

      {outfits?.length === 0 && view === "photos" && (
        <main className="start">
          <div className="start-drop">
            <h2>Lay out an outfit you&nbsp;love</h2>
            <p>Drop a photo here, or copy one from Pinterest and press <kbd>Ctrl</kbd> <kbd>V</kbd>. Drawer cuts out each piece so you can see what the look is made of.</p>
            <button type="button" className="button primary" onClick={() => input.current?.click()}><ImagePlus />Add photos</button>
            <p className="fine">{account ? "Photos are read on this computer." : "Photos you add are sent to Claude, using your own plan, to name each piece. They are saved only in this browser."} The first one takes longer while the cutting tool downloads.</p>
          </div>
        </main>
      )}

      {outfits && view === "pieces" && <main className="full"><PiecesView outfits={outfits} onOpen={open} /></main>}
      {outfits && view === "watch" && (
        <main className="full"><WatchView outfits={outfits} closet={closet} own={own} onSkip={skip} onOpen={open} /></main>
      )}
      {outfits && view === "closet" && (
        <main className="full">
          <ClosetView
            closet={closet} outfits={outfits} selected={item} reading={closetReading} onSelect={setItem}
            onChange={updateItem} onRemove={removeOwned} onAddByHand={addByHand}
            onAddPhotos={() => input.current?.click()} onOpenOutfit={open}
          />
        </main>
      )}

      {!!outfits?.length && view === "photos" && current && (
        <main className="desk">
          <nav className="rail" aria-label="Photos">
            <p>{toCheck ? `${toCheck} to check` : unread ? `${unread} to read` : "All checked"}</p>
            {outfits.map((o, i) => (
              <button
                key={o.id} type="button" aria-current={o.id === current.id} data-status={o.status}
                aria-label={`Photo ${i + 1}, ${statusText[o.status]}`} onClick={() => open(o.id)}
              >
                <Photo picture={o.image} alt="" />
                {o.status === "checked" && <span className="done"><Check /></span>}
                {(o.status === "reading" || o.status === "waiting" || o.status === "failed") && <span className="state">{statusText[o.status]}</span>}
              </button>
            ))}
          </nav>
          <OutfitView
            key={current.id} outfit={current} outfits={outfits} closet={closet} own={own} message={progress[current.id]}
            selected={selected} onSelect={setSelected} onUpdate={(c) => update(current.id, c)}
            onRemovePiece={removeFromCurrent} onDelete={() => deletePhoto(current)}
            onRead={() => readAgain(current)} onApprove={() => approve(current)}
          />
        </main>
      )}

      {notice && (
        <div className="toast" role="status" key={notice.text}>
          <span>{notice.text}</span>
          {notice.undo && <button type="button" onClick={() => { notice.undo?.(); setNotice(null); }}>Undo</button>}
          {notice.action && <button type="button" onClick={() => { setNotice(null); notice.action?.run(); }}>{notice.action.label}</button>}
          <button type="button" className="icon" aria-label="Dismiss" onClick={() => setNotice(null)}><X /></button>
        </div>
      )}
      {dragging && <div className="dropping" aria-hidden><span>{view === "closet" ? "Drop to add to your closet" : "Drop to add"}</span></div>}
    </div>
    </PictureSource>
  );
}
