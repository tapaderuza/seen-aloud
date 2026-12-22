import type { FrameReading, Phrase } from './types';

/**
 * In a shot of a person or a room, the camera also films the cover of a book or a board half hidden by a shoulder.
 * Read letter by letter that is noise, and it comes back at every cut. Here only what is clearly written and new
 * stays, always for a person to check. A board full of writing is a lesson, and is left as it is.
 */
const CLEAR = 60;
const BOARD_LINES = 4;

const wordsOf = (p: Phrase) => (p.text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/\p{L}{4,}/gu) ?? []) as string[];

/** The same word cut or misread: "SOMBRER" and "SOMBREROS", "CREATIUO" and "CREATIVO". */
function alike(a: string, b: string): boolean {
  if (a.includes(b) || b.includes(a)) return true;
  if (Math.abs(a.length - b.length) > 3) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1])));
    row = next;
  }
  return row[b.length] <= 0.34 * Math.max(a.length, b.length);
}

export function withoutRoom(readings: readonly FrameReading[]): FrameReading[] {
  const known: string[] = [];
  return readings.map((r) => {
    const clear = r.phrases.filter((p) => p.conf >= CLEAR && /[\p{L}\p{N}]/u.test(p.text));
    const words = clear.flatMap(wordsOf);
    const fresh = new Set(words.filter((w) => !known.some((k) => alike(k, w))));
    known.push(...words);
    if (!r.camera || clear.filter((p) => p.conf >= 80 && (p.text.replace(/\s/gu, '').length >= 5 || /[=<>+]/u.test(p.text))).length >= BOARD_LINES) return r;
    const { arrows: _arrows, pictures: _pictures, ...rest } = r;
    const phrases = clear.filter((p) => wordsOf(p).some((w) => fresh.has(w))).map((p) => ({ ...p, conf: Math.min(p.conf, 50) }));
    return { ...rest, phrases, shapes: [], unread: [] };
  });
}
