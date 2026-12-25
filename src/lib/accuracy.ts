import type { Outfit } from "./types";

/** How often the photo reader was right, judged by the corrections on checked photos. */
export function accuracy(outfits: Outfit[]) {
  const checked = outfits.filter((o) => o.status === "checked");
  const pieces = checked.flatMap((o) => o.pieces);
  const suggested = pieces.filter((p) => p.suggested);
  const real = suggested.filter((p) => !p.removed);
  const same = (key: "type" | "pattern" | "style" | "colorName") =>
    real.filter((p) => p[key] === p.suggested![key]).length;
  return {
    photos: checked.length,
    suggested: suggested.length,
    real: real.length,
    wrong: suggested.length - real.length,
    missed: pieces.filter((p) => !p.suggested && !p.removed).length,
    type: same("type"),
    color: same("colorName"),
    pattern: same("pattern"),
    style: same("style"),
  };
}
