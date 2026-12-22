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
  return readings.map((r) => {
    const edge = (b: Box) => b.y1 < 0.14 * r.height || b.y0 > 0.86 * r.height || b.x1 < 0.12 * r.width || b.x0 > 0.88 * r.width;
    const everywhere = (p: Phrase) => readings.filter((o) => o.phrases.some((q) => sameplace(p.box, q.box) && (/^\d+$/u.test(p.text) ? /^\d+$/u.test(q.text) : alike(p.text, q.text)))).length >= need;
    // The logo of a channel over the picture: a few letters in a corner, read in a different way each time.
    const logo = (p: Phrase) => LOGO.test(p.text) && readings.filter((o) => o.phrases.some((q) => LOGO.test(q.text) && sameplace(p.box, q.box))).length >= Math.max(3, readings.length / 5);
    // The clock of a telephone or a desktop being shown.
    const clock = (p: Phrase) => CLOCK.test(p.text) && readings.filter((o) => o.phrases.some((q) => CLOCK.test(q.text) && sameplace(p.box, q.box))).length >= 3;
    const phrases = r.phrases.filter((p) => !clock(p) && !(edge(p.box) && (logo(p) || everywhere(p))));
    const marks = (b: Box) => edge(b) && readings.filter((o) => o.unread.some((q) => sameplace(b, q))).length >= need;
    // The drawing of the template does not have to be near an edge: the same one in the same place says enough.
    const pictures = r.pictures?.filter((b) => readings.filter((o) => o.pictures?.some((q) => sameplace(b, q))).length < need);
    return { ...r, phrases, pictures, unread: r.unread.filter((b) => !marks(b)) };
  });
}

function sameplace(a: Box, b: Box): boolean {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  if (w <= 0 || h <= 0) return false;
  const area = (x: Box) => (x.x1 - x.x0) * (x.y1 - x.y0);
  return (w * h) / (area(a) + area(b) - w * h) > 0.6;
}

/** Small print changes by a letter or two from slide to slide; two different titles do not share most of theirs. */
function alike(a: string, b: string): boolean {
  const pairs = (s: string) => { const t = s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); return Array.from({ length: Math.max(1, t.length - 1) }, (_, i) => t.slice(i, i + 2)); };
  const [x, y] = [pairs(a), pairs(b)];
  const left = [...y];
  let shared = 0;
  for (const p of x) { const i = left.indexOf(p); if (i >= 0) { shared++; left.splice(i, 1); } }
  return (2 * shared) / (x.length + y.length) >= 0.4;
}
