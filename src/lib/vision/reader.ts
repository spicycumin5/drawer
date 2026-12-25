import { hasAccounts } from "../accounts";
import type { FoundPiece, NamedPiece, PhotoReader } from "../types";
import type { Problem } from "./claude";

type Waiting = {
  resolve: (p: FoundPiece[]) => void;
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

/** Works on this computer. Finds the pieces itself, unless it's told what and where they are. */
const onDevice = (image: Blob, onProgress: (m: string) => void, named?: NamedPiece[]) =>
  new Promise<FoundPiece[]>((resolve, reject) => {
    const id = crypto.randomUUID();
    waiting.set(id, { resolve, reject, onProgress });
    getWorker().postMessage({ id, image, named });
  });

const reasons: Record<Problem, string> = {
  missing: "Claude Code isn't installed on this PC",
  "signed-out": "Claude Code needs you to sign in again",
  limit: "Your Claude plan's limit has been reached",
  failed: "Claude didn't answer",
};

/** Claude names the pieces and this computer cuts them out. If Claude can't, this computer does both. */
export const readPhoto: PhotoReader = async (image, onProgress, deviceOnly = false) => {
  let why = "";
  if (!deviceOnly && !hasAccounts) {
    onProgress("Claude is looking at the outfit");
    let named: NamedPiece[] | null = null;
    try {
      const res = await fetch("/api/read-photo", { method: "POST", headers: { "Content-Type": image.type }, body: image });
      const answer = (await res.json()) as { pieces?: NamedPiece[]; problem?: Problem };
      if (answer.pieces) named = answer.pieces;
      else why = reasons[answer.problem ?? "failed"];
    } catch {
      why = reasons.failed;
    }
    if (named) return { by: "claude", pieces: named.length ? await onDevice(image, onProgress, named) : [] };
  }
  return { by: "device", why, pieces: await onDevice(image, onProgress) };
};
