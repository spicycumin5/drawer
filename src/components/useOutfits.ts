"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { deleteOutfit, loadOutfits, saveOutfit } from "@/lib/store";
import type { Outfit, Piece } from "@/lib/types";
import { readPhoto } from "@/lib/vision/reader";

const MAX_SIDE = 1600;

// Raise this when the photo reader improves.
const READER = 2;

/** Photos read by an older reader are read again, unless someone has already corrected them. */
const canRefresh = (o: Outfit) =>
  o.status === "review" &&
  (o.readBy ?? 0) < READER &&
  o.pieces.every((p) => {
    const s = p.suggested;
    return s && !p.removed && !p.material && p.type === s.type && p.pattern === s.pattern && p.style === s.style && p.hex === s.hex;
  });

/** Shrinks big photos and applies camera rotation. */
async function prepare(file: Blob) {
  const image = await createImageBitmap(file);
  const s = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const width = Math.round(image.width * s);
  const height = Math.round(image.height * s);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  image.close();
  return { image: await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 }), width, height };
}

export type Notice = { text: string; undo?: () => void };

export function useOutfits() {
  const [outfits, setOutfits] = useState<Outfit[] | null>(null);
  const [progress, setProgress] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  // The latest list, so work that finishes later never overwrites newer edits.
  const latest = useRef<Outfit[]>([]);

  // Which read of each photo is current, so an undone one can finish without replacing anything.
  const reads = useRef(new Map<string, number>());

  const show = useCallback((next: Outfit[]) => {
    latest.current = next;
    setOutfits(next);
  }, []);

  const update = useCallback(
    (id: string, change: (o: Outfit) => Outfit) => {
      const old = latest.current.find((o) => o.id === id);
      if (!old) return;
      const next = change(old);
      show(latest.current.map((o) => (o.id === id ? next : o)));
      saveOutfit(next).catch(() => setNotice({ text: "That change couldn't be saved. Your browser storage may be full." }));
    },
    [show],
  );

  const read = useCallback(
    async (outfit: Outfit) => {
      const turn = (reads.current.get(outfit.id) ?? 0) + 1;
      reads.current.set(outfit.id, turn);
      const isCurrent = () => reads.current.get(outfit.id) === turn;
      update(outfit.id, (o) => ({ ...o, status: "reading", error: undefined }));
      try {
        const found = await readPhoto(outfit.image, (m) =>
          setProgress((p) => ({ ...p, [outfit.id]: m })),
        );
        if (!isCurrent()) return;
        const pieces: Piece[] = found.map(({ box, cutout, ...facts }) => ({
          ...facts, box, cutout, id: crypto.randomUUID(), material: "", suggested: facts, removed: false,
        }));
        update(outfit.id, (o) => ({ ...o, status: "review", pieces, readBy: READER }));
      } catch (e) {
        if (!isCurrent()) return;
        update(outfit.id, (o) => ({ ...o, status: "failed", error: e instanceof Error ? e.message : String(e) }));
      }
    },
    [update],
  );

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    loadOutfits().then(
      (saved) => {
        show(saved);
        // Photos left half-read when the page was last closed.
        saved.filter((o) => o.status === "waiting" || o.status === "reading" || canRefresh(o)).forEach(read);
      },
      () => {
        show([]);
        setNotice({ text: "Saved outfits couldn't be opened. Check that this browser allows site storage." });
      },
    );
  }, [read, show]);

  const add = useCallback(
    async (files: File[]) => {
      setNotice(null);
      let first: string | null = null;
      const bad: string[] = [];
      for (const file of files) {
        try {
          const outfit: Outfit = {
            id: crypto.randomUUID(), createdAt: Date.now(), ...(await prepare(file)),
            status: "waiting", pieces: [],
          };
          await saveOutfit(outfit);
          show([outfit, ...latest.current]);
          first ??= outfit.id;
          void read(outfit);
        } catch {
          bad.push(file.name);
        }
      }
      if (bad.length) setNotice({ text: `Couldn't add ${bad.join(", ")}. Use a JPG, PNG or WebP image.` });
      return first;
    },
    [read, show],
  );

  const remove = useCallback(
    (id: string) => {
      show(latest.current.filter((o) => o.id !== id));
      deleteOutfit(id).catch(() => setNotice({ text: "That photo couldn't be deleted. Try again." }));
    },
    [show],
  );

  /** Puts a photo back exactly as it was, for undo. */
  const restore = useCallback(
    (outfit: Outfit) => {
      reads.current.set(outfit.id, (reads.current.get(outfit.id) ?? 0) + 1);
      show([...latest.current.filter((o) => o.id !== outfit.id), outfit].sort((a, b) => b.createdAt - a.createdAt));
      saveOutfit(outfit).catch(() => setNotice({ text: "That photo couldn't be saved again." }));
      if (outfit.status === "waiting" || outfit.status === "reading") void read(outfit);
    },
    [read, show],
  );

  return { outfits, progress, notice, setNotice, add, update, remove, restore, read };
}
