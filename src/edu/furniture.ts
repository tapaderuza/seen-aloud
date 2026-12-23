import type { Box, FrameReading, Phrase } from './types';

const CLOCK = /^\D{0,3}[0 ]{0,2}\d{1,2}:\d{2}$/u;
const LOGO = /^[\p{L}0]{1,4}\.?$/u;

/**
 * Logos, course names and page numbers are on every slide, at the same place. They teach nothing, and read in
 * small print they come out different each time, so each one would look like news. What stays put on half of
 * the slides or more, near an edge, is the frame of the presentation and not its content.
 */
export function withoutFurniture(readings: readonly FrameReading[]): FrameReading[] {
  if (readings.length < 4) return [...readings];
  const need = Math.max(3, Math.ceil(readings.length / 2));
  const often = (p: Phrase) => readings.filter((o) => o.phrases.some((q) => sameplace(p.box, q.box) && (/^\d+$/u.test(p.text) ? /^\d+$/u.test(q.text) : same(p, q)))).length >= need;
  // A slide on screen for half of the lesson has its heading in half of the readings. The frame is what stays while the rest changes.
  const slide = slidesOf(readings, readings.map((r) => new Set(r.phrases.filter(often))));
  const near = (a: Box, b: Box, r: FrameReading) => Math.abs(a.x0 + a.x1 - b.x0 - b.x1) < 0.2 * r.width && Math.abs(a.y0 + a.y1 - b.y0 - b.y1) < 0.2 * r.height;
  const first = readings.map((r) => {
    const edge = (b: Box) => b.y1 < 0.14 * r.height || b.y0 > 0.86 * r.height || b.x1 < 0.12 * r.width || b.x0 > 0.88 * r.width;
    const everywhere = (p: Phrase) => often(p) && new Set(readings.flatMap((o, i) => (o.phrases.some((q) => sameplace(p.box, q.box) && (/^\d+$/u.test(p.text) || same(p, q))) ? [slide[i]] : []))).size >= 3;
    // The logo of a channel over the picture: a few letters in a corner, read in a different way each time.
    const logo = (p: Phrase) => LOGO.test(p.text) && readings.filter((o) => o.phrases.some((q) => LOGO.test(q.text) && sameplace(p.box, q.box))).length >= Math.max(3, readings.length / 5);
    // The clock of a telephone or a desktop being shown.
    const clock = (p: Phrase) => CLOCK.test(p.text) && readings.filter((o) => o.phrases.some((q) => CLOCK.test(q.text) && sameplace(p.box, q.box))).length >= 3;
    // The largest writing of the page, read without a doubt, is a heading even when a whole section shares it. It is told once.
    const largest = Math.max(...r.phrases.map((p) => p.box.y1 - p.box.y0));
    const heading = (p: Phrase) => p.conf >= 95 && /\p{L}{4}/u.test(p.text) && p.box.y1 < 0.25 * r.height && p.box.y1 - p.box.y0 >= 0.9 * largest;
    const phrases = r.phrases.filter((p) => !clock(p) && !(edge(p.box) && (logo(p) || (everywhere(p) && !heading(p)))));
    const marks = (b: Box) => edge(b) && readings.filter((o) => o.unread.some((q) => sameplace(b, q))).length >= need;
    // The drawing of the template does not have to be near an edge: the same one in the same place says enough.
    const pictures = r.pictures?.filter((b) => readings.filter((o) => o.pictures?.some((q) => sameplace(b, q))).length < need);
    return { ...r, phrases, pictures, unread: r.unread.filter((b) => !marks(b)) };
  });
  // On the cover the same logo is a little larger, or a little lower.
  const frame = readings.flatMap((r, i) => r.phrases.filter((p) => !/\d/u.test(p.text) && p.text.length >= 8 && !first[i].phrases.includes(p)));
  if (!frame.length) return first;
  return first.map((r) => {
    const cover = (p: Phrase) => !/\d/u.test(p.text) && p.text.length >= 8 && p.box.y1 < 0.2 * r.height && frame.some((f) => near(f.box, p.box, r) && alike(f.text, p.text, 0.7));
    return r.phrases.some(cover) ? { ...r, phrases: r.phrases.filter((p) => !cover(p)) } : r;
  });
}

/** Which slide each reading belongs to: with one more point on it, it is still the same. */
function slidesOf(readings: readonly FrameReading[], frame: ReadonlyArray<ReadonlySet<Phrase>>): number[] {
  const words = readings.map((r, i) => {
    const body = r.phrases.filter((p) => !frame[i].has(p));
    return new Set((body.length ? body : r.phrases).map((p) => p.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean));
  });
  let n = 0;
  return words.map((now, i) => {
    const before = words[i - 1];
    const shared = before ? [...now].filter((w) => before.has(w)).length : 0;
    if (before && !(now.size === before.size && !now.size) && shared < 0.5 * Math.min(now.size, before.size || 1)) n++;
    return n;
  });
}

function sameplace(a: Box, b: Box): boolean {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  if (w <= 0 || h <= 0) return false;
  const area = (x: Box) => (x.x1 - x.x0) * (x.y1 - x.y0);
  return (w * h) / (area(a) + area(b) - w * h) > 0.6;
}

/** Read without a doubt both times, "Design - Capture" and "Design - Query" are two headings and not one logo. */
const same = (p: Phrase, q: Phrase) => alike(p.text, q.text, p.conf >= 95 && q.conf >= 95 ? 0.75 : 0.4);

/** Small print changes by a letter or two from slide to slide; two different titles do not share most of theirs. */
function alike(a: string, b: string, least = 0.4): boolean {
  const pairs = (s: string) => { const t = s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); return Array.from({ length: Math.max(1, t.length - 1) }, (_, i) => t.slice(i, i + 2)); };
  const [x, y] = [pairs(a), pairs(b)];
  const left = [...y];
  let shared = 0;
  for (const p of x) { const i = left.indexOf(p); if (i >= 0) { shared++; left.splice(i, 1); } }
  return (2 * shared) / (x.length + y.length) >= least;
}
