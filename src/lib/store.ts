// Step 1 keeps outfits in this browser. Accounts and shared storage replace this file in step 2.
import type { Outfit } from "./types";

let opening: Promise<IDBDatabase> | null = null;

function open() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("drawer", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("outfits", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return opening;
}

async function run<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>) {
  const tx = (await open()).transaction("outfits", mode);
  const req = act(tx.objectStore("outfits"));
  return new Promise<T>((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

export const loadOutfits = async () =>
  (await run<Outfit[]>("readonly", (s) => s.getAll())).sort((a, b) => b.createdAt - a.createdAt);
export const saveOutfit = (o: Outfit) => run("readwrite", (s) => s.put(o));
export const deleteOutfit = (id: string) => run("readwrite", (s) => s.delete(id));
