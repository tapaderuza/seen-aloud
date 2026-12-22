import type { DescriptionLanguage } from '../core/types';
import { checkRelations, claimsOf } from './claims';
import { contentStems } from './gap';
import { quantitiesIn, sameNumber } from './numbers';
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
  const cells = claimsOf(facts, language).filter((c) => c.binding === 'cell' && c.evidence !== 'computed');
  for (const q of quantitiesIn(text, language)) {
    // "−12" is also said "12 below zero"; the sign itself is checked with the relations.
    const matches = evidence.filter((e) => sameNumber(e.value, q.value) || sameNumber(e.value, -q.value));
    if (matches.length === 0) {
      if (!isChange(q, cells)) issues.push({ code: 'number-unsupported', excerpt: q.raw });
      continue;
    }
    const points = isPoints(text, q.raw);
    const unit = points ? 'pp' : q.unit;
    if (!unit) continue;
    // A unit is wrong only when the same number is on screen with a different one, or with none.
    if (!matches.some((e) => e.unit === unit) && !isChange(q, cells)) issues.push({ code: 'unit-mismatch', excerpt: `${q.raw} ${points ? '' : q.unit}`.trim() });
  }
  for (const issue of checkRelations(text, facts, language)) if (!issues.some((i) => i.code === issue.code && i.excerpt === issue.excerpt)) issues.push(issue);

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

/** A percentage that is not written anywhere but follows from two figures that are. */
function isChange(q: Quantity, cells: ReadonlyArray<{ value: number; unit: string }>): boolean {
  if (q.unit !== '%') return false;
  const slack = 0.5 * 10 ** -(/[.,](\d+)$/u.exec(q.raw)?.[1].length ?? 0) + 1e-9;
  return cells.some((a) => a.value !== 0 && cells.some((b) => a !== b && a.unit === b.unit && Math.abs(Math.abs(((b.value - a.value) / a.value) * 100) - Math.abs(q.value)) <= slack));
}

/** Numbers a generative model says it saw that the text recogniser did not find on the same frame. */
export function disagreement(modelText: string, reading: Pick<FrameReading, 'phrases'>, language: DescriptionLanguage): string[] {
  const read = reading.phrases.flatMap((p) => quantitiesIn(p.text, language));
  return quantitiesIn(modelText, language)
    .filter((q) => !read.some((r) => sameNumber(r.value, q.value)))
    .map((q) => q.raw);
}
