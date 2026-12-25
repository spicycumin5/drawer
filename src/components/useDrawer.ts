"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { blank, toItem, type Spotted } from "@/lib/closet";
import { localStore } from "@/lib/store/local";
import type { Store } from "@/lib/store/types";
import type { ClosetItem, Outfit, Piece } from "@/lib/types";
import { readPhoto } from "@/lib/vision/reader";

const MAX_SIDE = 1600;

// Raise this when the photo reader improves.
const READER = 2;

/** Photos read by an older reader on this computer are read again there, unless someone has already corrected them. */
const canRefresh = (o: Outfit) =>
  o.status === "review" &&
  o.reader !== "claude" &&
  (o.readBy ?? 0) < READER &&
  o.pieces.every((p) => {
    const s = p.suggested;
    return s && !p.removed && !p.material && !p.closetId && !p.notSame && !p.skipped && p.type === s.type && p.pattern === s.pattern && p.style === s.style && p.hex === s.hex;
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

export type Notice = { text: string; undo?: () => void; action?: { label: string; run: () => void } };

const COPIED = "drawer-copied-to-account";
const isUnread = (o: Outfit) => o.status === "waiting" || o.status === "reading";
const newest = <T extends { createdAt: number }>(list: T[]) => list.sort((a, b) => b.createdAt - a.createdAt);

export function useDrawer(store: Store) {
  const [outfits, setOutfits] = useState<Outfit[] | null>(null);
  const [closet, setCloset] = useState<ClosetItem[]>([]);
  const [loadError, setLoadError] = useState("");
  const [closetReading, setClosetReading] = useState<string | null>(null);
  const [progress, setProgress] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  // The latest list, so work that finishes later never overwrites newer edits.
  const latest = useRef<Outfit[]>([]);
  const latestCloset = useRef<ClosetItem[]>([]);

  // Warn before closing the page while something is still being saved.
  const saving = useRef(0);
  const track = useCallback(async (work: Promise<void>) => {
    saving.current++;
    try {
      await work;
    } finally {
      saving.current--;
    }
  }, []);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (saving.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  // Which read of each photo is current, so an undone one can finish without replacing anything.
  const reads = useRef(new Map<string, number>());

  const show = useCallback((next: Outfit[]) => {
    latest.current = next;
    setOutfits(next);
  }, []);

  const showCloset = useCallback((next: ClosetItem[]) => {
    latestCloset.current = next;
    setCloset(next);
  }, []);

  const keep = useCallback(
    (id: string) => {
      const save = () => {
        const o = latest.current.find((x) => x.id === id);
        const i = latestCloset.current.find((x) => x.id === id);
        if (!o && !i) return;
        track(o ? store.saveOutfit(o) : store.saveItem(i!)).catch(() =>
          setNotice({ text: "That change couldn't be saved", action: { label: "Try again", run: save } }));
      };
      save();
    },
    [store, track],
  );

  const update = useCallback(
    (id: string, change: (o: Outfit) => Outfit) => {
      const old = latest.current.find((o) => o.id === id);
      if (!old) return;
      const next = change(old);
      show(latest.current.map((o) => (o.id === id ? next : o)));
      keep(id);
    },
    [show, keep],
  );

  const read = useCallback(
    async (outfit: Outfit, deviceOnly = false) => {
      const turn = (reads.current.get(outfit.id) ?? 0) + 1;
      reads.current.set(outfit.id, turn);
      const isCurrent = () => reads.current.get(outfit.id) === turn;
      update(outfit.id, (o) => ({ ...o, status: "reading", error: undefined }));
      try {
        const { pieces: found, by, why } = await readPhoto(await store.picture(outfit.image), (m) =>
          setProgress((p) => ({ ...p, [outfit.id]: m })),
          deviceOnly,
        );
        if (!isCurrent()) return;
        const pieces: Piece[] = found.map(({ box, cutout, material = "", note, ...facts }) => ({
          ...facts, box, cutout, id: crypto.randomUUID(), material, note, suggested: facts, removed: false,
        }));
        update(outfit.id, (o) => ({ ...o, status: "review", pieces, readBy: READER, reader: by, readerNote: why }));
      } catch (e) {
        if (!isCurrent()) return;
        update(outfit.id, (o) => ({ ...o, status: "failed", error: e instanceof Error ? e.message : String(e) }));
      }
    },
    [store, update],
  );

  /** Finishes a photo that was left half-read. Older photos are refreshed without sending them to Claude. */
  const resume = useCallback(
    (o: Outfit) => {
      if (isUnread(o)) void read(o);
      else if (canRefresh(o)) void read(o, true);
    },
    [read],
  );

  /** Brings what was saved in this browser before there were accounts into the account. */
  const copyIn = useCallback(
    async (outfitsHere: Outfit[], closetHere: ClosetItem[]) => {
      setNotice({ text: "Copying to your account" });
      try {
        for (const o of outfitsHere) {
          await track(store.saveOutfit(o));
          show(newest([...latest.current.filter((x) => x.id !== o.id), o]));
        }
        for (const i of closetHere) {
          await track(store.saveItem(i));
          showCloset(newest([...latestCloset.current.filter((x) => x.id !== i.id), i]));
        }
        localStorage.setItem(COPIED, "yes");
        outfitsHere.forEach(resume);
        setNotice({ text: "Everything is in your account" });
      } catch {
        setNotice({
          text: "Some photos couldn't be copied",
          action: { label: "Try again", run: () => void copyIn(outfitsHere, closetHere) },
        });
      }
    },
    [resume, show, showCloset, store, track],
  );

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const [saved, owned] = await Promise.all([store.loadOutfits(), store.loadCloset()]);
      show(saved);
      showCloset(owned);
      // Photos left half-read when the page was last closed.
      saved.forEach(resume);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Check your connection, then try again.");
      return;
    }
    if (store === localStore || localStorage.getItem(COPIED)) return;
    try {
      const [outfitsHere, closetHere] = await Promise.all([localStore.loadOutfits(), localStore.loadCloset()]);
      const n = outfitsHere.length + closetHere.length;
      if (n)
        setNotice({
          text: `This browser has ${n} ${n === 1 ? "thing" : "things"} saved from before you signed in`,
          action: { label: "Copy to my account", run: () => void copyIn(outfitsHere, closetHere) },
        });
    } catch {
      // Nothing saved here to offer.
    }
  }, [copyIn, resume, show, showCloset, store]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void load();
  }, [load]);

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
          show([outfit, ...latest.current]);
          first ??= outfit.id;
          void read(outfit); // also saves it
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
      const drop = () =>
        track(store.deleteOutfit(id)).catch(() =>
          setNotice({ text: "That photo couldn't be deleted", action: { label: "Try again", run: drop } }));
      void drop();
    },
    [show, store, track],
  );

  /** Puts a photo back exactly as it was, for undo. */
  const restore = useCallback(
    (outfit: Outfit) => {
      reads.current.set(outfit.id, (reads.current.get(outfit.id) ?? 0) + 1);
      show([...latest.current.filter((o) => o.id !== outfit.id), outfit].sort((a, b) => b.createdAt - a.createdAt));
      keep(outfit.id);
      if (isUnread(outfit)) void read(outfit);
    },
    [keep, read, show],
  );

  const saveItem = useCallback(
    (item: ClosetItem) => {
      showCloset(newest([...latestCloset.current.filter((i) => i.id !== item.id), item]));
      keep(item.id);
    },
    [keep, showCloset],
  );

  const updateItem = useCallback(
    (id: string, change: Partial<ClosetItem>) => {
      const item = latestCloset.current.find((i) => i.id === id);
      if (item) saveItem({ ...item, ...change });
    },
    [saveItem],
  );

  const removeItem = useCallback(
    (id: string) => {
      showCloset(latestCloset.current.filter((i) => i.id !== id));
      const drop = () =>
        track(store.deleteItem(id)).catch(() =>
          setNotice({ text: "That piece couldn't be removed", action: { label: "Try again", run: drop } }));
      void drop();
    },
    [showCloset, store, track],
  );

  /** Changes what the person said about some pieces, and returns a way to take it back. */
  const mark = useCallback(
    (spots: Spotted[], change: Pick<Partial<Piece>, "closetId" | "notSame" | "skipped">) => {
      const before = new Map<string, Piece>();
      const ids = [...new Set(spots.map((s) => s.outfitId))];
      const wanted = new Set(spots.map((s) => s.pieceId));
      const each = (act: (p: Piece) => Piece) =>
        ids.forEach((id) => update(id, (o) => ({ ...o, pieces: o.pieces.map((p) => (wanted.has(p.id) ? act(p) : p)) })));
      each((p) => { before.set(p.id, p); return { ...p, ...change }; });
      return () => each((p) => {
        const { closetId, notSame, skipped } = before.get(p.id) ?? p;
        return { ...p, closetId, notSame, skipped };
      });
    },
    [update],
  );

  /** Reads photos of the person's own clothes straight into the closet. */
  const addOwned = useCallback(
    async (files: File[]) => {
      setNotice(null);
      const added: ClosetItem[] = [];
      const unclear: ClosetItem[] = [];
      const bad: string[] = [];
      let fallback = "";
      for (const [n, file] of files.entries()) {
        const label = files.length > 1 ? `Photo ${n + 1} of ${files.length}: ` : "";
        setClosetReading(`${label}Reading`);
        let image: Blob;
        try {
          ({ image } = await prepare(file));
        } catch {
          bad.push(file.name);
          continue;
        }
        const reading = await readPhoto(image, (m) => setClosetReading(label + m)).catch(() => null);
        fallback ||= reading?.why ?? "";
        const items = (reading?.pieces ?? []).map((f) => toItem(f));
        // Keep the photo even when nothing was recognized, for the person to describe.
        if (!items.length) {
          items.push(toItem({ ...blank, cutout: image }));
          unclear.push(items[0]);
        }
        items.forEach(saveItem);
        added.push(...items);
      }
      setClosetReading(null);
      const undo = added.length ? () => added.forEach((i) => removeItem(i.id)) : undefined;
      const count = `${added.length} ${added.length === 1 ? "piece" : "pieces"} added`;
      setNotice({
        text: bad.length ? `Couldn't add ${bad.join(", ")}. Use a JPG, PNG or WebP image.`
          : unclear.length ? `${count}. ${unclear.length === 1 ? "One wasn't" : `${unclear.length} weren't`} recognized, so check the details`
          : fallback ? `${count}. ${fallback}, so this PC did the reading` : count,
        undo,
      });
      return unclear[0]?.id ?? (added.length === 1 ? added[0].id : null);
    },
    [removeItem, saveItem],
  );

  return {
    outfits, closet, loadError, load, progress, closetReading, notice, setNotice, add, addOwned,
    update, remove, restore, read, saveItem, updateItem, removeItem, mark,
  };
}
