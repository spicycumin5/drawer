import type { PhotoReader } from "../types";

type Waiting = {
  resolve: (p: Awaited<ReturnType<PhotoReader>>) => void;
  reject: (e: Error) => void;
  onProgress: (m: string) => void;
};

let worker: Worker | null = null;
const waiting = new Map<string, Waiting>();

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }) => {
    const job = waiting.get(data.id);
    if (!job) return;
    if (data.kind === "progress") return job.onProgress(data.message);
    waiting.delete(data.id);
    if (data.kind === "done") job.resolve(data.pieces);
    else job.reject(new Error(data.message));
  };
  worker.onerror = () => {
    for (const job of waiting.values()) job.reject(new Error("The photo reader stopped."));
    waiting.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

/** Reads a photo on this computer. The image is never uploaded. */
export const readPhoto: PhotoReader = (image, onProgress) =>
  new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    waiting.set(id, { resolve, reject, onProgress });
    getWorker().postMessage({ id, image });
  });
