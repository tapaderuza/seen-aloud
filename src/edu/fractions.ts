import type { Box } from './types';

/** A line with something written right above and right below it, and nothing wider than the line: a fraction. */
export interface Fraction {
  bar: Box;
  above: Box;
  below: Box;
}

/** `height`: of the text around, in pixels. Works on the picture itself; the equals sign and table borders do not qualify. */
export function findFractions(rgba: Uint8ClampedArray, width: number, height: number, area: Box, text: number): Fraction[] {
  const x0 = Math.max(0, Math.floor(area.x0));
  const x1 = Math.min(width, Math.ceil(area.x1));
  const y0 = Math.max(0, Math.floor(area.y0));
  const y1 = Math.min(height, Math.ceil(area.y1));
  const [w, h] = [x1 - x0, y1 - y0];
  if (w < 4 || h < 8) return [];
  const o = (y: number, x: number) => ((y + y0) * width + x + x0) * 4;
  // The most common shade is the page.
  const shades = new Uint32Array(64);
  const luma = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = o(y, x);
    const l = 0.3 * rgba[p] + 0.59 * rgba[p + 1] + 0.11 * rgba[p + 2];
    luma[y * w + x] = l;
    shades[Math.min(63, l >> 2)]++;
  }
  const page = shades.indexOf(Math.max(...shades)) * 4 + 2;
  const ink = (y: number, x: number) => y >= 0 && y < h && x >= 0 && x < w && Math.abs(luma[y * w + x] - page) > 70;
  const inRow = (y: number, a: number, b: number) => {
    let n = 0;
    for (let x = a; x < b; x++) n += Number(ink(y, x));
    return n;
  };
  const out: Fraction[] = [];
  const thick = Math.max(3, 0.14 * text);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 0; x < w; ) {
      if (!ink(y, x)) {
        x++;
        continue;
      }
      let end = x;
      while (end < w && ink(y, end)) end++;
      const [a, b] = [x, end];
      x = end + 1;
      if (b - a < 0.45 * text || b - a > 0.9 * w + text) continue;
      if (out.some((f) => Math.abs(f.bar.y0 - y0 - y) <= thick + 2 && f.bar.x0 - x0 < b && f.bar.x1 - x0 > a)) continue;
      let bottom = y;
      while (bottom < h && inRow(bottom, a, b) > 0.8 * (b - a)) bottom++;
      if (bottom - y > thick) continue;
      const part = (from: number, step: number): Box | null => {
        // First ink within a short distance, then on until a clear gap.
        let near = from;
        while (Math.abs(near - from) < 0.75 * text && near >= 0 && near < h && !inRow(near, a, b)) near += step;
        if (near < 0 || near >= h || !inRow(near, a, b) || near === from) return null;
        let far = near;
        let empty = 0;
        while (far >= 0 && far < h && empty <= 0.12 * text && Math.abs(far - near) < 2.2 * text) {
          empty = inRow(far, a, b) ? 0 : empty + 1;
          far += step;
        }
        far -= step * empty;
        const [top, low] = step < 0 ? [far + 1, near + 1] : [near, far];
        if (low - top < 0.3 * text) return null; // the other stroke of an equals sign
        let [l, r] = [b, a];
        for (let yy = top; yy < low; yy++) for (let xx = a; xx < b; xx++) if (ink(yy, xx)) (l = Math.min(l, xx)), (r = Math.max(r, xx + 1));
        // Writing that goes on past the line is not on top of it: an underlined word, a table.
        for (let yy = top; yy < low; yy++) if (ink(yy, a - 3) || ink(yy, b + 2)) return null;
        return { x0: l + x0, x1: r + x0, y0: top + y0, y1: low + y0 };
      };
      const above = part(y - 1, -1);
      const below = above && part(bottom, 1);
      if (above && below) out.push({ bar: { x0: a + x0, x1: b + x0, y0: y + y0, y1: bottom + y0 }, above, below });
    }
  }
  return out;
}

const FUNCTION = /^\p{L}{0,3}(?:sin|sen|cos|tan|log|exp|lim|max|min|det|mod|arg)h?\p{L}{0,2}$/iu;
/** Beside a sign, three letters together are a product ("mcT") and not a word. */
const longWords = (text: string) => (text.match(/[=∑∫√]/u.test(text) ? /\p{L}{4,}/gu : /\p{L}{3,}/gu) ?? []).filter((w) => !FUNCTION.test(w)).length;

/** Writing that may belong to a formula: signs of mathematics, or letters on their own, and no words. */
export function looksMath(text: string): boolean {
  if (longWords(text) > 0) return false;
  if (/[=≈≤≥≠∑∫√∇∂∀∃∈∉⊂∪∩∅→]/u.test(text)) return /[\p{L}\p{N}]/u.test(text);
  return /[α-ωΓΔΘΛΣΦΨΩ]/u.test(text) || (/[+\-−()|^]/u.test(text) && /(?<!\p{L})\p{L}(?!\p{L})/u.test(text));
}

export interface FormulaArea {
  box: Box;
  /** Light ink on a dark page. */
  dark: boolean;
}

/**
 * Where the formulas are, whole: what the text reader took for a line is only its middle storey. From there the
 * box grows while there is ink close to it, and stops at anything written in words.
 */
export function formulaAreas(rgba: Uint8ClampedArray, width: number, height: number, phrases: ReadonlyArray<{ text: string; box: Box; conf?: number }>, usual = 0): FormulaArea[] {
  const seeds = phrases.filter((p) => looksMath(p.text));
  // Many lines with signs are a program, or a table.
  if (!seeds.length || seeds.length > 12) return [];
  const walls = phrases.filter((p) => longWords(p.text) > 0).map((p) => p.box);
  const luma = (x: number, y: number) => {
    const o = (y * width + x) * 4;
    return 0.3 * rgba[o] + 0.59 * rgba[o + 1] + 0.11 * rgba[o + 2];
  };
  const out: FormulaArea[] = [];
  for (const seed of [...seeds].sort((a, b) => b.box.x1 - b.box.x0 - (a.box.x1 - a.box.x0))) {
    const inside = (b: Box) => (seed.box.x0 + seed.box.x1) / 2 > b.x0 && (seed.box.x0 + seed.box.x1) / 2 < b.x1 && (seed.box.y0 + seed.box.y1) / 2 > b.y0 && (seed.box.y0 + seed.box.y1) / 2 < b.y1;
    if (out.some((f) => inside(f.box))) continue;
    const text = Math.min(90, seed.conf === 0 && usual ? usual : seed.box.y1 - seed.box.y0);
    const near = { x0: Math.max(0, Math.floor(seed.box.x0 - 8 * text)), x1: Math.min(width, Math.ceil(seed.box.x1 + 8 * text)), y0: Math.max(0, Math.floor(seed.box.y0 - 3 * text)), y1: Math.min(height, Math.ceil(seed.box.y1 + 3 * text)) };
    const shades = new Uint32Array(64);
    for (let y = near.y0; y < near.y1; y += 2) for (let x = near.x0; x < near.x1; x += 2) shades[Math.min(63, luma(x, y) >> 2)]++;
    const page = shades.indexOf(Math.max(...shades)) * 4 + 2;
    const wall = (x: number, y: number) => walls.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1);
    const ink = (x: number, y: number) => Math.abs(luma(x, y) - page) > 60 && !wall(x, y);
    // "E =" goes on after a gap: the fraction beside it stands apart.
    const [open, end] = [/^\s*[=<>≤≥≈+\-−]/u.test(seed.text) ? 2.5 : 0.9, /[=<>≤≥≈+\-−]\s*$/u.test(seed.text) ? 2.5 : 0.9];
    let box = { x0: Math.floor(seed.box.x0), x1: Math.ceil(seed.box.x1), y0: Math.floor(seed.box.y0), y1: Math.ceil(seed.box.y1) };
    for (let turn = 0; turn < 12; turn++) {
      const wide = { x0: Math.max(near.x0, Math.round(box.x0 - (turn < 2 ? open : 0.9) * text)), x1: Math.min(near.x1, Math.round(box.x1 + (turn < 2 ? end : 0.9) * text)), y0: Math.max(near.y0, Math.round(box.y0 - 0.45 * text)), y1: Math.min(near.y1, Math.round(box.y1 + 0.45 * text)) };
      const found = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
      for (let y = wide.y0; y < wide.y1; y++) {
        for (let x = wide.x0; x < wide.x1; x++) {
          if (!ink(x, y)) continue;
          if (x < found.x0) found.x0 = x;
          if (x > found.x1) found.x1 = x;
          if (y < found.y0) found.y0 = y;
          if (y > found.y1) found.y1 = y;
        }
      }
      if (!Number.isFinite(found.x0)) break;
      const grown = { x0: found.x0, x1: found.x1 + 1, y0: found.y0, y1: found.y1 + 1 };
      const same = grown.x0 === box.x0 && grown.x1 === box.x1 && grown.y0 === box.y0 && grown.y1 === box.y1;
      box = grown;
      if (same) break;
    }
    const [w, h] = [box.x1 - box.x0, box.y1 - box.y0];
    // Ink up to the border of the search is a frame, a drawing or a page of signs.
    if (w < 1.5 * text || h > 6 * text || w > 0.95 * width || box.y0 <= near.y0 + 1 || box.y1 >= near.y1 - 1) continue;
    const pad = Math.round(0.2 * text) + 2;
    out.push({ box: { x0: Math.max(0, box.x0 - pad), x1: Math.min(width, box.x1 + pad), y0: Math.max(0, box.y0 - pad), y1: Math.min(height, box.y1 + pad) }, dark: page < 110 });
  }
  return out.length > 5 ? [] : out;
}
