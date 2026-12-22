import type { Shape } from './types';

/**
 * Finds flat coloured shapes (chart bars, diagram boxes) by grouping touching
 * pixels of the same colour. No model: this is measurement, and it is what lets
 * the app check a number read as text against the height of its bar.
 */
export function findShapes(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): { shapes: Shape[]; flatness: number; background: [number, number, number] } {
  const count = width * height;
  // 5 bits per channel absorbs compression noise and light antialiasing.
  const key = new Uint16Array(count);
  const histogram = new Map<number, number>();
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    const k = ((rgba[o] >> 3) << 10) | ((rgba[o + 1] >> 3) << 5) | (rgba[o + 2] >> 3);
    key[i] = k;
    histogram.set(k, (histogram.get(k) ?? 0) + 1);
  }
  let background = 0;
  let most = 0;
  for (const [k, n] of histogram) if (n > most) [background, most] = [k, n];
  const near = (a: number, b: number) =>
    Math.abs((a >> 10) - (b >> 10)) <= 1 && Math.abs(((a >> 5) & 31) - ((b >> 5) & 31)) <= 1 && Math.abs((a & 31) - (b & 31)) <= 1;
  let flat = 0;
  for (const [k, n] of histogram) if (near(k, background)) flat += n;

  const seen = new Uint8Array(count);
  const stack: number[] = [];
  const shapes: Shape[] = [];
  const minArea = count * 0.0008;
  for (let start = 0; start < count; start++) {
    if (seen[start] || near(key[start], background)) continue;
    const seed = key[start];
    let area = 0;
    let x0 = width;
    let y0 = height;
    let x1 = 0;
    let y1 = 0;
    let r = 0;
    let g = 0;
    let b = 0;
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % width;
      const y = (i - x) / width;
      area++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      r += rgba[i * 4];
      g += rgba[i * 4 + 1];
      b += rgba[i * 4 + 2];
      if (x > 0 && !seen[i - 1] && near(key[i - 1], seed)) (seen[i - 1] = 1), stack.push(i - 1);
      if (x < width - 1 && !seen[i + 1] && near(key[i + 1], seed)) (seen[i + 1] = 1), stack.push(i + 1);
      if (y > 0 && !seen[i - width] && near(key[i - width], seed)) (seen[i - width] = 1), stack.push(i - width);
      if (y < height - 1 && !seen[i + width] && near(key[i + width], seed)) (seen[i + width] = 1), stack.push(i + width);
    }
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    if (w < width * 0.02 || h < height * 0.008) continue;
    if (area < minArea && !(w > width * 0.06 && h > height * 0.05)) continue; // outlines have little area
    shapes.push({
      box: { x0, y0, x1: x1 + 1, y1: y1 + 1 },
      fill: area / (w * h),
      color: [Math.round(r / area), Math.round(g / area), Math.round(b / area)],
    });
  }
  const channel = (v: number) => Math.min(255, v * 8 + 4);
  return { shapes, flatness: flat / count, background: [channel(background >> 10), channel((background >> 5) & 31), channel(background & 31)] };
}

/** Scales shape boxes found on a small copy back to the frame the text was read from. */
export function scaleShapes(shapes: readonly Shape[], factor: number): Shape[] {
  return shapes.map((s) => ({
    ...s,
    box: { x0: s.box.x0 * factor, y0: s.box.y0 * factor, x1: s.box.x1 * factor, y1: s.box.y1 * factor },
  }));
}
