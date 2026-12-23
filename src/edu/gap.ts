import type { CaptionCue, DescriptionLanguage, TimeRange } from '../core/types';
import { plain } from './numbers';
import type { Fact, GapReport, Heard, SpokenStatus } from './types';
import { bulletHeard, bulletOf, clockOf, figuresIn, hear, quoteOf } from './voice';

/**
 * Compares what is on screen with what the teacher says. Only what is missing
 * from the voice is worth interrupting the lecture for.
 */

const POINTERS: Record<DescriptionLanguage, RegExp> = {
  es: /\b(?:como (?:podeis|podemos|pueden|puedes|se puede) (?:ver|observar|apreciar)|como (?:veis|vemos|ven|ves)|aqui (?:veis|vemos|ven|tenemos|teneis)|en (?:la pantalla|pantalla|esta (?:grafica|tabla|diapositiva|figura|imagen)|este (?:grafico|diagrama|esquema|codigo))|(?:esta|este|estos|estas) de aqui|es evidente|salta a la vista|fijaos|mirad|observad|fijense)\b/gu,
  en: /\b(?:as (?:you|we) can (?:see|observe)|as you see|here (?:we|you) (?:see|have)|on (?:the|this) (?:screen|slide|chart|graph|table|diagram)|in this (?:chart|graph|table|figure|diagram)|this one here|over here|look at (?:this|the)|is (?:clear|obvious|evident)|clearly)\b/gu,
};

const STOP = new Set(
  'el la los las un una unos unas de del al a y o u en con por para que se su sus lo es son como mas the an of to and or in on with for by is are be this that these those it its as at from'.split(' '),
);

/** Words that carry meaning, cut to their first six letters so "calcula" and "calcular" match. */
export function contentStems(text: string): string[] {
  return (plain(text).match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.slice(0, 6));
}

/** Screen changes are found on samples, up to half a second late, so a line belongs to the scene that holds most of it. */
export function captionsDuring(range: TimeRange, captions: readonly CaptionCue[]): CaptionCue[] {
  return captions.filter((c) => {
    const shared = Math.min(c.end, range.end) - Math.max(c.start, range.start);
    return shared > 0 && (shared >= 2 || shared >= 0.4 * (c.end - c.start));
  });
}
export const saidDuring = (range: TimeRange, captions: readonly CaptionCue[]) => captionsDuring(range, captions).map((c) => c.text).join(' ');

/** "As you can see…": the teacher points at the screen instead of saying what is there. */
export function pointsAtScreen(text: string, language: DescriptionLanguage): boolean {
  return plain(text).match(POINTERS[language]) !== null;
}

/** `captions` are the ones `said` was put together from; with them, each finding has its second. */
export function compareWithSpeech(
  facts: readonly Fact[],
  said: string,
  hasTranscript: boolean,
  language: DescriptionLanguage,
  captions: readonly CaptionCue[] = [],
): GapReport {
  const status: Record<string, SpokenStatus> = {};
  const heard = hasTranscript ? hear(facts, said, language, captions) : [];
  const secondOf = clockOf(said, captions);
  for (const fact of facts) status[fact.id] = !hasTranscript ? 'unknown' : statusOfFact(fact, said, language, heard, secondOf);
  return {
    hasTranscript,
    said,
    pointers: hasTranscript ? [...new Set(plain(said).match(POINTERS[language]) ?? [])] : [],
    status,
    ...(hasTranscript && { heard }),
  };
}

/** Words that turn a sentence into its opposite: hearing "sales go up" is not hearing "sales go down". */
const OPPOSITES: Array<[RegExp, RegExp]> = [
  [/^(?:sub|aument|crec|increment|ris|increas|grow)/u, /^(?:baj|disminu|decrec|reduc|descend|cae|fall|decreas|drop|lower)/u],
  [/^(?:mas|mayor|more|higher|greater)$/u, /^(?:menos|menor|less|lower|fewer)$/u],
  [/^(?:alt[oa]s?|high)$/u, /^(?:baj[oa]s?|low)$/u],
  [/^(?:confirm|acept|accept|supported)/u, /^(?:rechaz|refut|reject)/u],
  [/^(?:mejor|improv|better)/u, /^(?:empeor|peor|worse)/u],
  [/^(?:con|with)$/u, /^(?:sin|without)$/u],
  [/^(?:antes|before)$/u, /^(?:despues|after)$/u],
  [/^(?:siempre|always)$/u, /^(?:nunca|jamas|never)$/u],
];
const NEGATION = /^(?:no|ni|nunca|jamas|tampoco|not|never|dont|doesnt|isnt|cannot)$/u;
/** "No es más que", "no solo": they deny nothing. */
const NOT_A_NO = /^no (?:es mas que|son mas que|es otra cosa que|solo|solamente|only|just)\b/u;
const PIECE = /[\p{L}\p{N}]+(?:['’]\p{L}+)*|[.;?!](?=\s|$)/gu;
const placed = (s: string) => [...plain(s.normalize('NFC')).matchAll(PIECE)].map((m) => ({ w: m[0].replace(/['’]/gu, ''), at: m.index, end: m.index + m[0].length }));
const wordsOf = (s: string) => placed(s).map((x) => x.w);
const carries = (w: string) => (w.length > 2 && !STOP.has(w)) || /^\d+$/u.test(w);

/** "crear" and "creación", "humano" and "humana": the same beginning, for most of the shorter one. */
export function sameRoot(a: string, b: string): boolean {
  if (a === b) return true;
  if (/^\d/u.test(a) || /^\d/u.test(b)) return false;
  return shared(a, b) >= Math.max(4, 0.7 * Math.min(a.length, b.length)) && Math.abs(a.length - b.length) <= 6;
}

/** Letters the two have in common from the start. */
function shared(a: string, b: string): number {
  let n = 0;
  while (n < a.length && a[n] === b[n]) n++;
  return n;
}

interface Echo {
  /** Share of the words of the label heard close to each other. */
  share: number;
  /** The stretch where they were heard, with some words before it, and which of them matched. */
  around: string[];
  hits: number[];
  span: number;
  /** Where that stretch is in the text, up to the end of its sentence. */
  at: number;
  end: number;
  /** From the first to the last of the matched words. */
  inner: { at: number; end: number };
}

/**
 * Where the voice comes closest to a label. The words must be heard near each other: over two minutes of class
 * almost any word turns up, and the transcripts made by a program hardly have full stops to cut it by.
 */
function echoOf(label: string, said: string): Echo {
  const wanted = [...new Set(wordsOf(label).filter((w) => carries(w) && !/^\d+$/u.test(w)))];
  const text = placed(said);
  const heard = text.map((x) => x.w);
  const best: Echo = { share: 0, around: [], hits: [], span: 0, at: 0, end: 0, inner: { at: 0, end: 0 } };
  if (!wanted.length) return best;
  // A word on its own has nothing beside it to confirm it: "introducción" is not said by "introducir su edad".
  const same = wanted.length > 1 ? sameRoot : (w: string, h: string) => sameRoot(w, h) && Math.max(w.length, h.length) - shared(w, h) <= 2;
  const places = wanted.map((w) => heard.flatMap((h, i) => (same(w, h) ? [i] : [])));
  const reach = 10 + 4 * wanted.length;
  for (const start of new Set(places.flat())) {
    const hits: number[] = [];
    // One word heard does for one word of the label: "célula" is not also "celular".
    for (const p of places) {
      const at = p.find((i) => i >= start && i < start + reach && !hits.includes(i));
      if (at !== undefined) hits.push(at);
    }
    const span = Math.max(...hits) - Math.min(...hits);
    // As many words in less room is closer: what was said just before is another sentence.
    if (hits.length < best.hits.length || (hits.length === best.hits.length && span >= best.span)) continue;
    const from = Math.max(0, start - 4);
    // A figure may come some words before or after them, never in another sentence.
    const stop = (w: string) => /^[.;?!]$/u.test(w);
    let [a, b] = [Math.min(...hits), Math.max(...hits)];
    for (let k = 0; k < 6 && a > 0 && !stop(heard[a - 1]); k++) a--;
    for (let k = 0; k < 8 && b < heard.length - 1 && !stop(heard[b + 1]); k++) b++;
    Object.assign(best, { span, share: hits.length / wanted.length, around: heard.slice(from, Math.max(...hits) + 3), hits: hits.map((i) => i - from), at: text[a].at, end: text[b].end, inner: { at: text[Math.min(...hits)].at, end: text[Math.max(...hits)].end } });
  }
  return best;
}

/** The same words, there, to say the contrary. */
function contradicted(label: string, { around, hits }: Echo): boolean {
  const shown = wordsOf(label);
  // A denial counts when it comes right before what the label says, in the same sentence.
  const denied = around.some((w, i) => {
    if (!NEGATION.test(w) || NOT_A_NO.test(around.slice(i, i + 5).join(' '))) return false;
    const next = hits.filter((h) => h > i).sort((x, y) => x - y)[0];
    return next !== undefined && next - i <= 4 && !around.slice(i, next).some((x) => /^[.;?!]$/u.test(x));
  });
  if (shown.some((w) => NEGATION.test(w)) !== denied) return true;
  // "without medication" against "thanks to the medication".
  const lacking = (list: string[]) => list.flatMap((w, i) => (/^(?:sin|without)$/u.test(w) ? list.slice(i + 1, i + 4).filter(carries).slice(0, 1) : []));
  const [one, other] = [lacking(shown), lacking(around)];
  const has = (list: string[], w: string) => list.some((x) => sameRoot(x, w));
  if (one.some((w) => !has(other, w) && has(around, w)) || other.some((w) => !has(one, w) && has(shown, w))) return true;
  return OPPOSITES.some(([a, b]) => {
    const any = (list: string[], r: RegExp) => list.some((w) => r.test(w));
    return (any(shown, a) && !any(shown, b) && any(around, b) && !any(around, a)) || (any(shown, b) && !any(shown, a) && any(around, a) && !any(around, b));
  });
}

const WHOLE = 0.8;

/** Every figure of a chart or a table comes already tied to its name; the words of a slide are looked for here. */
function statusOfFact(fact: Fact, said: string, language: DescriptionLanguage, heard: Heard[], secondOf: (place: number) => number | undefined): SpokenStatus {
  if (fact.kind === 'structure') return 'unspoken';
  const own = heard.filter((x) => x.facts.includes(fact.id));
  const figures = own.filter((x) => !x.relation);
  if (fact.kind === 'value') return verdictOf(figures, 1);
  if (fact.kind === 'derived' && !fact.label) return verdictOf(own.filter((x) => x.relation && x.facts[0] === fact.id), 1);
  if (fact.kind === 'row') {
    const cells = fact.label.split(' | ');
    const amounts = cells.slice(1).filter((c) => /\d/u.test(c)).length;
    if (figures.some((x) => x.verdict === 'differs')) return 'contradicted';
    if (amounts && verdictOf(figures, amounts) !== 'spoken') return verdictOf(figures, amounts);
    const words = cells.filter((c, i) => i === 0 || !/\d/u.test(c)).join(' ');
    const echo = echoOf(words, said);
    return echo.share >= WHOLE && !contradicted(words, echo) ? 'spoken' : 'unspoken';
  }
  // "3. Objetivos": the number of a list is not something anybody has to say.
  const label = fact.kind === 'text' || fact.kind === 'title' ? fact.label.replace(/^\s*\d{1,2}(?:\.\d{1,2})*[.)ºª]?\s+(?=\p{Lu}\p{L}{2})/u, '') : fact.label;
  const bullet = bulletOf({ ...fact, label }, language);
  const worded = wordsOf(bullet.words).some((w) => carries(w) && !/^\d+$/u.test(w));
  if (!worded) {
    // A figure alone on a slide: the same number may be said of anything. With its unit it is hardly by chance.
    if (!bullet.figures.length) return 'unspoken';
    const there = figuresIn(said, language);
    const all = (same: (f: (typeof there)[number], q: (typeof bullet.figures)[number]) => boolean) => bullet.figures.every((q) => there.some((f) => Math.abs(f.value - q.value) < 1e-6 * Math.max(1, Math.abs(q.value)) && same(f, q)));
    return all((f, q) => q.unit !== '' && f.unit === q.unit) ? 'spoken' : all(() => true) ? 'unclear' : 'unspoken';
  }
  const echo = echoOf(bullet.words, said);
  if (!echo.around.length || echo.share < WHOLE || contradicted(bullet.words, echo)) return 'unspoken';
  if (!bullet.figures.length) return 'spoken';
  // "The exam is 30 % of the mark and the practice 70 %": the figure among the words of the bullet comes before one said beside them.
  const told = bulletHeard(bullet.figures, said, echo, language);
  if (told.verdict === 'absent') return 'unspoken';
  heard.push({ facts: [fact.id], verdict: told.verdict, label: bullet.words.replace(/\s+/gu, ' ').trim(), seen: fact.label, heard: told.heard, quote: quoteOf(said, echo), at: secondOf(told.at) });
  return told.verdict === 'same' ? 'spoken' : told.verdict === 'differs' ? 'contradicted' : 'unclear';
}

/** Spoken only when every figure it has was heard as it is; one heard otherwise is enough to say so. */
function verdictOf(heard: readonly Heard[], wanted: number): SpokenStatus {
  if (heard.some((x) => x.verdict === 'differs')) return 'contradicted';
  if (heard.filter((x) => x.verdict === 'same').length >= wanted) return 'spoken';
  return heard.some((x) => x.verdict === 'unclear') ? 'unclear' : 'unspoken';
}
