"use client";
import { Check, ClipboardPaste, ImagePlus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { nextToCheck } from "@/lib/board";
import { readClipboard, readTransfer, toImages, type Pasted } from "@/lib/pasted";
import type { Outfit, Piece } from "@/lib/types";
import { nameOf } from "./Garment";
import { OutfitView } from "./OutfitView";
import { Photo } from "./Photo";
import { PiecesView } from "./PiecesView";
import { useOutfits } from "./useOutfits";

const statusText: Record<Outfit["status"], string> = {
  waiting: "Waiting", reading: "Reading", review: "To check", checked: "Checked", failed: "Not read",
};

export function Workspace() {
  const { outfits, progress, notice, setNotice, add, update, remove, restore, read } = useOutfits();
  const [chosen, setChosen] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<"photos" | "pieces">("photos");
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
      const first = await add(files);
      if (first) open(first);
    },
    [add, open],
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
      if (!step || (e.target instanceof HTMLElement && e.target.closest("input, select, summary"))) return;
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
    <div className="app">
      <header className="top">
        <h1>Drawer</h1>
        {!!outfits?.length && (
          <nav className="tabs" aria-label="View">
            <button type="button" aria-current={view === "photos" ? "page" : undefined} onClick={() => setView("photos")}>Outfits</button>
            <button type="button" aria-current={view === "pieces" ? "page" : undefined} onClick={() => setView("pieces")}>Pieces</button>
          </nav>
        )}
        <div className="top-actions">
          <button type="button" className="button" onClick={pasteFromButton}><ClipboardPaste />Paste</button>
          <button type="button" className="button primary" onClick={() => input.current?.click()}><ImagePlus />Add photos</button>
        </div>
        <input
          ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
          onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; void pickFiles(files); }}
        />
      </header>

      {outfits?.length === 0 && (
        <main className="start">
          <div className="start-drop">
            <h2>Lay out an outfit you&nbsp;love</h2>
            <p>Drop a photo here, or copy one from Pinterest and press <kbd>Ctrl</kbd> <kbd>V</kbd>. Drawer cuts out each piece so you can see what the look is made of.</p>
            <button type="button" className="button primary" onClick={() => input.current?.click()}><ImagePlus />Add photos</button>
            <p className="fine">Photos are read on this computer. The first one takes a few minutes while about 210 MB downloads.</p>
          </div>
        </main>
      )}

      {!!outfits?.length && view === "pieces" && <main className="full"><PiecesView outfits={outfits} onOpen={open} /></main>}

      {!!outfits?.length && view === "photos" && current && (
        <main className="desk">
          <nav className="rail" aria-label="Photos">
            <p>{toCheck ? `${toCheck} to check` : unread ? `${unread} to read` : "All checked"}</p>
            {outfits.map((o, i) => (
              <button
                key={o.id} type="button" aria-current={o.id === current.id} data-status={o.status}
                aria-label={`Photo ${i + 1}, ${statusText[o.status]}`} onClick={() => open(o.id)}
              >
                <Photo blob={o.image} alt="" />
                {o.status === "checked" && <span className="done"><Check /></span>}
                {(o.status === "reading" || o.status === "waiting" || o.status === "failed") && <span className="state">{statusText[o.status]}</span>}
              </button>
            ))}
          </nav>
          <OutfitView
            key={current.id} outfit={current} outfits={outfits} message={progress[current.id]}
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
          <button type="button" className="icon" aria-label="Dismiss" onClick={() => setNotice(null)}><X /></button>
        </div>
      )}
      {dragging && <div className="dropping" aria-hidden><span>Drop to add</span></div>}
    </div>
  );
}
