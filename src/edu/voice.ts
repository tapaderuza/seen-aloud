import type { CaptionCue, DescriptionLanguage } from '../core/types';
import { formatNumber, formatQuantity, plain, quantitiesAt, sameNumber, spelledAt } from './numbers';
import type { Fact, Heard } from './types';

/**
 * Whose is each figure the voice says. A number heard somewhere in the scene is not the datum on the screen:
 * "shower 45, toilet 30" holds the same words as "shower 30, toilet 45". Every figure is tied to the name, the
 * series and the unit the sentence gives it, and only then compared.
 *
 * What cannot be tied is not said and not denied: it stays in the description. A wrong warning costs a teacher a
 * minute; a wrong silence costs a student the datum.
 */

// ------------------------------------------------------------------ units

/** As written on a screen and as said aloud. The names on the left are only compared with each other. */
const UNITS: Array<[string, RegExp]> = [
  ['%', /^(?:%|por ?ciento\b|por cien\b|percent\b|per cent\b)/u],
  ['pt', /^(?:puntos?(?: porcentual(?:es)?)?|(?:percentage )?points?|pp)\b/u],
  ['€', /^(?:€|euros?\b)/u],
  ['$', /^(?:\$|dolar(?:es)?\b|dollars?\b)/u],
  ['ms', /^(?:ms|milisegundos?|milliseconds?)\b/u],
  ['ml', /^(?:ml|mililitros?|millilit(?:er|re)s?)\b/u],
  ['l', /^(?:l|litros?|lit(?:er|re)s?)\b/u],
  ['min', /^(?:min|mins|minutos?|minutes?)\b/u],
  ['km/h', /^(?:km\/h|kilometros por hora|kilomet(?:er|re)s (?:per|an) hour)/u],
  ['kWh', /^(?:kwh|kilovatios?[ -]hora|kilowatt[ -]hours?)\b/u],
  ['kW', /^(?:kw|kilovatios?|kilowatts?)\b/u],
  ['W', /^(?:w|vatios?|watts?)\b/u],
  ['kg', /^(?:kg|kilos?|kilogramos?|kilogram(?:me)?s?)\b/u],
  ['mg', /^(?:mg|miligramos?|milligrams?)\b/u],
  ['g', /^(?:g|gramos?|grams?)\b/u],
  ['km', /^(?:km|kilometros?|kilomet(?:er|re)s?)\b/u],
  ['cm', /^(?:cm|centimetros?|centimet(?:er|re)s?)\b/u],
  ['mm', /^(?:mm|milimetros?|millimet(?:er|re)s?)\b/u],
  ['m', /^(?:m|metros?|met(?:er|re)s?)\b/u],
  ['s', /^(?:s|seg|segundos?|seconds?|secs?)\b/u],
  ['h', /^(?:h|hrs?|horas?|hours?)\b/u],
  ['d', /^(?:dias?|days?)\b/u],
  ['w', /^(?:semanas?|weeks?)\b/u],
  ['mo', /^(?:mes(?:es)?|months?)\b/u],
  ['y', /^(?:anos?|years?)\b/u],
  ['°C', /^(?:°c|ºc|grados (?:celsius|centigrados)|degrees (?:celsius|centigrade))/u],
  ['°F', /^(?:°f|grados fahrenheit|degrees fahrenheit)/u],
  ['°', /^(?:°|º|grados?|degrees?)/u],
  ['GHz', /^(?:ghz|gigahercios?|gigahertz)\b/u],
  ['MHz', /^(?:mhz|megahercios?|megahertz)\b/u],
  ['Hz', /^(?:hz|hercios?|hertz)\b/u],
  ['TB', /^(?:tb|teras?|terabytes?)\b/u],
  ['GB', /^(?:gb|gigas?|gigabytes?)\b/u],
  ['MB', /^(?:mb|megas?|megabytes?)\b/u],
  ['kcal', /^(?:kcal|kilocalorias?|kilocalories?)\b/u],
  ['dB', /^(?:db|decibelios?|decibels?)\b/u],
];
/** The unit at the beginning of `rest`, and how many characters it takes. */
function unitAt(rest: string): { unit: string; length: number } {
  const low = plain(rest);
  const blank = /^\s*/u.exec(low)![0].length;
  for (const [unit, re] of UNITS) {
    const m = re.exec(low.slice(blank));
    if (m) return { unit, length: blank + m[0].length };
  }
  return { unit: '', length: 0 };
}
const sameUnit = (a: string, b: string) => a === b || (a.startsWith('°') && b.startsWith('°') && (a === '°' || b === '°'));

// ------------------------------------------------------------------ words

const LINK = 'el la los las lo un una unos unas de del al a y e o u en con por para que se es son of the an to and or in on with for by is are at from as its';
const FUNCTION = new Set(
  `${LINK} su sus este esta estos estas ese esa eso esto cada entre hasta desde segun sobre sin mas menos muy ya no ni si pero porque como cuando donde mientras aunque sino pues bueno ahora luego despues antes tambien solo casi unos tiene tienen hay fue fueron era eran ha han sera seran gasta gastan consume consumen tarda tardan dura duran cuesta cuestan vale valen llega llegan sube suben baja bajan perdon digo quiero mejor dicho respectivamente aproximadamente aproximados aproximadas exactos exactas justos justas o sea it this that these those but so then now also only than more less while whereas when where because has have had was were be been there takes take lasts last costs cost uses use respectively each both sorry mean rather not no here well`.split(' '),
);
const LINKS = new Set(LINK.split(' '));
const NEGATION = /\b(?:no|ni|nunca|jamas|tampoco|not|never|dont|doesnt|didnt|isnt|arent|wasnt|cannot|nor)\b/u;
/** They deny nothing: "no solo", "no más que", "no olvidéis que". */
const NOT_A_NO = /\bno (?:es mas que|son mas que|solo|solamente|olvid\p{L}*|dud\p{L}*|only|just|doubt)\b|\bdo(?:nt| not) forget\b/gu;
/** Something said just before is taken back. */
const CORRECTS = /(?:\b(?:perdon|perdonad|digo|quiero decir|mejor dicho|rectifico|corrijo|me he equivocado|miento|sorry|i mean|correction|or rather|let me correct)\b|[,.]\s*no,)/u;
const UNREAL = /\b(?:imagin\p{L}+|supon(?:ga|ed|iendo|gamos)\p{L}*|suppose|supposing|what if|que pasaria|would|ojala|gustaria|deberian?|should|i wish)\b|\bsi\b(?:(?![,.]).){0,60}\b\p{L}{2,}(?:ara|iera|aran|ieran|aramos|ieramos|ase|iese)\b/u;
/** Another year, another study: the figure is of something that is not on the screen. */
const ELSEWHERE = /\b(?:el (?:ano|curso|mes|trimestre|siglo) pasado|la (?:semana|decada) pasada|hace (?:\p{L}+|\d+) (?:anos|meses|decadas)|en otr[oa]s? \p{L}+|last (?:year|month|week|term)|(?:\p{L}+|\d+) (?:years|months|decades) ago|in (?:another|other) \p{L}+)\b/u;
const TOTAL = /\b(?:suman|sumamos|sumando|en total|juntos|juntas|entre (?:los|las) (?:dos|tres|cuatro)|entre todos|entre todas|together|combined|altogether|in all|add up)\b/u;
const SHARED = /\b(?:cada uno|cada una|ambos|ambas|los dos|las dos|lo mismo|empatad\p{L}+|each|both|the same)\b/u;
const UP = /\b(?:sub(?:e|en|io|ieron|ido)|aument(?:a|an|o|aron|ado)|crec(?:e|en|io|ieron|ido)|incrementa\p{L}*|rises?|rose|risen|increase[sd]?|grows?|grew|grown)\b/u;
const DOWN = /\b(?:baj(?:a|an|aron|ado)|disminuy(?:e|en|o|eron)|ca(?:e|en|yo|yeron)|desciend(?:e|en)|descendi(?:o|eron)|reduc(?:e|en)|reduj(?:o|eron)|falls?|fell|fallen|decrease[sd]?|drop(?:s|ped)?)\b/u;
const ABOUT = /\b(?:casi|unos|unas|cerca de|alrededor de|en torno a|aproximadamente|mas o menos|sobre los|sobre las|almost|nearly|about|around|roughly|approximately|close to)\s*(?:un |una |el |los |las |del |the |a )?$/u;
const OVER = /\b(?:mas de(?:l)?|algo mas de(?:l)?|por encima de(?:l)?|supera(?:n)?(?: el| los| las)?|more than|over|above|at least|al menos|como minimo)\s*(?:un |una |el |los |las |the |a )?$/u;
const UNDER = /\b(?:menos de(?:l)?|no llega\p{L}* al?|por debajo de(?:l)?|less than|under|below|at most|como mucho|como maximo)\s*(?:un |una |el |los |las |the |a )?$/u;

const words = (s: string) => [...s.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ raw: m[0], w: plain(m[0]), at: m.index, end: m.index + m[0].length }));
type Word = ReturnType<typeof words>[number];

const singular = (w: string) => (/[^s]es$/u.test(w) && w.length > 5 ? w.slice(0, -2) : /s$/u.test(w) && w.length > 3 ? w.slice(0, -1) : w);
/** "tomates" is "Tomate", "bicicletas" is "Bicicleta"; "metro" is not "metros" cuadrados, because units are taken out before. */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (/\d/u.test(a) || /\d/u.test(b)) return false;
  if (a.length < 4 || b.length < 4) return false;
  if (singular(a) === singular(b) || singular(a) === b || a === singular(b)) return true;
  let n = 0;
  while (n < a.length && a[n] === b[n]) n++;
  return n >= 5 && Math.max(a.length, b.length) - n <= 1;
}

// ------------------------------------------------------------------ what is on the screen

/** One figure of the screen, with everything that says whose it is. */
interface Cell {
  id: string;
  fact: string;
  label: string;
  series?: string;
  value: number;
  /** Written as "miles", said as thousands. */
  scale: number;
  unit: string;
  shown: string;
}

const scaleOf = (text: string) => (/\b(?:miles|thousands)\b/u.test(plain(text)) ? 1000 : /\b(?:millones|millions)\b/u.test(plain(text)) ? 1e6 : 1);
/** "3 millones": the word multiplies, it is not a unit. */
const largeUnit = (unit: string) => (/^mill/u.test(unit) ? 1e6 : 1);

export function cellsOf(facts: readonly Fact[], language: DescriptionLanguage): Cell[] {
  const title = facts.find((f) => f.kind === 'title')?.label ?? '';
  const header = facts.find((f) => f.id === 'table')?.label.split(' | ') ?? [];
  return facts.flatMap((f): Cell[] => {
    if (f.kind === 'value' && f.quantities.length === 1 && f.label.trim()) {
      const q = f.quantities[0];
      const big = largeUnit(q.unit);
      return [{ id: f.id, fact: f.id, label: f.label, ...(f.series && { series: f.series }), value: q.value * big, scale: scaleOf(title), unit: big > 1 ? '' : unitAt(q.unit).unit || q.unit, shown: formatQuantity(q, language) }];
    }
    if (f.kind !== 'row') return [];
    const cells = f.label.split(' | ');
    return cells.slice(1).flatMap((cell, i) => {
      const found = quantitiesAt(cell, language);
      if (found.length !== 1) return [];
      const [q] = found;
      const series = header.length === cells.length ? header[i + 1] : undefined;
      const big = largeUnit(q.unit);
      const unit = big > 1 ? '' : unitAt(cell.slice(q.at + q.raw.length)).unit || unitAt(q.unit).unit || q.unit;
      return [{ id: `${f.id}/${i + 1}`, fact: f.id, label: cells[0], ...(series && { series }), value: q.value * big, scale: scaleOf(`${title} ${series ?? ''}`), unit, shown: cell.trim() }];
    });
  });
}

// ------------------------------------------------------------------ what is heard

interface Figure {
  at: number;
  end: number;
  value: number;
  unit: string;
  /** The word right after a figure without a unit: "18 goles", "64 sillas". */
  noun: string;
  text: string;
}

/** Every figure of the speech with the unit said after it. "Uno" alone is nearly always a pronoun. */
export function figuresIn(said: string, language: DescriptionLanguage): Figure[] {
  const low = plain(said);
  const raw = [
    ...quantitiesAt(said, language).map((q) => ({ at: q.at, end: q.at + q.raw.length, value: q.value, spelled: false })),
    ...spelledAt(said, language).map((n) => ({ ...n, spelled: true })),
  ].sort((a, b) => a.at - b.at);
  const out: Figure[] = [];
  for (let i = 0; i < raw.length; i++) {
    const n = raw[i];
    let { value, end } = n;
    const next = raw[i + 1];
    // "41 mil", "3 millones": the reader of digits stops before the word.
    const big = !n.spelled && /^\s*(mil|thousand|millon|millones|million)\b(?! de\b)/u.exec(low.slice(end));
    if (big) {
      value *= /^m(?:il|illon|illones|illion)$/u.test(big[1]) && big[1] !== 'mil' ? 1e6 : 1000;
      if (next && next.spelled && next.at < end + big[0].length) i++;
      end += big[0].length;
    }
    let u = unitAt(said.slice(end));
    // "dos y medio", "dos litros y medio".
    const half = /^\s*(?:y medi[oa]|and a half)\b/u.exec(low.slice(end + u.length));
    if (half) {
      value += 0.5;
      end += u.length + half[0].length;
      if (!u.unit) u = unitAt(said.slice(end));
      else u = { unit: u.unit, length: 0 };
    }
    const after = u.unit ? null : /^\s*(?:de |of )?(\p{L}{3,})/u.exec(low.slice(end));
    const noun = after && !FUNCTION.has(after[1]) && !/mente$/u.test(after[1]) ? after[1] : '';
    if (n.spelled && value === 1 && !u.unit) continue;
    if (value === 0 && /\b(?:bajo|sobre|below|above)\s+$/u.test(low.slice(0, n.at))) continue;
    if (n.spelled && value <= 10 && !u.unit && /\b(?:los|las|estos|estas|the|these|those)\s+$/u.test(low.slice(0, n.at))) continue;
    const lead = low.slice(0, n.at);
    if (value > 0 && (/\b(?:minus|negative)\s+$/u.test(lead) || (u.unit.startsWith('°') && (/\bmenos\s+$/u.test(lead) || /^\s*(?:bajo cero|below zero)\b/u.test(low.slice(end + u.length)))))) value = -value;
    out.push({ at: n.at, end: end + u.length, value, unit: u.unit, noun, text: said.slice(n.at, end + u.length).trim() });
  }
  return out;
}

interface Name { at: number; end: number; name: string; type: 'label' | 'series' }

/** Where the names of the screen are said, whole and in their order; the longest first. */
function namesIn(said: string, all: ReadonlyArray<{ name: string; type: Name['type'] }>, figures: readonly Figure[], language: DescriptionLanguage): { names: Name[]; used: Set<Figure> } {
  const heard = words(said);
  const names: Name[] = [];
  const used = new Set<Figure>();
  const unitSpans = figures.filter((f) => f.unit).map((f) => [f.at, f.end]);
  const free = (a: number, b: number) => names.every((n) => b <= n.at || a >= n.end) && unitSpans.every(([x, y]) => b <= x || a >= y);
  const matches = (want: Word, h: Word) => {
    if (want.w.length === 1 && /\p{L}/u.test(want.w)) return want.raw === h.raw;
    if (/^\d+$/u.test(want.w)) return h.w === want.w || spelledAt(h.raw, language).some((n) => String(n.value) === want.w);
    return sameWord(want.w, h.w);
  };
  const sorted = [...new Map(all.map((n) => [`${n.type}|${n.name}`, n])).values()].sort((a, b) => b.name.length - a.name.length);
  for (const { name, type } of sorted) {
    const own = words(name);
    const wanted = own.filter((w) => !LINKS.has(w.w) || (w.w.length === 1 && w.raw !== w.w) || own.length === 1);
    if (!wanted.length) continue;
    if (wanted.length === 1 && /^\d+$/u.test(wanted[0].w)) {
      // A year or an age used as the name of a bar.
      for (const f of figures) {
        if (f.unit || !sameNumber(f.value, Number(wanted[0].w)) || !free(f.at, f.end)) continue;
        names.push({ at: f.at, end: f.end, name, type });
        used.add(f);
      }
      continue;
    }
    for (let i = 0; i < heard.length; i++) {
      if (!matches(wanted[0], heard[i])) continue;
      let k = i;
      let whole = true;
      for (const w of wanted.slice(1)) {
        let j = k + 1;
        while (j < heard.length && j <= k + 3 && !matches(w, heard[j]) && LINKS.has(heard[j].w)) j++;
        if (j >= heard.length || !matches(w, heard[j]) || /[.!?;]/u.test(said.slice(heard[k].end, heard[j].at))) { whole = false; break; }
        k = j;
      }
      if (!whole || !free(heard[i].at, heard[k].end)) continue;
      names.push({ at: heard[i].at, end: heard[k].end, name, type });
      for (const f of figures) if (f.at < heard[k].end && f.end > heard[i].at) used.add(f);
    }
  }
  return { names: names.sort((a, b) => a.at - b.at), used };
}

interface Span { at: number; end: number }

/** Sentences. "Perdón, 30" goes on with the one before, because it takes back what that one said. */
function sentencesOf(said: string): Span[] {
  const cuts = [...said.matchAll(/[.!?;…]+["»”)]*(?=\s|$)/gu)].map((m) => m.index + m[0].length);
  const out: Span[] = [];
  let from = 0;
  for (const to of [...cuts, said.length]) {
    if (to <= from) continue;
    const text = plain(said.slice(from, to)).trim();
    if (!text) continue;
    const last = out.at(-1);
    if (last && /^(?:no, )?(?:perdon|perdonad|digo|quiero decir|mejor dicho|rectifico|corrijo|sorry|i mean|correction)\b/u.test(text) && /\d|\p{L}/u.test(text)) last.end = to;
    else out.push({ at: from, end: to });
    from = to;
  }
  return out;
}

/** A figure with the name it is said of. */
interface Tie { figure: Figure; label: string; series?: string; strong: boolean; denied: boolean; quote: Span }

/** More words than these between a name and a figure and they are not about each other, whatever the full stops say. */
const REACH = 14;
const wordsBetween = (said: string, a: number, b: number) => words(said.slice(a, b)).length;

type Token = { kind: 'name'; name: Name; at: number; end: number } | { kind: 'figure'; figure: Figure; at: number; end: number };

/** Which name each figure of a stretch belongs to: "A 1, B 2", "1 in A, 2 in B", "A, B and C: 1, 2 and 3", "A and B, 1 each". */
function owners(said: string, tokens: readonly Token[]): Map<Figure, { names: string[]; strong: boolean }> {
  const out = new Map<Figure, { names: string[]; strong: boolean }>();
  const names = tokens.flatMap((t) => (t.kind === 'name' ? [t.name] : []));
  const figures = tokens.flatMap((t) => (t.kind === 'figure' ? [t.figure] : []));
  if (!names.length || !figures.length) return out;
  const text = plain(said.slice(tokens[0].at, tokens.at(-1)!.end + 40));
  const between = (a: number, b: number) => plain(said.slice(a, b));
  const tie = (f: Figure, names: string[], strong = true) => out.set(f, { names, strong });
  const order = tokens.map((t) => (t.kind === 'name' ? 'n' : 'f')).join('');
  // All the names and then all the figures, or the other way round, one for each.
  if (names.length === figures.length && names.length > 1 && (/^n+f+$/u.test(order) || /^f+n+$/u.test(order))) {
    figures.forEach((f, i) => tie(f, [names[i].name]));
    return out;
  }
  if (/^(?:nf)+$/u.test(order) || (/^(?:fn)+$/u.test(order) && (names.length > 1 || !between(figures[0].end, names[0].at).includes(',')))) {
    figures.forEach((f, i) => tie(f, [names[i].name]));
    return out;
  }
  // Several names joined and one figure: all of them have it, or they add up to it. Only some words tell.
  if (figures.length === 1 && /^n+f$/u.test(order) && names.slice(1).every((n, i) => /^[\s,]*(?:y|e|and|&|,)?[\s,]*(?:(?:el|la|los|las|the|en|in) )*$/u.test(between(names[i].end, n.at)))) {
    tie(figures[0], names.map((n) => n.name), SHARED.test(text));
    return out;
  }
  const startsWithName = tokens[0].kind === 'name';
  tokens.forEach((t, i) => {
    if (t.kind !== 'figure') return;
    const [prev, next] = [tokens[i - 1], tokens[i + 1]];
    const link = next?.kind === 'name' ? between(t.end, next.at) : null;
    const right = link !== null && !/[,:]/u.test(link) && words(link).every((w) => LINKS.has(w.w)) && words(link).length <= 3;
    const left = prev?.kind === 'name';
    if (left && (!right || startsWithName)) tie(t.figure, [prev.name.name]);
    else if (right && next?.kind === 'name') tie(t.figure, [next.name.name]);
    else if (prev?.kind === 'figure' && out.has(prev.figure)) {
      // A second figure of the same name: the other column of its row, or something said again.
      const before = out.get(prev.figure)!;
      if (tokens.slice(0, i).some((x) => x.kind === 'name' && before.names.includes(x.name.name))) tie(t.figure, before.names, before.strong);
    }
  });
  return out;
}

/**
 * Everything the voice says about the figures of a chart or a table, each with the words it was said with.
 * Statuses of single facts are worked out from this list, and so is the warning a teacher reads.
 */
export function hear(facts: readonly Fact[], said: string, language: DescriptionLanguage, captions: readonly CaptionCue[] = []): Heard[] {
  const cells = cellsOf(facts, language);
  if (!cells.length || !said.trim()) return [];
  const text = said.normalize('NFC');
  const figures = figuresIn(text, language);
  const title = facts.find((f) => f.kind === 'title')?.label ?? '';
  const about = words(`${title} ${facts.find((f) => f.id === 'table')?.label ?? ''}`).filter((w) => w.w.length > 2 && !FUNCTION.has(w.w));
  const { names, used } = namesIn(text, cells.flatMap((c) => [{ name: c.label, type: 'label' as const }, ...(c.series ? [{ name: c.series, type: 'series' as const }] : [])]), figures, language);
  const labels = names.filter((n) => n.type === 'label');
  const columns = names.filter((n) => n.type === 'series');
  const shownYears = new Set(words(facts.map((f) => f.label).join(' ')).map((w) => w.w));
  const ties: Array<Tie & { cells: Cell[] }> = [];
  const relations: Heard[] = [];
  const secondOf = clockOf(said, captions);

  for (const s of sentencesOf(text)) {
    const low = plain(text.slice(s.at, s.end));
    const here = <T extends Span>(list: readonly T[]) => list.filter((x) => x.at >= s.at && x.end <= s.end);
    const own = here(labels);
    let nums = here(figures).filter((f) => !used.has(f));
    // Something asked, imagined or of another time says nothing about this chart.
    const otherYear = nums.some((f) => !f.unit && /^(?:18|19|20)\d\d$/u.test(f.text) && !shownYears.has(f.text));
    const unsure = /\?\s*$/u.test(low) || /¿/u.test(low) || UNREAL.test(low) || ELSEWHERE.test(low) || otherYear || TOTAL.test(low);
    // "25, perdón, 52": the first one was never said. A name said again does not bring it back.
    nums = nums.filter((f, i) => {
      const next = nums[i + 1];
      return !(next && CORRECTS.test(plain(text.slice(f.end, next.at))));
    });
    const quote = { at: s.at, end: s.end };
    const relative = new Set<Figure>();
    for (const f of nums) if (isRelative(text, s, f)) relative.add(f);
    if (!unsure) relations.push(...compared(text, s, own, columns, nums.filter((f) => relative.has(f)), cells, facts, about, language).map((r) => ({ ...r, quote: quoteOf(text, quote), at: secondOf(r.place) })).map(({ place: _, ...r }) => r));
    nums = nums.filter((f) => !relative.has(f));

    // Only figures that could be of this chart take part, so "in 5 minutes" does not come between a name and its litres.
    const fits = (f: Figure, c: Cell): 'yes' | 'maybe' | 'no' => {
      if (f.unit) {
        if (c.unit) return sameUnit(f.unit, c.unit) ? 'yes' : 'no';
        return [...about, ...words(c.label), ...words(c.series ?? '')].some((w) => unitAt(w.w).unit === f.unit) ? 'yes' : 'no';
      }
      if (!f.noun) return 'yes';
      if (names.some((n) => n.at >= f.end && n.at <= f.end + 4)) return 'yes';
      if (c.unit) return unitAt(f.noun).unit === c.unit ? 'yes' : 'maybe';
      return [...about, ...words(c.series ?? '')].some((w) => sameWord(w.w, f.noun)) ? 'yes' : 'maybe';
    };
    const usable = nums.filter((f) => cells.some((c) => fits(f, c) !== 'no') && !/^(?:18|19|20)\d\d$/u.test(f.text));
    if (!own.length) {
      if (!unsure) relations.push(...path(text, s, usable, cells, about, fits, quote, language).map((p) => ({ ...p, at: secondOf(usable[0]?.at ?? s.at) })));
      continue;
    }
    // Without full stops a "sentence" can be a whole minute: what is far apart is cut.
    const line: Token[] = [...own.map((name) => ({ kind: 'name' as const, name, at: name.at, end: name.end })), ...usable.map((figure) => ({ kind: 'figure' as const, figure, at: figure.at, end: figure.end }))].sort((a, b) => a.at - b.at);
    const runs: Token[][] = [];
    for (const t of line) {
      const last = runs.at(-1)?.at(-1);
      if (last && wordsBetween(text, last.end, t.at) <= REACH) runs.at(-1)!.push(t);
      else runs.push([t]);
    }
    for (const run of runs) {
      const whose = owners(text, run);
      const column = columnOf(text, here(columns), run);
      for (const [figure, { names: who, strong }] of whose) {
        for (const label of who) {
          const series = column(figure);
          const mine = cells.filter((c) => c.label === label);
          let possible = mine.filter((c) => (!series || !mine.some((x) => x.series === series) || c.series === series) && fits(figure, c) !== 'no');
          const named = possible.length === 1;
          if (!possible.length) continue;
          let sure = strong && !unsure && named && fits(figure, possible[0]) === 'yes';
          // A row told in its order, without the names of its columns.
          if (!named) {
            const told = [...whose].filter(([, o]) => o.names.length === 1 && o.names[0] === label).map(([f]) => f);
            if (told.length === mine.length && told.every((f, i) => sameValue(f.value, mine[i]))) {
              possible = [mine[told.indexOf(figure)]];
              sure = strong && !unsure;
            }
          }
          const start = run.find((t) => t.kind === 'figure' && t.figure === figure)!.at;
          const back = Math.max(s.at, ...run.filter((t) => t.end <= start).map((t) => (t.kind === 'figure' ? t.end : t.at)));
          const lead = plain(text.slice(back, start)).replace(/['’]/gu, '').replace(NOT_A_NO, ' ');
          const denied = NEGATION.test(lead) && !/\b(?:sino|but)\b/u.test(lead) && !/,\s*no,\s*$/u.test(lead) && !UNDER.test(lead) && !OVER.test(lead);
          // "It is not the shower that uses 45": who knows of what.
          const before = plain(text.slice(s.at, back)).replace(/['’]/gu, '').replace(NOT_A_NO, ' ').split(/[,;:]/u).at(-1) ?? '';
          if (run[0].at >= back && NEGATION.test(before)) sure = false;
          ties.push({ figure, label, ...(series && { series }), strong: sure, denied, quote, cells: possible });
        }
      }
    }
  }

  const out: Heard[] = [];
  for (const cell of cells) {
    const mine = ties.filter((t) => t.cells.includes(cell));
    if (!mine.length) continue;
    const read = mine.map((t) => ({ t, verdict: t.strong ? judge(text, t, cell) : ('unclear' as const) }));
    const right = read.filter((r) => r.verdict === 'same');
    const wrong = read.filter((r) => r.verdict === 'differs');
    // Said right and said otherwise, without taking either back: nobody can tell which one a listener keeps.
    const verdict = right.length && wrong.length ? 'unclear' : wrong.length ? 'differs' : right.length ? 'same' : 'unclear';
    const chosen = (wrong[0] ?? right[0] ?? read[0]).t;
    out.push({
      facts: [cell.fact],
      cell: cell.id,
      verdict,
      label: cell.series ? `${cell.label}, ${cell.series}` : cell.label,
      seen: cell.shown,
      heard: `${chosen.denied ? (language === 'es' ? 'no ' : 'not ') : ''}${readingOf(chosen.figure, cell, language)}`,
      quote: quoteOf(text, chosen.quote),
      at: secondOf(chosen.figure.at),
    });
  }
  // Two names and the figure between them: only once for each pair, and not when both figures are already told apart.
  for (const r of relations) {
    if (r.cell && out.some((h) => h.cell === r.cell)) continue;
    out.push(r);
  }
  return out;
}

const sameValue = (said: number, c: Cell) => sameNumber(said, c.value) || (c.scale > 1 && sameNumber(said, c.value * c.scale));

/** Whether what was said of a cell is what the cell has. A rounded figure is neither right nor wrong. */
function judge(said: string, t: Tie, c: Cell): 'same' | 'differs' | 'unclear' {
  const value = t.figure.value;
  const equal = sameValue(value, c);
  if (t.denied) return equal ? 'differs' : 'unclear';
  const before = plain(said.slice(Math.max(0, t.figure.at - 40), t.figure.at));
  if (equal) return OVER.test(before) || UNDER.test(before) ? 'unclear' : 'same';
  const real = c.scale > 1 && Math.abs(value) > 20 * Math.abs(c.value) ? c.value * c.scale : c.value;
  if (OVER.test(before)) return value < real ? 'unclear' : 'differs';
  if (UNDER.test(before)) return value > real ? 'unclear' : 'differs';
  if (ABOUT.test(before)) return Math.abs(value - real) <= 0.15 * Math.abs(real) ? 'unclear' : 'differs';
  // 51,4 said as "fifty-one".
  if (Number.isInteger(value) && !Number.isInteger(real) && Math.abs(value - real) < 1) return 'unclear';
  return 'differs';
}

/** The figure as heard, with the unit it was given; without one, the unit it would have. */
function readingOf(f: Figure, c: Cell, language: DescriptionLanguage): string {
  const unit = /^\p{L}/u.test(c.unit) || c.unit ? c.shown.replace(/^[^\p{L}%€$°]*/u, '').trim() : '';
  if (language === 'en' && /^[€$]/u.test(c.shown)) return `${c.shown[0]}${formatNumber(f.value, language)}`;
  return `${formatNumber(f.value, language)}${unit ? `${language === 'en' && unit === '%' ? '' : ' '}${unit}` : ''}`;
}

const quoteOf = (said: string, s: Span) => {
  const text = said.slice(s.at, s.end).replace(/\s+/gu, ' ').trim();
  return text.length > 220 ? `${text.slice(0, 217).trimEnd()}…` : text;
};

/** The second at which a place of the text is said, as near as the captions tell. */
function clockOf(said: string, captions: readonly CaptionCue[]): (place: number) => number | undefined {
  const marks: Array<{ from: number; start: number }> = [];
  let from = 0;
  for (const c of captions) {
    marks.push({ from, start: c.start });
    from += c.text.length + 1;
  }
  return (place) => (captions.length && said.length ? marks.filter((m) => m.from <= place).at(-1)?.start : undefined);
}

/** The series a figure is said of: beside it, before it, or once for the whole sentence. */
function columnOf(said: string, columns: readonly Name[], run: readonly Token[]): (f: Figure) => string | undefined {
  const figures = run.flatMap((t) => (t.kind === 'figure' ? [t.figure] : []));
  const [first, last] = [run[0].at, run.at(-1)!.end];
  const inside = columns.filter((c) => c.end >= first && c.at <= last + 40);
  const merged = [...inside.map((c) => ({ c, at: c.at })), ...figures.map((f) => ({ f, at: f.at }))].sort((a, b) => a.at - b.at);
  const order = merged.map((m) => ('c' in m ? 's' : 'f')).join('');
  if (/^(?:sf)+$/u.test(order) || /^(?:fs)+$/u.test(order) || (inside.length === figures.length && (/^s+f+$/u.test(order) || /^f+s+$/u.test(order)))) return (f) => inside[figures.indexOf(f)]?.name;
  return (f) => {
    const next = inside.find((c) => c.at >= f.end);
    const link = next ? plain(said.slice(f.end, next.at)) : null;
    const before = [...columns].reverse().find((c) => c.end <= f.at);
    if (next && link !== null && !/[,:]/u.test(link) && words(link).every((w) => LINKS.has(w.w)) && (!before || order.startsWith('f'))) return next.name;
    return before?.name;
  };
}

// ------------------------------------------------------------------ comparisons

/** "6 más que", "baja 32 litros", "una diferencia de 5": how far apart, not how much. */
function isRelative(said: string, s: Span, f: Figure): boolean {
  const after = plain(said.slice(f.end, Math.min(s.end, f.end + 40)));
  const before = plain(said.slice(Math.max(s.at, f.at - 40), f.at));
  if (/^\s*(?:\p{L}+\s+)?(?:mas|menos|more|less|fewer|higher|lower)\b(?!\s+(?:o menos|or less))/u.test(after) && !/^\s*(?:y|e|and)\b/u.test(after)) return true;
  if (/^\s*(?:de|of)\s+(?:diferencia|difference|mas|menos)\b/u.test(after) || /^\s*(?:veces|times)\b/u.test(after)) return true;
  if (/\b(?:diferencia|difference)\s+(?:es |is |hay )?(?:de|of)?\s*(?:un |unos |unas )?$/u.test(before)) return true;
  const verb = new RegExp(`(?:${UP.source}|${DOWN.source}|\\bahorr\\p{L}+|\\bsav(?:e|es|ed|ing)\\b)\\s*(?:en |by |un |una |unos |unas )*$`, 'u');
  return f.unit === 'pt' || verb.test(before);
}

type Placed = Omit<Heard, 'quote' | 'at'> & { place: number };

/** A comparison between two names of the screen, or between the only two there are: how much and in which direction. */
function compared(said: string, s: Span, labels: readonly Name[], columns: readonly Name[], figures: readonly Figure[], cells: readonly Cell[], facts: readonly Fact[], about: readonly Word[], language: DescriptionLanguage): Placed[] {
  const low = plain(said.slice(s.at, s.end));
  if (NEGATION.test(low.replace(NOT_A_NO, ' '))) return [];
  const mine = columns.filter((c) => c.at >= s.at && c.end <= s.end);
  const series = new Set(cells.map((c) => c.series));
  const cellOf = (label: string) => {
    const all = cells.filter((c) => c.label === label && (series.size < 2 || (mine.length === 1 && c.series === mine[0].name)));
    return all.length === 1 ? all[0] : undefined;
  };
  const out: Placed[] = [];
  const unique = [...new Map(labels.map((l) => [l.name, l])).values()];
  const pair = unique.length === 2 ? [cellOf(unique[0].name), cellOf(unique[1].name)] : [];
  const named = pair[0] !== undefined && pair[1] !== undefined && sameUnit(pair[0].unit, pair[1].unit);
  const only = unique.length === 0 && cells.length === 2 && series.size < 2 && topical(low, about) ? cells : null;
  const [a, b] = named ? (pair as Cell[]) : only ? [only[0], only[1]] : [undefined, undefined];
  if (!a || !b) return out;
  const change = facts.find((f) => f.kind === 'derived' && f.from && f.from.facts.length === 2 && f.from.facts.includes(a.fact) && f.from.facts.includes(b.fact));
  const place = named ? unique[0].at : s.at;
  const gap = Math.abs(a.value - b.value);
  const seen = `${a.label} ${a.shown}, ${b.label} ${b.shown}`;
  const entry = (verdict: Heard['verdict'], heard: string, at = place): Placed => ({ facts: change ? [change.id, a.fact, b.fact] : [a.fact, b.fact], cell: change ? change.id : `${a.id}~${b.id}`, verdict, label: `${a.label} / ${b.label}`, seen, heard, place: at, relation: true });
  // Which is more: only words that say so plainly, between the two names. "Más rápido que" can go either way.
  const middle = named ? plain(said.slice(unique[0].end, unique[1].at)) : '';
  const other = /\b(?:ahorr|sav|barat|cheap|mejor|better|rapid|fast|corto|short)/u.test(middle);
  const more = !other && /\b(?:mas (?:\p{L}+ )?que|mayor que|superior al?|por encima de(?:l)?|more (?:\p{L}+ )?than|higher than|greater than)\s*(?:el |la |los |las |en |the |in )*$/u.test(middle) && plainMeasure(middle, about, a);
  const less = !other && /\b(?:menos (?:\p{L}+ )?que|menor que|inferior al?|por debajo de(?:l)?|less (?:\p{L}+ )?than|lower than|fewer (?:\p{L}+ )?than)\s*(?:el |la |los |las |en |the |in )*$/u.test(middle) && plainMeasure(middle, about, a);
  const direction = more ? a.value > b.value : less ? a.value < b.value : only && UP.test(low) !== DOWN.test(low) && figures.length ? (UP.test(low) ? b.value > a.value : b.value < a.value) : null;
  if (direction === false) {
    const from = named ? said.slice(unique[0].at, unique[1].end) : said.slice(s.at, s.end);
    out.push(entry('differs', from.replace(/\s+/gu, ' ').trim()));
    return out;
  }
  for (const f of figures) {
    if (/^\s*(?:veces|times)\b/u.test(plain(said.slice(f.end)))) continue;
    const small = Math.min(a.value, b.value);
    const right = f.unit === '%' && a.unit !== '%'
      ? [a.value, b.value].some((base) => base !== 0 && Math.abs(Math.abs(f.value) - (100 * gap) / Math.abs(base)) <= 0.51)
      : (f.unit === '' || f.unit === 'pt' || f.unit === '%' ? a.unit === '%' || f.unit === '' : sameUnit(f.unit, a.unit))
        ? sameNumber(Math.abs(f.value), gap) || (a.unit === '%' && f.unit === '%' && small !== 0 && Math.abs(Math.abs(f.value) - (100 * gap) / small) <= 0.51)
        : null;
    if (right === null) continue;
    const text = said.slice(f.at, f.end).trim();
    if (right) out.push(entry('same', text, f.at));
    else if (named && direction === null) out.push(entry('unclear', text, f.at));
    else {
      const units = a.shown.replace(/^[^\p{L}%€$°]*/u, '').trim();
      out.push({ ...entry('differs', text, f.at), seen: `${seen} (${language === 'es' ? 'diferencia' : 'difference'} ${formatNumber(gap, language)}${units ? ` ${units}` : ''})` });
    }
    break;
  }
  if (direction === true && !out.length) out.push(entry('unclear', said.slice(place, s.end).trim().slice(0, 80)));
  return out;
}

/** "Gasta más que", "tarda más minutos que": a word in between has to be the unit or a word of the heading. */
function plainMeasure(middle: string, about: readonly Word[], c: Cell): boolean {
  const word = /\b(?:mas|menos|more|less|fewer) (\p{L}+) (?:que|than)\b/u.exec(middle)?.[1];
  return !word || unitAt(word).unit === c.unit && c.unit !== '' || about.some((w) => sameWord(w.w, word));
}

const topical = (low: string, about: readonly Word[]) => {
  const own = [...new Set(about.map((w) => w.w))];
  const heard = words(low).map((w) => w.w);
  return own.length > 0 && own.filter((w) => heard.some((h) => sameWord(w, h))).length >= 0.5 * own.length;
};

/** "Goes from 62 to 91", with no names: the order says which is which when there are two, or the first and the last. */
function path(said: string, s: Span, figures: readonly Figure[], cells: readonly Cell[], about: readonly Word[], fits: (f: Figure, c: Cell) => 'yes' | 'maybe' | 'no', quote: Span, language: DescriptionLanguage): Array<Omit<Heard, 'at'>> {
  if (figures.length !== 2 || cells.length < 2 || new Set(cells.map((c) => c.series)).size > 1) return [];
  const lead = figures.map((f) => plain(said.slice(Math.max(s.at, f.at - 14), f.at)));
  const from = lead.findIndex((l) => /\b(?:de|del|desde|desde el|desde los|from)\s+(?:un |una |el |los |las |the |a )?$/u.test(l));
  const to = lead.findIndex((l) => /\b(?:a|al|hasta|hasta el|hasta los|to)\s+(?:un |una |el |los |las |the |a )?$/u.test(l));
  if (from < 0 || to < 0 || from === to) return [];
  const ends = [cells[0], cells.at(-1)!];
  const told = [figures[from], figures[to]];
  if (!told.every((f, i) => fits(f, ends[i]) === 'yes')) return [];
  const low = plain(said.slice(s.at, s.end));
  if (NEGATION.test(low.replace(NOT_A_NO, ' '))) return [];
  const right = told.map((f, i) => sameValue(f.value, ends[i]));
  const topic = cells.length === 2 && topical(low, about);
  // A figure that agrees beside one that does not needs the heading to know that this chart is meant at all.
  if (!right.every(Boolean) && !topic) return [];
  if (right.every(Boolean) && UP.test(low) !== DOWN.test(low) && UP.test(low) !== ends[1].value > ends[0].value) return [];
  return ends.map((c, i) => ({ facts: [c.fact], cell: c.id, verdict: right[i] ? 'same' as const : 'differs' as const, label: c.label, seen: c.shown, heard: readingOf(told[i], c, language), quote: quoteOf(said, quote) }));
}

// ------------------------------------------------------------------ figures inside a sentence of the slide

/** Figures of a bullet, as units and values, and what is left of it without them. */
export function bulletOf(fact: Fact, language: DescriptionLanguage): { words: string; figures: Array<{ value: number; unit: string }> } {
  let rest = '';
  let from = 0;
  const figures = quantitiesAt(fact.label, language).map((q) => {
    const end = q.at + q.raw.length;
    const u = unitAt(fact.label.slice(end));
    rest += `${fact.label.slice(from, q.at)} `;
    from = end + u.length;
    return { value: q.value * largeUnit(q.unit), unit: u.unit };
  });
  return { words: rest + fact.label.slice(from), figures };
}

/** Compares the figures of a bullet with those said among its words, or right beside them. */
export function bulletHeard(want: ReadonlyArray<{ value: number; unit: string }>, said: string, span: Span & { inner: Span }, language: DescriptionLanguage): { verdict: Heard['verdict'] | 'absent'; heard: string; at: number } {
  const fits = (f: Figure, q: { unit: string }) => (q.unit ? (!f.unit && !f.noun) || sameUnit(f.unit, q.unit) : !f.unit);
  const far = (f: Figure) => (f.end <= span.inner.at ? wordsBetween(said, f.end, span.inner.at) : f.at >= span.inner.end ? wordsBetween(said, span.inner.end, f.at) : -1);
  const near = figuresIn(said, language).filter((f) => f.at >= span.at && f.end <= span.end && want.some((q) => fits(f, q))).sort((a, b) => far(a) - far(b));
  const inside = near.filter((f) => far(f) < 0);
  const own = inside.length >= want.length ? inside : near.slice(0, want.length);
  if (want.every((q) => own.some((f) => fits(f, q) && sameNumber(f.value, q.value)))) return { verdict: 'same', heard: own.map((f) => f.text).join(', '), at: own[0]?.at ?? span.at };
  // One figure on the slide, one in the voice, of the same thing: that is a difference and not something left out.
  const alike = own.filter((f) => want.some((q) => q.unit !== '' && sameUnit(f.unit, q.unit)));
  if (want.length === 1 && alike.length === 1) return { verdict: 'differs', heard: alike[0].text, at: alike[0].at };
  return { verdict: 'absent', heard: '', at: span.at };
}

export { clockOf, quoteOf };
