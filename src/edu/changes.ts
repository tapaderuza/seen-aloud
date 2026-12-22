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
  /** The last moment of the scene with nothing moving: a slide that builds up is then complete. */
  keyframeTime: number;
  /** Another still moment of the same picture, far from the first, for a second look. */
  secondTime?: number;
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
  /** Cells that changed between two samples, out of what does not move all the time. */
  const stir = (i: number, step = PIXEL_STEP) => {
    const { moving } = around(Math.min(i, steps.length - 1));
    const s = step === PIXEL_STEP ? steps[i] : changedCells(samples[i].luma, samples[i + 1].luma, width, height, step);
    let n = 0;
    for (let c = 0; c < cells; c++) if (!moving[c] && s[c] >= 3) n++;
    return n;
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
  // A fade moves many pixels a little: a finer eye than the one that finds the changes, towards the sample before and,
  // unless it is already the next scene, the one after. A pointer or a blinking cursor is a few cells.
  const few = Math.max(4, 0.01 * cells);
  const looked = starts.map((start, i) => {
    const end = starts[i + 1] ?? duration;
    const inside = samples.flatMap((s, k) => (s.time >= start && s.time <= end - 0.25 ? [k] : []));
    const last = inside[inside.length - 1];
    const calm = new Set(inside.filter((k) => (k === 0 || k === inside[0] || stir(k - 1, 10) <= few) && (k >= last || stir(k, 10) <= few)));
    return { start, end, inside, calm };
  });
  const quiet = (i: number) => looked[i] !== undefined && looked[i].calm.size >= 0.5 * looked[i].inside.length;
  const scenes: StableScene[] = [];
  looked.forEach(({ start, end, inside, calm }, i) => {
    if (!inside.length) return void scenes.push({ start: round(start), end: round(end), keyframeTime: round(Math.min((start + end) / 2, end - 0.1)) });
    const at = [...calm].at(-1) ?? inside[inside.length - 1]; // kept in order of time
    const before = scenes.at(-1);
    // Two or three seconds that never settle, between two screens that do, are the passage from one to the other.
    // Not beside a camera, nor several in a row: there a title that moves is all there is of a slide.
    if (!calm.size && end - start <= 3 && inside.length > 1 && before && quiet(i - 1) && quiet(i + 1)) return void (before.end = round(end));
    // The farthest calm sample with the same picture, to read the same writing from other compressed pixels.
    let second: number | undefined;
    for (const k of inside) {
      if (samples[at].time - samples[k].time < 1) break;
      if (!calm.has(k)) continue;
      const { moving } = around(Math.min(k, steps.length - 1));
      const d = changedCells(samples[k].luma, samples[at].luma, width, height);
      let n = 0;
      for (let c = 0; c < cells; c++) if (!moving[c] && d[c] >= 2) n++;
      if (n <= 2) { second = samples[k].time; break; }
    }
    scenes.push({ start: round(start), end: round(end), keyframeTime: round(Math.min(samples[at].time, end - 0.1)), ...(second !== undefined && { secondTime: round(second) }) });
  });
  return scenes;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

const NEAR_SECONDS = 4;

/**
 * The part of the picture that shows a person or a room filmed, and not a screen: all of it, one side beside the
 * slide, or none. In twenty recorded lessons (233 moments) at least 15 % of the picture kept moving in every camera
 * shot and at most 1 % in every slide. `at` is the moment that is read; it is judged by the seconds around it.
 */
export function filmedPart(samples: readonly GraySample[], width: number, height: number, from: number, to: number, at: number): Box | null {
  const inside = samples.filter((s) => s.time >= Math.max(from, at - NEAR_SECONDS) && s.time <= Math.min(to, at + NEAR_SECONDS));
  const all = inside.slice(1).map((s, i) => changedCells(inside[i].luma, s.luma, width, height, 12));
  // The cut itself changes everything and says nothing about movement; a camera carried by hand changes everything all the time.
  const calm = all.filter((s) => s.reduce((n, c) => n + Number(c >= 3), 0) < 0.35 * s.length);
  const steps = calm.length >= 0.75 * all.length ? calm : all;
  if (steps.length < 2) return null;
  // A camera never holds completely still. When a third of the steps do, what moved was one slide turning into another.
  const quiet = steps.filter((x) => x.reduce((n, c) => n + Number(c >= 3), 0) <= 0.01 * x.length).length;
  if (quiet >= steps.length / 3) return null;
  const cells = steps[0].length;
  const cols = Math.ceil(width / CELL);
  const rows = cells / cols;
  const inColumn = new Uint16Array(cols);
  for (let c = 0; c < cells; c++) if (steps.filter((s) => s[c] >= 3).length > 0.2 * steps.length) inColumn[c % cols]++;
  const count = (a: number, b: number) => inColumn.subarray(a, b).reduce((n, x) => n + x, 0);
  const moving = count(0, cols);
  if (moving >= 0.12 * cells) {
    const { luma } = inside[inside.length >> 1];
    const tones = new Uint32Array(256);
    for (const v of luma) tones[Math.round(v)]++;
    const most = tones.indexOf(Math.max(...tones));
    const around = (k: number, reach: number) => tones.subarray(Math.max(0, k - reach), k + reach + 1).reduce((n, x) => n + x, 0);
    // A hand drawing on a board: nearly everything is the pale board, and what is being drawn is the lesson.
    let board = 0;
    for (let k = 0; k < 256; k++) board = Math.max(board, around(k, 24));
    if (board > 0.8 * luma.length) return null;
    if (around(most, 3) < 0.35 * luma.length) return { x0: 0, y0: 0, x1: 1, y1: 1 };
  }
  // Slide on one side, lecturer on the other: everything that moves is on one side, all along its width.
  if (moving < 0.06 * cells) return null;
  let first = 0;
  while (count(0, first + 1) <= 0.02 * moving) first++;
  let last = cols;
  while (count(last - 1, cols) <= 0.02 * moving) last--;
  const tall = (a: number, b: number) => {
    let top = 0;
    for (let y = 0; y < rows; y++) for (let x = a; x < b; x++) if (steps.filter((s) => s[y * cols + x] >= 3).length > 0.2 * steps.length) { top++; break; }
    return top >= 0.6 * rows;
  };
  if (first >= 0.3 * cols && first <= 0.75 * cols && last > 0.85 * cols && tall(first, cols)) return { x0: first / cols, y0: 0, x1: 1, y1: 1 };
  if (last <= 0.7 * cols && last >= 0.25 * cols && first < 0.15 * cols && tall(0, last)) return { x0: 0, y0: 0, x1: last / cols, y1: 1 };
  return null;
}
