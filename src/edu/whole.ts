import type { DescriptionLanguage } from '../core/types';
import { claimsOf, type VisualClaim } from './claims';
import { sameRoot } from './gap';
import { plain, quantitiesIn, sameNumber, spelledAt } from './numbers';
import type { Fact, FrameReading, Issue } from './types';

/**
 * Sentences about a chart, a table or a slide as a whole: how many there are, whether all of them pass a figure,
 * who comes second, whether it rises without a break. No single figure answers them, so they are worked out here.
 * What is settled is blanked in `rest`, or the checks made figure by figure would doubt it.
 */
export function checkWhole(source: string, facts: readonly Fact[], reading: Pick<FrameReading, 'phrases'>, language: DescriptionLanguage, kindReasons: readonly string[] = []): { issues: Issue[]; rest: string } {
  const issues: Issue[] = [];
  const add = (issue: Issue) => { if (!issues.some((i) => i.code === issue.code && i.excerpt === issue.excerpt)) issues.push(issue); };
  const cells = claimsOf(facts, language).filter((c) => c.binding === 'cell' && c.evidence !== 'computed');
  let rest = numbersInDigits(source.normalize('NFC'), facts, cells, reading, language, add);
  if (!cells.length) return { issues, rest };
  // Same length as the text but for a few rare letters, so that a place in one is a place in the other.
  const low = () => { const p = plain(rest); return p.length === rest.length ? p : rest.toLowerCase(); };
  const blank = (at: number, end: number) => { rest = rest.slice(0, at) + rest.slice(at, end).replace(/[^\s.;]/gu, ' ') + rest.slice(end); };
  const labels = [...new Set(cells.map((c) => c.label))];
  const seriesOf = (part: string) => {
    const named = [...new Set(cells.map((c) => c.series))].filter((s): s is string => Boolean(s && plain(part).includes(plain(s))));
    return cells.filter((c) => c.series === (named.length === 1 ? named[0] : cells[0].series));
  };
  const spans = (): Array<[number, number, string]> => [...low().matchAll(/[^.;!?]+(?:[.](?=\d)[^.;!?]+)*/gu)].map((m) => [m.index, m.index + m[0].length, m[0]]);
  const namesIn = (part: string) => labels.map((l) => ({ l, at: part.search(new RegExp(`(?<![\\p{L}\\p{N}])${plain(l).replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?![\\p{L}\\p{N}])`, 'u')) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at);

  for (const [at, end, part] of spans()) {
    const excerpt = source.length === rest.length ? source.slice(at, end).trim().slice(0, 80) : part.trim().slice(0, 80);
    const column = seriesOf(part);
    const names = namesIn(part);

    // Rises every year, falls without a break.
    const up = /\b(?:sub|aument|crec|increment|ris|increas|grow)\p{L}*/u.test(part);
    const down = /\b(?:baj|disminu|decrec|desciend|cae|fall|decreas|drop)\p{L}*/u.test(part);
    const steady = /\b(?:tod[oa]s l[oa]s \p{L}+|cada \p{L}+|siempre|constantemente|continuamente|de forma (?:constante|continua)|sin parar|sin interrupcion|every \p{L}+|each \p{L}+|always|steadily|constantly|continuously)\b/u.exec(part);
    if (steady && up !== down && names.length < 2) {
      if (column.some((c, i) => i > 0 && (up ? c.value <= column[i - 1].value : c.value >= column[i - 1].value))) add({ code: 'direction-contradiction', excerpt });
      continue;
    }

    // All of them above or below a figure.
    const every = /\b(?:tod[oa]s|ningun[oa]?|all|every|none|no)\b/u.exec(part);
    const limit = /\b(superan?|pasan? de|(?:esta[n]? )?por encima de|mas de|exceeds?|above|over|more than|no llegan? a|(?:esta[n]? )?por debajo de|menos de|below|under|less than)\s+(?:l[oa]s?\s+|el\s+|the\s+)?([-−]?\d[\d.,]*\d|\d)/u.exec(part);
    if (every && limit && names.length === 0) {
      const value = quantitiesIn(limit[2], language)[0]?.value;
      const above = /supera|pasa|encima|mas de|exceed|above|over|more/u.test(limit[1]);
      const none = /^(?:ningun|none|no)/u.test(every[0]);
      const passes = (c: VisualClaim) => (above ? c.value > value : c.value < value);
      if (value !== undefined) {
        if (!column.every((c) => passes(c) !== none)) add({ code: 'direction-contradiction', excerpt });
        blank(at + limit.index, at + limit.index + limit[0].length);
      }
      continue;
    }

    // The second highest, the third lowest.
    const rank = /\b(segund[oa]|tercer[oa]?|cuart[oa]|second|third|fourth)\s+(?:(?:valor|cifra|value|figure|barra|bar|puesto)\s+)?(?:mas\s+)?(alt[oa]|baj[oa]|mayor|menor|grande|pequen[oa]|highest|lowest|largest|smallest)\b/u.exec(part);
    if (rank && names.length === 1) {
      const place = /^(?:seg|sec)/u.test(rank[1]) ? 1 : /^(?:ter|thi)/u.test(rank[1]) ? 2 : 3;
      const low = /^(?:baj|menor|peq|low|small)/u.test(rank[2]);
      const sorted = [...column].sort((a, b) => (low ? a.value - b.value : b.value - a.value));
      if (sorted[place] && sorted[place].label !== names[0].l) add({ code: 'extreme-mismatch', excerpt: names[0].l, expected: sorted[place].label });
      blank(at + rank.index, at + rank.index + rank[0].length);
      continue;
    }

    // More than half: of a hundred per cent, or of what they add up to.
    const half = /\b(mas|menos|more|less|over|under) (?:de |than )?(?:la )?(?:mitad|half)\b/u.exec(part);
    if (half && names.length === 1) {
      const mine = column.find((c) => c.label === names[0].l);
      if (mine?.unit === '%') {
        const more = /^(?:mas|more|over)/u.test(half[1]);
        if (more ? mine.value <= 50 : mine.value >= 50) add({ code: 'derived-unsupported', excerpt: excerpt.slice(0, 60), expected: `${mine.raw} %` });
        blank(at + half.index, at + half.index + half[0].length);
      }
    }

    // "The densest", "the one with most users": the column is named by its own word.
    for (const m of part.matchAll(/\b(mas|menos|mayor|menor|most|least|highest|lowest|more|fewest)\s+(\p{L}{4,})(?!\p{L})(?!\s+(?:que|than))/gu)) {
      const about = (s?: string) => Boolean(s && plain(s).split(/\s+/u).some((w) => sameRoot(w, m[2])));
      const every = [...new Set(cells.map((c) => c.series))];
      const series = every.find(about);
      // "The area with most sales": with a single series, what it counts is in the title.
      const counted = every.length === 1 && facts.some((f) => f.kind === 'title' && about(f.label));
      if ((!series && !counted) || !names.length) continue;
      const one = cells.filter((c) => c.series === series);
      const least = /^(?:menos|menor|least|lowest|fewest)/u.test(m[1]);
      const best = one.reduce((a, b) => ((least ? b.value < a.value : b.value > a.value) ? b : a));
      const who = [...names].reverse().find((n) => n.at < m.index) ?? names[0];
      if (one.length > 1 && !one.some((c) => c.label === who.l && sameNumber(c.value, best.value))) add({ code: 'extreme-mismatch', excerpt: who.l, expected: `${best.label}: ${best.raw}` });
    }
  }
  // Bars were measured in the picture: it is not a pie.
  const other = /\b(?:grafic[oa] (?:circular|de (?:lineas?|sectores|tarta|pastel|puntos))|(?:pie|line|scatter) (?:chart|graph|plot))\b/u.exec(low());
  if (other && kindReasons.some((r) => /-bars$/u.test(r))) add({ code: 'label-mismatch', excerpt: other[0], expected: language === 'es' ? 'barras' : 'bars' });
  return { issues, rest };
}

/** "Sixty-seven per cent" is checked as 67 %. Small numbers are mostly a count of what is there. */
function numbersInDigits(text: string, facts: readonly Fact[], cells: readonly VisualClaim[], reading: Pick<FrameReading, 'phrases'>, language: DescriptionLanguage, add: (i: Issue) => void): string {
  const shown = plain([...facts.map((f) => `${f.label} ${f.series ?? ''}`), ...reading.phrases.map((p) => p.text)].join(' '));
  const figures = [...facts.flatMap((f) => f.quantities), ...reading.phrases.flatMap((p) => quantitiesIn(p.text, language))].map((q) => q.value);
  let out = text;
  for (const n of spelledAt(text, language).reverse()) {
    const words = text.slice(n.at, n.end);
    const after = plain(text.slice(n.end));
    if (n.value < 2 || new RegExp(`(?<!\\p{L})${plain(words)}(?!\\p{L})`, 'u').test(shown)) continue;
    // "Four times", "multiplied by four" and "three quarters" are worked out with the relations.
    if (/^\s*(?:veces|times|cuartos|quarters|tercios|thirds)\b/u.test(after)) continue;
    const isShown = figures.some((v) => sameNumber(v, n.value));
    if (!isShown && countsOf(plain(/^\s*(\p{L}+)/u.exec(text.slice(n.end))?.[1] ?? ''), text.slice(n.at), facts, cells, reading).has(n.value)) continue;
    if (n.value < 10 && Number.isInteger(n.value) && !isShown) add({ code: 'number-unsupported', excerpt: words });
    else out = `${out.slice(0, n.at)}${String(n.value).replace('.', language === 'es' ? ',' : '.')}${out.slice(n.end)}`;
  }
  return out;
}

function countsOf(noun: string, from: string, facts: readonly Fact[], cells: readonly VisualClaim[], reading: Pick<FrameReading, 'phrases'>): Set<number> {
  const labels = new Set(cells.map((c) => c.label)).size;
  const header = facts.find((f) => f.id === 'table')?.label.split(' | ') ?? [];
  if (/^column/u.test(noun) && header.length) return new Set([header.length, header.length - 1]);
  if (/^(?:barra|bar)s?$/u.test(noun) && cells.length) return new Set([cells.length]);
  if (cells.length) return new Set([labels, new Set(cells.map((c) => c.series)).size, ...(/^(?:fila|row)s?$/u.test(noun) ? [labels + 1] : []), ...(/^(?:valor|value|dato|cifra|figure)/u.test(noun) ? [cells.length] : [])]);
  const body = facts.filter((f) => f.kind === 'text').length;
  const list = /:(.*?)(?:[.;]|$)/u.exec(from)?.[1].split(/,|\s(?:y|e|and)\s/u).filter((x) => x.trim()).length ?? 0;
  return new Set([body, facts.filter((f) => f.id.startsWith('box-')).length, reading.phrases.length - 1, reading.phrases.filter((p) => /^\s*(?:\d{1,2}[.)]|[•·▪*-])\s/u.test(p.text)).length, list].filter((n) => n > 1));
}
