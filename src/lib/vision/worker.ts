/// <reference lib="webworker" />
import { Sam2Model, SiglipVisionModel, Tensor, YolosForObjectDetection } from "@huggingface/transformers";
import { familyOf } from "../closet";
import type { Box, FoundPiece, NamedPiece } from "../types";
import { mainColor, namedColors, nameColor } from "./color";
import { clean, sample, separate, smooth, type Mask } from "./mask";
import { decode, dedupe } from "./postprocess";
import { typesByGroup } from "./taxonomy";

type Vectors = Record<string, Float32Array>;
type Labels = { types: Vectors; styles: Vectors; patterns: Record<string, Vectors> };
type Packed = { [key: string]: string | Packed };
type Progress = { status: string; file?: string; loaded?: number; total?: number };

const DETECTOR = "onnx-community/yolos-fashionpedia-ONNX";
const CUTTER = "onnx-community/sam2.1-hiera-tiny-ONNX";
const CUTTER_MB = 62; // download size
const TAGGER = "Marqo/marqo-fashionSigLIP";

// Garments whose pattern is worth guessing. Glasses, shoes and so on are left as solid.
const PATTERNED = new Set(["top", "outerwear", "pants", "shorts", "skirt", "dress", "scarf", "tie"]);
// How clearly a pattern must beat "solid", so a striped tie doesn't make the blazer striped.
const PATTERN_MARGIN = 0.042;

/** Label vectors are stored as base64 bytes; this restores them at length 1. */
function unpack(packed: string): Float32Array {
  const v = Float32Array.from(atob(packed), (c) => (c.charCodeAt(0) << 24) >> 24);
  const length = Math.hypot(...v);
  return v.map((x) => x / length);
}
const unpackAll = (p: Packed): Vectors =>
  Object.fromEntries(Object.entries(p).map(([k, v]) => [k, unpack(v as string)]));

// Small finds with no clear outline are usually not there at all.
const SMALL = new Set(["shoes", "bag", "belt", "watch", "glasses", "hat", "tie", "legwear"]);

const say = (id: string, message: string) => postMessage({ id, kind: "progress", message });

/** Loads something once, and tries again next time if that failed. */
function once<T>(load: (id: string) => Promise<T>) {
  let loading: Promise<T> | null = null;
  return (id: string) => (loading ??= load(id).catch((e) => {
    loading = null;
    throw e;
  }));
}

function options(id: string, size: number) {
  const files = new Map<string, [number, number]>();
  const progress_callback = (p: Progress) => {
    if (p.status !== "progress" || !p.file || !/\.onnx(_data)?$/.test(p.file) || !p.total) return;
    files.set(p.file, [p.loaded ?? 0, p.total]);
    const done = [...files.values()].reduce((s, f) => s + f[0], 0) / 1e6;
    say(id, `Getting the photo reader ready, first time only: ${done.toFixed(0)} of about ${size} MB`);
  };
  return { dtype: "q8", device: "wasm", progress_callback } as const;
}

const getCutter = once((id) => Sam2Model.from_pretrained(CUTTER, options(id, CUTTER_MB)) as Promise<Sam2Model>);

// Needed only when Claude isn't naming the pieces.
const getNamer = once(async (id) => {
  const [detector, tagger, labels] = await Promise.all([
    YolosForObjectDetection.from_pretrained(DETECTOR, options(id, 210 - CUTTER_MB)),
    SiglipVisionModel.from_pretrained(TAGGER, options(id, 210 - CUTTER_MB)),
    fetch("/label-embeddings.json").then(async (r): Promise<Labels> => {
      if (!r.ok) throw new Error("The clothing labels didn't load.");
      const raw = (await r.json()) as Record<"types" | "styles" | "patterns", Packed>;
      return {
        types: unpackAll(raw.types),
        styles: unpackAll(raw.styles),
        patterns: Object.fromEntries(
          Object.entries(raw.patterns).map(([type, p]) => [type, unpackAll(p as Packed)]),
        ),
      };
    }),
  ]);
  return { detector, tagger, labels };
});

type Draw = (ctx: OffscreenCanvasRenderingContext2D) => void;
const IMAGENET = { mean: [0.485, 0.456, 0.406], std: [0.229, 0.224, 0.225] };
const HALF = { mean: [0.5, 0.5, 0.5], std: [0.5, 0.5, 0.5] };

function canvas(w: number, h: number) {
  const ctx = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  return ctx;
}

/** Draws something on white at the size a model wants, and normalizes it. */
function toTensor(w: number, h: number, { mean, std }: typeof HALF, draw: Draw) {
  const ctx = canvas(w, h);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  draw(ctx);
  const { data } = ctx.getImageData(0, 0, w, h);
  const out = new Float32Array(3 * w * h);
  for (let i = 0; i < w * h; i++)
    for (let c = 0; c < 3; c++) out[c * w * h + i] = (data[i * 4 + c] / 255 - mean[c]) / std[c];
  return new Tensor("float32", out, [1, 3, h, w]);
}

const similarity = (a: Float32Array, b: Float32Array) => a.reduce((s, v, i) => s + v * b[i], 0);

function closest(vec: Float32Array, labels: Vectors, names = Object.keys(labels)) {
  let best = names[0];
  let top = -Infinity;
  for (const name of names) {
    const score = similarity(labels[name], vec);
    if (score > top) [best, top] = [name, score];
  }
  return best;
}

function patternOf(vec: Float32Array, group: string, labels: Vectors) {
  if (!PATTERNED.has(group)) return "solid";
  const best = closest(vec, labels);
  return similarity(labels[best], vec) - similarity(labels.solid, vec) > PATTERN_MARGIN ? best : "solid";
}

const CUTOUT_SIDE = 640;

/** Lifts one garment out of the photo. Without a usable outline, falls back to a plain crop. */
function cutOut(image: ImageBitmap, box: Box, mask: Mask | null) {
  // Boxes run tight, so look a little past them for the rest of the garment.
  const pad = mask ? 0.08 : 0;
  const x = Math.max(0, box.x - box.w * pad);
  const y = Math.max(0, box.y - box.h * pad);
  const w = Math.min(1, box.x + box.w * (1 + pad)) - x;
  const h = Math.min(1, box.y + box.h * (1 + pad)) - y;
  const [sw, sh] = [w * image.width, h * image.height];
  const s = Math.min(1, CUTOUT_SIDE / Math.max(sw, sh));
  const W = Math.max(1, Math.round(sw * s));
  const H = Math.max(1, Math.round(sh * s));
  const ctx = canvas(W, H);
  ctx.drawImage(image, x * image.width, y * image.height, sw, sh, 0, 0, W, H);
  const picture = ctx.getImageData(0, 0, W, H);
  const { data } = picture;
  const step = Math.max(1, Math.floor(Math.sqrt((W * H) / 6000)));
  const fabric: [number, number, number][] = [];
  let [left, top, right, bottom] = [W, H, -1, -1];
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = (j * W + i) * 4;
      const score = mask ? sample(mask, x + ((i + 0.5) / W) * w, y + ((j + 0.5) / H) * h) : 5;
      // Only sure pixels are kept: doubtful ones show up as wisps of background.
      data[k + 3] = Math.max(0, Math.min(1, score / 1.2)) * 255;
      if (score > 0) {
        left = Math.min(left, i); right = Math.max(right, i);
        top = Math.min(top, j); bottom = Math.max(bottom, j);
      }
      // Well inside the outline only, so edges don't tint the color.
      if (score > 2 && i % step === 0 && j % step === 0) fabric.push([data[k], data[k + 1], data[k + 2]]);
    }
  if (right < left || fabric.length < 20) return null;
  ctx.putImageData(picture, 0, 0);
  const out = canvas(right - left + 1, bottom - top + 1);
  out.drawImage(ctx.canvas, -left, -top);
  return { canvas: out.canvas, hex: mainColor(fabric) };
}

/** Outlines each piece. Every mask comes back in the order of the boxes. */
async function outline(id: string, image: ImageBitmap, boxes: Box[]): Promise<Mask[]> {
  const cutter = await getCutter(id);
  say(id, `Cutting out ${boxes.length} ${boxes.length === 1 ? "piece" : "pieces"}`);
  const SAM = 1024;
  const features = await cutter.get_image_embeddings({
    pixel_values: toTensor(SAM, SAM, IMAGENET, (ctx) => ctx.drawImage(image, 0, 0, SAM, SAM)),
  });
  const masks: Mask[] = [];
  for (const { x, y, w, h } of boxes) {
    const corners = Float32Array.from([x, y, x + w, y + h], (v) => v * SAM);
    const out = await cutter({ ...features, input_boxes: new Tensor("float32", corners, [1, 1, 4]) });
    const scores = Array.from(out.iou_scores.data as Float32Array);
    const best = scores.indexOf(Math.max(...scores));
    const size = out.pred_masks.dims.at(-1)!;
    const data = (out.pred_masks.data as Float32Array).slice(best * size * size, (best + 1) * size * size);
    masks.push({ size, data, quality: scores[best] });
  }
  return masks;
}
const tidy = (masks: Mask[]) => separate(masks).map((m) => clean(smooth(m)));
const lift = (image: ImageBitmap, box: Box, mask: Mask) =>
  (mask.quality > 0.5 && cutOut(image, box, mask)) || cutOut(image, box, null);
const toBlob = (c: OffscreenCanvas) => c.convertToBlob({ type: "image/webp", quality: 0.9 });

const CLOSE_UP = 140; // pixels

/** A small thing is easier to recognize in place than cut out, so show a square of the photo around it. */
async function closeUp(image: ImageBitmap, box: Box) {
  const [w, h] = [box.w * image.width, box.h * image.height];
  const side = Math.min(image.width, image.height, Math.max(CLOSE_UP, Math.max(w, h) * 1.5));
  const at = (middle: number, room: number) => Math.min(room - side, Math.max(0, middle - side / 2));
  const x = at((box.x + box.w / 2) * image.width, image.width);
  const y = at((box.y + box.h / 2) * image.height, image.height);
  const size = Math.min(320, Math.round(side * 2));
  const ctx = canvas(size, size);
  ctx.beginPath();
  ctx.roundRect(0, 0, size, size, size * 0.06);
  ctx.clip();
  ctx.drawImage(image, x, y, side, side, 0, 0, size, size);
  return toBlob(ctx.canvas);
}

/** Cuts out pieces that have already been named, and measures the exact shade of each. */
async function cutNamed(id: string, blob: Blob, named: NamedPiece[]) {
  const image = await createImageBitmap(blob);
  const masks = tidy(await outline(id, image, named.map((n) => n.box)));
  const pieces: FoundPiece[] = [];
  for (const [i, piece] of named.entries()) {
    const small = Math.max(piece.box.w * image.width, piece.box.h * image.height) < 60;
    if (piece.group === "jewelry" || small) {
      pieces.push({ ...piece, hex: namedColors[piece.colorName], cutout: await closeUp(image, piece.box) });
      continue;
    }
    const cut = lift(image, piece.box, masks[i]);
    // Shadows can throw the measurement off, so it only counts when it agrees with the name.
    const agrees = cut && familyOf(nameColor(cut.hex)) === familyOf(piece.colorName);
    pieces.push({ ...piece, hex: agrees ? cut.hex : namedColors[piece.colorName], cutout: cut ? await toBlob(cut.canvas) : null });
  }
  image.close();
  return pieces;
}

async function read(id: string, blob: Blob) {
  const { detector, tagger, labels } = await getNamer(id);
  say(id, "Finding the pieces");
  const image = await createImageBitmap(blob);
  const { width: W, height: H } = image;
  const scale = Math.min(512 / Math.min(W, H), 864 / Math.max(W, H));
  const [w, h] = [Math.round(W * scale), Math.round(H * scale)];
  const pixel_values = toTensor(w, h, IMAGENET, (ctx) => ctx.drawImage(image, 0, 0, w, h));
  const { logits, pred_boxes } = await detector({ pixel_values });
  const id2label = (detector.config as unknown as { id2label: Record<number, string> }).id2label;
  const found = dedupe(decode(logits.data, pred_boxes.data, logits.dims[2], id2label));
  if (!found.length) {
    image.close();
    return [];
  }

  const outlined = (await outline(id, image, found.map((f) => f.box)))
    .map((mask, i) => ({ piece: found[i], mask }))
    .filter(({ piece, mask }) => !SMALL.has(piece.group) || mask.quality >= 0.3);
  const masks = tidy(outlined.map((o) => o.mask));

  say(id, "Working out what each piece is");
  const embed = async (draw: Draw) => {
    const out = await tagger({ pixel_values: toTensor(224, 224, HALF, draw) });
    const v = out.image_embeds.data as Float32Array;
    const length = Math.hypot(...v);
    return v.map((n) => n / length);
  };
  const style = closest(await embed((ctx) => ctx.drawImage(image, 0, 0, 224, 224)), labels.styles);
  const pieces: FoundPiece[] = [];
  for (const [i, { piece }] of outlined.entries()) {
    const cut = lift(image, piece.box, masks[i]);
    if (!cut) continue;
    const { x, y, w: bw, h: bh } = piece.box;
    const inPlace = await embed((ctx) => ctx.drawImage(image, x * W, y * H, bw * W, bh * H, 0, 0, 224, 224));
    const alone = await embed((ctx) => {
      const { width, height } = cut.canvas;
      const s = 224 / Math.max(width, height);
      ctx.drawImage(cut.canvas, (224 - width * s) / 2, (224 - height * s) / 2, width * s, height * s);
    });
    // The two views make different mistakes, so the type is judged on both together.
    const type = closest(inPlace.map((v, k) => v + alone[k]), labels.types, typesByGroup[piece.group]);
    pieces.push({
      group: piece.group,
      type,
      pattern: patternOf(inPlace, piece.group, labels.patterns[type]),
      style,
      hex: cut.hex,
      colorName: nameColor(cut.hex),
      box: piece.box,
      cutout: await toBlob(cut.canvas),
    });
  }
  image.close();
  return pieces;
}

// One photo at a time: the models already use every core they can.
let queue = Promise.resolve();
addEventListener("message", ({ data }: MessageEvent<{ id: string; image: Blob; named?: NamedPiece[] }>) => {
  queue = queue.then(async () => {
    try {
      const pieces = data.named ? await cutNamed(data.id, data.image, data.named) : await read(data.id, data.image);
      postMessage({ id: data.id, kind: "done", pieces });
    } catch (e) {
      console.error(e);
      postMessage({ id: data.id, kind: "failed", message: e instanceof Error ? e.message : String(e) });
    }
  });
});
