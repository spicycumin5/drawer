import type { SupabaseClient } from "@supabase/supabase-js";
import type { ClosetItem, Outfit, Picture, Piece } from "../types";
import type { Store } from "./types";

const BUCKET = "photos";

/** Runs saves for one thing in order, skipping any that a newer save has already replaced. */
export function latestOnly() {
  const lines = new Map<string, { tail: Promise<void>; turn: number }>();
  return (id: string, work: () => Promise<void>) => {
    const line = lines.get(id) ?? { tail: Promise.resolve(), turn: 0 };
    const turn = ++line.turn;
    const mine = line.tail.catch(() => {}).then(() => (turn === line.turn ? work() : undefined));
    line.tail = mine;
    lines.set(id, line);
    return mine;
  };
}

/** Keeps everything in the signed-in person's account. */
export function accountStore(db: SupabaseClient, userId: string): Store {
  const inTurn = latestOnly();
  const files = db.storage.from(BUCKET);
  const pictures = new Map<string, Promise<Blob>>();
  const uploaded = new Set<string>();
  const gone = new Set<string>(); // deleted files whose pictures are still held here, for undo

  const picture = (p: Picture): Promise<Blob> => {
    if (p instanceof Blob) return Promise.resolve(p);
    let found = pictures.get(p.path);
    if (!found) {
      found = files.download(p.path).then(({ data, error }) => {
        if (error) throw error;
        return data;
      });
      found.catch(() => pictures.delete(p.path)); // let a later look try again
      pictures.set(p.path, found);
    }
    return found;
  };

  /** Uploads a picture once. Each path only ever holds one picture, so an existing file is fine. */
  const upload = async (path: string, p: Picture) => {
    if (uploaded.has(path) || (!(p instanceof Blob) && p.path === path && !gone.has(path))) return;
    const blob = await picture(p);
    const { error } = await files.upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
    if (error && !/already exists|duplicate/i.test(error.message)) throw error;
    uploaded.add(path);
    gone.delete(path);
  };

  const removeFolder = async (folder: string) => {
    const { data, error } = await files.list(folder, { limit: 1000 });
    if (error) throw error;
    if (!data.length) return;
    const paths = data.map((f) => `${folder}/${f.name}`);
    // Undo needs the pictures back, so hold on to them before the files go.
    await Promise.allSettled(paths.map((path) => picture({ path })));
    const removed = await files.remove(paths);
    if (removed.error) throw removed.error;
    paths.forEach((p) => { uploaded.delete(p); gone.add(p); });
  };

  const load = async <T>(table: string) => {
    const rows: { id: string; created_at: number; data: T }[] = [];
    for (let from = 0; ; from += 500) {
      const { data, error } = await db.from(table).select("id, created_at, data")
        .order("created_at", { ascending: false }).order("id").range(from, from + 499);
      if (error) throw error;
      rows.push(...(data as typeof rows));
      if (data.length < 500) return rows;
    }
  };
  const save = async (table: string, id: string, createdAt: number, data: object) => {
    const { error } = await db.from(table).upsert({ id, user_id: userId, created_at: createdAt, data });
    if (error) throw error;
  };
  const drop = async (table: string, id: string) => {
    const { error } = await db.from(table).delete().eq("id", id);
    if (error) throw error;
  };

  const outfitDir = (id: string) => `${userId}/${id}`;
  const itemDir = (id: string) => `${userId}/closet-${id}`;

  return {
    picture,
    loadOutfits: async () =>
      (await load<Omit<Outfit, "id" | "createdAt" | "image">>("outfits")).map((r) => ({
        ...r.data,
        id: r.id,
        createdAt: r.created_at,
        image: { path: `${outfitDir(r.id)}/photo` },
      })),
    saveOutfit: (o) =>
      inTurn(o.id, async () => {
        const dir = outfitDir(o.id);
        await upload(`${dir}/photo`, o.image);
        const pieces = await Promise.all(
          o.pieces.map(async (p): Promise<Piece> => {
            if (!p.cutout) return p;
            const path = `${dir}/${p.id}`;
            await upload(path, p.cutout);
            return { ...p, cutout: { path } };
          }),
        );
        const { width, height, status, error, readBy, reader, readerNote } = o;
        await save("outfits", o.id, o.createdAt, { width, height, status, error, readBy, reader, readerNote, pieces });
      }),
    deleteOutfit: (id) =>
      inTurn(id, async () => {
        await drop("outfits", id);
        await removeFolder(outfitDir(id));
      }),
    loadCloset: async () =>
      (await load<Omit<ClosetItem, "id" | "createdAt">>("closet")).map((r) => ({ ...r.data, id: r.id, createdAt: r.created_at })),
    saveItem: ({ id, createdAt, ...item }) =>
      inTurn(id, async () => {
        const path = `${itemDir(id)}/cutout`;
        if (item.cutout) await upload(path, item.cutout);
        await save("closet", id, createdAt, { ...item, cutout: item.cutout ? { path } : null });
      }),
    deleteItem: (id) =>
      inTurn(id, async () => {
        await drop("closet", id);
        await removeFolder(itemDir(id));
      }),
  };
}
