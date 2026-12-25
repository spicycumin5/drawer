/** Garment masks are square grids of scores: above 0 is garment, below 0 is not. */
export type Mask = { size: number; data: Float32Array; quality: number };

const area = (m: Mask) => m.data.reduce((n, v) => n + (v > 0 ? 1 : 0), 0);

/**
 * Where two garments overlap, the smaller one is worn on top, like a shirt under an open jacket.
 * Thin things such as belts are left in place, or they would slice a dress in two.
 */
export function separate(masks: Mask[]): Mask[] {
  const areas = masks.map(area);
  return masks.map((m, i) => {
    const above = masks.filter((o, j) => j !== i && o.quality > 0.6 && areas[j] < areas[i] && areas[j] > areas[i] * 0.12);
    if (!above.length) return m;
    const data = m.data.map((v, p) => above.reduce((s, o) => (o.data[p] > 0 ? Math.min(s, -o.data[p]) : s), v));
    return { ...m, data };
  });
}

/** Evens out jagged edges by averaging each cell with its neighbors. */
export function smooth(mask: Mask): Mask {
  const { size, data } = mask;
  const out = new Float32Array(data.length);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let sum = 0;
      let n = 0;
      for (let j = Math.max(0, y - 1); j <= Math.min(size - 1, y + 1); j++)
        for (let i = Math.max(0, x - 1); i <= Math.min(size - 1, x + 1); i++) {
          // Limiting each score stops one very sure cell from outvoting the rest.
          sum += Math.max(-4, Math.min(4, data[j * size + i]));
          n++;
        }
      out[y * size + x] = sum / n;
    }
  return { ...mask, data: out };
}

/** Removes stray specks, keeping real parts such as a second shoe or the other half of a jacket. */
export function clean(mask: Mask): Mask {
  const { size, data } = mask;
  const part = new Int32Array(data.length).fill(-1);
  const sizes: number[] = [];
  for (let start = 0; start < data.length; start++) {
    if (data[start] <= 0 || part[start] >= 0) continue;
    const id = sizes.length;
    const stack = [start];
    part[start] = id;
    let count = 0;
    while (stack.length) {
      const p = stack.pop()!;
      count++;
      const x = p % size;
      for (const q of [x > 0 ? p - 1 : -1, x < size - 1 ? p + 1 : -1, p - size, p + size]) {
        if (q >= 0 && q < data.length && data[q] > 0 && part[q] < 0) {
          part[q] = id;
          stack.push(q);
        }
      }
    }
    sizes.push(count);
  }
  const least = Math.max(0, ...sizes) * 0.08;
  return { ...mask, data: data.map((v, p) => (v > 0 && sizes[part[p]] < least ? -4 : v)) };
}

/** Score at a point given as fractions of the image, blended between grid cells for smooth edges. */
export function sample({ size, data }: Mask, u: number, v: number) {
  const x = Math.min(size - 1, Math.max(0, u * size - 0.5));
  const y = Math.min(size - 1, Math.max(0, v * size - 0.5));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(size - 1, x0 + 1);
  const y1 = Math.min(size - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  return (
    (data[y0 * size + x0] * (1 - fx) + data[y0 * size + x1] * fx) * (1 - fy) +
    (data[y1 * size + x0] * (1 - fx) + data[y1 * size + x1] * fx) * fy
  );
}
