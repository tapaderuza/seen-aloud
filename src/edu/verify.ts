import type { DescriptionLanguage } from '../core/types';
import { contentStems } from './gap';
import { plain, quantitiesIn, sameNumber } from './numbers';
import type { Fact, FrameReading, Issue, Quantity } from './types';

/**
 * Checks a line, whoever wrote it (the app, a generative model or a person),
 * against what was read from the frame. It gives reasons, not a score: a
 * percentage of confidence would look precise and mean nothing.
 */
export function verifyLine(
  text: string,
  facts: readonly Fact[],
  reading: Pick<FrameReading, 'phrases'>,
  language: DescriptionLanguage,
): Issue[] {
  const issues: Issue[] = [];
  const evidence: Quantity[] = [
    ...facts.flatMap((f) => f.quantities),
    ...reading.phrases.flatMap((p) => quantitiesIn(p.text, language)),
  ];
  for (const q of quantitiesIn(text, language)) {
    const matches = evidence.filter((e) => sameNumber(e.value, q.value));
    if (matches.length === 0) {
      issues.push({ code: 'number-unsupported', excerpt: q.raw });
      continue;
    }
    const points = isPoints(text, q.raw);
    const unit = points ? 'pp' : q.unit;
    if (!unit) continue;
    // A unit is wrong only when the same number is on screen with a different one, or with none.
    if (!matches.some((e) => e.unit === unit)) issues.push({ code: 'unit-mismatch', excerpt: `${q.raw} ${points ? '' : q.unit}`.trim() });
  }
  const direction = contradiction(text, language);
  if (direction) issues.push({ code: 'direction-contradiction', excerpt: direction });

  const seen = new Set(contentStems([...facts.map((f) => f.label), ...reading.phrases.map((p) => p.text)].join(' ')));
  for (const match of text.matchAll(/[«“"]([^»”"]{3,})[»”"]/gu)) {
    const stems = contentStems(match[1]);
    if (stems.length && stems.filter((s) => seen.has(s)).length / stems.length < 0.7) issues.push({ code: 'quote-unsupported', excerpt: match[1] });
  }
  return issues;
}

function isPoints(text: string, raw: string): boolean {
  const after = text.slice(text.indexOf(raw) + raw.length);
  return /^\s*(puntos? porcentual(es)?|percentage points?)/iu.test(after);
}

const UP = /\b(sube|suben|subio|aumenta|aumentan|aumento|crece|crecen|crecio|rises?|rose|increases?|increased|grows?|grew)\b/u;
const DOWN = /\b(baja|bajan|bajo|disminuye|disminuyen|cae|caen|cayo|desciende|descienden|falls?|fell|decreases?|decreased|drops?|dropped)\b/u;

/** "sube del 91 al 62" says one thing in words and the opposite in numbers. */
function contradiction(text: string, language: DescriptionLanguage): string | null {
  for (const sentence of text.split(/(?<=[.!?])\s+(?=\p{Lu})/u)) {
    const words = plain(sentence);
    const up = UP.test(words);
    const down = DOWN.test(words);
    if (up === down) continue;
    const path = /\b(?:del?|from)\s+(.*?)\s+(?:al?|hasta(?: el)?|to)\s+(.*)$/iu.exec(sentence);
    if (!path) continue;
    const a = quantitiesIn(path[1], language)[0];
    const b = quantitiesIn(path[2], language)[0];
    if (!a || !b || a.value === b.value) continue;
    if (up !== b.value > a.value) return path[0].slice(0, 60);
  }
  return null;
}

/** Numbers a generative model says it saw that the text recogniser did not find on the same frame. */
export function disagreement(modelText: string, reading: Pick<FrameReading, 'phrases'>, language: DescriptionLanguage): string[] {
  const read = reading.phrases.flatMap((p) => quantitiesIn(p.text, language));
  return quantitiesIn(modelText, language)
    .filter((q) => !read.some((r) => sameNumber(r.value, q.value)))
    .map((q) => q.raw);
}
