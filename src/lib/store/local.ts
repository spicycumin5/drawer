// Keeps everything in this browser. Used when no account service is set up.
import type { ClosetItem, Outfit } from "../types";
import type { Store } from "./types";

type Table = "outfits" | "closet";
let opening: Promise<IDBDatabase> | null = null;

function open() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("drawer", 2);
    req.onupgradeneeded = () => {
      for (const name of ["outfits", "closet"])
        if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath: "id" });
    };
    req.onsuccess = () => {
      // Lets another tab upgrade later instead of waiting for this one.
      req.result.onversionchange = () => { req.result.close(); opening = null; };
      resolve(req.result);
    };
    req.onblocked = () => reject(new Error("Close any other Drawer tabs, then refresh this one."));
    req.onerror = () => reject(req.error);
  }).catch((e) => {
    opening = null;
    throw e;
  });
  return opening;
}

async function run<T>(table: Table, mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>) {
  const tx = (await open()).transaction(table, mode);
  const req = act(tx.objectStore(table));
  return new Promise<T>((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

const newest = <T extends { createdAt: number }>(list: T[]) => list.sort((a, b) => b.createdAt - a.createdAt);

export const localStore: Store = {
  loadOutfits: async () => newest(await run<Outfit[]>("outfits", "readonly", (s) => s.getAll())),
  saveOutfit: async (o) => { await run("outfits", "readwrite", (s) => s.put(o)); },
  deleteOutfit: async (id) => { await run("outfits", "readwrite", (s) => s.delete(id)); },
  loadCloset: async () => newest(await run<ClosetItem[]>("closet", "readonly", (s) => s.getAll())),
  saveItem: async (i) => { await run("closet", "readwrite", (s) => s.put(i)); },
  deleteItem: async (id) => { await run("closet", "readwrite", (s) => s.delete(id)); },
  picture: async (p) => {
    if (p instanceof Blob) return p;
    throw new Error("This picture belongs to an account.");
  },
};
