import type { DescriptionLanguage } from '../core/types';
import { parseTex, showTex } from './formula';
import { entryFor, legendOf, pieValues, pointValues, type LegendEntry } from './charts';
import { apart } from './pixels';
import { boxHeight, boxWidth, centerX, centerY, contains, readingOrder, union } from './layout';
import { formatNumber, isAmbiguous, plain, quantitiesIn } from './numbers';
import type { Box, ContentKind, DoubtCode, Fact, FrameReading, Phrase, Quantity, Shape } from './types';

/**
 * Turns what was read from a frame into facts, with rules rather than a
 * language model, so every fact can point at the pixels it came from and the
 * same frame always gives the same facts.
 */

const LOW_NUMBER = 70;
const LOW_TEXT = 55;

export interface Extraction {
  kind: ContentKind;
  reasons: string[];
  facts: Fact[];
}

interface Point {
  label: string;
  labelBoxes: Box[];
  /** How sure the reader is of the name. */
  labelConf?: number;
  quantity: Quantity | null;
  valuePhrase: Phrase | null;
  shape: Shape;
  series?: string;
}

interface Bars {
  vertical: boolean;
  points: Point[];
}

/** A solid patch about as tall as the text and touching it, which is not the colour key of a legend: it may cover the rest of the word. */
function covered(p: Phrase, reading: FrameReading): boolean {
  const h = boxHeight(p.box);
  return reading.shapes.some(({ box, fill }) => {
    if (fill < 0.9 || boxHeight(box) > 2.2 * h || boxHeight(box) < 0.8 * h || Math.min(box.y1, p.box.y1) - Math.max(box.y0, p.box.y0) < 0.7 * h) return false;
    const [right, left] = [box.x0 - p.box.x1, p.box.x0 - box.x1];
    return (right > -0.5 * h && right < 0.35 * h && box.x1 > p.box.x1) || (!p.key && left > -0.5 * h && left < 0.35 * h && box.x0 < p.box.x0);
  });
}

/** Subtitles burned into the picture: light words on their own black strip, low on a page of another colour. */
function isSubtitle(p: Phrase, reading: FrameReading): boolean {
  // In a console the page is black as well: a sentence centred far below the last order is not its output.
  const above = reading.phrases.filter((q) => q !== p && q.box.y1 < p.box.y0);
  const left = Math.min(...above.map((q) => q.box.x0));
  if (above.some((q) => PROMPT.test(q.text)) && centerY(p.box) > at(reading, 0.88) && p.box.x0 > left + 4 * boxHeight(p.box) && Math.abs(centerX(p.box) - reading.width / 2) < 0.05 * reading.width && p.box.y0 - Math.max(...above.map((q) => q.box.y1)) > 3 * boxHeight(p.box)) return true;
  if (!p.ground || p.ground.some((c) => c > 40) || centerY(p.box) < at(reading, 0.8)) return false;
  return reading.shapes.some(({ box }) => contains(box, p.box, 4) && boxHeight(box) < 2.4 * boxHeight(p.box) && boxWidth(box) < boxWidth(p.box) + 4 * boxHeight(p.box));
}

export function extract(source: FrameReading, language: DescriptionLanguage): Extraction {
  const reading = { ...source, phrases: source.phrases.filter((p) => !isSubtitle(p, source)).map((p) => (covered(p, source) ? { ...p, conf: Math.min(p.conf, 30) } : p)) };
  const found = classify(reading, language);
  // Notation is one for the whole frame: "1.5" beside "1,250" says that the comma groups thousands, and both need a person.
  for (const f of found.facts) if (f.kind !== 'code' && f.quantities.some((q) => isAmbiguous(q.raw, language))) f.doubts.push('ambiguous-number');
  for (const f of found.facts) if (FRACTION.test(f.label) && !f.doubts.includes('low-ocr')) f.doubts.push('low-ocr');
  // The teacher's PDF and the picture do not say the same there: one of the two is an older slide, or was read badly.
  const differ = reading.deck?.differs.flatMap((d) => d.boxes) ?? [];
  if (differ.length) for (const f of found.facts) if (f.boxes.some((b) => differ.some((d) => contains(d, b, 2) || contains(b, d, 2)))) f.doubts.push('deck-differs');
  // Every name of the chart has its figure and they agree with the drawing: what is left between them is the drawing.
  const plot = found.facts.filter((f) => f.kind === 'value');
  const drawn = found.facts.some((f) => f.id === 'pie' || f.id === 'line') && plot.every((f) => !f.doubts.includes('geometry-mismatch'));
  const area = drawn ? union(plot.flatMap((f) => f.boxes)) : null;
  const known = (reading.formulas ?? []).filter((f) => f.sure).map((f) => f.box);
  const unread = reading.unread.filter((b) => !known.some((k) => contains(k, b, 4))).filter((b) => !area || !contains(area, b, 0.12 * reading.width));
  unread.push(...dropFragments(found));
  if (unread.length && found.facts.length) {
    // In a table, a chart, code or a formula a missing piece changes the meaning, and a slide with more
    // unread than read is not understood. A person must look.
    const read = found.facts.filter((f) => f.kind !== 'title' && f.kind !== 'structure').length;
    const strict = ['table', 'chart', 'code', 'formula'].includes(found.kind) || unread.length > read || (found.kind === 'general' && read <= 1);
    found.facts.push({ id: 'unread', kind: 'structure', label: '', quantities: [], boxes: unread, doubts: [strict ? 'unread-cell' : 'unread-area'] });
  }
  if (reading.pictures?.length && found.facts.length) found.facts.push({ id: 'picture', kind: 'structure', label: '', quantities: [], boxes: reading.pictures, doubts: ['picture-untold'] });
  return found;
}

/**
 * "V2", "h5 h6", "M ag n um": letters read inside a picture, on a page whose sentences are clear. They say
 * nothing aloud, and one of them held the whole page back. They are left out, and the notice of writing that
 * was not read takes their place. Never with figures that have a unit, nor with signs of a formula.
 */
function dropFragments(found: Extraction): Box[] {
  if (found.kind !== 'slide' && found.kind !== 'diagram') return [];
  const texts = found.facts.filter((f) => f.kind === 'text' && f.id.startsWith('text-'));
  const clear = texts.filter((f) => !f.doubts.length && f.label.split(/\s+/u).filter((w) => /\p{L}{3}/u.test(w)).length >= 3);
  // Small print that was read badly is writing inside a picture or a screenshot; the page is told without it.
  const tall = (f: Fact) => Math.max(...f.boxes.map(boxHeight));
  const usual = clear.map(tall).sort((a, b) => a - b)[Math.floor(clear.length / 2)] ?? 0;
  const scraps = texts.filter(
    (f) =>
      f.doubts.length === 1 && f.doubts[0] === 'low-ocr' && !/[=<>≤≥≈∑∫√±×÷^%€$/½⅓⅔¼¾⅛]/u.test(f.label) && !f.quantities.some((q) => q.unit) &&
      (tall(f) < 0.72 * usual || (f.label.replace(/\s/gu, '').length <= 8 && !/\p{L}{3}/u.test(f.label))),
  );
  // Several badly read lines of small print are a table of paths or a screenshot that the page is about.
  const small = scraps.filter((f) => /\p{L}{3}/u.test(f.label));
  if (!scraps.length || clear.length < 2 || scraps.length > clear.length || small.length > 2) return [];
  found.facts = found.facts.filter((f) => !scraps.includes(f));
  return scraps.flatMap((f) => f.boxes);
}

function classify(reading: FrameReading, language: DescriptionLanguage): Extraction {
  const phrases = mainPhrases(reading);
  const heading = findTitle(phrases, reading);
  // The first cell of a table without a title sits where a title would. It is a column name.
  const corner = heading && findTable(phrases, reading, language)?.flat().some((p) => heading.includes(p));
  const title = corner || heading?.some((p) => CODE.test(p.text) || PROMPT.test(p.text)) ? null : heading;
  const rest = phrases.filter((p) => !title || !title.includes(p));
  const facts: Fact[] = [];
  if (title) facts.push(textFact('title', 'title', title));

  const bars = findBars(reading, phrases, language);
  if (bars) {
    const legend = legendOf(rest);
    const grouped = legend.length > 0 && bySeries(bars, legend, rest);
    // Something with digits right where a value would be: "not written" would be false.
    const written = bars.points.some((b) => !b.quantity && rest.some((p) => /\d/u.test(p.text) && !b.labelBoxes.includes(p.box) && (bars.vertical ? Math.abs(centerX(p.box) - centerX(b.shape.box)) < 0.6 * boxWidth(b.shape.box) && centerY(p.box) < b.shape.box.y1 : Math.abs(centerY(p.box) - centerY(b.shape.box)) < 0.6 * boxHeight(b.shape.box) && p.box.x0 > b.shape.box.x0)));
    chartFacts(bars, facts, language, written);
    const used = new Set(bars.points.flatMap((p) => [p.valuePhrase?.box, ...p.labelBoxes]));
    if (grouped) for (const l of legend) used.add(l.phrase.box);
    // Bars of several colours whose names were not found: which is which is not known.
    else if (coloursOf(bars) > 1 && new Set(bars.points.map((p) => p.label)).size < bars.points.length) for (const f of facts) if (f.kind === 'value') f.doubts.push('loose-figures');
    otherText(rest.filter((p) => !used.has(p.box) && !isTick(p, language)), facts);
    return { kind: 'chart', reasons: [bars.vertical ? 'vertical-bars' : 'horizontal-bars', `count:${bars.points.length}`], facts };
  }

  // Monospaced code has wide spaces, so its lines are rebuilt before looking at the syntax.
  const lines = wholeLines(rest);
  const prompts = lines.filter((p) => PROMPT.test(p.text));
  if (prompts.length && centerY(prompts[0].box) <= centerY(lines[0].box) + 1) {
    codeFacts(lines, facts);
    facts[facts.findIndex((f) => f.id === 'code')].label = 'console';
    return { kind: 'code', reasons: ['prompt', `count:${prompts.length}`], facts };
  }
  // "Q(s, a) = r(s, a) + γ": the shape of a call, and mathematics.
  const code = lines.filter((p) => CODE.test(p.text) && !/[Α-Ωα-ω∑∫√′∈∀∂∇]/u.test(p.text.replace(/(["'`]).*?\1/gu, '')));
  if (code.length >= 2 && code.length >= 0.35 * lines.length) {
    codeFacts(lines, facts);
    return { kind: 'code', reasons: ['code-syntax', `count:${code.length}`], facts };
  }

  const table = findTable(rest, reading, language);
  if (table) {
    tableFacts(table, facts, language);
    const used = new Set(table.flat());
    // Lines inside the table that did not fit its columns: rows or halves of rows that would go missing in silence.
    const area = union(table.flat().map((p) => p.box));
    const loose = rest.filter((p) => !used.has(p) && contains(area, p.box));
    if (loose.length) facts[facts.findIndex((f) => f.id === 'table')].doubts.push('unread-cell');
    otherText(rest.filter((p) => !used.has(p)), facts);
    return { kind: 'table', reasons: ['aligned-columns', `count:${table.length}`], facts };
  }

  const read = (p: Phrase) => valueOf(p, language);
  const pie = pieValues(rest, read);
  const points = pie ? null : pointValues(rest, read);
  const owned = pie?.owned ?? points?.owned;
  if (owned) {
    const sure = pie ? pie.whole : points!.agree && !points!.missing.length;
    const unit = owned[0].quantity.unit;
    owned.forEach((o, i) => {
      const low = Math.min(o.valuePhrase.conf, o.labelPhrase.conf + LOW_NUMBER - LOW_TEXT) < LOW_NUMBER || o.quantity.unit !== unit;
      facts.push({ id: `value-${i + 1}`, kind: 'value', label: o.label, quantities: [o.quantity], boxes: [o.valuePhrase.box, o.labelPhrase.box], doubts: [...(low ? (['low-ocr'] as const) : []), ...(sure ? [] : (['geometry-mismatch'] as const))] });
    });
    facts.push({ id: pie ? 'pie' : 'line', kind: 'structure', label: '', quantities: [], boxes: [], doubts: [] });
    deriveChange(facts, language);
    const used = new Set([...owned.flatMap((o) => [o.valuePhrase, o.labelPhrase]), ...(points?.ticks ?? [])]);
    otherText(rest.filter((p) => !used.has(p)), facts);
    return { kind: 'chart', reasons: [pie ? 'colours-of-slices' : 'figures-over-names', `count:${owned.length}`], facts };
  }

  const ticks = lineChartTicks(rest, language);
  if (ticks) {
    const across = ticks.filter((p) => !isTick(p, language) || p.box.y0 > Math.max(...ticks.filter((q) => isTick(q, language) && Math.abs(q.box.x1 - ticks[0].box.x1) < 40).map((q) => q.box.y0)));
    facts.push({
      id: 'axis',
      kind: 'structure',
      label: across.length > 1 ? `${across[0].text} | ${across[across.length - 1].text}` : '',
      quantities: ticks.flatMap((t) => quantitiesIn(t.text, language)),
      boxes: ticks.map((t) => t.box),
      doubts: ['no-values'],
    });
    otherText(rest.filter((p) => !ticks.includes(p)), facts);
    return { kind: 'chart', reasons: ['axis-ticks'], facts };
  }

  const seenFormulas = reading.formulas ?? [];
  const whole = withFormulas(rest, seenFormulas);
  const formulas = whole.filter((p) => p.tex || isFormula(p));
  if (formulas.length && whole.length - formulas.length <= 4) {
    formulas.forEach((p, i) =>
      facts.push({ id: `formula-${i + 1}`, kind: 'formula', label: p.text, quantities: p.tex ? figures(p.text) : quantitiesIn(p.text, language), boxes: [p.box], ...(p.tex && { tex: p.tex }), doubts: seenFormulas.some((f) => f.sure && f.tex === p.tex) ? [] : ['formula'] }),
    );
    otherText(whole.filter((p) => !formulas.includes(p)), facts);
    return { kind: 'formula', reasons: ['equation'], facts };
  }

  const menu = phrases.filter((p) => p.text.split(/\s+/u).some((w) => MENU.has(plain(w))));
  const menuWords = new Set(phrases.flatMap((p) => plain(p.text).split(/\s+/u)).filter((w) => MENU.has(w)));
  if (menuWords.size >= 3) {
    if (title?.some((p) => menu.includes(p))) facts.shift(); // the menu bar is not a heading
    otherText(pairFields(rest.filter((p) => !(menu.includes(p) && centerY(p.box) < reading.height * 0.12))), facts);
    return { kind: 'interface', reasons: ['menu-words', `count:${menuWords.size}`], facts };
  }

  // A name on a strip and a logo behind a person are not the boxes of a diagram: no drawing covers a filmed picture.
  const filmed = reading.camera || (reading.flatness < 0.35 && !reading.arrows?.length);
  const drawn = filmed ? null : diagramBoxes(reading, rest);
  if (drawn) {
    const path = followArrows(drawn, reading.arrows ?? []);
    const boxes = path?.steps ?? drawn;
    facts.push({
      id: 'diagram',
      kind: 'structure',
      label: path ? (path.closed ? 'cycle' : 'path') : '',
      quantities: [{ value: boxes.length, unit: '', raw: String(boxes.length) }],
      boxes: boxes.map((b) => b.shape.box),
      doubts: path ? [] : ['arrows-unread'],
    });
    boxes.forEach((b, i) => facts.push(textFact(`box-${i + 1}`, 'text', b.phrases)));
    const used = new Set(boxes.flatMap((b) => b.phrases));
    otherText(rest.filter((p) => !used.has(p)), facts);
    return { kind: 'diagram', reasons: ['boxes-with-text', `count:${boxes.length}`], facts };
  }

  // Among sentences, only a formula that both programs read alike takes the place of its line.
  otherText(byBlocks(withFormulas(rest, seenFormulas.filter((f) => f.sure))), facts, language);
  // One formula among sentences is still a formula: symbols are what the reader gets wrong, and it does not know.
  const unsure = seenFormulas.filter((f) => !f.sure);
  for (const f of facts) if (f.kind === 'text' && !f.tex && (isMathLine(f.label) || unsure.some((u) => f.boxes.some((b) => contains(u.box, b, 4))))) f.doubts.push('formula');
  if (unsure.some((u) => !facts.some((f) => f.kind !== 'title' && f.boxes.some((b) => contains(u.box, b, 4))))) facts.push({ id: 'formula-unread', kind: 'structure', label: '', quantities: [], boxes: unsure.map((u) => u.box), doubts: ['formula'] });
  if (hasColumns(rest)) facts.push({ id: 'columns', kind: 'structure', label: '', quantities: [], boxes: [union(rest.map((p) => p.box))], doubts: ['unread-cell'] });
  // "59 %. 57 %. Bayes. Árbol.": true, and of no use to anybody who cannot see which goes with which.
  const loose = facts.filter((f) => f.kind === 'text' && !f.tex && f.quantities.length && !/\p{L}{2}/u.test(f.label.replace(f.quantities[0].unit, '')));
  if (loose.length >= 2) for (const f of loose) f.doubts.push('loose-figures');
  const words = phrases.reduce((n, p) => n + p.text.split(/\s+/u).length, 0);
  if (words >= 3 && reading.flatness > 0.3) return { kind: 'slide', reasons: ['flat-background', `count:${words}`], facts };
  if (words >= 12) return { kind: 'slide', reasons: ['much-text', `count:${words}`], facts };
  // A camera picture gives the recogniser scraps of letters. Only clear words count there.
  const clear = facts.filter((f) => !f.doubts.includes('low-ocr') && /\p{L}{3}|\p{N}{2}/u.test(f.label));
  return { kind: 'general', reasons: ['little-text'], facts: clear };
}

/** A height on the slide, from 0 (top) to 1, whatever surrounds it in the recording. */
const at = (r: FrameReading, share: number) => (r.page ? r.page.y0 + share * (r.page.y1 - r.page.y0) : share * r.height);

/** Page numbers, logos and footers carry no lecture content, so they are left out. Sources and notes stay. */
function mainPhrases(reading: FrameReading): Phrase[] {
  return reading.phrases.filter((p) => {
    if (/^[*+\-–—•·«»°eo]$/u.test(p.text)) return false; // a bullet mark read as a word
    // The number of the page, alone in a corner.
    if (/^\d{1,3}$/u.test(p.text) && centerY(p.box) > at(reading, 0.86) && (p.box.x0 > 0.86 * reading.width || p.box.x1 < 0.14 * reading.width)) return false;
    if (/(©|www\.|https?:)/iu.test(p.text)) return false;
    const bottom = centerY(p.box) > at(reading, 0.94);
    return !bottom || /^(fuente|source|nota|note)\b/iu.test(p.text);
  });
}

/** Each point of a list is one thing, however close it stands to the one above. */
const LISTED = /^\s*(?:\d{1,2}\s?[.)]|[①-⑳•●▪■◦‣])\s*\p{L}/u;
/** No title ends in one of these: the next line goes with it. */
const LINKS = /\s(?:a|al|con|de|del|e|el|en|la|las|los|o|para|por|sin|sobre|un|una|y|an|and|for|from|in|of|on|or|the|to|with)$/iu;

function findTitle(phrases: readonly Phrase[], reading: FrameReading): Phrase[] | null {
  if (phrases.length === 0) return null;
  const heights = phrases.map((p) => boxHeight(p.box)).sort((a, b) => a - b);
  const median = heights[Math.floor(heights.length / 2)];
  const top = readingOrder(phrases.filter((p) => centerY(p.box) < at(reading, 0.3) && /\p{L}{2}/u.test(p.text)));
  const tallest = top.find((p) => boxHeight(p.box) >= 1.15 * median) ?? (phrases.length > 2 ? top[0] : undefined);
  // A line with "p" and "ş" is a little taller than a title without them: what stands above, almost as tall, comes first.
  const first = tallest && boxHeight(top[0].box) >= 0.8 * boxHeight(tallest.box) ? top[0] : tallest;
  if (!first) return null;
  const lines = [first];
  const tall = boxHeight(first.box);
  const alike = (p: Phrase) => Math.abs(boxHeight(p.box) - tall) < 0.3 * tall;
  // What is not as large as the title. A page with nothing else is a cover, and there large means large on the page.
  const others = phrases.filter((p) => !alike(p)).map((p) => boxHeight(p.box)).sort((a, b) => a - b);
  const large = others.length ? tall >= 1.3 * others[Math.floor(others.length / 2)] : tall >= 0.055 * reading.height;
  const few = phrases.filter(alike).length <= 4;
  for (const p of readingOrder(phrases.filter((q) => centerY(q.box) < at(reading, /^\p{Ll}/u.test(q.text) ? 0.6 : 0.45) && /\p{L}{2}/u.test(q.text)))) {
    const last = lines[lines.length - 1];
    const gap = p.box.y0 - last.box.y1;
    const next = follows(last, p);
    if (p === last || LISTED.test(p.text) || gap < -2 || gap >= (next || (/^\p{Ll}/u.test(p.text) && large) ? 1.2 : 0.8) * tall || !alike(p)) continue;
    const aligned = Math.abs(p.box.x0 - last.box.x0) < 0.5 * tall || Math.abs(centerX(p.box) - centerX(last.box)) < 0.5 * tall;
    const goesOn = /^\p{Ll}/u.test(p.text) && (tall >= 1.15 * median || (large && aligned && few));
    const hanging = LINKS.test(last.text) && large;
    // "PRODUCCIÓN VIRTUAL CON" over "UNREAL ENGINE": one title in two lines, and not two things.
    if (goesOn || (aligned && hanging) || (large && aligned && few && !/[.?!]$/u.test(last.text))) lines.push(p);
  }
  return lines;
}

/** "⅓" was read as "½" on a real slide, and with full certainty: in one small sign they look the same. A person must look. */
const FRACTION = /[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/u;

function textFact(id: string, kind: 'title' | 'text', phrases: readonly Phrase[], language: DescriptionLanguage = 'es'): Fact {
  const [formula] = phrases;
  if (formula?.tex) return { id, kind, label: formula.text, tex: formula.tex, quantities: figures(formula.text), boxes: [formula.box], doubts: [] };
  const label = phrases.map((p) => stripBullet(p.text)).join(' ').replace(/-\s+(?=\p{Ll})/gu, '');
  const quantities = quantitiesIn(label, language);
  const conf = Math.min(...phrases.map((p) => p.conf));
  // A bracket that opens and never closes, or the reverse: part of the line was read badly.
  const uneven = kind === 'text' && label.split('(').length !== label.split(')').length;
  // "X2 Xi1": symbols the recogniser guessed at. Without one real word it needs a person.
  const legible = quantities.length > 0 && !/\p{L}/u.test(label) ? true : /\p{L}{3}/u.test(label);
  return {
    id,
    kind,
    label,
    quantities,
    boxes: phrases.map((p) => p.box),
    doubts: !legible || uneven || /^\d$/u.test(label) || conf < (quantities.length ? LOW_NUMBER : LOW_TEXT) ? ['low-ocr'] : [],
  };
}

function stripBullet(text: string): string {
  return text.replace(/^([①-⑳])\s*/u, (_, n: string) => `${n.normalize('NFKC')}. `).replace(/^(?:[•·●▪◦*+\-–—»>«✓✔➢►]|[√Λ](?=\s*\p{Lu}\p{Ll}))\s*/u, '').replace(/^[eo°]\s+(?=\p{Lu})/u, '').trim();
}

/** The teacher's PDF writes one right after the other. */
const follows = (a: Phrase, b: Phrase) => a.turn !== undefined && b.turn === a.turn + 1;

/**
 * Lines one under the other belong together, and are read before what stands beside them. Read straight
 * across, a paragraph and the labels of a picture next to it would be mixed into one nonsense.
 */
function byBlocks(phrases: readonly Phrase[]): Phrase[] {
  const blocks: Phrase[][] = [];
  for (const p of [...phrases].sort((a, b) => a.box.y0 - b.box.y0)) {
    const touching = blocks.filter((b) =>
      b.some((o) => Math.min(o.box.x1, p.box.x1) - Math.max(o.box.x0, p.box.x0) > 0 && p.box.y0 - o.box.y1 < (follows(o, p) ? 2.5 : 1.3) * Math.max(boxHeight(o.box), boxHeight(p.box))),
    );
    const block = touching.flat().concat(p);
    for (const t of touching) blocks.splice(blocks.indexOf(t), 1);
    blocks.push(block);
  }
  return readingOrder(blocks.map((b) => ({ items: readingOrder(b), box: union(b.map((p) => p.box)) }))).flatMap((b) => b.items);
}

/** A large "2." beside the middle of a paragraph is its number, and not something between its second line and its third. */
function numbered(phrases: readonly Phrase[]): Phrase[] {
  const out = [...phrases];
  // The reader can join it to that middle line: "…hands in a new copy of / 1. the work and keeps it".
  for (const p of phrases) {
    const [, n, line] = /^(\d{1,2}[.)])\s+(\p{Ll}.*)$/u.exec(p.text) ?? [];
    if (!n || p.tex) continue;
    const over = (b: Phrase) => out.filter((a) => a !== b && !a.tex && a.box.x0 > p.box.x0 + 0.5 * boxHeight(a.box) && a.box.x0 < p.box.x0 + 6 * boxHeight(a.box) && a.box.y0 < b.box.y0 && b.box.y0 - a.box.y1 < 0.7 * boxHeight(a.box)).sort((a, b) => b.box.y0 - a.box.y0)[0];
    let head = over(p);
    if (!head || /[.:;]$/u.test(head.text)) continue;
    for (let up = over(head); up && !/[.:;]$/u.test(up.text); up = over(head)) head = up;
    out[out.indexOf(p)] = { ...p, text: line, box: { ...p.box, x0: head.box.x0 } };
    out[out.indexOf(head)] = { ...head, text: `${n} ${head.text}`, box: { ...head.box, x0: p.box.x0 } };
  }
  for (const n of phrases) {
    if (!/^\d{1,2}\s?[.)]$/u.test(n.text)) continue;
    const beside = out.filter((p) => p !== n && !p.tex && p.box.x0 > n.box.x0 && p.box.x0 - n.box.x1 < 3 * boxHeight(n.box) && /\p{L}{2}/u.test(p.text)).sort((a, b) => a.box.y0 - b.box.y0);
    const at = beside.findIndex((p, i) => p.box.y1 >= centerY(n.box) || beside[i + 1]?.box.y0 >= centerY(n.box));
    if (at < 0) continue;
    let [from, to] = [at, at];
    const together = (a: Phrase, b: Phrase) => b.box.y0 - a.box.y1 < 0.7 * boxHeight(a.box) && Math.abs(a.box.x0 - b.box.x0) < boxHeight(a.box);
    while (from > 0 && together(beside[from - 1], beside[from])) from--;
    while (to < beside.length - 1 && together(beside[to], beside[to + 1])) to++;
    const middle = (beside[from].box.y0 + beside[to].box.y1) / 2;
    if (from === to || Math.abs(middle - centerY(n.box)) > 0.8 * boxHeight(beside[from].box)) continue;
    const head = beside[from];
    out[out.indexOf(head)] = { ...head, text: `${n.text} ${head.text}`, box: union([n.box, head.box]), conf: Math.min(n.conf, head.conf) };
    out.splice(out.indexOf(n), 1);
  }
  return out;
}

/** Bullets and paragraphs. A line that starts in lower case under the same margin continues the one above. */
function otherText(phrases: readonly Phrase[], facts: Fact[], language: DescriptionLanguage = 'es'): void {
  const groups: Phrase[][] = [];
  for (const p of numbered(phrases)) {
    if (p.tex) {
      groups.push([p]);
      continue;
    }
    if (!/\p{L}{2}|\p{N}/u.test(p.text)) continue;
    if (/^\p{L}{1,2}$/u.test(p.text) && p.conf < 80) continue; // a scrap of a picture
    const last = groups[groups.length - 1];
    const above = last?.[last.length - 1];
    // "SISTEMA DE" over "MONITORIZACIÓN REMOTA": no line ends there, whatever side they are aligned to.
    const hanging =
      above && !above.tex && LINKS.test(above.text) && Math.abs(boxHeight(p.box) - boxHeight(above.box)) < 0.3 * boxHeight(above.box) &&
      p.box.y0 > above.box.y0 && p.box.y0 - above.box.y1 < 1.2 * boxHeight(above.box) &&
      Math.min(p.box.x1, above.box.x1) - Math.max(p.box.x0, above.box.x0) > 0.5 * Math.min(boxWidth(p.box), boxWidth(above.box));
    const continues =
      hanging ||
      above &&
      !above.tex &&
      /^[\p{Ll}(]/u.test(p.text) &&
      !/^[eo]\s+\p{Lu}/u.test(p.text) &&
      !/[.:;]$/u.test(above.text) &&
      Math.abs(p.box.x0 - last[0].box.x0) < 4 * Math.max(boxHeight(p.box), /^\d/u.test(last[0].text) ? boxHeight(last[0].box) : 0) &&
      // A sentence in small print with airy lines goes on as well: it has several words and no full stop.
      p.box.y0 - above.box.y1 < (above.text.split(/\s+/u).length >= 3 ? 1.9 : 1.2) * boxHeight(p.box) &&
      p.box.y0 > above.box.y0;
    if (continues) last.push(p);
    else groups.push([p]);
  }
  groups.forEach((g, i) => facts.push(textFact(`text-${i + 1}`, 'text', g, language)));
}

// ---------------------------------------------------------------- charts

const coloursOf = (bars: Bars) => bars.points.reduce<Shape['color'][]>((all, p) => (all.some((c) => apart(c, p.shape.color) < 30) ? all : [...all, p.shape.color]), []).length;

/** Groups of bars: the colour gives the series, and the place of the group gives the category. */
function bySeries(bars: Bars, legend: readonly LegendEntry[], phrases: readonly Phrase[]): boolean {
  const series = bars.points.map((p) => entryFor(p.shape.color, legend));
  const names = [...new Set(series.map((s) => s?.name))];
  if (names.length < 2 || names.includes(undefined)) return false;
  const per = names.map((n) => bars.points.filter((_, i) => series[i]!.name === n));
  if (per.some((p) => p.length !== per[0].length)) return false;
  const along = bars.vertical ? centerX : centerY;
  const base = median(bars.points.map((p) => (bars.vertical ? p.shape.box.y1 : p.shape.box.x0)));
  const candidates = phrases.filter((p) => !legend.some((l) => l.phrase === p) && (bars.vertical ? p.box.y0 > base - 4 && p.box.y0 < base + 3 * boxHeight(p.box) : p.box.x1 < base + 4));
  for (let g = 0; g < per[0].length; g++) {
    const group = per.map((p) => p[g]);
    const middle = group.reduce((s, p) => s + along(p.shape.box), 0) / group.length;
    const width = group.reduce((s, p) => s + (bars.vertical ? boxWidth(p.shape.box) : boxHeight(p.shape.box)), 0);
    const name = candidates.filter((c) => Math.abs(along(c.box) - middle) < 0.6 * width).sort((a, b) => Math.abs(along(a.box) - middle) - Math.abs(along(b.box) - middle))[0];
    if (!name) return false;
    group.forEach((p, i) => {
      p.label = name.text;
      p.labelBoxes = [name.box];
      p.labelConf = name.conf;
      p.series = names[i];
    });
  }
  bars.points.sort((a, b) => along(a.labelBoxes[0]) - along(b.labelBoxes[0]) || names.indexOf(a.series) - names.indexOf(b.series));
  return true;
}

function valueOf(phrase: Phrase, language: DescriptionLanguage): Quantity | null {
  const found = quantitiesIn(phrase.text, language);
  if (found.length !== 1) return null;
  // Units nobody listed: "212 palabras/min", "5,3 t/ha". Only after the number, and only one word.
  const own = /^\s*(-?\d[\d.,]*)\s*((?=[^\d\s]*\p{L})[\p{L}\p{M}°µ³²/·]{1,14})\s*$/u.exec(phrase.text);
  if (own && !found[0].unit) return { ...found[0], unit: own[2] };
  const left = phrase.text.replace(found[0].raw, '').replace(found[0].unit, '').replace(/[\s%.,:()]/gu, '');
  return left.length <= 1 ? found[0] : null;
}

const isTick = (p: Phrase, language: DescriptionLanguage) => valueOf(p, language) !== null;

export function findBars(reading: FrameReading, phrases: readonly Phrase[], language: DescriptionLanguage): Bars | null {
  const { width: W, height: H } = reading;
  const solid = reading.shapes.filter((s) => s.fill > 0.72 && boxWidth(s.box) < 0.75 * W && boxHeight(s.box) < 0.85 * H);
  const vertical = largestGroup(solid, (s) => s.box.y1, 0.012 * H, (s) => boxWidth(s.box));
  // The names of horizontal bars stand beside them. A list on the other side of the slide names something else.
  const beside = (s: Shape) => phrases.some((p) => p.box.x1 <= s.box.x0 + 0.01 * W && s.box.x0 - p.box.x1 < 5 * boxHeight(p.box) && centerY(p.box) > s.box.y0 - 2 && centerY(p.box) < s.box.y1 + 2);
  const horizontal = largestGroup(solid, (s) => s.box.x0, 0.008 * W, (s) => boxHeight(s.box));
  const v = vertical && measure(vertical, true, phrases, reading, language);
  const h = horizontal?.some(beside) && measure(horizontal, false, phrases, reading, language);
  const usable = (b: Bars | null | undefined | false): b is Bars => {
    if (!b) return false;
    const values = b.points.filter((p) => p.quantity).length;
    const lengths = b.points.map((p) => (b.vertical ? boxHeight(p.shape.box) : boxWidth(p.shape.box)));
    const varied = Math.max(...lengths) > 1.04 * Math.min(...lengths);
    const labelled = b.points.filter((p) => p.label).length;
    // The stripes over a heading: they share one name, the heading, and none has a figure.
    const names = new Set(b.points.flatMap((p) => p.labelBoxes)).size;
    if (!values && names < 2 && b.points.every((p) => p.shape.box.y1 < at(reading, 0.2))) return false;
    // Equal boxes in a row are cards or a diagram, unless each one carries a value outside it.
    return varied && (values >= 2 || labelled >= 2);
  };
  const score = (b: Bars) => b.points.filter((p) => p.quantity).length * 2 + b.points.filter((p) => p.label).length;
  const options = [v, h].filter(usable).sort((a, b) => score(b) - score(a));
  return options[0] ?? null;
}

function largestGroup(
  shapes: readonly Shape[],
  edge: (s: Shape) => number,
  tolerance: number,
  thickness: (s: Shape) => number,
): Shape[] | null {
  let best: Shape[] | null = null;
  for (const seed of shapes) {
    const group = shapes.filter(
      (s) =>
        Math.abs(edge(s) - edge(seed)) <= tolerance &&
        thickness(s) > 0.7 * thickness(seed) &&
        thickness(s) < 1.4 * thickness(seed),
    );
    if (group.length >= 2 && (!best || group.length > best.length)) best = group;
  }
  return best;
}

function measure(
  shapes: Shape[],
  vertical: boolean,
  phrases: readonly Phrase[],
  reading: FrameReading,
  language: DescriptionLanguage,
): Bars | null {
  const ordered = [...shapes].sort((a, b) => (vertical ? a.box.x0 - b.box.x0 : a.box.y0 - b.box.y0));
  const points: Point[] = ordered.map((shape) => {
    const b = shape.box;
    let near: Phrase[];
    let labels: Phrase[];
    if (vertical) {
      const reach = 0.6 * boxWidth(b);
      const column = phrases.filter((p) => Math.abs(centerX(p.box) - centerX(b)) <= reach);
      near = column.filter((p) => centerY(p.box) < b.y1 && centerY(p.box) > b.y0 - 3 * boxHeight(p.box) && valueOf(p, language));
      labels = column.filter((p) => p.box.y0 >= b.y1 - 0.01 * reading.height && p.box.y0 < b.y1 + 4.5 * boxHeight(p.box));
    } else {
      const row = phrases.filter((p) => centerY(p.box) > b.y0 - 0.2 * boxHeight(b) && centerY(p.box) < b.y1 + 0.2 * boxHeight(b));
      near = row.filter((p) => p.box.x1 > b.x0 && p.box.x0 < b.x1 + 0.15 * reading.width && valueOf(p, language));
      labels = row.filter((p) => p.box.x1 <= b.x0 + 0.01 * reading.width);
    }
    const target = vertical ? b.y0 : b.x1;
    const distance = (p: Phrase) => Math.abs((vertical ? centerY(p.box) : centerX(p.box)) - target);
    const valuePhrase = [...near].sort((x, y) => distance(x) - distance(y))[0] ?? null;
    return {
      label: labels.map((p) => p.text).join(' '),
      labelBoxes: labels.map((p) => p.box),
      ...(labels.length && { labelConf: Math.min(...labels.map((p) => p.conf)) }),
      quantity: valuePhrase ? valueOf(valuePhrase, language) : null,
      valuePhrase,
      shape,
    };
  });
  return points.length >= 2 ? { vertical, points } : null;
}

/**
 * Do the bar lengths tell the same story as the numbers? Two independent
 * readings of the same data: recognised digits and measured pixels. Returns the
 * indexes of the values that do not agree.
 */
export function geometryMismatches(values: readonly number[], lengths: readonly number[]): number[] {
  const all = values.map((_, i) => i);
  if (agrees(all, values, lengths)) return [];
  if (values.length >= 3) {
    const culprits = all.filter((i) => agrees(all.filter((j) => j !== i), values, lengths, true));
    if (culprits.length === 1) return culprits;
  }
  return all;
}

function agrees(use: readonly number[], values: readonly number[], lengths: readonly number[], strict = false): boolean {
  const pairs = use.map((i) => [values[i], lengths[i]] as const).filter(([v]) => v !== 0);
  if (pairs.length < 2) return true;
  if (pairs.every(([v]) => v > 0)) {
    // Axis from zero: length over value is the same for every bar, within 4 % or 1.5 pixels.
    const k = median(pairs.map(([v, l]) => l / v));
    if (pairs.every(([v, l]) => Math.abs(l - k * v) <= Math.max(1.5, 0.04 * k * v))) return true;
  }
  if (pairs.length < (strict ? 3 : 4)) return false;
  // Truncated axis: still a straight line, with an offset. Needs enough bars to be a real check.
  const n = pairs.length;
  const mv = pairs.reduce((s, [v]) => s + v, 0) / n;
  const ml = pairs.reduce((s, [, l]) => s + l, 0) / n;
  const cov = pairs.reduce((s, [v, l]) => s + (v - mv) * (l - ml), 0);
  const varV = pairs.reduce((s, [v]) => s + (v - mv) ** 2, 0);
  if (varV === 0 || cov <= 0) return false;
  const slope = cov / varV;
  const range = Math.max(...pairs.map(([, l]) => l)) - Math.min(...pairs.map(([, l]) => l));
  return pairs.every(([v, l]) => Math.abs(l - (ml + slope * (v - mv))) <= Math.max(1.5, 0.03 * range));
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
}

function chartFacts(bars: Bars, facts: Fact[], language: DescriptionLanguage, written = false): void {
  const read = bars.points.filter((p) => p.quantity);
  // A unit written on most values belongs to all of them ("62 %, 91" is a missed percent sign, so it is doubted).
  const units = read.map((p) => p.quantity!.unit);
  const main = units.sort((a, b) => units.filter((u) => u === b).length - units.filter((u) => u === a).length)[0] ?? '';
  const lengths = read.map((p) => (bars.vertical ? boxHeight(p.shape.box) : boxWidth(p.shape.box)));
  const wrong = new Set(geometryMismatches(read.map((p) => p.quantity!.value), lengths).map((i) => read[i]));
  bars.points.forEach((p, i) => {
    const doubts: DoubtCode[] = [];
    if (!p.quantity) doubts.push('no-values');
    else {
      if (p.valuePhrase!.conf < LOW_NUMBER || (p.labelConf ?? 100) < LOW_TEXT || p.quantity.unit !== main) doubts.push('low-ocr');
      if (wrong.has(p)) doubts.push('geometry-mismatch');
    }
    facts.push({
      id: `value-${i + 1}`,
      kind: 'value',
      label: p.label,
      ...(p.series && { series: p.series }),
      quantities: p.quantity ? [p.quantity] : [],
      boxes: [...(p.valuePhrase ? [p.valuePhrase.box] : []), ...p.labelBoxes, p.shape.box],
      doubts,
    });
  });
  const order = orderFact(bars, written);
  if (order) {
    // Nothing to doubt: the line will only state the order, which was measured.
    for (const f of facts) f.doubts = f.doubts.filter((d) => d !== 'no-values');
    facts.push(order);
  }
  deriveChange(facts, language);
}

/** Differences are computed here, never by a model, and keep the arithmetic they came from. */
export function deriveChange(facts: Fact[], language: DescriptionLanguage): void {
  const values = facts.filter((f) => f.kind === 'value');
  if (values.length < 2 || values.some((f) => f.quantities.length !== 1 || f.series)) return;
  const unit = values[0].quantities[0].unit;
  if (values.some((f) => f.quantities[0].unit !== unit)) return;
  const v = (f: Fact) => f.quantities[0].value;
  let from = values[0];
  let to = values[values.length - 1];
  if (!isOrdered(values.map((f) => f.label))) {
    from = values.reduce((a, b) => (v(b) < v(a) ? b : a));
    to = values.reduce((a, b) => (v(b) > v(a) ? b : a));
    if (values.length === 2) [from, to] = values as [Fact, Fact];
  }
  const difference = Math.round((v(to) - v(from)) * 1e6) / 1e6;
  if (difference === 0) return;
  const derivedUnit = unit === '%' ? 'pp' : unit;
  const [small, large] = v(from) < v(to) ? [from, to] : [to, from];
  // Shares of a percentage are easily heard as percentage points, so they are left out.
  const factor = values.length === 2 && unit !== '%' && v(small) > 0 ? [2, 3, 4, 5, 10].find((k) => Math.abs(v(large) / v(small) - k) <= 0.01 * k) : undefined;
  facts.push({
    id: 'change',
    kind: 'derived',
    label: '',
    quantities: [{ value: Math.abs(difference), unit: derivedUnit, raw: String(Math.abs(difference)) }],
    boxes: [],
    from: {
      facts: [from.id, to.id],
      operation: `${formatNumber(v(to), language)} − ${formatNumber(v(from), language)} = ${formatNumber(difference, language)}`,
    },
    ...(factor && { times: { factor, larger: large.id, smaller: small.id } }),
    doubts: [...new Set([...from.doubts, ...to.doubts])],
  });
}

const BEFORE_AFTER = /^(antes|before|inicial|initial|inicio|start|pre|sin|without)\b/u;
const AFTER = /^(despues|after|final|fin|end|post|con|with)\b/u;
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic', 'jan', 'apr', 'aug', 'dec'];

/** True when the categories follow time or a sequence, so "from ... to ..." makes sense. */
export function isOrdered(labels: readonly string[]): boolean {
  const l = labels.map((x) => plain(x).trim());
  if (l.length < 2 || l.some((x) => !x)) return false;
  if (l.length === 2 && BEFORE_AFTER.test(l[0]) && AFTER.test(l[1])) return true;
  if (l.every((x) => MONTHS.includes(x.slice(0, 3)))) return true;
  const numbers = l.map((x) => /(\d+)/u.exec(x)?.[1]);
  if (numbers.some((n) => n === undefined)) return false;
  const stems = new Set(l.map((x) => x.replace(/\d+/gu, '').trim()));
  return stems.size === 1 && numbers.every((n, i) => i === 0 || Number(n) > Number(numbers[i - 1]));
}

/**
 * Bars with names but no printed values: their order can still be measured, so
 * the app says which is highest and lowest and that the values are not written.
 */
function orderFact(bars: Bars, written: boolean): Fact | null {
  if (bars.points.some((p) => p.quantity || !p.label) || written) return null;
  const length = (p: Point) => (bars.vertical ? boxHeight(p.shape.box) : boxWidth(p.shape.box));
  const sorted = [...bars.points].sort((a, b) => length(b) - length(a));
  const [first, second] = sorted;
  const [last, beforeLast] = [sorted[sorted.length - 1], sorted[sorted.length - 2]];
  if (length(first) < 1.03 * length(second) || length(beforeLast) < 1.03 * length(last)) return null;
  return {
    id: 'order',
    kind: 'structure',
    label: `${first.label} | ${last.label}`,
    quantities: [],
    boxes: [first.shape.box, last.shape.box, ...first.labelBoxes, ...last.labelBoxes],
    doubts: [],
  };
}

/** Line charts: a column of evenly spaced numbers and no bars. Their values are not read, and the app says so. */
function lineChartTicks(phrases: readonly Phrase[], language: DescriptionLanguage): Phrase[] | null {
  const numeric = phrases.filter((p) => isTick(p, language));
  for (const seed of numeric) {
    const column = numeric.filter((p) => Math.abs(p.box.x1 - seed.box.x1) < 1.2 * boxHeight(seed.box)).sort((a, b) => a.box.y0 - b.box.y0);
    if (column.length < 3) continue;
    const values = column.map((p) => valueOf(p, language)!.value);
    const steps = values.slice(1).map((x, i) => values[i] - x);
    if (!steps.every((s) => s > 0 && Math.abs(s - steps[0]) < 0.05 * steps[0])) continue;
    const base = column[column.length - 1].box.y1;
    const below = phrases.filter((p) => p.box.y0 > base - boxHeight(p.box) * 0.6 && !column.includes(p) && p.text.length <= 16);
    if (below.length >= 3) return [...column, ...below];
  }
  return null;
}

// ---------------------------------------------------------------- tables

function wholeLines(phrases: readonly Phrase[]): Phrase[] {
  const out: Phrase[] = [];
  for (const p of readingOrder(phrases)) {
    const last = out[out.length - 1];
    if (last && Math.abs(centerY(last.box) - centerY(p.box)) < 0.5 * Math.max(boxHeight(last.box), boxHeight(p.box))) {
      out[out.length - 1] = { text: `${last.text} ${p.text}`, conf: Math.min(last.conf, p.conf), box: union([last.box, p.box]) };
    } else out.push(p);
  }
  return out;
}

function findTable(phrases: readonly Phrase[], reading: FrameReading, language: DescriptionLanguage): Phrase[][] | null {
  const rows: Phrase[][] = [];
  for (const p of phrases) {
    const row = rows.find((r) => Math.min(r[0].box.y1, p.box.y1) - Math.max(r[0].box.y0, p.box.y0) > 0.5 * Math.min(boxHeight(r[0].box), boxHeight(p.box)));
    if (row) row.push(p);
    else rows.push([p]);
  }
  rows.forEach((r) => r.sort((a, b) => a.box.x0 - b.box.x0));
  const counts = new Map<number, number>();
  for (const r of rows) if (r.length >= 2) counts.set(r.length, (counts.get(r.length) ?? 0) + 1);
  const [columns, times] = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] ?? [0, 0];
  if (times < 3) return null;
  const table = rows.filter((r) => r.length === columns);
  for (let c = 0; c < columns; c++) {
    const spread = (pick: (b: Box) => number) => {
      const xs = table.map((r) => pick(r[c].box));
      return Math.max(...xs) - Math.min(...xs);
    };
    if (Math.min(spread((b) => b.x0), spread(centerX), spread((b) => b.x1)) > 0.04 * reading.width) return null;
  }
  if (isColumnsOfText(table)) return null;
  // "y1, y2, y3" over "x1, x2, x3": the names of a drawing, in rows. Neither words nor figures.
  if (!table.flat().some((p) => /\p{L}{3}|^\d+(?:[.,]\d+)?\s*\S?$/u.test(p.text))) return null;
  const hasNumbers = table.flat().filter((p) => quantitiesIn(p.text, language).length).length >= table.length - 1;
  return hasNumbers || columns >= 3 ? table : null;
}

/** Cards or lists side by side. Read across, their lines would be mixed: "Build a web app, Keep the books, A system of roles that". */
function isColumnsOfText(table: Phrase[][]): boolean {
  let under = 0;
  let goOn = 0;
  for (let r = 1; r < table.length; r++) {
    for (let c = 0; c < table[r].length; c++) {
      const [above, p] = [table[r - 1][c], table[r][c]];
      if (p.box.y0 - above.box.y1 > 1.6 * boxHeight(p.box) || above.text.split(/\s+/u).length < 3) continue;
      under++;
      if (/^[\p{Ll}(]/u.test(p.text) && !/[.:;]$/u.test(above.text)) goOn++;
    }
  }
  if (under >= table[0].length && goOn >= 0.5 * under) return true;
  // "01 Introduction ... 06 Design": the numbers go down one column and then down the next.
  const numbers = table[0].flatMap((_, c) => table.map((row) => Number(/^(\d{1,2})[.)]?\s+\p{L}/u.exec(row[c].text)?.[1] ?? NaN)));
  return numbers.every((n, i) => n === numbers[0] + i);
}

function tableFacts(table: Phrase[][], facts: Fact[], language: DescriptionLanguage): void {
  const digits = (r: Phrase[]) => r.filter((p) => quantitiesIn(p.text, language).length).length;
  // Years are names of columns when what stands under them is not a year.
  const year = (p: Phrase) => /^(?:19|20)\d\d$/u.test(p.text.trim());
  const years = table[0].some((p, c) => year(p) && !table.slice(1).some((r) => year(r[c])));
  // "Year 1" over "787 €": a name with a number in it, over a column of plain figures.
  const plainFigure = (p: Phrase) => quantitiesIn(p.text, language).length === 1 && !/\p{L}{4}/u.test(p.text) && /^[-−+]?[\d.,\s]+/u.test(p.text.trim());
  const named = table.length > 2 && table[0].every((p, c) => /^\p{L}{2}/u.test(p.text.trim()) || !table.slice(1).every((r) => plainFigure(r[c]))) && table[0].some((p, c) => /^\p{L}{2}/u.test(p.text.trim()) && table.slice(1).every((r) => plainFigure(r[c])));
  const header = years || named || digits(table[0]) < Math.max(...table.slice(1).map(digits)) ? table[0].map((p) => p.text) : null;
  const body = header ? table.slice(1) : table;
  facts.push({
    id: 'table',
    kind: 'structure',
    label: header ? header.join(' | ') : '',
    quantities: [
      { value: body.length, unit: '', raw: String(body.length) },
      { value: table[0].length, unit: '', raw: String(table[0].length) },
    ],
    boxes: [union(table.flat().map((p) => p.box))],
    doubts: [],
  });
  body.forEach((row, i) => {
    const quantities = row.flatMap((p) => quantitiesIn(p.text, language));
    facts.push({
      id: `row-${i + 1}`,
      kind: 'row',
      label: row.map((p) => p.text).join(' | '),
      quantities,
      boxes: row.map((p) => p.box),
      doubts: row.some((p) => p.conf < (quantitiesIn(p.text, language).length ? LOW_NUMBER : LOW_TEXT)) ? ['low-ocr'] : [],
    });
  });
}

// ---------------------------------------------------------------- code, formulas, interfaces, diagrams

const CODE =
  /(^|\s)(def|return|import|from|const|let|var|function|class|public|private|static|void|int|elif|else:?|while|for|if|print|printf|SELECT|INSERT|UPDATE|WHERE)\b.*[(){}:;=*]|[;{}]\s*$|=>|==|!=|\+=|\w\(.*\)\s*[:;{]?$|^\s*(#|\/\/)\s?\w|^(SELECT|FROM|WHERE|GROUP BY|ORDER BY)\b|^\w+\s=\s\S+/u;

/** What a console writes before each order. */
const PROMPT = /^\s*(?:\$|>>>?|PS [^>]*>|[A-Z]:\\[^>]*>)\s?\S/u;

function codeFacts(lines: readonly Phrase[], facts: Fact[]): void {
  facts.push({
    id: 'code',
    kind: 'structure',
    label: codeLanguage(lines.map((l) => l.text).join('\n')),
    quantities: [{ value: lines.length, unit: '', raw: String(lines.length) }],
    boxes: [union(lines.map((l) => l.box))],
    doubts: [],
  });
  lines.forEach((l, i) =>
    facts.push({
      id: `line-${i + 1}`,
      kind: 'code',
      label: tightCode(l.text),
      quantities: quantitiesIn(l.text, 'en'),
      boxes: [l.box],
      // A quote that opens and never closes: the reader lost a mark.
      doubts: l.conf < LOW_TEXT || (l.text.match(/"/gu)?.length ?? 0) % 2 === 1 || /= =|(\b\w+\b) \1\b/u.test(l.text) || (PROMPT.test(l.text) && /\d \d/u.test(l.text.replace(/"[^"]*"|'[^']*'/gu, ''))) ? ['low-ocr'] : [],
    }),
  );
}

/** Monospaced type leaves gaps the recogniser takes for spaces: "print (x)", "console. log". */
function tightCode(text: string): string {
  return text.replace(/\b(?!(?:if|for|while|return|in|and|or|not|switch|catch|WHERE|IN|VALUES)\b)(\w+) \(/gu, '$1(').replace(/(\w)\. (?=\w)/gu, '$1.');
}

function codeLanguage(text: string): string {
  if (/\bdef \w+\(.*\):|\bimport \w+$|\belif\b|print\(/mu.test(text)) return 'Python';
  if (/\bpublic\b|\bSystem\.out|\bString\b/u.test(text)) return 'Java';
  if (/\bconst\b|\blet\b|\bfunction\b|=>|console\./u.test(text)) return 'JavaScript';
  if (/\bSELECT\b|\bFROM\b/u.test(text)) return 'SQL';
  return '';
}

/** Each formula that was read from its picture, whole, where the text reader had left its scraps. */
function withFormulas(phrases: readonly Phrase[], formulas: NonNullable<FrameReading['formulas']>): Phrase[] {
  const made = formulas.flatMap(({ box, tex }) => {
    const tree = parseTex(tex);
    return tree ? [{ text: showTex(tree), tex, conf: 100, box }] : [];
  });
  if (!made.length) return [...phrases];
  const left = phrases.filter((p) => !made.some((f) => contains(f.box, { x0: centerX(p.box), x1: centerX(p.box), y0: centerY(p.box), y1: centerY(p.box) }, 0)));
  return [...left, ...made].sort((a, b) => a.box.y0 - b.box.y0);
}

/** The figures of a formula have no unit, and some are written small beside a letter. */
const figures = (text: string): Quantity[] => [...text.replace(/²/gu, '^2').replace(/³/gu, '^3').matchAll(/\d+(?:[.,]\d+)*/gu)].map(([raw]) => ({ value: Number(raw.replace(',', '.')), unit: '', raw }));

function isFormula(p: Phrase): boolean {
  if (/[∑∫√]/u.test(p.text)) return true;
  if (!/[=≈≤≥]/u.test(p.text)) return false;
  const long = p.text.match(/\p{L}{4,}/gu)?.length ?? 0;
  return long <= 1;
}

function isMathLine(text: string): boolean {
  if (/[∑∫√∇∂∀∃∥]/u.test(text) || (/[Α-Ωα-ω]/u.test(text) && /[=[\]]|\p{L}\([\p{L}\d|,;]{1,6}\)/u.test(text))) return true;
  // "N = 45" is a figure with its name.
  return isFormula({ text } as Phrase) && !/^[\p{L}\s.]+=\s*[\d.,]+\s*[\p{L}%€$]{0,12}$/u.test(text);
}

/** Three columns or more, with rows across them, that did not make a table: told in a row, nobody could tell which goes with which. */
function hasColumns(phrases: readonly Phrase[]): boolean {
  const columns: Phrase[][] = [];
  for (const p of phrases) {
    const column = columns.find((c) => Math.abs(c[0].box.x0 - p.box.x0) < 0.8 * boxHeight(p.box));
    if (column) column.push(p);
    else columns.push([p]);
  }
  const long = columns.filter((c) => c.length >= 4);
  if (long.length < 3) return false;
  const across = long[0].filter((p) => long.slice(1).filter((c) => c.some((q) => Math.abs(centerY(q.box) - centerY(p.box)) < 0.5 * boxHeight(p.box))).length >= 2);
  if (across.length < 3) return false;
  // Cards side by side also line up, but their lines go on downwards.
  const next = long.flatMap((c) => c.sort((a, b) => a.box.y0 - b.box.y0).slice(1));
  return next.filter((p) => /^\p{Ll}/u.test(p.text)).length < 0.4 * next.length;
}

const MENU = new Set(
  'archivo editar edicion ver insertar formato herramientas ventana ayuda guardar cancelar aceptar buscar configuracion file edit view insert format tools window help save cancel ok search settings'.split(' '),
);

/** "Name" and "Demo 7" side by side are one form field: "Name: Demo 7". */
function pairFields(phrases: readonly Phrase[]): Phrase[] {
  const out: Phrase[] = [];
  for (const p of readingOrder(phrases)) {
    const last = out[out.length - 1];
    const sameRow = last && Math.abs(centerY(last.box) - centerY(p.box)) < 0.6 * boxHeight(p.box);
    if (sameRow && !last.text.includes(': ')) {
      out[out.length - 1] = { text: `${last.text.replace(/:$/u, '')}: ${p.text}`, conf: Math.min(last.conf, p.conf), box: union([last.box, p.box]) };
    } else out.push(p);
  }
  return out;
}

/** The order the arrows give, when they make one single way through every box. */
function followArrows<T extends { shape: Shape }>(boxes: readonly T[], arrows: ReadonlyArray<{ from: Box; to: Box }>): { steps: T[]; closed: boolean } | null {
  const of = (b: Box) => boxes.find((x) => x.shape.box === b || (contains(x.shape.box, b, 8) && contains(b, x.shape.box, 8)));
  const next = new Map<T, T>();
  for (const { from, to } of arrows) {
    const [a, b] = [of(from), of(to)];
    if (!a || !b || a === b || next.get(a) === b) continue;
    if (next.has(a) || [...next.values()].includes(b)) return null; // the way forks or joins
    next.set(a, b);
  }
  const starts = boxes.filter((b) => ![...next.values()].includes(b));
  const closed = starts.length === 0;
  if (starts.length > 1) return null;
  const steps: T[] = [];
  for (let b: T | undefined = starts[0] ?? boxes[0]; b && !steps.includes(b); b = next.get(b)) steps.push(b);
  return steps.length === boxes.length ? { steps, closed } : null;
}

function diagramBoxes(reading: FrameReading, phrases: readonly Phrase[]): Array<{ shape: Shape; phrases: Phrase[] }> | null {
  const { width: W, height: H } = reading;
  const found = reading.shapes
    .filter((s) => boxWidth(s.box) > 0.06 * W && boxWidth(s.box) < 0.6 * W && boxHeight(s.box) > 0.05 * H && boxHeight(s.box) < 0.7 * H)
    .map((shape) => ({ shape, phrases: phrases.filter((p) => contains(shape.box, p.box)) }))
    .filter((b) => b.phrases.length > 0 && b.phrases.length <= 4);
  // A border and its fill are two shapes around the same words: keep the first.
  // A panel around several boxes is not one more of them: its words would be told twice.
  const single = found.filter((b) => new Set(found.filter((o) => o !== b && o.phrases.length < b.phrases.length && o.phrases.every((p) => b.phrases.includes(p))).map((o) => o.phrases[0])).size < 2);
  const unique = single.filter((b, i) => !single.slice(0, i).some((o) => o.phrases[0] === b.phrases[0]));
  const inside = new Set(unique.flatMap((b) => b.phrases)).size;
  // Two boxes and no arrow: a title on a panel, with its text beside it.
  // Names written on a photograph: "sky", "water", "grass".
  if (unique.length && unique.every((b) => reading.pictures?.some((q) => contains(q, b.shape.box)))) return null;
  if (unique.length < 2 || (unique.length === 2 && !reading.arrows?.length) || inside < 0.6 * phrases.length) return null;
  return readingOrder(unique.map((b) => ({ ...b, box: b.shape.box })));
}
