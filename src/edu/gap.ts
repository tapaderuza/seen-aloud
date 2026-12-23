import type { CaptionCue, DescriptionLanguage, TimeRange } from '../core/types';
import { numbersSaid, plain, sameNumber } from './numbers';
import type { Fact, GapReport, SpokenStatus } from './types';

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
export function saidDuring(range: TimeRange, captions: readonly CaptionCue[]): string {
  return captions
    .filter((c) => {
      const shared = Math.min(c.end, range.end) - Math.max(c.start, range.start);
      return shared > 0 && (shared >= 2 || shared >= 0.4 * (c.end - c.start));
    })
    .map((c) => c.text)
    .join(' ');
}

/** "As you can see…": the teacher points at the screen instead of saying what is there. */
export function pointsAtScreen(text: string, language: DescriptionLanguage): boolean {
  return plain(text).match(POINTERS[language]) !== null;
}

export function compareWithSpeech(
  facts: readonly Fact[],
  said: string,
  hasTranscript: boolean,
  language: DescriptionLanguage,
): GapReport {
  const status: Record<string, SpokenStatus> = {};
  const heard = numbersSaid(said, language);
  for (const fact of facts) {
    status[fact.id] = !hasTranscript ? 'unknown' : isSpoken(fact, heard, said) ? 'spoken' : 'unspoken';
  }
  return {
    hasTranscript,
    said,
    pointers: hasTranscript ? [...new Set(plain(said).match(POINTERS[language]) ?? [])] : [],
    status,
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
const wordsOf = (s: string) => plain(s).replace(/['’]/gu, '').match(/[\p{L}\p{N}]+|[.;?!](?=\s|$)/gu) ?? [];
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
}

/**
 * Where the voice comes closest to a label. The words must be heard near each other: over two minutes of class
 * almost any word turns up, and the transcripts made by a program hardly have full stops to cut it by.
 */
function echoOf(label: string, said: string): Echo {
  const wanted = [...new Set(wordsOf(label).filter((w) => carries(w) && !/^\d+$/u.test(w)))];
  const heard = wordsOf(said);
  const best: Echo = { share: 0, around: [], hits: [], span: 0 };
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
    Object.assign(best, { span, share: hits.length / wanted.length, around: heard.slice(from, Math.max(...hits) + 3), hits: hits.map((i) => i - from) });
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

function isSpoken(fact: Fact, heard: readonly number[], said: string): boolean {
  if (fact.kind === 'structure') return false;
  // "3. Objetivos": the number of a list is not something anybody has to say.
  const label = fact.kind === 'text' || fact.kind === 'title' ? fact.label.replace(/^\s*\d{1,2}(?:\.\d{1,2})*[.)ºª]?\s+(?=\p{Lu}\p{L}{2})/u, '') : fact.label;
  const counted = label === fact.label ? fact.quantities : fact.quantities.slice(1);
  const numbers = counted.filter((q) => fact.kind === 'derived' || fact.kind === 'value' || q.raw.length > 0);
  if (numbers.some((q) => !heard.some((n) => sameNumber(n, q.value)))) return false;
  // For a chart value the number is the information; its category is usually paraphrased.
  if (fact.kind === 'value' || fact.kind === 'derived') return numbers.length > 0;
  const echo = echoOf(label, said);
  if (!echo.around.length) return numbers.length > 0 && !wordsOf(label).some((w) => carries(w) && !/^\d+$/u.test(w));
  return echo.share >= 0.8 && !contradicted(label, echo);
}
