type RGB = [number, number, number];
type Lab = [number, number, number];

export const namedColors: Record<string, string> = {
  black: "#17171a", charcoal: "#45464b", grey: "#8b8c90", "light grey": "#c9cace",
  white: "#f6f6f5", cream: "#efe5cf", beige: "#d8c4a4", tan: "#b98d5f",
  brown: "#6b4429", "dark brown": "#3d281c", khaki: "#a49a73", olive: "#5f6135",
  green: "#2f7d46", "dark green": "#1f4231", sage: "#a3b198", teal: "#1f7a7c",
  navy: "#1d2747", blue: "#2f5fae", denim: "#4d6785", "light blue": "#a9c4de",
  purple: "#6a3f8f", lavender: "#c3b2dd", burgundy: "#6b1a2b", red: "#c4242c",
  pink: "#eeb0bf", "hot pink": "#db3f86", coral: "#ef7d66", orange: "#de7424",
  yellow: "#efcf4a", mustard: "#c0942c",
};

export const hexToRgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
export const rgbToHex = (rgb: RGB) =>
  "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

export function rgbToLab([r, g, b]: RGB): Lab {
  const lin = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * lin[0] + 0.3576 * lin[1] + 0.1805 * lin[2]) / 0.95047);
  const y = f(0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]);
  const z = f((0.0193 * lin[0] + 0.1192 * lin[1] + 0.9505 * lin[2]) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const dist = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
// Extra shades that people still call by the same name.
const shades: [string, string][] = [
  ["light blue", "#d0e1f0"], ["denim", "#36475c"], ["blue", "#1874a2"], ["dark green", "#435b5b"],
  ["pink", "#d583b2"], ["burgundy", "#4a2630"], ["green", "#4f8f3a"], ["red", "#8f1f22"],
];
const namedLab = [...Object.entries(namedColors), ...shades].map(
  ([n, h]) => [n, rgbToLab(hexToRgb(h))] as const,
);
// Photos shift brightness more than hue, so brightness counts for less when naming.
const nameDist = (a: Lab, b: Lab) => 0.5 * (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

export function nameColor(hex: string) {
  const lab = rgbToLab(hexToRgb(hex));
  return namedLab.reduce((a, b) => (nameDist(lab, b[1]) < nameDist(lab, a[1]) ? b : a))[0];
}

/** The most common color among the pixels, by k-means in Lab space. */
export function mainColor(pixels: RGB[]): string {
  if (!pixels.length) return namedColors.grey;
  const labs = pixels.map(rgbToLab);
  // Seeds spread along lightness, so results are the same on every run.
  const order = labs.map((_, i) => i).sort((a, b) => labs[a][0] - labs[b][0]);
  const k = Math.min(4, pixels.length);
  let centers = Array.from({ length: k }, (_, i) => labs[order[Math.floor(((i + 0.5) / k) * order.length)]]);
  const owner = new Array<number>(labs.length).fill(0);
  for (let round = 0; round < 10; round++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    labs.forEach((p, i) => {
      let best = 0;
      for (let c = 1; c < k; c++) if (dist(p, centers[c]) < dist(p, centers[best])) best = c;
      owner[i] = best;
      const s = sums[best];
      s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    });
    centers = centers.map((c, i) => {
      const [l, a, b, n] = sums[i];
      return n ? [l / n, a / n, b / n] : c;
    });
  }
  // Folds and shadows split one fabric into several clusters; group those by shared name.
  const byName = new Map<string, { n: number; rgb: RGB }>();
  for (let c = 0; c < k; c++) {
    const mine = pixels.filter((_, i) => owner[i] === c);
    if (!mine.length) continue;
    const mean = [0, 1, 2].map((ch) => mine.reduce((s, p) => s + p[ch], 0) / mine.length) as RGB;
    const name = nameColor(rgbToHex(mean));
    const prev = byName.get(name);
    const n = (prev?.n ?? 0) + mine.length;
    const rgb = prev
      ? (prev.rgb.map((v, ch) => (v * prev.n + mean[ch] * mine.length) / n) as RGB)
      : mean;
    byName.set(name, { n, rgb });
  }
  return rgbToHex([...byName.values()].reduce((a, b) => (b.n > a.n ? b : a)).rgb);
}
