import type { Box, FrameReading, Phrase } from './types';

/**
 * What a lesson shows does not start again at every frame. The same pixels say the same, so a line read well
 * once stays read, and one read twice in different ways is not two pieces of news. Nothing here guesses: a
 * text is only taken from a moment in which that part of the picture was the same, block by block.
 */
export interface Grey {
  luma: Uint8Array;
  width: number;
  height: number;
}

const BLOCK = 6;
/** Mean change of a block, out of 255. Video compression stays under 12; one digit turned into another goes over 40. */
const STEP = 22;

export function greyOf(canvas: HTMLCanvasElement): Grey {
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height);
  const luma = new Uint8Array(width * height);
  for (let p = 0; p < luma.length; p++) luma[p] = (data[p * 4] * 299 + data[p * 4 + 1] * 587 + data[p * 4 + 2] * 114) / 1000;
  return { luma, width, height };
}

/** True when nothing changed inside the box from one picture to the other. */
export function samePixels(a: Grey, b: Grey, box: Box): boolean {
  if (a.width !== b.width || a.height !== b.height) return false;
  const [x0, y0, x1, y1] = [Math.max(0, Math.floor(box.x0)), Math.max(0, Math.floor(box.y0)), Math.min(a.width, Math.ceil(box.x1)), Math.min(a.height, Math.ceil(box.y1))];
  if (x1 <= x0 || y1 <= y0) return false;
  for (let y = y0; y < y1; y += BLOCK) {
    for (let x = x0; x < x1; x += BLOCK) {
      let [sum, n] = [0, 0];
      for (let j = y; j < Math.min(y1, y + BLOCK); j++) for (let i = x; i < Math.min(x1, x + BLOCK); i++, n++) sum += Math.abs(a.luma[j * a.width + i] - b.luma[j * a.width + i]);
      if (sum > STEP * n) return false;
    }
  }
  return true;
}

const over = (a: Box, b: Box) => {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  if (w <= 0 || h <= 0) return 0;
  const area = (x: Box) => (x.x1 - x.x0) * (x.y1 - x.y0);
  return (w * h) / (area(a) + area(b) - w * h);
};
const strip = (s: string) => s.replace(/\s+/gu, '');

/**
 * Each phrase in the clearest of its readings. `trusted`: the score from which a reading is believed over
 * another; below it, two different readings leave the doubt where it was. Two that say the same keep the better score.
 */
export function clearest(now: FrameReading, other: FrameReading, same: (box: Box) => boolean, trusted = 85): FrameReading {
  const phrases = now.phrases.map((p): Phrase => {
    const q = other.phrases.find((x) => over(x.box, p.box) > 0.7);
    if (!q || q.conf <= p.conf || !same(p.box) || !same(q.box)) return p;
    if (strip(q.text) === strip(p.text)) return { ...p, conf: q.conf };
    // A figure that comes out in two ways is for a person, however sure the program is of one of them.
    const figures = (s: string) => (s.match(/\d+/gu) ?? []).join(' ');
    if (figures(p.text) !== figures(q.text) && p.conf >= 50) return { ...p, conf: Math.min(p.conf, 50) };
    return q.conf >= trusted ? { ...p, text: q.text, conf: q.conf } : p;
  });
  return { ...now, phrases };
}

/** Lines that need a second look: read with doubt, and not writing inside a photograph. */
export function doubtful(r: FrameReading): boolean {
  return !r.camera && r.phrases.some((p) => p.conf < 70 && /[\p{L}\p{N}]{2}/u.test(p.text) && !r.pictures?.some((b) => over(b, p.box) > 0 && p.box.x0 >= b.x0 && p.box.x1 <= b.x1));
}

/**
 * The window around what is being taught: the address of a browser, its tabs above and its bookmarks below.
 * They are read in small print, differently each time, and nobody teaches them.
 */
export function withoutWindow(r: FrameReading): FrameReading {
  const address = r.phrases.find((p) => p.box.y1 < 0.2 * r.height && /(?:^|\s)(?:https?:\/\/|www\.|localhost[:/]|[\w-]+(?:\.[\w-]+)*\.(?:com|es|org|edu|net|cat|io|eu)(?:\/|:\d))/iu.test(p.text));
  if (!address) return r;
  const h = address.box.y1 - address.box.y0;
  const beneath = r.phrases.filter((p) => p.box.y0 >= address.box.y1 - 2 && p.box.y0 < address.box.y1 + 2 * h && p.box.y1 - p.box.y0 < 1.6 * h);
  // Bookmarks are a row of several short names right under the address.
  const bookmarks = beneath.length >= 3 && beneath.every((p) => p.text.length < 28) ? Math.max(...beneath.map((p) => p.box.y1)) : address.box.y1;
  const inside = (b: Box) => (b.y0 + b.y1) / 2 > bookmarks;
  return { ...r, phrases: r.phrases.filter((p) => inside(p.box)), unread: r.unread.filter(inside), shapes: r.shapes.filter((s) => inside(s.box)) };
}

/** Writing on the cover of a book in a photograph, read with doubt, belongs to the photograph; the notice of the picture stays. */
export function withoutLabels(r: FrameReading): FrameReading {
  if (!r.pictures?.length) return r;
  const inside = (b: Box) => r.pictures!.some((q) => b.x0 >= q.x0 - 4 && b.x1 <= q.x1 + 4 && b.y0 >= q.y0 - 4 && b.y1 <= q.y1 + 4);
  return { ...r, phrases: r.phrases.filter((p) => p.conf >= 70 || !inside(p.box)) };
}

/** A coarse print of the whole picture: another photograph beside the same words gives another print. */
export function lookOf(canvas: HTMLCanvasElement): string {
  const [w, h] = [24, 14];
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const ctx = small.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, w, h);
  return Array.from(greyOf(small).luma, (v) => (v >> 4).toString(16)).join('');
}
