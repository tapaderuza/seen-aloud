import type { DescriptionLanguage } from '../core/types';
import { isOrdered } from './extract';
import { parseTex, sayTex } from './formula';
import { formatNumber, formatQuantity } from './numbers';
import type { ContentKind, DetailLevel, Fact, Quantity } from './types';

/**
 * Writes the line from facts with fixed sentence patterns. Every number in the
 * line is copied from a fact, never generated, so what is spoken can always be
 * traced to the frame.
 */

export interface ComposeInput {
  kind: ContentKind;
  /** Every fact on the frame, for context such as the chart title. */
  facts: readonly Fact[];
  /** Ids worth saying: not already spoken by the teacher, not already described. */
  worth: ReadonlySet<string>;
  language: DescriptionLanguage;
  /** Visual sentence from a generative model, already checked against the frame. */
  modelVisual?: string;
}

type Words = Record<DescriptionLanguage, string>;
const t = (es: string, en: string): Words => ({ es, en });
const W = {
  points: t('puntos porcentuales', 'percentage points'),
  rises: t('sube', 'rises'),
  falls: t('baja', 'falls'),
  difference: t('Diferencia', 'Difference'),
  highest: t('El valor más alto es', 'The highest value is'),
  lowest: t('El más bajo es', 'The lowest is'),
  chart: t('Gráfico', 'Chart'),
  barChart: t('Gráfico de barras', 'Bar chart'),
  pieChart: t('Gráfico de sectores', 'Pie chart'),
  curve: t('Gráfico de línea', 'Line chart'),
  table: t('Tabla', 'Table'),
  columns: t('Columnas', 'Columns'),
  rows: t('filas', 'rows'),
  lines: t('líneas', 'lines'),
  code: t('Código', 'Code'),
  console: t('Consola', 'Console'),
  changes: t('El código cambia', 'The code changes'),
  defines: t('Define', 'It defines'),
  formula: t('Fórmula en pantalla', 'Formula on screen'),
  diagram: t('Diagrama con', 'Diagram with'),
  boxes: t('elementos', 'elements'),
  steps: t('pasos', 'steps'),
  then: t('; después, ', '; then, '),
  back: t('; y vuelve a', '; and back to'),
  more: t('más', 'more'),
  less: t('menos', 'less'),
  tallest: t('La barra más larga es', 'The longest bar is'),
  shortest: t('la más corta,', 'the shortest,'),
  unwritten: t('Los valores no están escritos', 'The values are not written'),
  lineChart: t('Gráfico con ejes', 'Chart with axes'),
  across: t('Eje horizontal, de', 'Horizontal axis, from'),
  to: t('a', 'to'),
  unread: t('No se han podido leer los valores', 'The values could not be read'),
  also: t('También en pantalla', 'Also on screen'),
} satisfies Record<string, Words>;

const SHARE: Record<number, Words> = {
  2: t('la mitad', 'half'),
  3: t('una tercera parte', 'a third'),
  4: t('una cuarta parte', 'a quarter'),
  5: t('una quinta parte', 'a fifth'),
  10: t('una décima parte', 'a tenth'),
};
const MULTIPLE: Record<number, Words> = {
  2: t('el doble', 'double'),
  3: t('el triple', 'three times as much'),
  4: t('multiplicado por cuatro', 'four times as much'),
  5: t('multiplicado por cinco', 'five times as much'),
  10: t('multiplicado por diez', 'ten times as much'),
};

export function compose(input: ComposeInput): Record<DetailLevel, string> {
  const { facts, worth, language: L } = input;
  const is = (kind: Fact['kind']) => facts.filter((f) => f.kind === kind && worth.has(f.id));
  const title = facts.find((f) => f.kind === 'title');
  const heading = title?.label ?? '';
  const newTitle = title && worth.has(title.id) ? heading : '';
  const texts = is('text');
  const visual = input.modelVisual?.trim() ?? '';
  const levels = (essential: string, detailed: string, academic: string, extended = academic): Record<DetailLevel, string> => ({
    essential: join(essential),
    detailed: join(detailed),
    academic: join(academic),
    extended: join(extended),
  });
  const others = texts.length ? `${W.also[L]}: ${list(texts.map((f) => f.label))}` : '';

  if (input.kind === 'chart') {
    const values = is('value').filter((f) => f.quantities.length === 1);
    const change = is('derived')[0];
    const order = facts.find((f) => f.id === 'order');
    if (order) {
      const [top, low] = order.label.split(' | ');
      const line = `${prefix(heading)}${W.tallest[L]} ${top}; ${W.shortest[L]} ${low}. ${W.unwritten[L]}`;
      return levels(line, line, `${W.barChart[L]}. ${line}`, `${W.barChart[L]}. ${line}. ${others}`);
    }
    const axis = facts.find((f) => f.id === 'axis');
    if (axis) {
      const [a, b] = axis.label.split(' | ');
      const line = `${W.lineChart[L]}. ${prefix(heading)}${b ? `${W.across[L]} ${a} ${W.to[L]} ${b}. ` : ''}${W.unread[L]}`;
      return levels(line, line, line, `${line}. ${others}`);
    }
    // A difference between numbers the teacher has just said adds nothing.
    if (values.length === 0) return levels('', '', '', others);
    const all = facts.filter((f) => f.kind === 'value' && f.quantities.length === 1);
    const chart = facts.some((f) => f.id === 'pie') ? W.pieChart[L] : facts.some((f) => f.id === 'line') ? W.curve[L] : W.barChart[L];
    if (values.some((f) => f.series)) {
      const groups = [...new Set(values.map((f) => f.label))].map((label) => `${label}: ${values.filter((f) => f.label === label).map((f) => `${f.series} ${say(f.quantities[0], L)}`).join(', ')}`);
      const told = `${prefix(heading)}${groups.join('. ')}`;
      return levels(told, told, `${chart}. ${told}`, `${chart}. ${told}. ${others}`);
    }
    const pick = (f: Fact) => f.quantities[0];
    const item = (f: Fact) => (f.label ? `${f.label}, ${say(pick(f), L)}` : say(pick(f), L));
    const every = values.map(item).join('; ');
    const gap = change ? amount(change.quantities[0], L) : '';
    const share = change?.times ? SHARE[change.times.factor][L] : '';
    const partial = values.length < all.length;
    let main: string;
    let full: string;
    if (change && !partial && isOrdered(all.map((f) => f.label))) {
      const [a, b] = [all[0], all[all.length - 1]];
      const up = pick(b).value > pick(a).value;
      const verb = (up ? W.rises : W.falls)[L];
      const tail = share ? (up ? MULTIPLE[change.times!.factor][L] : share) : `${gap} ${(up ? W.more : W.less)[L]}`;
      const path =
        L === 'es'
          ? `${verb} ${fromTo(say(pick(a), L), a.label, say(pick(b), L), b.label)}, ${tail}`
          : `${verb} from ${say(pick(a), L)} (${a.label}) to ${say(pick(b), L)} (${b.label}), ${tail}`;
      main = heading ? `${heading}: ${path}` : cap(path);
      full = all.length > 2 ? `${main}. ${every}` : main;
    } else if (values.length <= 2) {
      const name = (id: string) => all.find((f) => f.id === id)?.label ?? '';
      const [less, most] = share && change?.times ? [name(change.times.smaller), name(change.times.larger)] : ['', ''];
      const relation = less && most ? `${less}, ${share} ${L === 'es' ? 'de' : 'of'} ${most}` : `${W.difference[L]}: ${gap}`;
      main = `${prefix(heading)}${every}${change && !partial ? `. ${relation}` : ''}`;
      full = main;
    } else {
      const top = values.reduce((a, b) => (pick(b).value > pick(a).value ? b : a));
      const low = values.reduce((a, b) => (pick(b).value < pick(a).value ? b : a));
      const ends = `${W.highest[L]} ${item(top)}. ${W.lowest[L]} ${item(low)}`;
      main = `${prefix(heading)}${heading ? lower(ends) : ends}`;
      full = `${prefix(heading)}${every}${change && !partial ? `. ${W.difference[L]}: ${gap}` : ''}`;
      // The highest of those the voice left out may not be the highest of the chart.
      if (partial) main = full;
    }
    return levels(main, full, `${chart}. ${full}`, `${chart}. ${full}. ${others}`);
  }

  if (input.kind === 'table') {
    const rows = is('row');
    if (!rows.length) return levels('', '', '', others);
    const shape = facts.find((f) => f.id === 'table')!;
    const header = shape.label ? shape.label.split(' | ') : null;
    const row = (f: Fact) => {
      const cells = f.label.split(' | ');
      if (!header || header.length !== cells.length) return cells.join(', ');
      if (cells.length === 2) return `${cells[0]}, ${cells[1]}`;
      return `${cells[0]}: ${cells.slice(1).map((c, i) => `${lower(header[i + 1])} ${c}`).join(', ')}`;
    };
    const names = header ? `${W.columns[L]}: ${header.join(', ')}` : '';
    const size = `${W.table[L]}, ${shape.quantities[0].value} ${W.rows[L]}`;
    const every = rows.map(row).join('. ');
    const brief = rows.length <= 3 ? `${prefix(newTitle)}${every}` : `${prefix(newTitle)}${size}. ${names}`;
    return levels(brief, `${prefix(newTitle)}${every}`, `${prefix(newTitle)}${size}. ${names}. ${every}`, `${prefix(newTitle)}${size}. ${names}. ${every}. ${others}`);
  }

  if (input.kind === 'code') {
    const lines = is('code');
    if (!lines.length) return levels('', '', '');
    const shape = facts.find((f) => f.id === 'code')!;
    const what = shape.label === 'console' ? W.console[L] : !shape.label ? W.code[L] : L === 'es' ? `Código ${shape.label}` : `${shape.label} code`;
    const edits = facts.filter((f) => f.kind === 'derived' && f.id.startsWith('edit-'));
    if (edits.length && edits.length <= 4) {
      const told = `${W.changes[L]}. ${edits.map((f) => f.label).join('. ')}`;
      return levels(told, told, told);
    }
    const names = [...new Set(lines.flatMap((f) => [...f.label.matchAll(/\b(?:def|function|class)\s+(\w+)/gu)].map((m) => m[1])))];
    const size = `${prefix(newTitle)}${what}, ${lines.length} ${W.lines[L]}`;
    const brief = `${size}${names.length ? `. ${W.defines[L]} ${list(names)}` : `: ${lines[0].label}`}`;
    const read = lines.map((f) => f.label).join('. ');
    return levels(brief, `${prefix(newTitle)}${what}: ${read}`, names.length ? `${brief}. ${read}` : `${size}: ${read}`);
  }

  if (input.kind === 'formula') {
    const formulas = is('formula');
    if (!formulas.length && !texts.length) return levels(newTitle, newTitle, newTitle);
    const read = formulas.map((f) => spoken(f, L)).join('; ');
    const main = read ? `${prefix(newTitle)}${W.formula[L]}: ${read}` : '';
    return levels(main, main, `${main}. ${others}`);
  }

  if (input.kind === 'diagram') {
    if (!texts.length) return levels(visual, visual, visual);
    const count = facts.find((f) => f.id === 'diagram')?.quantities[0].value ?? texts.length;
    const inside = texts.filter((f) => f.id.startsWith('box-'));
    const way = facts.find((f) => f.id === 'diagram')?.label;
    const steps = [...inside].sort((a, b) => Number(a.id.slice(4)) - Number(b.id.slice(4))).map((f) => f.label);
    const main = inside.length === count && (way === 'path' || way === 'cycle')
      ? `${prefix(newTitle)}${W.diagram[L]} ${count} ${W.steps[L]}: ${steps.join(W.then[L])}${way === 'cycle' ? `${W.back[L]} ${steps[0]}` : ''}`
      : inside.length === count
      ? `${prefix(newTitle)}${W.diagram[L]} ${count} ${W.boxes[L]}: ${inside.map((f) => f.label).join('; ')}`
      : `${prefix(newTitle)}${texts.map((f) => f.label).join('; ')}`;
    const extra = texts.filter((f) => !f.id.startsWith('box-')).map((f) => f.label);
    const more = [main, visual, extra.length && inside.length === count ? extra.join('. ') : ''].filter(Boolean).join('. ');
    return levels(main, main, more);
  }

  // Slides, interfaces and scenes with some text.
  const items = texts.map((f) => spoken(f, L));
  if (!items.length && !newTitle) return levels(visual, visual, visual);
  const start = newTitle ? prefix(newTitle) : '';
  const brief = `${start}${items.slice(0, 2).join('. ')}`;
  const every = `${start}${items.join('. ')}`;
  const seen = visual && (input.kind === 'general' || input.kind === 'speaker' || input.kind === 'interface') ? visual : '';
  return levels(seen ? `${seen}. ${brief}` : brief, seen ? `${seen}. ${every}` : every, seen ? `${seen}. ${every}` : every);
}

/** "del 62 % (antes) al 91 % (después)": Spanish contracts before a percentage. */
function fromTo(a: string, la: string, b: string, lb: string): string {
  const percent = a.endsWith('%');
  const where = (l: string) => (l ? ` (${l})` : '');
  return percent ? `del ${a}${where(la)} al ${b}${where(lb)}` : `de ${a}${where(la)} a ${b}${where(lb)}`;
}

function say(q: Quantity, language: DescriptionLanguage): string {
  return formatQuantity(q, language);
}

function amount(q: Quantity, language: DescriptionLanguage): string {
  if (q.unit !== 'pp') return formatQuantity(q, language);
  const n = formatNumber(q.value, language);
  if (q.value === 1) return language === 'es' ? '1 punto porcentual' : '1 percentage point';
  return `${n} ${W.points[language]}`;
}

/** A formula is said from its structure when it was read whole, and from its line of text when it was not. */
function spoken(f: Fact, language: DescriptionLanguage): string {
  const tree = f.tex && parseTex(f.tex);
  return tree ? sayTex(tree, language) : f.kind === 'formula' ? sayFormula(f.label, language) : f.label;
}

/** Reads common symbols aloud. It never fills in what the recogniser could not read. */
export function sayFormula(text: string, language: DescriptionLanguage): string {
  const es = language === 'es';
  const map: Array<[RegExp, string]> = [
    // "x − 5 over 2" is heard two ways; what goes together has to be said.
    [/\(([^()]*[+\-−][^()]*)\)\s*\//gu, es ? ' $1, todo entre ' : ' $1, all over '],
    [/²/gu, es ? ' al cuadrado' : ' squared'],
    [/³/gu, es ? ' al cubo' : ' cubed'],
    [/√/gu, es ? ' raíz de ' : ' square root of '],
    [/≤/gu, es ? ' menor o igual que ' : ' less than or equal to '],
    [/≥/gu, es ? ' mayor o igual que ' : ' greater than or equal to '],
    [/≈/gu, es ? ' aproximadamente igual a ' : ' approximately equal to '],
    [/=/gu, es ? ' igual a ' : ' equals '],
    [/\+/gu, es ? ' más ' : ' plus '],
    [/(?<![\p{L}\p{N}])-(?=[\p{L}\p{N}(])/gu, es ? ' menos ' : ' minus '],
    [/[−–]|(?<=\s)-(?=\s)/gu, es ? ' menos ' : ' minus '],
    [/[·×*]/gu, es ? ' por ' : ' times '],
    [/\//gu, es ? ' entre ' : ' over '],
  ];
  return map.reduce((s, [from, to]) => s.replace(from, to), text).replace(/\s+/gu, ' ').trim();
}

const prefix = (heading: string) => (heading ? `${heading.replace(/[.:]$/u, '')}. ` : '');
const cap = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
/** Lower-cases a leading capital, leaving acronyms alone. */
const lower = (s: string) => (/^\p{Lu}\p{Ll}/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const list = (items: string[]) => items.join('; ');

function join(text: string): string {
  const s = text
    .replace(/\s+/gu, ' ')
    .replace(/([.!?:;])\s*\.(?=\s|$)/gu, '$1')
    .replace(/(\.\s*)+$/u, '.')
    .trim();
  if (!s || s === '.') return '';
  return /[.!?]$/u.test(s) ? s : `${s.replace(/\s*[:;,]$/u, '')}.`;
}
