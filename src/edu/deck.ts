import { boxHeight, boxWidth, centerX, centerY, contains, union } from './layout';
import type { Box, DeckNote, FrameReading, Phrase } from './types';

/**
 * The slides as the teacher wrote them (a PDF) next to the slides as the recording shows them. The PDF spells
 * better than any reader of pictures, and it knows nothing about the moment: it also has the points that have
 * not appeared yet, the notes, and sometimes an older version of the lesson. So the picture rules. A line of the
 * PDF is used only where the frame shows that same line, and when the two say something different a person decides.
 */
export interface DeckLine {
  text: string;
  /** Fractions of the page. */
  box: Box;
}

export interface DeckPage {
  number: number;
  /** Width over height. */
  ratio: number;
  /** In the order in which the file draws them. */
  lines: DeckLine[];
}

export interface Deck {
  /** Tells one file from another, as with the video. */
  source: string;
  pages: DeckPage[];
}

/** From fractions of the page to pixels of the frame. A recorded slide is moved and scaled, never turned. */
export interface Placement {
  scaleX: number;
  scaleY: number;
  x: number;
  y: number;
}

export interface PageMatch {
  page: DeckPage;
  place: Placement;
  /** Share of the letters read on the slide that this page explains. */
  share: number;
}

export interface Look {
  box: Box;
  text: string;
}

const DASHES = /[‐‑‒–—−]/gu;
const tidy = (s: string) => s.normalize('NFC').replace(/[\uFB00-\uFB06]/gu, (c) => c.normalize('NFKC')).replace(/[\uE000-\uF8FF\u200B-\u200F\uFEFF\u00AD]/gu, '').replace(/[\u00A0\s]+/gu, ' ').trim();

/** Letters, figures and the signs that change what a line says. A minus counts; a hyphen or a bullet does not. */
export function essence(text: string): string {
  return tidy(text).replace(/[①-⑳]/gu, (n) => n.normalize('NFKC')).toLowerCase().replace(DASHES, '-').normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/(^|[\s(=])-(?=\s?\d)/gu, '$1¬').replace(/^\s*¬\s/u, '').replace(/[^\p{L}\p{N}%€$<>=≤≥≠±×÷¬+]/gu, '');
}
const STRICT = /[\d%€$<>=≤≥≠±×÷¬+]/u;

/** Pairs of letters shared by two texts, from 0 to 1: quick, and enough to find candidates. */
export function alike(a: string, b: string): number {
  if (a === b) return a ? 1 : 0;
  if (a.length < 2 || b.length < 2) return 0;
  const left = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) left.set(a.slice(i, i + 2), (left.get(a.slice(i, i + 2)) ?? 0) + 1);
  let shared = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const n = left.get(b.slice(i, i + 2)) ?? 0;
    if (n) shared++, left.set(b.slice(i, i + 2), n - 1);
  }
  return (2 * shared) / (a.length + b.length - 2);
}

/**
 * `same`: the reader slipped on a loose letter and the PDF has it right. `differs`: a figure, a sign or a whole
 * piece of a word changes, and that can be another version of the slide. `other`: they are two different lines.
 */
export function compareLines(seen: string, written: string): 'same' | 'differs' | 'other' {
  const [a, b] = [essence(seen), essence(written)];
  if (!a || !b) return 'other';
  if (a === b) return 'same';
  // Edit distance keeping the way back, to know which characters changed and not only how many.
  const rows = Array.from({ length: a.length + 1 }, (_, i) => new Uint16Array(b.length + 1).fill(i));
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  const total = rows[a.length][b.length];
  if (total > 0.4 * Math.max(a.length, b.length)) return 'other';
  if (total > Math.max(1, 0.12 * b.length)) return 'differs';
  let [i, j, last] = [a.length, b.length, false];
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1] && rows[i][j] === rows[i - 1][j - 1]) {
      [i, j, last] = [i - 1, j - 1, false];
      continue;
    }
    const swap = i > 0 && j > 0 && rows[i][j] === rows[i - 1][j - 1] + 1;
    const lost = !swap && i > 0 && rows[i][j] === rows[i - 1][j] + 1;
    const [x, y] = [swap || lost ? a[i - 1] : '', swap || !lost ? b[j - 1] : ''];
    // Two slips in a row are a syllable: "con" and "sin", "sube" and "baja".
    if (last || STRICT.test(x) || STRICT.test(y)) return 'differs';
    [i, j, last] = [x ? i - 1 : i, y ? j - 1 : j, true];
  }
  return 'same';
}

const place = (b: Box, p: Placement): Box => ({ x0: p.x + b.x0 * p.scaleX, x1: p.x + b.x1 * p.scaleX, y0: p.y + b.y0 * p.scaleY, y1: p.y + b.y1 * p.scaleY });
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) / 2)];

/** Lines that are on most slides (the name of the course, the logo) do not say which page this is. */
export function repeated(deck: Deck): ReadonlySet<string> {
  const count = new Map<string, number>();
  let slides = 0;
  let before = new Set<string>();
  for (const p of deck.pages) {
    const now = new Set(p.lines.map((l) => essence(l.text)));
    // The same slide with one more point: it counts once, or everything in it would look like a footer.
    if (!before.size || [...before].some((t) => !now.has(t))) {
      slides++;
      for (const t of now) count.set(t, (count.get(t) ?? 0) + 1);
    } else for (const t of now) if (!before.has(t)) count.set(t, (count.get(t) ?? 0) + 1);
    before = now;
  }
  return new Set([...count].filter(([, n]) => n >= 3 && n > 0.4 * slides).map(([t]) => t));
}

function locate(phrases: ReadonlyArray<{ p: Phrase; e: string }>, page: DeckPage, frame: { width: number; height: number }): Placement | null {
  const pairs = phrases.flatMap(({ p, e }) => page.lines.filter((l) => alike(e, essence(l.text)) >= 0.8).map((l) => ({ p: p.box, l: l.box })));
  if (!pairs.length) return null;
  const guesses: Placement[] = [];
  // Slides keep their shape, so one scale does for both sides.
  const from = (scaleX: number, { p, l }: (typeof pairs)[number]) => {
    const scaleY = scaleX / page.ratio;
    const y = centerY(p) - centerY(l) * scaleY;
    // With another font the line is as long as it wants, but it starts, or is centred, where it was.
    guesses.push({ scaleX, scaleY, x: centerX(p) - centerX(l) * scaleX, y }, { scaleX, scaleY, x: p.x0 - l.x0 * scaleX, y });
  };
  for (const [i, a] of pairs.slice(0, 12).entries()) {
    from(boxWidth(a.p) / boxWidth(a.l), a);
    for (const b of pairs.slice(i + 1, 12)) {
      const down = centerY(b.l) - centerY(a.l);
      if (Math.abs(down) > 0.12) from(((centerY(b.p) - centerY(a.p)) / down) * page.ratio, a);
    }
  }
  const fits = (g: Placement) => pairs.filter(({ p, l }) => {
    const b = place(l, g);
    return Math.abs(centerY(b) - centerY(p)) < 0.6 * boxHeight(p) && Math.min(Math.abs(b.x0 - p.x0), Math.abs(centerX(b) - centerX(p)), Math.abs(b.x1 - p.x1)) < boxHeight(p) && Math.abs(boxWidth(b) - boxWidth(p)) < 0.4 * boxWidth(p) + 2 * boxHeight(p);
  });
  // The whole slide is on the recording, or nearly: it is not larger than the frame nor a stamp in a corner.
  const possible = guesses.filter((g) => g.scaleX > 0.3 * frame.width && g.scaleX < 1.1 * frame.width && g.x > -0.1 * frame.width && g.y > -0.15 * frame.height && g.x + g.scaleX < 1.1 * frame.width && g.y + g.scaleY < 1.15 * frame.height);
  let best: { g: Placement; n: number } | null = null;
  for (const g of possible) {
    const n = fits(g).length;
    if (!best || n > best.n) best = { g, n };
  }
  if (!best?.n) return null;
  const good = fits(best.g);
  const { scaleX, scaleY } = best.g;
  // The side that agrees in most lines: the left one in a list, the middle in a cover.
  const sides = [(b: Box) => b.x0, centerX, (b: Box) => b.x1].map((side) => {
    const x = good.map(({ p, l }) => side(p) - side(l) * scaleX);
    const m = middle(x);
    return { m, off: middle(x.map((v) => Math.abs(v - m))) };
  });
  const x = sides.reduce((a, b) => (b.off < a.off ? b : a)).m;
  return { scaleX, scaleY, x, y: middle(good.map(({ p, l }) => centerY(p) - centerY(l) * scaleY)) };
}

/** Which page this frame shows, or null: a demonstration, the teacher, a page changed since, or a doubt. */
export function findPage(reading: FrameReading, deck: Deck, last = 0, everywhere = repeated(deck)): PageMatch | null {
  if (reading.camera) return null;
  const phrases = reading.phrases.map((p) => ({ p, e: essence(p.text) })).filter(({ e }) => e.length >= 4 && !everywhere.has(e) && /\p{L}{2}/u.test(e));
  if (!phrases.length) return null;
  let best: (PageMatch & { rank: number }) | null = null;
  for (const page of deck.pages) {
    const at = locate(phrases, page, reading);
    if (!at) continue;
    const slide = place({ x0: 0, y0: 0, x1: 1, y1: 1 }, at);
    let [read, known, all, exact] = [0, 0, 0, 0];
    const used = new Set<DeckLine>();
    for (const { p, e } of phrases) {
      all += e.length;
      if (!contains(slide, p.box)) continue; // the camera or the window beside the slide
      read += e.length;
      const near: DeckLine[] = page.lines.filter((l) => touching(place(l.box, at), p.box));
      const text = essence(near.map((l) => l.text).join(' '));
      const like = near.length ? Math.max(alike(e, text), ...near.map((l) => alike(e, essence(l.text)))) : 0;
      if (like < 0.7) continue;
      known += e.length;
      exact += like * e.length;
      near.forEach((l) => used.add(l));
    }
    if (known < 8 || known < 0.6 * read || known < 0.4 * all) continue;
    const letters = (list: Iterable<DeckLine>) => [...list].reduce((n, l) => n + (everywhere.has(essence(l.text)) ? 0 : essence(l.text).length), 0);
    // A slide that builds up is several pages: the one with least still to appear. Between equals, the next one.
    // Two results on the same template differ in a word or two of each line: the page with these words comes first.
    const rank = exact / read + 0.3 * (letters(used) / Math.max(1, letters(page.lines))) - 0.0001 * Math.abs(page.number - last - 0.5);
    if (!best || rank > best.rank) best = { page, place: at, share: known / read, rank };
  }
  if (!best) return null;
  const { rank: _, ...match } = best;
  return match;
}

const shared = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0);
const touching = (a: Box, b: Box) => shared(a.y0, a.y1, b.y0, b.y1) > 0.45 * Math.min(boxHeight(a), boxHeight(b)) && shared(a.x0, a.x1, b.x0, b.x1) > 0.2 * Math.min(boxWidth(a), boxWidth(b));
const MATHS = /[=<>≤≥≈∑∫√±×÷^∈∀∂∇\u0370-\u03FF²³]|\b(?:lim|log|sin|cos|exp)\b/u;

const placed = ({ page, place: at }: PageMatch) => page.lines.map((l, turn) => ({ l, turn, box: place(l.box, at) })).filter(({ l }) => essence(l.text));

/** Where the page has a line and nothing was read: it has not appeared yet, or the reader missed it. */
export function missedPlaces(reading: FrameReading, match: PageMatch, everywhere: ReadonlySet<string> = new Set()): Box[] {
  return placed(match)
    .filter(({ l, box }) => essence(l.text).length >= 3 && !everywhere.has(essence(l.text)) && !MATHS.test(l.text) && box.x0 >= 0 && box.y0 >= 0 && box.x1 <= reading.width && box.y1 <= reading.height && !reading.phrases.some((p) => touching(p.box, box)))
    .map(({ box }) => box)
    .slice(0, 24);
}

/** The reading with the spelling of the page wherever the two are the same line, and a note of what it did. */
export function withPage(reading: FrameReading, match: PageMatch, source: string, looks: readonly Look[] = []): FrameReading {
  const { page } = match;
  const lines = placed(match);
  const formula = (b: Box) => (reading.formulas ?? []).some((f) => touching(f.box, b) || contains(f.box, b));
  const note: DeckNote = { source, page: page.number, corrected: 0, confirmed: 0, recovered: 0, differs: [] };
  const out: Phrase[] = [];
  const free = new Set(reading.phrases);
  const taken = new Set<(typeof lines)[number]>();
  const pending: Array<{ seen: Phrase[]; written: Array<{ turn: number; text: string }>; text: string; verdict: 'differs' | 'other' }> = [];
  for (const start of reading.phrases) {
    if (!free.has(start)) continue;
    // What one of them has in one piece the other can have in two, so they are compared in groups.
    const group = { seen: new Set([start]), written: new Set<(typeof lines)[number]>() };
    for (let grew = true; grew; ) {
      grew = false;
      for (const l of lines) if (!group.written.has(l) && !taken.has(l) && [...group.seen].some((p) => touching(p.box, l.box))) (group.written.add(l), (grew = true));
      for (const p of free) if (!group.seen.has(p) && [...group.written].some((l) => touching(p.box, l.box))) (group.seen.add(p), (grew = true));
    }
    const seen = [...group.seen].sort((a, b) => a.box.x0 - b.box.x0);
    const written = [...group.written].sort((a, b) => a.box.x0 - b.box.x0);
    seen.forEach((p) => free.delete(p));
    written.forEach((l) => taken.add(l));
    const [a, b] = [seen.map((p) => p.text).join(' '), written.map(({ l }) => l.text).join(' ')];
    // Small raised signs come apart in a PDF: formulas stay with the reader made for them.
    if (!written.length || seen.some((p) => p.tex || formula(p.box)) || MATHS.test(b)) {
      out.push(...seen);
      continue;
    }
    const verdict = compareLines(a, b);
    if (verdict === 'same') {
      if (tidy(a) === tidy(b)) note.confirmed++;
      else note.corrected++;
      if (written.length === 1 && seen.length === 1) out.push({ ...seen[0], text: tidy(b), conf: 100, turn: written[0].turn });
      // As many pieces as the reader saw: columns stay columns.
      else if (written.length === seen.length) out.push(...seen.map((p, i) => ({ ...p, text: tidy(written[i].l.text), conf: 100, turn: written[i].turn })));
      else if (seen.length === 1) out.push({ ...seen[0], text: tidy(b), conf: 100, turn: written[0].turn });
      else {
        const { y0, y1 } = union(seen.map((p) => p.box));
        // The reader took two lines for one: each has its own height, or they would look like two columns.
        const rows = written.some((x) => written.some((o) => centerY(x.box) - centerY(o.box) > 0.6 * boxHeight(o.box)));
        out.push(...written.map(({ l, box, turn }) => ({ ...seen[0], text: tidy(l.text), conf: 100, turn, box: { x0: box.x0, x1: box.x1, y0: rows ? box.y0 + 0.1 * boxHeight(box) : y0, y1: rows ? box.y1 - 0.05 * boxHeight(box) : y1 } })));
      }
    } else {
      pending.push({ seen, written: written.map((l) => ({ turn: l.turn, text: tidy(l.l.text) })), text: a, verdict });
      out.push(...seen);
    }
  }
  // The same sentence can break at another word in the PDF. Whole paragraphs are compared before calling it a difference.
  pending.sort((x, y) => x.written[0].turn - y.written[0].turn);
  while (pending.length) {
    let many = Math.min(5, pending.length);
    for (; many > 1; many--) {
      const some = pending.slice(0, many);
      const down = some.every((x, k) => !k || (x.seen[0].box.y0 > some[k - 1].seen[0].box.y0 && x.written[0].turn - some[k - 1].written[0].turn <= 2));
      if (down && compareLines(some.map((x) => x.text).join(' '), some.flatMap((x) => x.written.map((w) => w.text)).join(' ')) === 'same') break;
    }
    const some = pending.splice(0, Math.max(1, many));
    if (some.length > 1) for (const x of some) (x.seen.forEach((p) => out.splice(out.indexOf(p), 1, { ...p, conf: Math.max(p.conf, 90), turn: x.written[0].turn })), note.confirmed++);
    else if (some[0].verdict === 'differs') note.differs.push({ seen: some[0].text, written: some[0].written.map((w) => w.text).join(' '), boxes: some[0].seen.map((p) => p.box) });
  }
  // Looked at again in the right place, the picture shows the very line of the page. Nothing there: it has not appeared.
  for (const look of looks) {
    const l = lines.find((x) => !taken.has(x) && touching(x.box, look.box) && Math.abs(centerY(x.box) - centerY(look.box)) < 0.5 * boxHeight(x.box) && Math.abs(x.box.x0 - look.box.x0) < 2 * boxHeight(x.box));
    const verdict = l && compareLines(look.text, l.l.text);
    if (!l || !verdict || verdict === 'other') continue;
    taken.add(l);
    // The box of a font is taller than its letters, which is what the reader measures.
    const h = boxHeight(l.box);
    const box = { ...l.box, y0: l.box.y0 + 0.1 * h, y1: l.box.y1 - 0.05 * h };
    out.push({ text: tidy(l.l.text), conf: 100, box, turn: l.turn });
    if (verdict === 'same') note.recovered++;
    else note.differs.push({ seen: tidy(look.text), written: tidy(l.l.text), boxes: [box] });
  }
  // Marks on the picture that nobody could read, right where the page has a line: proposed, and never on its own.
  const unread = reading.unread.filter((u) => {
    const l = lines.find((x) => !taken.has(x) && touching(x.box, u) && boxWidth(u) > 0.6 * boxWidth(x.box) && boxWidth(u) < 1.5 * boxWidth(x.box));
    if (!l || MATHS.test(l.l.text) || formula(u)) return true;
    taken.add(l);
    out.push({ text: tidy(l.l.text), conf: 100, box: u, turn: l.turn });
    note.differs.push({ seen: '', written: tidy(l.l.text), boxes: [u] });
    return false;
  });
  // On a page that is otherwise recognised, letters read badly that the page does not have belong to a logo or a photograph.
  const sure = note.confirmed + note.corrected + note.recovered >= 3 && match.share >= 0.6;
  const inPicture = (p: Phrase) => sure && p.turn === undefined && !p.tex && p.conf < 70 && !/[\d%€$=<>]/u.test(p.text) && !note.differs.some((d) => d.boxes.includes(p.box));
  unread.push(...out.filter(inPicture).map((p) => p.box));
  out.splice(0, out.length, ...out.filter((p) => !inPicture(p)));
  return { ...reading, phrases: out, unread: unread.filter((u) => !out.some((p) => p.turn !== undefined && contains(p.box, u, 2))), deck: note };
}

/** Every reading of a lesson, in order, with the pages that were recognised. */
export function withDeck(readings: readonly FrameReading[], deck: Deck, looks: ReadonlyArray<readonly Look[] | undefined> = []): FrameReading[] {
  const everywhere = repeated(deck);
  let last = 0;
  const out = readings.map((r, i) => {
    const match = findPage(r, deck, last, everywhere);
    if (!match) return r;
    last = match.page.number;
    return withPage(r, match, deck.source, looks[i]);
  });
  // What was found to be a logo on one slide is the same logo on the others, also where it was read well.
  const gone = readings.flatMap((r, i) => (out[i] === r ? [] : r.phrases.filter((p) => out[i].unread.includes(p.box)).map((p) => essence(p.text)))).filter((e) => e.length >= 8);
  if (!gone.length) return out;
  return out.map((r) => {
    const logo = (p: Phrase) => p.turn === undefined && !p.tex && !/\d/u.test(p.text) && gone.some((g) => alike(essence(p.text), g) >= 0.6);
    return r.phrases.some(logo) ? { ...r, phrases: r.phrases.filter((p) => !logo(p)) } : r;
  });
}

/** One piece of writing as the file has it, in fractions of the page. */
export interface Piece extends DeckLine {
  upright: boolean;
}

/** A PDF has loose pieces of writing, often one per word or per letter. Those that go on in the same line are joined. */
export function toLines(pieces: readonly Piece[], ratio: number): DeckLine[] {
  const out: DeckLine[] = [];
  for (const piece of pieces) {
    if (!piece.upright || !piece.text.trim()) continue;
    const last = out[out.length - 1];
    const tall = Math.max(boxHeight(piece.box), last ? boxHeight(last.box) : 0) / ratio;
    const gap = last ? piece.box.x0 - last.box.x1 : 0;
    const level = last && Math.abs(piece.box.y1 - last.box.y1) < 0.35 * boxHeight(last.box) && boxHeight(piece.box) > 0.75 * boxHeight(last.box) && boxHeight(piece.box) < 1.35 * boxHeight(last.box);
    // The mark of a list is not where the line starts for whoever reads the picture.
    if (last && level && !/[\p{L}\p{N}($€]/u.test(tidy(last.text)) && gap > -0.3 * tall && gap < 4 * tall) out[out.length - 1] = { text: piece.text, box: { ...piece.box } };
    else if (last && level && gap > -0.3 * tall && gap < 1.1 * tall) {
      last.text += (gap > 0.12 * tall && !/\s$/u.test(last.text) && !/^\s/u.test(piece.text) ? ' ' : '') + piece.text;
      last.box = union([last.box, piece.box]);
    } else out.push({ text: piece.text, box: { ...piece.box } });
  }
  return out.map((l) => ({ ...l, text: tidy(l.text) })).filter((l) => l.text);
}
