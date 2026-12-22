import { boxHeight, centerX, centerY } from './layout';
import { apart } from './pixels';
import type { Phrase, Quantity } from './types';

/** Charts whose figures get their owner from colour or from position, not from a bar. */

type Rgb = [number, number, number];
export interface LegendEntry {
  name: string;
  colour: Rgb;
  phrase: Phrase;
}

/** Names with a patch of colour in front. Two entries with the same colour are of no use to anybody. */
export function legendOf(phrases: readonly Phrase[]): LegendEntry[] {
  const entries = phrases.filter((p) => p.key && /\p{L}{2}|\d/u.test(p.text)).map((p) => ({ name: p.text, colour: p.key!, phrase: p }));
  if (entries.length < 2) return [];
  return entries.every((a, i) => entries.every((b, j) => i === j || apart(a.colour, b.colour) > 30)) ? entries : [];
}

/** The entry of that colour, only when it is clearly one of them. */
export function entryFor(colour: Rgb, legend: readonly LegendEntry[]): LegendEntry | null {
  const [first, second] = legend.map((e) => ({ e, d: apart(e.colour, colour) })).sort((a, b) => a.d - b.d);
  return first && first.d <= 26 && (!second || second.d > 2 * first.d + 4) ? first.e : null;
}

export interface Owned {
  label: string;
  labelPhrase: Phrase;
  quantity: Quantity;
  valuePhrase: Phrase;
}
type ValueOf = (p: Phrase) => Quantity | null;

/** Percentages written on slices, each tied by the colour under it to one name of the legend. */
export function pieValues(phrases: readonly Phrase[], valueOf: ValueOf): { owned: Owned[]; whole: boolean } | null {
  const legend = legendOf(phrases);
  if (legend.length < 2) return null;
  const values = phrases.filter((p) => p.ground && !legend.some((l) => l.phrase === p) && valueOf(p)?.unit === '%');
  const owned = values.flatMap((p) => {
    const entry = entryFor(p.ground!, legend);
    return entry ? [{ label: entry.name, labelPhrase: entry.phrase, quantity: valueOf(p)!, valuePhrase: p }] : [];
  });
  if (owned.length < 2 || owned.length !== values.length || new Set(owned.map((o) => o.label)).size !== owned.length) return null;
  owned.sort((a, b) => legend.findIndex((l) => l.name === a.label) - legend.findIndex((l) => l.name === b.label));
  const total = owned.reduce((s, o) => s + o.quantity.value, 0);
  // Rounded shares can miss 100 by one or two. Anything else means that a slice or a figure was not seen.
  return { owned, whole: Math.abs(total - 100) <= 1.5 && owned.length === legend.length };
}

/**
 * A line with a figure at each point: one row of evenly spaced names below, and above each name exactly one
 * figure. The higher the figure, the higher it has to be written; `agree` says whether that holds.
 */
export function pointValues(phrases: readonly Phrase[], valueOf: ValueOf): { owned: Owned[]; missing: string[]; agree: boolean; ticks: Phrase[] } | null {
  const rows: Phrase[][] = [];
  for (const p of [...phrases].sort((a, b) => centerY(b.box) - centerY(a.box))) {
    const row = rows.find((r) => Math.abs(centerY(r[0].box) - centerY(p.box)) < 0.6 * boxHeight(r[0].box));
    if (row) row.push(p);
    else rows.push([p]);
  }
  for (const row of rows) {
    if (row.length < 3) continue;
    row.sort((a, b) => a.box.x0 - b.box.x0);
    const steps = row.slice(1).map((p, i) => centerX(p.box) - centerX(row[i].box));
    const step = steps.reduce((a, b) => a + b, 0) / steps.length;
    if (steps.some((s) => Math.abs(s - step) > 0.15 * step)) continue;
    const above = phrases.filter((p) => !row.includes(p) && centerY(p.box) < row[0].box.y0 && valueOf(p));
    const left = centerX(row[0].box) - 0.3 * step;
    const ticks = above.filter((p) => p.box.x1 < left);
    const mine = row.map((name) => above.filter((p) => Math.abs(centerX(p.box) - centerX(name.box)) < 0.28 * step && p.box.x1 >= left));
    if (mine.some((m) => m.length > 1) || mine.filter((m) => m.length).length < 3) continue;
    if (above.length !== ticks.length + mine.flat().length) continue;
    const owned = row.flatMap((name, i) => mine[i].map((p) => ({ label: name.text, labelPhrase: name, quantity: valueOf(p)!, valuePhrase: p })));
    const ys = owned.map((o) => centerY(o.valuePhrase.box));
    // All at one height is a table of two rows, not a line.
    if (Math.max(...ys) - Math.min(...ys) < boxHeight(owned[0].valuePhrase.box)) continue;
    return { owned, missing: row.filter((_, i) => !mine[i].length).map((p) => p.text), agree: straight(owned.map((o) => o.quantity.value), ys), ticks };
  }
  return null;
}

/** Height falls in a straight line as the value grows: the two readings tell the same story. */
function straight(values: readonly number[], ys: readonly number[]): boolean {
  const n = values.length;
  const mv = values.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const cov = values.reduce((s, v, i) => s + (v - mv) * (ys[i] - my), 0);
  const varV = values.reduce((s, v) => s + (v - mv) ** 2, 0);
  if (!varV || cov >= 0) return false;
  const range = Math.max(...ys) - Math.min(...ys);
  return values.every((v, i) => Math.abs(ys[i] - (my + (cov / varV) * (v - mv))) <= Math.max(4, 0.06 * range));
}
