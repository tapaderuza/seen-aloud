import { checkEdits, checkSteps } from './order';
import type { DescriptionLanguage } from '../core/types';
import { contentStems } from './gap';
import { isOrdered } from './extract';
import { plain, quantitiesAt, quantitiesIn } from './numbers';
import type { Box, Fact } from './types';

/**
 * A figure and everything it belongs to. The number alone proves nothing: "545" can be on the screen and
 * the sentence that uses it still be false. Every check of a line is made against these.
 */
export interface VisualClaim {
  /** Stable while the reading does not change: scene, fact and position. */
  id: string;
  fact: string;
  /** What the figure is about: a category, the name of a row, the words of a bullet. */
  label: string;
  /** The column of a table. */
  series?: string;
  /** The label or the column, when it is a year or a month. */
  period?: string;
  row?: number;
  column?: number;
  value: number;
  unit: string;
  raw: string;
  /** Second of the video of the frame it was read on. */
  frame: number;
  box?: Box;
  /** Written on the screen, written and confirmed by the length of a bar, or worked out from other claims. */
  evidence: 'printed' | 'printed-and-measured' | 'computed';
  from?: { claims: string[]; operation: string };
  /** 'cell' for charts and tables, where labels are exact; 'words' for figures inside a sentence. */
  binding: 'cell' | 'words';
}

const PERIOD = /^(1[89]|20)\d\d$|^(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|jan|apr|aug|dec)\p{L}*$|^[tq][1-4]$/u;
const period = (...names: Array<string | undefined>) => names.find((n) => n && PERIOD.test(plain(n).trim()));

export function claimsOf(facts: readonly Fact[], language: DescriptionLanguage, scene = { id: '', keyframeTime: 0 }): VisualClaim[] {
  const out: VisualClaim[] = [];
  const header = facts.find((f) => f.id === 'table')?.label.split(' | ') ?? [];
  const base = (f: Fact, n: number) => ({ id: `${scene.id}/${f.id}/${n}`, fact: f.id, frame: scene.keyframeTime, evidence: 'printed' as const });
  facts.forEach((f) => {
    if (f.kind === 'value' && f.quantities.length === 1) {
      const agrees = f.boxes.length > 1 && !f.doubts.includes('geometry-mismatch');
      out.push({ ...base(f, 0), ...f.quantities[0], label: f.label, ...(f.series && { series: f.series }), period: period(f.label), row: 0, column: Number(f.id.split('-')[1]) - 1, box: f.boxes[0], evidence: agrees ? 'printed-and-measured' : 'printed', binding: 'cell' });
    } else if (f.kind === 'row') {
      const cells = f.label.split(' | ');
      cells.slice(1).forEach((cell, i) => {
        for (const q of quantitiesIn(cell, language)) {
          const series = header.length === cells.length ? header[i + 1] : undefined;
          out.push({ ...base(f, i + 1), ...q, label: cells[0], series, period: period(cells[0], series), row: Number(f.id.split('-')[1]) - 1, column: i + 1, box: f.boxes[i + 1], binding: 'cell' });
        }
      });
    } else if (f.kind === 'text' || f.kind === 'title') {
      f.quantities.forEach((q, i) => out.push({ ...base(f, i), ...q, label: f.label, box: f.boxes[0], binding: 'words' }));
    } else if (f.kind === 'derived' && f.from && f.quantities.length) {
      const q = f.quantities[0];
      out.push({ ...base(f, 0), ...q, label: '', evidence: 'computed', from: { claims: f.from.facts.map((x) => `${scene.id}/${x}/0`), operation: f.from.operation }, binding: 'cell' });
    }
  });
  return out;
}

export interface RelationIssue {
  code: 'label-mismatch' | 'relation-unverified' | 'derived-unsupported' | 'extreme-mismatch' | 'direction-contradiction' | 'unit-mismatch' | 'sign-mismatch';
  excerpt: string;
  expected?: string;
}

type Token = { type: 'label' | 'series' | 'number'; at: number; end: number; name: string; value: number; unit: string; raw: string; bracket: boolean };

const UP = /\b(?:sube|suben|subio|subieron|subida|aumentaron|crecieron|aumenta|aumentan|aumento|crece|crecen|crecio|crecimiento|incremento|incrementa|rises?|rose|increases?|increased|grows?|grew|growth)\b/u;
const DOWN = /\b(?:baja|bajan|bajaron|disminuyeron|cayeron|descendieron|bajo(?! cero)|bajada|disminuye|disminuyen|disminucion|cae|caen|cayo|caida|desciende|descienden|descenso|reduce|reduccion|falls?|fell|decreases?|decreased|drops?|dropped|decline[sd]?)\b/u;
const MOST = /\b(?:mas alt[oa]s?|mas larg[oa]|maxim[oa]s?|el mayor|la mayor|mayor valor|highest|largest|greatest|longest|tallest|maximum|the most)\b/gu;
const LEAST = /\b(?:mas baj[oa]s?|mas cort[oa]|minim[oa]s?|el menor|la menor|menor valor|lowest|smallest|shortest|minimum|the least)\b/gu;
const MORE_THAN = /\b(?:mas (?:\p{L}+ )?que|mayor que|superior a|por encima de|superan? al?|(?:more|higher|greater|larger|longer) than|above)\b/u;
const LESS_THAN = /\b(?:menos (?:\p{L}+ )?que|menor que|inferior a|por debajo de|(?:less|lower|smaller|shorter|fewer) than|below)\b/u;
const RELATIVE = /relativ/u;
const RATIOS: Array<[RegExp, number]> = [
  [/\b(?:el doble|se duplica|duplica|twice|doubles?|double)\b/u, 2],
  [/\b(?:el triple|se triplica|triplica|triples?|three times)\b/u, 3],
  [/\b(?:la mitad|half)\b/u, 2],
  [/\b(?:un tercio|una tercera parte|a third|one third)\b/u, 3],
  [/\b(?:una cuarta parte|un cuarto|a quarter|one quarter)\b/u, 4],
  [/\b(?:una quinta parte|a fifth|one fifth)\b/u, 5],
  [/\b(?:una decima parte|a tenth|one tenth)\b/u, 10],
  [/\b(?:cuatro veces|multiplica\w* por cuatro|four times)\b/u, 4],
  [/\b(?:cinco veces|multiplica\w* por cinco|five times)\b/u, 5],
  [/\b(?:diez veces|multiplica\w* por diez|ten times)\b/u, 10],
];

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
const decimals = (raw: string) => /[.,](\d+)$/u.exec(raw)?.[1].length ?? 0;
/** The same number, as far as the digits written allow to tell. */
const rounds = (raw: string, said: number, exact: number) => Math.abs(said - exact) <= 0.5 * 10 ** -decimals(raw) + 1e-9;

/**
 * Does the line join each figure to what it belongs to on the screen? It also works out again every
 * difference, percentage and proportion, and checks who is highest, lowest, more or less.
 */
export function checkRelations(source: string, facts: readonly Fact[], language: DescriptionLanguage): RelationIssue[] {
  const text = source.normalize('NFC');
  const claims = claimsOf(facts, language);
  const cells = claims.filter((c) => c.binding === 'cell' && c.evidence !== 'computed');
  const words = claims.filter((c) => c.binding === 'words');
  const issues: RelationIssue[] = [];
  const add = (issue: RelationIssue) => {
    if (!issues.some((i) => i.code === issue.code && i.excerpt === issue.excerpt)) issues.push(issue);
  };
  checkEdits(text, facts, add);
  checkSteps(text, facts, language, add);
  for (const clause of clausesOf(text)) {
    const tokens = tokensOf(clause, cells, language);
    if (cells.length) checkCells(clause, tokens, cells, words, facts, language, add);
    if (words.length) checkWords(clause, words, cells, language, add);
  }
  return issues;
}

/** Sentences and the parts between semicolons. A dot between digits does not end anything. */
function clausesOf(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|;\s*|\n+/u).map((s) => s.trim()).filter(Boolean);
}

function tokensOf(clause: string, cells: readonly VisualClaim[], language: DescriptionLanguage): Token[] {
  const low = plain(clause);
  const taken: Array<[number, number]> = [];
  const free = (a: number, b: number) => taken.every(([x, y]) => b <= x || a >= y);
  const tokens: Token[] = [];
  const names = (type: 'label' | 'series', all: Array<string | undefined>) => {
    const unique = [...new Set(all.filter((n): n is string => Boolean(n?.trim())))].sort((a, b) => b.length - a.length);
    for (const name of unique) {
      for (const m of low.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${escape(plain(name).trim())}(?![\\p{L}\\p{N}])(?![.,]\\d)`, 'gu'))) {
        const [at, end] = [m.index, m.index + m[0].length];
        if (!free(at, end)) continue;
        taken.push([at, end]);
        tokens.push({ type, at, end, name, value: 0, unit: '', raw: name, bracket: /\(\s*$/u.test(low.slice(0, at)) && /^\s*\)/u.test(low.slice(end)) });
      }
    }
  };
  names('label', cells.map((c) => c.label));
  names('series', cells.map((c) => c.series));
  for (const q of quantitiesAt(clause, language)) {
    if (!free(q.at, q.at + q.raw.length)) continue;
    const before = low.slice(0, q.at);
    const after = low.slice(q.at + q.raw.length);
    const points = /^\s*(?:puntos? porcentual(?:es)?|percentage points?|p\. ?p\.)/u.test(after);
    const negative = /(?:\bmenos|\bminus|\bnegative)\s*$/u.test(before) || /^\s*\S{0,3}\s*(?:bajo cero|negativ|below zero)/u.test(after);
    tokens.push({ type: 'number', at: q.at, end: q.at + q.raw.length, name: '', value: negative ? -Math.abs(q.value) : q.value, unit: points ? 'pp' : q.unit, raw: q.raw, bracket: false });
  }
  return tokens.sort((a, b) => a.at - b.at);
}

/** Which label each number of the clause is said about, by position: "2020, 545", "545 en 2020", "545 (2020)", "A y B: 1 y 2". */
function bind(tokens: readonly Token[], clause = ''): Map<Token, Token> {
  const bound = new Map<Token, Token>();
  const line = tokens.filter((t) => t.type !== 'series');
  const labels = line.filter((t) => t.type === 'label');
  const numbers = line.filter((t) => t.type === 'number');
  const taken = new Set<Token>();
  line.forEach((t, i) => {
    if (t.type === 'label' && t.bracket && line[i - 1]?.type === 'number') {
      bound.set(line[i - 1], t);
      taken.add(t);
    }
  });
  // "Up to 420 in 2022": the name comes right after its figure, with nothing between them but "in".
  if (clause && labels.length !== numbers.length) line.forEach((t, i) => {
    const next = line[i + 1];
    if (t.type === 'number' && next?.type === 'label' && !taken.has(next) && line[i - 1]?.type !== 'number' && /^\s*\S{0,3}\s+(?:en|in|el|de)\s+(?:el |la |the )?$/u.test(plain(clause.slice(t.end, next.at)))) {
      bound.set(t, next);
      taken.add(next);
    }
  });
  const open = numbers.filter((n) => !bound.has(n));
  const loose = labels.filter((l) => !taken.has(l));
  if (!open.length || !loose.length) return bound;
  if (loose.length === 1) {
    if (!bound.size) for (const n of open) bound.set(n, loose[0]);
    return bound;
  }
  // "A, B y C tienen 1, 2 y 3": all the names, then as many numbers.
  if (loose.length === open.length && loose[loose.length - 1].at < open[0].at) {
    open.forEach((n, i) => bound.set(n, loose[i]));
    return bound;
  }
  const labelFirst = loose[0].at < open[0].at;
  const used = new Set<Token>();
  for (const n of open) {
    const i = line.indexOf(n);
    const before = [...line.slice(0, i)].reverse().find((t) => t.type === 'label' && !taken.has(t));
    const after = line.slice(i + 1).find((t) => t.type === 'label' && !taken.has(t));
    const next = line[i + 1];
    // A second number after the same name belongs to the name that follows it, when one does: "B, 105, frente a 420 de A".
    const choice = labelFirst ? (before && (!used.has(before) || !after || next?.type !== 'label') ? before : after) : after ?? before;
    if (choice) {
      bound.set(n, choice);
      used.add(choice);
    }
  }
  return bound;
}

const written = (c: Pick<VisualClaim, 'raw' | 'unit'>) => `${c.raw}${c.unit && c.unit !== '' ? ` ${c.unit}` : ''}`;

function checkCells(
  clause: string,
  tokens: readonly Token[],
  cells: readonly VisualClaim[],
  words: readonly VisualClaim[],
  facts: readonly Fact[],
  language: DescriptionLanguage,
  add: (issue: RelationIssue) => void,
): void {
  const numbers = tokens.filter((t) => t.type === 'number');
  const labels = tokens.filter((t) => t.type === 'label');
  const series = tokens.filter((t) => t.type === 'series');
  const bound = bind(tokens, clause);
  const inOrder = [...new Set(cells.map((c) => c.label))];
  const ordered = isOrdered(inOrder) && !cells.some((c) => c.series && c.series !== cells[0].series);
  // Titles and names can hold words such as "aumento"; only the words of the sentence itself are judged.
  const headings = facts.filter((f) => f.kind === 'title').map((f) => plain(f.label));
  let own = plain(clause);
  for (const t of labels) own = own.slice(0, t.at) + ' '.repeat(t.end - t.at) + own.slice(t.end);
  for (const h of headings) own = own.replace(h, ' '.repeat(h.length));

  /** "18 % in Linear for Training and 43 % in Linear for Test": each figure goes before its own names. */
  const figureFirst = numbers.length > 1 && numbers.length === series.length && numbers[0].at < Math.min(series[0].at, labels.length === 1 ? Infinity : labels[0]?.at ?? Infinity) && numbers.every((n, i) => n.at < series[i].at && (i === 0 || n.at > series[i - 1].at));
  /** The column written right beside a name: "Algebra, Test". */
  const beside = (l: Token) => series.find((s) => s.at >= l.end && /^\s*[,:(]?\s*$/u.test(clause.slice(l.end, s.at)));
  /** Column a number or a name is said about, when the sentence names one. */
  const column = (at: number): string | undefined => {
    const before = [...series].reverse().find((s) => s.at < at);
    const after = series.find((s) => s.at > at);
    const comma = (a: number, b: number) => /[,:]/u.test(clause.slice(Math.min(a, b), Math.max(a, b)));
    if (figureFirst && after) return after.name;
    if (before && after) return comma(before.end, at) && !comma(at, after.at) ? after.name : before.name;
    return (before ?? after)?.name;
  };
  const valueOf = (label: string, at = 0): VisualClaim | undefined => {
    const all = cells.filter((c) => c.label === label);
    const own = labels.find((l) => l.at === at && l.name === label);
    const wanted = (own && !figureFirst && beside(own)?.name) || column(at);
    return all.find((c) => c.series === wanted) ?? (new Set(all.map((c) => c.series)).size === 1 ? all[0] : undefined);
  };
  /** The two claims a comparison of this sentence is about: the ones it names, or the ends of an ordered series. */
  const mentioned = [
    ...new Set([
      ...labels.map((l) => valueOf(l.name, l.at)),
      ...(labels.length ? [] : numbers.map((n) => cells.filter((c) => close(c.value, n.value))).filter((m) => m.length === 1).map((m) => m[0])),
    ].filter((c): c is VisualClaim => Boolean(c))),
  ];
  const ends = mentioned.length >= 2 ? [mentioned[0], mentioned[mentioned.length - 1]] : ordered || cells.length === 2 ? [cells[0], cells[cells.length - 1]] : null;
  const pairs: Array<[VisualClaim, VisualClaim]> = [];
  const pool = mentioned.length >= 2 ? mentioned : cells;
  for (const a of pool) for (const b of pool) if (a !== b && a.series === b.series && a.unit === b.unit) pairs.push([a, b]);

  for (const n of numbers) {
    const label = bound.get(n);
    const shown = `${label ? `${label.name}: ` : ''}${n.raw}${n.unit === 'pp' ? '' : n.unit ? ` ${n.unit}` : ''}`;
    const derived = isDerived(n, pairs, own, ends);
    if (derived === true) continue;
    if (derived) {
      add({ code: derived.code, excerpt: `${n.raw} ${n.unit === 'pp' ? '' : n.unit}`.trim(), expected: derived.expected });
      continue;
    }
    if (n.unit === 'pp') {
      add({ code: 'derived-unsupported', excerpt: n.raw });
      continue;
    }
    if (label) {
      const wanted = column(n.at);
      const mine = cells.filter((c) => c.label === label.name && (!wanted || !cells.some((o) => o.label === label.name && o.series === wanted) || c.series === wanted));
      const same = mine.filter((c) => close(c.value, n.value));
      if (same.length) {
        // A row whose columns have no names: the figures must at least keep the order they have on the screen.
        const earlier = numbers.filter((o) => o.at < n.at && bound.get(o) === label).at(-1);
        const place = earlier && !same[0].series && mine.find((c) => close(c.value, earlier.value));
        if (place && same.every((c) => (c.column ?? 0) < (place.column ?? 0))) add({ code: 'relation-unverified', excerpt: shown });
        if (n.unit && !same.some((c) => c.unit === n.unit)) add({ code: 'unit-mismatch', excerpt: `${n.raw} ${n.unit}`, expected: written(same[0]) });
        continue;
      }
      // "Costs 9 and takes 5 users": only the figure beside the name of a column is about that column.
      const near = wanted && [...numbers].filter((o) => bound.get(o) === label).sort((a, b) => gapTo(a, series) - gapTo(b, series))[0];
      if (near && near !== n && series.length === 1 && cells.some((c) => c.label === label.name && close(c.value, n.value) && (!n.unit || c.unit === n.unit))) continue;
      if (counts(n, clause, language) || words.some((c) => close(c.value, n.value))) continue;
      if (mine.some((c) => close(c.value, -n.value))) add({ code: 'sign-mismatch', excerpt: shown, expected: written(mine[0]) });
      else add({ code: 'label-mismatch', excerpt: shown, ...(mine.length === 1 && { expected: written(mine[0]) }) });
      continue;
    }
    const holders = cells.filter((c) => close(c.value, n.value));
    if (!holders.length) {
      if (cells.some((c) => close(c.value, -n.value)) && !words.some((c) => close(c.value, n.value))) add({ code: 'sign-mismatch', excerpt: shown });
      continue; // not on the screen at all: another check says so
    }
    if (n.unit && !holders.some((c) => c.unit === n.unit)) add({ code: 'unit-mismatch', excerpt: `${n.raw} ${n.unit}`, expected: written(holders[0]) });
    // The figure is real but the sentence does not say whose it is. In "from X to Y" the order says it.
    const path = ends && numbers.length >= 2 && [ends[0], ends[1]].every((c, i) => close(c.value, numbers[i].value) || !cells.some((o) => close(o.value, numbers[i].value)));
    if (!path && cells.length > 1 && !words.some((c) => close(c.value, n.value)) && !MOST_OR_LEAST.test(own)) add({ code: 'relation-unverified', excerpt: shown });
  }

  // Who is highest and lowest.
  for (const [pattern, most] of [[MOST, true], [LEAST, false]] as const) {
    for (const m of own.matchAll(pattern)) {
      const at = m.index + m[0].length;
      const next = labels.find((l) => l.at >= at) ?? [...labels].reverse().find((l) => l.end <= m.index);
      const order = facts.find((f) => f.id === 'order')?.label.split(' | ');
      if (order && next) {
        if (next.name !== order[most ? 0 : 1]) add({ code: 'extreme-mismatch', excerpt: next.name, expected: order[most ? 0 : 1] });
        continue;
      }
      const wanted = series.length === 1 ? series[0].name : [...series].sort((a, b) => Math.abs(a.at - m.index) - Math.abs(b.at - m.index))[0]?.name;
      const one = cells.filter((c) => (wanted ? c.series === wanted : c.series === cells[0].series));
      if (one.length < 2) continue;
      const best = one.reduce((a, b) => ((most ? b.value > a.value : b.value < a.value) ? b : a));
      if (next) {
        if (!one.some((c) => c.label === next.name && close(c.value, best.value))) add({ code: 'extreme-mismatch', excerpt: next.name, expected: `${best.label}: ${written(best)}` });
      } else {
        const number = numbers.find((n) => n.at >= at) ?? numbers[0];
        if (number && !close(number.value, best.value)) add({ code: 'extreme-mismatch', excerpt: number.raw, expected: written(best) });
      }
    }
  }

  // Up, down, more and less.
  if (mentioned.length >= 2) {
    const [a, b] = mentioned;
    const more = MORE_THAN.test(own);
    const less = LESS_THAN.test(own);
    if (more !== less && (a.series === b.series || (a.unit === b.unit && labels.length >= 2 && labels.slice(0, 2).every(beside))) && (more ? a.value <= b.value : a.value >= b.value)) add({ code: 'direction-contradiction', excerpt: clause.slice(0, 60) });
  }
  const up = UP.test(own);
  const down = DOWN.test(own);
  if (up !== down && ends && ends[0].series === ends[1].series && mentioned.length !== 1) {
    // "Falls by 27, from 90 to 63" follows the reading order; "rises to 744 from 508" is told by the numbers themselves elsewhere.
    const [a, b] = ends;
    if (up ? b.value <= a.value : b.value >= a.value) add({ code: 'direction-contradiction', excerpt: clause.slice(0, 60) });
  }

  // "Half", "four times", "a quarter".
  for (const [pattern, ratio] of RATIOS) {
    const m = pattern.exec(own);
    if (!m) continue;
    const near = pairs.some(([a, b]) => a.value !== 0 && Math.abs(Math.abs(b.value / a.value) - ratio) <= 0.05 * ratio);
    const excerpt = clause.slice(m.index, m.index + m[0].length);
    if (!near) add({ code: 'derived-unsupported', excerpt });
    else if (mentioned.length >= 2 && !numbers.length) {
      // "A, a quarter of B": A has to be the smaller one.
      const [a, b] = mentioned;
      const part = /mitad|parte|tercio|cuarto|half|third|quarter|fifth|tenth/u.test(m[0]);
      if (part ? a.value >= b.value : a.value <= b.value) add({ code: 'direction-contradiction', excerpt });
    }
  }
}

const gapTo = (n: Token, series: readonly Token[]) => Math.min(...series.map((s) => (s.at > n.at ? s.at - n.end : n.at - s.end)));

const MOST_OR_LEAST = new RegExp(`${MOST.source}|${LEAST.source}`, 'u');

/** "3 filas", "4 elementos": the app counting what it sees, not a figure of the chart. */
function counts(n: Token, clause: string, language: DescriptionLanguage): boolean {
  return (language === 'es' ? /^\s*(?:filas?|columnas?|elementos?|l[ií]neas?|barras?|categor[ií]as?)\b/iu : /^\s*(?:rows?|columns?|elements?|lines?|bars?|categories)\b/iu).test(clause.slice(n.end));
}

/** Differences and relative changes, worked out here. True when right, an issue when it is a known confusion, null when it is something else. */
function isDerived(
  n: Token,
  pairs: ReadonlyArray<readonly [VisualClaim, VisualClaim]>,
  own: string,
  ends: readonly VisualClaim[] | null,
): true | { code: 'unit-mismatch' | 'derived-unsupported'; expected?: string } | null {
  const after = own.slice(n.end, n.end + 40);
  const before = own.slice(Math.max(0, n.at - 40), n.at);
  const talks = /\b(?:mas|menos|more|less|diferencia|difference|puntos|points|higher|lower|incremento|increase|reduccion|decrease|cae|cayo|cayeron|sube|subio|subieron|baja|bajaron|aumenta|aumento|aumentaron|falls|fell|rose|rises|drops)\b/u;
  const change = n.unit === 'pp' || talks.test(before.split(/[,.(]/u).at(-1) ?? '') || /^\s*(?:%|\p{L}{1,3}|€|\$)?\s*(?:mas|menos|more|less|higher|lower|de diferencia|de incremento|en terminos relativos)\b/u.test(after) || RELATIVE.test(after);
  if (!change) return null;
  const use = ends && pairs.some(([a, b]) => a === ends[0] && b === ends[1]) ? ([[ends[0], ends[1]]] as const) : pairs;
  const value = Math.abs(n.value);
  const percent = use.some(([a]) => a.unit === '%');
  const points = use.some(([a, b]) => rounds(n.raw, value, Math.abs(b.value - a.value)));
  const relative = use.some(([a, b]) => a.value !== 0 && rounds(n.raw, value, Math.abs(((b.value - a.value) / a.value) * 100)));
  if (n.unit === 'pp') return points && percent ? true : { code: relative ? 'unit-mismatch' : 'derived-unsupported' };
  if (n.unit === '%') {
    if (relative && !(points && percent && !RELATIVE.test(own))) return true;
    if (points && percent && !use.some(([a, b]) => close(a.value, value) || close(b.value, value))) return { code: 'unit-mismatch', expected: 'pp' };
    return null;
  }
  return points && use.some(([a]) => !n.unit || a.unit === n.unit) ? true : null;
}

/** Figures inside sentences: a number keeps the words it was written with. */
function checkWords(
  clause: string,
  words: readonly VisualClaim[],
  cells: readonly VisualClaim[],
  language: DescriptionLanguage,
  add: (issue: RelationIssue) => void,
): void {
  const letters = (s: string) => contentStems(s).filter((w) => !/^\d+$/u.test(w));
  const said = new Set(letters(clause));
  const share = (label: string) => {
    const l = letters(label);
    return l.length ? l.filter((w) => said.has(w)).length / l.length : 0;
  };
  for (const q of quantitiesAt(clause, language)) {
    if (cells.some((c) => close(c.value, q.value) || plain(c.label).includes(q.raw))) continue;
    const holders = words.filter((c) => close(c.value, q.value));
    if (!holders.length) continue;
    const best = holders.reduce((a, b) => (share(b.label) > share(a.label) ? b : a));
    const other = words.filter((c) => !holders.includes(c) && !holders.some((x) => x.fact === c.fact)).sort((a, b) => share(b.label) - share(a.label))[0];
    if (other && share(other.label) >= 0.6 && share(other.label) > share(best.label)) {
      add({ code: 'label-mismatch', excerpt: clause.replace(/[.]$/u, '').slice(0, 80), expected: written(other) });
      continue;
    }
    if (letters(best.label).length && said.size && share(best.label) === 0) {
      add({ code: 'relation-unverified', excerpt: clause.replace(/[.]$/u, '').slice(0, 80) });
      continue;
    }
    // Two figures on one line: each keeps the word before it or the word after it.
    const twins = words.filter((c) => c.fact === best.fact);
    if (new Set(twins.map((c) => c.value)).size < 2) continue;
    const neighbours = (s: string, raw: string, at: number) => [letters(s.slice(0, at)).filter((w) => !UNITS.has(w)).at(-1), letters(s.slice(at + raw.length)).find((w) => !UNITS.has(w))];
    const here = neighbours(clause, q.raw, q.at);
    const there = quantitiesAt(best.label, language).filter((c) => close(c.value, q.value)).map((c) => neighbours(best.label, c.raw, c.at));
    if (there.length && !there.some((n) => (n[0] && n[0] === here[0]) || (n[1] && n[1] === here[1]))) add({ code: 'label-mismatch', excerpt: clause.replace(/[.]$/u, '').slice(0, 80) });
  }
}

const UNITS = new Set('minuto segund horas euros dias anos puntos porcen minute second hours days years points percen millon millio tarda tardan takes'.split(' '));
