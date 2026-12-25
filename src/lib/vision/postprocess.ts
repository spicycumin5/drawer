import type { Box } from "../types";
import { detectorGroups } from "./taxonomy";

export type Detection = { label: string; group: string; score: number; box: Box };

const MIN_SCORE = 0.4;
// An outfit photo shows one person, so extra hits in a group are nearly always repeats.
const MAX_PER_GROUP: Record<string, number> = { top: 2, outerwear: 2 };

const area = (b: Box) => b.w * b.h;

export function overlap(a: Box, b: Box) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

export const iou = (a: Box, b: Box) => {
  const o = overlap(a, b);
  return o / (area(a) + area(b) - o || 1);
};

const union = (a: Box, b: Box): Box => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

/** Turns raw model output into detections. The last class is "nothing here". */
export function decode(
  logits: ArrayLike<number>,
  boxes: ArrayLike<number>,
  classes: number,
  labels: Record<number, string>,
): Detection[] {
  const out: Detection[] = [];
  const count = logits.length / classes;
  for (let q = 0; q < count; q++) {
    let max = -Infinity;
    for (let k = 0; k < classes; k++) max = Math.max(max, logits[q * classes + k]);
    let sum = 0;
    let best = 0;
    let bestP = 0;
    for (let k = 0; k < classes; k++) {
      const p = Math.exp(logits[q * classes + k] - max);
      sum += p;
      if (k < classes - 1 && p > bestP) {
        bestP = p;
        best = k;
      }
    }
    const score = bestP / sum;
    const label = labels[best];
    const group = detectorGroups[label]; // sleeves, pockets etc. have no group
    if (!group || score < MIN_SCORE) continue;
    const [cx, cy, w, h] = [0, 1, 2, 3].map((i) => boxes[q * 4 + i]);
    const x = Math.max(0, cx - w / 2);
    const y = Math.max(0, cy - h / 2);
    out.push({
      label,
      group,
      score,
      box: { x, y, w: Math.min(1, cx + w / 2) - x, h: Math.min(1, cy + h / 2) - y },
    });
  }
  return out;
}

/** Collapses repeated boxes, and joins left and right shoes into one pair. */
export function dedupe(found: Detection[]): Detection[] {
  const kept: Detection[] = [];
  for (const d of [...found].sort((a, b) => b.score - a.score)) {
    const same = kept.filter((k) => k.group === d.group);
    const repeat = same.some(
      (k) =>
        iou(k.box, d.box) > 0.5 ||
        (k.label === d.label && overlap(k.box, d.box) / Math.min(area(k.box), area(d.box)) > 0.7),
    );
    if (repeat) continue;
    if (d.group === "shoes" && same.length) {
      const pair = same[0];
      const size = area(d.box) / area(pair.box);
      if (size > 0.3 && size < 3 && Math.abs(d.box.y - pair.box.y) < 0.2) {
        pair.box = union(pair.box, d.box);
      }
      continue;
    }
    if (same.length >= (MAX_PER_GROUP[d.group] ?? 1)) continue;
    kept.push({ ...d });
  }
  return pickDressOrSeparates(kept).sort((a, b) => a.box.y - b.box.y);
}

const BOTTOMS = ["pants", "shorts", "skirt"];

/** One garment is sometimes reported as both a dress and a top with a skirt. Trust the stronger. */
function pickDressOrSeparates(kept: Detection[]) {
  const dress = kept.find((d) => d.group === "dress");
  if (!dress) return kept;
  const bottom = Math.max(0, ...kept.filter((d) => BOTTOMS.includes(d.group)).map((d) => d.score));
  if (bottom > dress.score) return kept.filter((d) => d !== dress);
  return kept.filter(
    (d) => !BOTTOMS.includes(d.group) && !(d.group === "top" && d.score < dress.score * 0.7),
  );
}
