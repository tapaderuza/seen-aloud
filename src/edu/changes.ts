import type { TimeRange } from '../core/types';
import type { Box } from './types';

/**
 * Finds the moments when what is written on the screen changes, even a single
 * digit, while ignoring a moving webcam picture or a cursor. The original scene
 * detector looks for cuts in film; lectures change in small, still steps.
 */

export interface GraySample {
  time: number;
  /** One byte per pixel, all samples the same size. */
  luma: Uint8Array;
}

const CELL = 8;
const PIXEL_STEP = 28;
/** Cells that changed in more than this share of samples hold moving pictures, not text. */
const MOVING_SHARE = 0.35;
/** Steps looked at around each moment to tell what moves: 20 s at the usual pace of two pictures a second. */
const WINDOW = 40;

function changedCells(a: Uint8Array, b: Uint8Array, width: number, height: number, step = PIXEL_STEP): Uint16Array {
  const cols = Math.ceil(width / CELL);
  const out = new Uint16Array(cols * Math.ceil(height / CELL));
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) < step) continue;
    out[Math.floor(Math.floor(i / width) / CELL) * cols + Math.floor((i % width) / CELL)]++;
  }
  return out;
}

export interface StableScene extends TimeRange {
  /** The last sample before the next change: a slide that builds up is then complete. */
  keyframeTime: number;
}

/**
 * The part of the screen that never stops moving (a webcam, a clip), as one box
 * per region in fractions of the frame. A region that fills most of the frame is
 * the content itself, so it is not reported.
 */
export function movingRegions(samples: readonly GraySample[], width: number, height: number, from = -Infinity, to = Infinity): Box[] {
  const inside = samples.filter((s) => s.time >= from && s.time <= to);
  return regionsOf(inside.slice(1).map((s, i) => changedCells(inside[i].luma, s.luma, width, height)), width, height);
}

function regionsOf(steps: readonly Uint16Array[], width: number, height: number): Box[] {
  if (steps.length < 8) return [];
  const cols = Math.ceil(width / CELL);
  const moving = new Set<number>();
  for (let c = 0; c < steps[0].length; c++) {
    if (steps.filter((s) => s[c] >= 3).length / steps.length > MOVING_SHARE) moving.add(c);
  }
  const regions: Box[] = [];
  while (moving.size) {
    const first = moving.values().next().value as number;
    moving.delete(first);
    const stack = [first];
    let count = 0;
    let [x0, y0, x1, y1] = [cols, Infinity, 0, 0];
    while (stack.length) {
      const c = stack.pop()!;
      const x = c % cols;
      const y = (c - x) / cols;
      count++;
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      // Two cells apart still belongs together: parts of a face can stay still.
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const n = c + dy * cols + dx;
          if (x + dx >= 0 && x + dx < cols && moving.delete(n)) stack.push(n);
        }
    }
    const box = { x0: (x0 * CELL) / width, y0: (y0 * CELL) / height, x1: Math.min(1, ((x1 + 1) * CELL) / width), y1: Math.min(1, ((y1 + 1) * CELL) / height) };
    if (count >= 4 && (box.x1 - box.x0) * (box.y1 - box.y0) < 0.4) regions.push(box);
  }
  return regions;
}

export function stableScenes(
  samples: readonly GraySample[],
  width: number,
  height: number,
  duration: number,
  minSceneSec = 2,
): StableScene[] {
  if (!(duration > 0) || samples.length === 0) return [];
  const steps = samples.slice(1).map((s, i) => changedCells(samples[i].luma, s.luma, width, height));
  const cells = steps[0]?.length ?? 0;
  const cols = Math.ceil(width / CELL);
  // What moves is judged around each moment: in a lesson that cuts between a camera and full slides, the place
  // where the lecturer was a minute ago now holds words.
  const windows = new Map<number, { moving: Uint8Array; still: number }>();
  const around = (i: number) => {
    const w = Math.floor(i / (WINDOW / 2));
    const known = windows.get(w);
    if (known) return known;
    const middle = Math.floor(((w + 0.5) * WINDOW) / 2);
    const from = Math.max(0, Math.min(middle - WINDOW / 2, steps.length - WINDOW));
    const part = steps.slice(from, from + WINDOW);
    const moving = new Uint8Array(cells);
    if (part.length >= 8) {
      for (let c = 0; c < cells; c++) {
        let n = 0;
        for (const s of part) if (s[c] >= 3) n++;
        if (n / part.length > MOVING_SHARE) moving[c] = 1;
      }
    }
    for (const r of regionsOf(part, width, height)) {
      for (let y = Math.max(0, Math.floor((r.y0 * height) / CELL) - 1); y <= Math.min(cells / cols - 1, Math.ceil((r.y1 * height) / CELL)); y++)
        for (let x = Math.max(0, Math.floor((r.x0 * width) / CELL) - 1); x <= Math.min(cols - 1, Math.ceil((r.x1 * width) / CELL)); x++) moving[y * cols + x] = 1;
    }
    const found = { moving, still: moving.reduce((n, m) => n + (m ? 0 : 1), 0) };
    windows.set(w, found);
    return found;
  };
  const starts = [0];
  for (let i = 0; i < steps.length; i++) {
    const { moving, still } = around(i);
    let touched = 0;
    let pixels = 0;
    for (let c = 0; c < cells; c++) {
      if (moving[c] || steps[i][c] < 2) continue;
      touched++;
      pixels += steps[i][c];
    }
    // Two neighbouring cells of new ink are about one digit at this size.
    if (touched < 2 || pixels < 6 || still === 0) continue;
    const time = samples[i + 1].time;
    const last = starts[starts.length - 1];
    if (time >= duration - 0.2) continue;
    // Changes that follow quickly are one build or one transition: move the start, keep one scene.
    if (time - last < minSceneSec && starts.length > 1) starts[starts.length - 1] = last;
    else if (time - last >= minSceneSec) starts.push(time);
  }
  return starts.map((start, i) => {
    const end = starts[i + 1] ?? duration;
    const inside = samples.filter((s) => s.time >= start && s.time <= end - 0.25);
    const key = inside.length ? inside[inside.length - 1].time : (start + end) / 2;
    return { start: round(start), end: round(end), keyframeTime: round(Math.min(key, end - 0.1)) };
  });
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/**
 * A person or a room filmed, not a screen. In twenty recorded lessons (233 moments) at least 15 % of the picture
 * kept moving in every camera shot and at most 1 % in every slide; a slide with a small webcam keeps its flat page.
 */
export function isFilmed(samples: readonly GraySample[], width: number, height: number, from: number, to: number): boolean {
  const inside = samples.filter((s) => s.time >= from && s.time <= to);
  const all = inside.slice(1).map((s, i) => changedCells(inside[i].luma, s.luma, width, height, 12));
  // The cut itself changes everything and says nothing about movement; a camera carried by hand changes everything all the time.
  const calm = all.filter((s) => s.reduce((n, c) => n + Number(c >= 3), 0) < 0.35 * s.length);
  const steps = calm.length >= 0.75 * all.length ? calm : all;
  if (steps.length < 2) return false;
  let moving = 0;
  for (let c = 0; c < steps[0].length; c++) if (steps.filter((s) => s[c] >= 3).length > 0.2 * steps.length) moving++;
  if (moving < 0.12 * steps[0].length) return false;
  const { luma } = inside[inside.length >> 1];
  const tones = new Uint32Array(256);
  for (const v of luma) tones[Math.round(v)]++;
  const most = tones.indexOf(Math.max(...tones));
  let flat = 0;
  for (let k = Math.max(0, most - 3); k <= Math.min(255, most + 3); k++) flat += tones[k];
  return flat < 0.35 * luma.length;
}
