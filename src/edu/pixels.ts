import type { Box, Shape } from './types';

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
    const [sr, sg, sb] = [rgba[start * 4], rgba[start * 4 + 1], rgba[start * 4 + 2]];
    // Compared with the first pixel, not in fixed steps: a flat bar whose colour sits on the edge of a step stays whole.
    const same = (i: number) =>
      Math.abs(rgba[i * 4] - sr) <= 20 && Math.abs(rgba[i * 4 + 1] - sg) <= 20 && Math.abs(rgba[i * 4 + 2] - sb) <= 20 && !near(key[i], background);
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
      if (x > 0 && !seen[i - 1] && same(i - 1)) (seen[i - 1] = 1), stack.push(i - 1);
      if (x < width - 1 && !seen[i + 1] && same(i + 1)) (seen[i + 1] = 1), stack.push(i + 1);
      if (y > 0 && !seen[i - width] && same(i - width)) (seen[i - width] = 1), stack.push(i - width);
      if (y < height - 1 && !seen[i + width] && same(i + width)) (seen[i + width] = 1), stack.push(i + width);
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
  for (const box of enclosed(key, background, width, height)) {
    const same = (s: Box) => Math.abs(s.x0 - box.x0) + Math.abs(s.x1 - box.x1) + Math.abs(s.y0 - box.y0) + Math.abs(s.y1 - box.y1) < 24;
    if (!shapes.some((s) => same(s.box))) shapes.push({ box, fill: 0.1, color: [channel(background >> 10), channel((background >> 5) & 31), channel(background & 31)] });
  }
  return { shapes: mergeFragments(shapes), flatness: flat / count, background: [channel(background >> 10), channel((background >> 5) & 31), channel(background & 31)] };
}

/**
 * Boxes drawn with a thin line, whatever its colour: page that cannot be reached from the edge of the picture.
 * Boxes that touch are the cells of a grid and not the steps of a diagram.
 */
function enclosed(key: Uint16Array, background: number, width: number, height: number): Box[] {
  const near = (k: number) => Math.abs((k >> 10) - (background >> 10)) <= 1 && Math.abs(((k >> 5) & 31) - ((background >> 5) & 31)) <= 1 && Math.abs((k & 31) - (background & 31)) <= 1;
  const open = new Uint8Array(key.length);
  for (let i = 0; i < key.length; i++) open[i] = Number(near(key[i]));
  const boxes: Box[] = [];
  const stack: number[] = [];
  const fill = (start: number) => {
    let [x0, y0, x1, y1, n, edge] = [width, height, 0, 0, 0, false];
    open[start] = 0;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % width;
      const y = (i - x) / width;
      n++;
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) edge = true;
      if (x > 0 && open[i - 1]) (open[i - 1] = 0), stack.push(i - 1);
      if (x < width - 1 && open[i + 1]) (open[i + 1] = 0), stack.push(i + 1);
      if (y > 0 && open[i - width]) (open[i - width] = 0), stack.push(i - width);
      if (y < height - 1 && open[i + width]) (open[i + width] = 0), stack.push(i + width);
    }
    const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
    if (!edge && n > 0.004 * key.length && n < 0.25 * key.length && n > 0.5 * w * h && h > 0.04 * height) boxes.push({ x0: Math.max(0, x0 - 2), y0: Math.max(0, y0 - 2), x1: Math.min(width, x1 + 3), y1: Math.min(height, y1 + 3) });
  };
  for (let i = 0; i < open.length; i++) if (open[i]) fill(i);
  const apart = 0.012 * width;
  return boxes.filter((a) => !boxes.some((b) => a !== b && Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1) < apart && Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1) < apart));
}

/**
 * Where the slide is in a recording that also shows the lecturer's camera or black bands. Each column of the
 * picture is black down to some row and black again from another: a slide and a camera beside it start and
 * end at different rows. Returns null when the whole picture is the slide, or when it cannot be told.
 */
export function slideArea(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number): Box | null {
  const black = (x: number, y: number) => {
    const o = (y * width + x) * 4;
    return rgba[o] < 24 && rgba[o + 1] < 24 && rgba[o + 2] < 24;
  };
  const spans = Array.from({ length: width }, (_, x) => {
    let top = 0;
    while (top < height && black(x, top)) top++;
    let bottom = height;
    while (bottom > top && black(x, bottom - 1)) bottom--;
    return { top, bottom };
  });
  const alike = (a: { top: number; bottom: number }, b: { top: number; bottom: number }) => Math.abs(a.top - b.top) <= 0.03 * height && Math.abs(a.bottom - b.bottom) <= 0.03 * height;
  const runs: Array<{ x0: number; x1: number; top: number; bottom: number }> = [];
  for (let x = 0; x < width; x++) {
    const last = runs[runs.length - 1];
    if (last && alike(last, spans[x])) last.x1 = x + 1;
    else runs.push({ x0: x, x1: x + 1, ...spans[x] });
  }
  const area = (r: { x0: number; x1: number; top: number; bottom: number }) => (r.x1 - r.x0) * (r.bottom - r.top);
  const best = runs.reduce((a, b) => (area(b) > area(a) ? b : a));
  const box = { x0: best.x0, y0: best.top, x1: best.x1, y1: best.bottom };
  const share = area(best) / (width * height);
  if (share > 0.97 || share < 0.3) return null;
  // What is left out must be black or a camera, never more of the same slide on black.
  let dark = 0;
  let outside = 0;
  for (let y = 0; y < height; y += 2)
    for (let x = 0; x < width; x += 2) {
      if (x >= box.x0 && x < box.x1 && y >= box.y0 && y < box.y1) continue;
      outside++;
      if (black(x, y)) dark++;
    }
  return dark > 0.3 * outside ? box : null;
}

/** Compression can split one bar into a body and a rim of almost the same colour. They are one shape. */
function mergeFragments(shapes: readonly Shape[]): Shape[] {
  const out: Shape[] = [];
  const size = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0);
  for (const s of [...shapes].sort((a, b) => size(b.box) - size(a.box))) {
    const host = out.find(
      (o) =>
        o.color.every((c, i) => Math.abs(c - s.color[i]) <= 40) &&
        s.box.x0 >= o.box.x0 - 3 && s.box.y0 >= o.box.y0 - 3 && s.box.x1 <= o.box.x1 + 3 && s.box.y1 <= o.box.y1 + 3,
    );
    if (!host) out.push({ ...s });
    else {
      if (s.fill > host.fill) host.color = s.color;
      const area = host.fill * size(host.box) + s.fill * size(s.box);
      host.box = { x0: Math.min(host.box.x0, s.box.x0), y0: Math.min(host.box.y0, s.box.y0), x1: Math.max(host.box.x1, s.box.x1), y1: Math.max(host.box.y1, s.box.y1) };
      host.fill = Math.min(1, area / size(host.box));
    }
  }
  return out;
}

/** Scales shape boxes found on a small copy back to the frame the text was read from. */
export function scaleShapes(shapes: readonly Shape[], factor: number): Shape[] {
  return shapes.map((s) => ({
    ...s,
    box: { x0: s.box.x0 * factor, y0: s.box.y0 * factor, x1: s.box.x1 * factor, y1: s.box.y1 * factor },
  }));
}

/**
 * Marks on the page that nobody read: ink outside every phrase and shape, about
 * the size of text. A recogniser that skips a digit says nothing about it, and a
 * table read without one of its cells would sound complete. This is how the app knows.
 */
export function unreadInk(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  background: readonly [number, number, number],
  known: readonly Box[],
): Box[] {
  const ink = new Uint8Array(width * height);
  for (let i = 0; i < ink.length; i++) {
    const o = i * 4;
    const d = Math.max(Math.abs(rgba[o] - background[0]), Math.abs(rgba[o + 1] - background[1]), Math.abs(rgba[o + 2] - background[2]));
    if (d > 60) ink[i] = 1;
  }
  const pad = 3;
  for (const b of known) {
    for (let y = Math.max(0, Math.floor(b.y0 - pad)); y < Math.min(height, b.y1 + pad); y++)
      ink.fill(0, y * width + Math.max(0, Math.floor(b.x0 - pad)), y * width + Math.min(width, Math.ceil(b.x1 + pad)));
  }
  // Letters of one word are up to `reach` pixels apart.
  const reach = 5;
  const boxes: Box[] = [];
  const stack: number[] = [];
  for (let start = 0; start < ink.length; start++) {
    if (!ink[start]) continue;
    let [x0, y0, x1, y1, n] = [width, height, 0, 0, 0];
    ink[start] = 0;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % width;
      const y = (i - x) / width;
      n++;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -reach; dx <= reach; dx++) {
          const [nx, ny] = [x + dx, y + dy];
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const j = ny * width + nx;
          if (ink[j]) (ink[j] = 0), stack.push(j);
        }
    }
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    // Bullets and rules are smaller or thinner than a character; pictures are bigger.
    if (h < 0.021 * height || h > 0.13 * height || w < 3 || w > 0.5 * width || n < 9) continue;
    boxes.push({ x0, y0, x1: x1 + 1, y1: y1 + 1 });
  }
  return boxes;
}

type Rgb = [number, number, number];
export const apart = (a: Rgb, b: Rgb) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

/**
 * The colours around a piece of writing: what it is written on (a slice of a pie, a coloured cell) and the
 * little solid patch before it, which is how a legend ties a name to a colour.
 */
export function coloursAt(rgba: Uint8ClampedArray, width: number, height: number, box: Box): { ground: Rgb; key?: Rgb } {
  const at = (x: number, y: number): Rgb => {
    const o = (Math.min(height - 1, Math.max(0, Math.round(y))) * width + Math.min(width - 1, Math.max(0, Math.round(x)))) * 4;
    return [rgba[o], rgba[o + 1], rgba[o + 2]];
  };
  const h = box.y1 - box.y0;
  const votes = new Map<number, { n: number; sum: Rgb }>();
  for (let y = box.y0; y <= box.y1; y += 2) {
    for (let x = box.x0 - 0.2 * h; x <= box.x1 + 0.2 * h; x += 2) {
      const c = at(x, y);
      const k = ((c[0] >> 4) << 8) | ((c[1] >> 4) << 4) | (c[2] >> 4);
      const v = votes.get(k) ?? { n: 0, sum: [0, 0, 0] };
      v.n++;
      v.sum = [v.sum[0] + c[0], v.sum[1] + c[1], v.sum[2] + c[2]];
      votes.set(k, v);
    }
  }
  const most = [...votes.values()].reduce((a, b) => (b.n > a.n ? b : a));
  const ground = most.sum.map((v) => Math.round(v / most.n)) as Rgb;
  const middle = (box.y0 + box.y1) / 2;
  const half = 0.16 * h;
  for (let d = 0.35 * h; d <= 2.6 * h; d += 0.15 * h) {
    const x = box.x0 - d;
    if (x - half < 0) break;
    const key = at(x, middle);
    if (apart(key, ground) < 40) continue;
    const corners = [at(x - half, middle - half), at(x + half, middle - half), at(x - half, middle + half), at(x + half, middle + half)];
    // A legend patch is about as tall as its text. A bar next to a figure is not a patch.
    const small = apart(at(x, middle - 1.05 * h), key) >= 40 && apart(at(x, middle + 1.05 * h), key) >= 40;
    if (corners.every((c) => apart(c, key) < 24)) return small ? { ground, key } : { ground };
  }
  return { ground };
}

/**
 * Photographs and detailed drawings: shades that change little by little from one pixel to the next, over a wide
 * area. Flat slides, charts and text change all at once or not at all. What is already read does not count.
 */
export function findPictures(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number, read: readonly Box[]): Box[] {
  const cell = Math.max(8, Math.round(width / 80));
  const [cols, rows] = [Math.floor(width / cell), Math.floor(height / cell)];
  const luma = (i: number) => 0.3 * rgba[i * 4] + 0.59 * rgba[i * 4 + 1] + 0.11 * rgba[i * 4 + 2];
  let on = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const [x0, y0] = [c * cell, r * cell];
      if (read.some((b) => b.x0 < x0 + cell && b.x1 > x0 && b.y0 < y0 + cell && b.y1 > y0)) continue;
      let soft = 0;
      let n = 0;
      for (let y = y0; y < y0 + cell; y += 2)
        for (let x = x0; x < x0 + cell; x += 2) {
          const i = y * width + x;
          const here = luma(i);
          const step = Math.max(x + 1 < width ? Math.abs(luma(i + 1) - here) : 0, y + 1 < height ? Math.abs(luma(i + width) - here) : 0);
          n++;
          if (step >= 3 && step <= 30) soft++;
        }
      if (soft > 0.3 * n) on[r * cols + c] = 1;
    }
  // Small gaps inside a picture are part of it.
  const near = (m: Uint8Array, want: number) => m.map((_, i) => {
    const [r, c] = [Math.floor(i / cols), i % cols];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (r + dr >= 0 && r + dr < rows && c + dc >= 0 && c + dc < cols && m[(r + dr) * cols + c + dc] === want) return want;
    return 1 - want;
  });
  on = near(near(on, 1), 0);
  const out: Box[] = [];
  for (let start = 0; start < on.length; start++) {
    if (!on[start]) continue;
    const stack = [start];
    on[start] = 0;
    let [x0, y0, x1, y1, n] = [cols, rows, 0, 0, 0];
    while (stack.length) {
      const i = stack.pop()!;
      const [r, c] = [Math.floor(i / cols), i % cols];
      n++;
      [x0, y0, x1, y1] = [Math.min(x0, c), Math.min(y0, r), Math.max(x1, c), Math.max(y1, r)];
      for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const j = (r + dr) * cols + c + dc;
        if (r + dr >= 0 && r + dr < rows && c + dc >= 0 && c + dc < cols && on[j]) (on[j] = 0), stack.push(j);
      }
    }
    const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
    if (n > 0.025 * cols * rows && n > 0.55 * w * h && w > 5 && h > 5) out.push({ x0: x0 * cell, y0: y0 * cell, x1: (x1 + 1) * cell, y1: (y1 + 1) * cell });
  }
  return out;
}

export interface Arrow {
  from: Box;
  to: Box;
}

/**
 * Arrows drawn straight between two neighbouring boxes. The line has one thickness; the head is where it gets
 * clearly thicker, near one end. With a head at both ends, or at none, nothing is claimed.
 */
export function findArrows(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number, boxes: readonly Box[]): Arrow[] {
  const out: Arrow[] = [];
  const luma = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return 0.3 * rgba[i] + 0.59 * rgba[i + 1] + 0.11 * rgba[i + 2];
  };
  for (const across of [true, false]) {
    const [s0, s1, t0, t1] = across ? (['x0', 'x1', 'y0', 'y1'] as const) : (['y0', 'y1', 'x0', 'x1'] as const);
    for (const a of boxes)
      for (const b of boxes) {
        const gap = [Math.ceil(a[s1]) + 2, Math.floor(b[s0]) - 2];
        const band = [Math.ceil(Math.max(a[t0], b[t0])), Math.floor(Math.min(a[t1], b[t1]))];
        if (a === b || gap[1] - gap[0] < 12 || gap[1] - gap[0] > 0.4 * (across ? width : height) || band[1] - band[0] < 0.4 * Math.min(a[t1] - a[t0], b[t1] - b[t0])) continue;
        if (boxes.some((c) => c !== a && c !== b && c[s0] < gap[1] && c[s1] > gap[0] && c[t0] < band[1] && c[t1] > band[0])) continue;
        const at = (s: number, t: number) => (across ? luma(s, t) : luma(t, s));
        const shades = new Uint32Array(32);
        for (let s = gap[0]; s < gap[1]; s++) for (let t = band[0]; t < band[1]; t++) shades[Math.min(31, at(s, t) >> 3)]++;
        const ground = shades.indexOf(Math.max(...shades)) * 8 + 4;
        const ink: number[] = [];
        for (let s = gap[0]; s < gap[1]; s++) {
          let n = 0;
          for (let t = band[0]; t < band[1]; t++) n += Number(Math.abs(at(s, t) - ground) > 60);
          ink.push(n);
        }
        const drawn = ink.filter((n) => n > 0).sort((x, y) => x - y);
        if (drawn.length < 0.7 * ink.length) continue;
        const line = drawn[Math.floor(drawn.length * 0.3)];
        const head = drawn[drawn.length - 1];
        // Words on the arrow or a drawing between the boxes are not one line with a head.
        if (head < 1.8 * line || head < line + 4 || line > 0.25 * (band[1] - band[0]) || head > 0.7 * (band[1] - band[0])) continue;
        const thick = ink.flatMap((n, i) => (n > (line + head) / 2 ? [i / ink.length] : []));
        if (thick.every((p) => p > 0.5)) out.push({ from: a, to: b });
        else if (thick.every((p) => p < 0.5)) out.push({ from: b, to: a });
      }
  }
  return out;
}

/**
 * A person or a room filmed, not a screen: soft shades nearly everywhere and hardly any area of one flat tone.
 * Measured on recorded lessons (0.21 flat, 0.5 soft) and on slides (0.6–0.9 flat, 0.1–0.4 soft).
 */
export function isCamera(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number): boolean {
  const cell = Math.max(6, Math.round(width / 80));
  const tones = new Uint32Array(256);
  const luma = (i: number) => 0.3 * rgba[i * 4] + 0.59 * rgba[i * 4 + 1] + 0.11 * rgba[i * 4 + 2];
  const reach = Math.max(1, Math.round(width / 960));
  let [soft, cells, pixels] = [0, 0, 0];
  for (let y0 = 0; y0 + cell + reach < height; y0 += cell)
    for (let x0 = 0; x0 + cell + reach < width; x0 += cell) {
      let [n, all] = [0, 0];
      for (let y = y0; y < y0 + cell; y += 2)
        for (let x = x0; x < x0 + cell; x += 2) {
          const i = y * width + x;
          const here = luma(i);
          tones[Math.round(here)]++;
          pixels++;
          all++;
          const step = Math.max(Math.abs(luma(i + reach) - here), Math.abs(luma(i + reach * width) - here));
          if (step >= 1.5 && step <= 30) n++;
        }
      cells++;
      if (n > 0.25 * all) soft++;
    }
  if (!cells) return false;
  const most = tones.indexOf(Math.max(...tones));
  let flat = 0;
  for (let k = Math.max(0, most - 3); k <= Math.min(255, most + 3); k++) flat += tones[k];
  return soft > 0.3 * cells && flat < 0.32 * pixels;
}
