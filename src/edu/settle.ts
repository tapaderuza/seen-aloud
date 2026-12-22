import type { SceneInput } from './build';
import { withoutFurniture } from './furniture';
import { withoutRoom } from './room';
import type { Box, FrameReading } from './types';

/**
 * Recorded lessons cut between cameras and let titles fade in. Each cut looks like a new screen, and a title
 * caught halfway reads as nonsense. Once everything is read, neighbours that say the same become one, a screen
 * that was still appearing gives way to the finished one, and stretches with nothing to read become one.
 */
const HALFWAY_SECONDS = 4;
const LEAVING_SECONDS = 8;
const GLIMPSE_SECONDS = 4;

export function settle(inputs: readonly SceneInput[]): SceneInput[] {
  const out: SceneInput[] = [];
  // With a generative model, each picture may have its own words even when nothing is written on it.
  if (inputs.some((i) => i.model)) return [...inputs];
  /** When the last picture kept began, which can be long after the scene it closes. */
  let since = 0;
  const readings = withoutRoom(withoutFurniture(inputs.map((i) => i.reading)));
  for (const now of inputs.map((i, k) => ({ ...i, reading: readings[k] }))) {
    const before = out.at(-1);
    const span = before && { ...now.range, start: before.range.start };
    if (before && span && blank(before.reading) && blank(now.reading)) out[out.length - 1] = { ...before, range: { ...before.range, end: now.range.end } };
    // The last picture is the finished one: bars grow after their names.
    else if (before && span && sameWriting(before.reading, now.reading)) out[out.length - 1] = { ...now, range: span };
    else if (before && span && before.range.end - before.range.start <= HALFWAY_SECONDS && appearing(before.reading, now.reading)) out[out.length - 1] = { ...now, range: span };
    // Someone typing or moving through a program: a state shown for a moment and nearly the same as the next is a step on the way.
    else if (before && span && before.range.end - since < GLIMPSE_SECONDS && nearlySame(before.reading, now.reading)) out[out.length - 1] = { ...now, range: span };
    else if (before && span && now.range.end - now.range.start <= LEAVING_SECONDS && leaving(before.reading, now.reading)) out[out.length - 1] = { ...before, range: { ...before.range, end: now.range.end } };
    else out.push(now);
    if (out.at(-1)!.reading === now.reading) since = now.range.start;
  }
  return out;
}

const flat = (s: string) => s.toLowerCase().replace(/\s+/gu, '');
const written = (r: FrameReading) => r.phrases.filter((p) => /[\p{L}\p{N}]{2}/u.test(p.text) && p.conf >= 55);
const blank = (r: FrameReading) => written(r).length === 0;

function sameWriting(a: FrameReading, b: FrameReading): boolean {
  const [x, y] = [written(a), written(b)];
  if (!x.length || !y.length) return false;
  const has = (list: typeof x, text: string) => list.some((p) => flat(p.text) === flat(text));
  // One symbol can be the news ("x > 0", "x >= 0"), so only an exact match counts.
  return x.every((p) => has(y, p.text)) && y.every((p) => has(x, p.text));
}

/** Four lines out of five are the same, in a screen with enough of them to tell. */
function nearlySame(a: FrameReading, b: FrameReading): boolean {
  const [x, y] = [written(a).map((p) => flat(p.text)), written(b).map((p) => flat(p.text))];
  return x.length >= 5 && x.filter((t) => y.includes(t)).length >= 0.8 * x.length;
}

/** Letters that fall or fade out: less of the same writing, no figure and nothing drawn that was not there. */
function leaving(a: FrameReading, b: FrameReading): boolean {
  const size = (r: FrameReading) => written(r).reduce((n, p) => n + flat(p.text).length, 0);
  if (!written(b).length || /\d/u.test(written(b).map((p) => p.text).join('')) || size(b) > size(a)) return false;
  return b.shapes.length <= a.shapes.length && (b.pictures?.length ?? 0) <= (a.pictures?.length ?? 0) && appearing(b, a);
}

/**
 * Most of what is written in the first is in the second. Pairs of letters are not enough: any two Spanish
 * sentences share most of them, and a short slide after a long one was taken for the end of the long one and
 * lost in silence. Runs of four letters are only shared by the same words.
 */
function appearing(a: FrameReading, b: FrameReading): boolean {
  const runs = (r: FrameReading, n: number) => {
    const t = flat(r.phrases.map((p) => p.text).join('')).replace(/[^\p{L}\p{N}]/gu, '');
    return Array.from({ length: Math.max(0, t.length - n + 1) }, (_, i) => t.slice(i, i + n));
  };
  const shared = (n: number) => {
    const [x, left] = [runs(a, n), runs(b, n)];
    if (!x.length) return 1;
    let found = 0;
    for (const p of x) {
      const i = left.indexOf(p);
      if (i >= 0) (found += 1), left.splice(i, 1);
    }
    return found / x.length;
  };
  if (!runs(a, 2).length || runs(b, 2).length < runs(a, 2).length) return false;
  return shared(2) >= 0.6 && shared(4) >= 0.4;
}

/** Ink nobody could read that was not already there, and is not part of a photograph. */
export function newUnread(now: FrameReading, before: FrameReading | undefined): Box[] {
  const over = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  const area = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0);
  const old = [...(before?.unread ?? []), ...(before?.phrases.map((p) => p.box) ?? []), ...(now.pictures ?? [])];
  return now.unread.filter((b) => !old.some((o) => over(o, b) > 0.3 * area(b)));
}
