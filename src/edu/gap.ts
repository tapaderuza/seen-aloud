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
  const stems = new Set(contentStems(said));
  for (const fact of facts) {
    status[fact.id] = !hasTranscript ? 'unknown' : isSpoken(fact, heard, stems) && !contradicted(fact, said) ? 'spoken' : 'unspoken';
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

/** The nearest sentence uses the same words to say the contrary. */
function contradicted(fact: Fact, said: string): boolean {
  if (fact.kind === 'value' || fact.kind === 'derived') return false;
  const wordsOf = (s: string) => plain(s).replace(/['’]/gu, '').match(/[\p{L}]+/gu) ?? [];
  const label = new Set(contentStems(fact.label));
  const shown: string[] = [...wordsOf(fact.label)];
  let nearest: string[] = [];
  let most = 0;
  for (const sentence of said.split(/(?<=[.;?!])\s+/u)) {
    const n = contentStems(sentence).filter((w) => label.has(w)).length;
    if (n >= most && n > 0) [nearest, most] = [[...wordsOf(sentence)], n];
  }
  if (!nearest.length) return false;
  if (shown.some((w) => NEGATION.test(w)) !== nearest.some((w) => NEGATION.test(w))) return true;
  // "without medication" against "thanks to the medication".
  const lacking = (list: string[]) => list.flatMap((w, i) => (/^(?:sin|without)$/u.test(w) ? contentStems(list.slice(i + 1, i + 4).join(' ')).slice(0, 1) : []));
  const [one, other] = [lacking(shown), lacking(nearest)];
  if (one.some((w) => !other.includes(w) && contentStems(nearest.join(' ')).includes(w)) || other.some((w) => !one.includes(w) && label.has(w))) return true;
  return OPPOSITES.some(([a, b]) => {
    const has = (list: string[], r: RegExp) => list.some((w) => r.test(w));
    return (has(shown, a) && !has(shown, b) && has(nearest, b) && !has(nearest, a)) || (has(shown, b) && !has(shown, a) && has(nearest, a) && !has(nearest, b));
  });
}

function isSpoken(fact: Fact, heard: readonly number[], stems: ReadonlySet<string>): boolean {
  if (fact.kind === 'structure') return false;
  const numbers = fact.quantities.filter((q) => fact.kind === 'derived' || fact.kind === 'value' || q.raw.length > 0);
  if (numbers.some((q) => !heard.some((n) => sameNumber(n, q.value)))) return false;
  // For a chart value the number is the information; its category is usually paraphrased.
  if (fact.kind === 'value' || fact.kind === 'derived') return numbers.length > 0;
  const words = [...new Set(contentStems(fact.label))].filter((w) => !/^\d+$/u.test(w));
  if (words.length === 0) return numbers.length > 0;
  return words.filter((w) => stems.has(w)).length / words.length >= 0.8;
}
