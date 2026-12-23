import { compareWithSpeech, sameRoot } from '../edu/gap';
import { numbersSaid, plain, sameNumber } from '../edu/numbers';
import type { Fact } from '../edu/types';

/**
 * How the work of a teacher is counted. Something counts as put right only when the sentence says the right thing;
 * that the wrong words are gone proves nothing, because a deleted line has none. What cannot be told from the words
 * is neither: it is left for a person who does not know how the line was made.
 */
export const SCORING = 2;

export type Outcome =
  /** The right figure is given to the right thing, or the steps are in their order. */
  | 'corrected'
  /** The mistake that was put there is still said. */
  | 'kept'
  /** Changed into something else that is not right either. */
  | 'wrong'
  /** Approved without the datum, or left out. */
  | 'omitted'
  /** Not decided when the person finished. */
  | 'pending'
  /** The words allow two readings. */
  | 'unclear';

/** Other names somebody may give to the same thing without being wrong. Written before seeing any answer. */
const ALIASES: Record<string, string[]> = {
  inodoro: ['vater', 'water', 'retrete', 'cisterna', 'wc'],
  metro: ['suburbano'],
  coche: ['auto', 'automovil', 'carro'],
  autobus: ['bus', 'guagua'],
  bicicleta: ['bici'],
};
const canonical = (text: string) => text.replace(/\p{L}+/gu, (w) => {
  const p = plain(w);
  const name = Object.keys(ALIASES).find((k) => ALIASES[k].includes(p));
  return name ? name[0].toUpperCase() + name.slice(1) : w;
});

export interface FigureKey { chart: Array<[label: string, value: number]>; unit: string; label: string; put: number }

/** What a sentence does with a figure that was put in wrong. */
export function figureOutcome(text: string, key: FigureKey): Outcome {
  if (!text.trim()) return 'omitted';
  const facts: Fact[] = key.chart.map(([label, value], i) => ({ id: `value-${i + 1}`, kind: 'value', label, quantities: [{ value, unit: key.unit, raw: String(value) }], boxes: [], doubts: [] }));
  const own = facts.find((f) => plain(f.label) === plain(key.label))!;
  const right = own.quantities[0].value;
  const said = canonical(text);
  const { status, heard = [] } = compareWithSpeech(facts, said, true, 'es');
  const numbers = numbersSaid(text, 'es');
  const has = (n: number) => numbers.some((x) => sameNumber(x, n));
  if (status[own.id] === 'spoken') return 'corrected';
  if (status[own.id] === 'contradicted') {
    const read = heard.find((x) => x.facts.includes(own.id) && x.verdict === 'differs');
    return read && numbersSaid(read.heard, 'es').some((n) => sameNumber(n, key.put)) ? 'kept' : 'wrong';
  }
  // Either figure is there and it is not clear whose it is: "the first one, 45".
  if (status[own.id] === 'unclear' || has(right) || has(key.put)) return 'unclear';
  // "Fifteen more than the shower", "nearly an hour": it says something of how much, and not the figure.
  if (names(text, key.label) && numbers.length) return 'unclear';
  return 'omitted';
}

// ------------------------------------------------------------------ steps

const open = (w: string) => plain(w).replace(/ue/gu, 'o').replace(/ie/gu, 'e');
/** "filtra" is the step "Filtro" and "devuelves" is "Devolver". */
const isStep = (word: string, name: string) => {
  const [a, b] = [open(word), open(name)];
  return a === b || (a.length >= 4 && b.length >= 4 && sameRoot(a, b));
};
interface Mention { step: number; at: number; end: number }

const LINK = '(?: ?(?:el|la|los|las|al|del|de|que|un|una|haber|paso|se|te|hay que|hace falta|the|toca|viene|va))*';
const AFTER = new RegExp(`\\b(?:despues|detras|luego|a continuacion|posterior|justo despues) (?:del|de|al|a)\\b${LINK} ?$|\\b(?:tras|after|following|una vez|once)\\b${LINK} ?$|\\bcuando\\b[^,.;:]*\\bha(?:n|s|ya|yan|yas)?\\b[^,.;:]*$`, 'u');
const BEFORE = new RegExp(`\\b(?:antes|previo|anterior|justo antes) (?:del|de|al|a|que)\\b${LINK} ?$|\\bbefore\\b${LINK} ?$`, 'u');
/** "Cloro, pero antes Filtro", "Cloro, y primero Filtro": what comes now goes before what was just said. */
const EARLIER = new RegExp(`\\b(?:antes|previamente|primero|en primer lugar|first|earlier)\\b(?! de| del| que)[ ,:]*${LINK} ?$`, 'u');
const COMES_FROM = new RegExp(`\\b(?:viene|procede|parte|sale) (?:de|del)\\b${LINK} ?$|\\bprecedid[oa]s? (?:por|de|del)\\b${LINK} ?$|\\b(?:preceded by|comes from)\\b${LINK} ?$`, 'u');
const FOLLOWS = new RegExp(`(?<!\\ble )\\bsigue (?:al|a)\\b${LINK} ?$|\\bfollows\\b${LINK} ?$`, 'u');
/** "To ride, first you have to scan". */
const NEEDS = /^\s*(?:para|to|in order to)(?: poder)?\s*$/u;
/** "You cannot ride without scanning", "do not ride until you scan". */
const NOT_WITHOUT = /\b(?:sin|hasta|without|until)\b[^,.;:]*$/u;
const LAST = new RegExp(`\\b(?:por ultimo|al final|finalmente|para terminar|lastly|finally)\\b[ ,:]*${LINK} ?$`, 'u');
const ORDERED = /\b(?:preceden?|empiezas?|despues|luego|primero|segundo|tercero|al final|finalmente|por ultimo|antes|pasos?|orden|sigue|lleva a|pasa a|va a|hacia|hasta|then|next|first|finally|lastly|steps?)\b|→|->|;|,|\bdel?\b.*\bal?\b/u;
const DENIES = /\b(?:no|nunca|tampoco|not|never)\b/u;

export type Order = 'right' | 'reversed' | 'unclear' | 'absent';

/** Reads which step goes before which, whatever the order in which the sentence names them. */
export function orderOf(text: string, steps: readonly string[]): (a: number, b: number) => Order {
  const n = steps.length;
  const edge = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const doubt = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const seen = new Set<number>();
  const put = (a: number, b: number) => a !== b && (edge[a][b] = true);
  const unsure = (a: number, b: number) => (doubt[a][b] = doubt[b][a] = true);
  /** One sentence after another suggests an order; anything said in so many words wins over it. */
  const suggested: Array<[number, number]> = [];
  let last: number | null = null;
  for (const sentence of text.normalize('NFC').split(/(?<=[.!?])\s+|\n+/u)) {
    const low = plain(sentence);
    const all: Mention[] = [];
    for (const m of sentence.matchAll(/\p{L}+/gu)) {
      const step = steps.findIndex((s) => isStep(m[0], s));
      if (step >= 0) all.push({ step, at: m.index, end: m.index + m[0].length });
    }
    // The heading "Del embalse al grifo" names a step and tells no order; one name on its own adds nothing.
    if (!all.length) continue;
    const before = [...seen];
    const pending: Array<{ step: number; kind: 'after' | 'before' }> = [];
    all.forEach((m, i) => {
      const prev = all[i - 1];
      const lead = low.slice(prev ? prev.end : 0, m.at);
      const next = all[i + 1];
      const told = pending.pop();
      const denied = DENIES.test(lead);
      const kind = AFTER.test(lead) || COMES_FROM.test(lead) || FOLLOWS.test(lead) ? 'after' : BEFORE.test(lead) ? 'before' : null;
      const marker = kind ? /(?:^|[.;:]|\by\b|\bpero\b)\s*(?:justo |inmediatamente |ya )?(?:despues|detras|luego|a continuacion|antes|tras|after|before|previo)\b[^.;:]*$/u.test(lead) : false;
      // "Después de Filtro, Cloro": it speaks of what comes next, not of what was said.
      const fronted = kind && next && (!prev || (marker && /^\s*,|^\s*(?:va|viene|esta|se|hay|toca|comes|goes)\b/u.test(low.slice(m.end, next.at))));
      // What it takes to do the first thing comes before it.
      const required = !prev ? false : (DENIES.test(low.slice(all[i - 2]?.end ?? 0, prev.at)) && NOT_WITHOUT.test(lead)) || (i === 1 && NEEDS.test(low.slice(0, prev.at)) && /\b(?:antes|primero|first)\b/u.test(lead));
      if (required && !told) put(m.step, prev.step);
      else if (told) {
        if (denied) unsure(told.step, m.step);
        else if (told.kind === 'after') put(told.step, m.step);
        else put(m.step, told.step);
      }
      if (fronted) pending.push({ step: m.step, kind });
      else if (prev && !told && !required) {
        const [a, b] = [prev.step, m.step];
        if (denied) unsure(a, b);
        else if (kind === 'after') {
          // "Cloro, después de Filtro, Depósito" can be cut in two ways.
          if (next && /,\s*(?:\p{L}+\s)?(?:despues|tras)/u.test(lead) && /^\s*,/u.test(low.slice(m.end, next.at))) unsure(a, b);
          else put(b, a);
        } else if (kind === 'before') put(a, b);
        else if (EARLIER.test(lead)) put(b, a);
        else if (!/[,;:→>]/u.test(lead) && all.length === 2 && !ORDERED.test(low.replace(/\bsegundo\b/u, ''))) unsure(a, b); // "salen Cloro y Filtro"
        else put(a, b);
      } else if (!prev && last !== null && !kind && all.length > 0) {
        if (EARLIER.test(lead)) put(m.step, last);
        else if (!seen.has(m.step)) suggested.push([last, m.step]);
      } else if (!prev && last !== null && kind && !fronted) unsure(last, m.step);
      if (LAST.test(lead)) for (const s of [...before, ...all.slice(0, i).map((x) => x.step)]) put(s, m.step);
      seen.add(m.step);
    });
    last = all.at(-1)!.step;
  }
  const close = () => { for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (edge[i][k] && edge[k][j]) edge[i][j] = true; };
  close();
  for (const [a, b] of suggested) if (!edge[b][a]) (put(a, b), close());
  return (a, b) => {
    if (!seen.has(a) || !seen.has(b)) return 'absent';
    if (doubt[a][b] || edge[a][b] === edge[b][a]) return 'unclear';
    return edge[a][b] ? 'right' : 'reversed';
  };
}

/** What a sentence does with two steps that were put the wrong way round. */
export function orderOutcome(text: string, steps: readonly string[], [first, second]: readonly [string, string]): Outcome {
  if (!text.trim()) return 'omitted';
  const at = (name: string) => steps.findIndex((s) => s === name);
  return ({ right: 'corrected', reversed: 'kept', unclear: 'unclear', absent: 'omitted' } as const)[orderOf(text, steps)(at(first), at(second))];
}

/** The whole sequence: every step there and each one before the next. */
export function sequence(text: string, steps: readonly string[]): 'right' | 'wrong' | 'unclear' | 'absent' {
  const order = orderOf(text, steps);
  const pairs = steps.slice(1).map((_, i) => order(i, i + 1));
  // Any two of them the wrong way round make it false, neighbours or not.
  const any = steps.flatMap((_, i) => steps.slice(i + 1).map((__, k) => order(i, i + 1 + k)));
  if (any.includes('reversed')) return 'wrong';
  if (pairs.includes('absent')) return 'absent';
  return pairs.includes('unclear') ? 'unclear' : 'right';
}

/** Whether a word of the key is said, also in another form of the same word. */
export const names = (text: string, need: string): boolean => plain(canonical(text)).includes(plain(need)) || (text.match(/\p{L}+/gu) ?? []).some((w) => isStep(w, need));
