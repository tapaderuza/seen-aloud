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
    status[fact.id] = !hasTranscript ? 'unknown' : isSpoken(fact, heard, stems) ? 'spoken' : 'unspoken';
  }
  return {
    hasTranscript,
    said,
    pointers: hasTranscript ? [...new Set(plain(said).match(POINTERS[language]) ?? [])] : [],
    status,
  };
}

function isSpoken(fact: Fact, heard: readonly number[], stems: ReadonlySet<string>): boolean {
  if (fact.kind === 'structure') return false;
  const numbers = fact.quantities.filter((q) => fact.kind === 'derived' || fact.kind === 'value' || q.raw.length > 0);
  if (numbers.some((q) => !heard.some((n) => sameNumber(n, q.value)))) return false;
  // For a chart value the number is the information; its category is usually paraphrased.
  if (fact.kind === 'value' || fact.kind === 'derived') return numbers.length > 0;
  const words = contentStems(fact.label).filter((w) => !/^\d+$/u.test(w));
  if (words.length === 0) return numbers.length > 0;
  return words.filter((w) => stems.has(w)).length / words.length >= 0.7;
}
