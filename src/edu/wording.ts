import type { DescriptionLanguage } from '../core/types';
import { parseTex, sayTex } from './formula';
import { sameRoot } from './gap';
import { isNumberWord, plain } from './numbers';
import type { Fact, FrameReading, IssueCode } from './types';

/**
 * Checks the words of a line, not its figures. "It is safe" and "it is not safe" share every number and nearly
 * every letter. The line is cut into short parts; each has to be backed by one sentence of the screen, saying the
 * same about the same thing. What cannot be found there is not called false: it is handed to a person.
 */
export interface WordingIssue {
  code: Extract<IssueCode, 'not-on-screen' | 'negation-mismatch' | 'wording-mismatch' | 'mixed-lines' | 'roles-swapped' | 'direction-contradiction'>;
  excerpt: string;
  expected?: string;
}
type Add = (issue: WordingIssue) => void;

const set = (s: string) => new Set(s.split(/\s+/u).filter(Boolean));
/** Words that hold a sentence together. */
const FUNCTION = set(`el la los las lo un una uno unos unas de del al a ante con contra desde en entre hacia hasta para por segun sobre tras y e o u ni que quien cual cuales cuyo cuya como cuando donde si se su sus le les me nos os mi tu yo ella ello ellos ellas este esta esto estos estas ese esa eso esos esas aquel aquella
  es son era eran fue fueron ser sido siendo sera seran esta estan estaba estaban estar ha han haber habia hay hubo muy mas menos tan tanto tambien ademas asi pero sino aunque porque pues ya aun cada otro otra otros otras mismo misma ambos ambas no lee leer podido salvo excepto unless except
  the an of to in on at by for from with into onto and or nor but as if than then that this these those it its is are was were be been being there here which who whose what when where while also so such very too both other another same do does did has have had not they them their we our you your more less much could he she his her one ones i`);
/** Words used to tell what a screen shows, whoever writes the line. They state nothing about the subject. */
const TELLING = set(`muestra muestran mostrar mostrando aparece aparecen aparecer ve ven vemos ver veis observa observan pantalla diapositiva imagen figura titulo titulado titulada subtitulo texto pone dice indica indican explica presenta presentan compara comparan incluye incluyen lista listado enumera enumeran punto puntos apartado apartados frase linea lineas llama llamado llamada llamados llamadas denomina siguiente siguientes anterior ahora luego despues primero primera segundo segunda ultimo ultima finalmente final izquierda derecha arriba abajo centro lado parte resto respectivamente decir ejemplo caso tipo tipos nuevo nueva cambia cambian cambio antes sigue siguen queda quedan pregunta respuesta opcion opciones nota resumen trata paso pasos tiene tienen general escrito escritos escrita escritas aproximadamente persona hace hacen sirve sirven
  shows show shown showing appears appear see seen screen slide picture image figure title titled text says say reads states indicates explains presents compares compare includes include list lists listed point points line lines called named next previous now first second last finally left right top bottom centre center side part rest respectively example case type types new changes change before after question answer option options note summary step steps read written kind order general approximately speaker person back`);
/** The same for charts, tables, programs and diagrams, where the relations themselves are checked elsewhere. */
const TELLING_DATA = set(`grafico grafica graficos barra barras columna columnas fila filas tabla eje ejes valor valores serie series dato datos cifra cifras categoria categorias elemento elementos vertical verticales horizontal horizontales diagrama esquema caja cajas flecha flechas nodo nodos ciclo codigo programa formula ecuacion total media tarda tardan tiempo diferencia mayor mayores menor menores alto alta altos altas bajo baja bajos bajas maximo maxima minimo minima sube suben subio subida baja bajan bajo bajada aumenta aumentan aumento crece crecen crecio crecimiento disminuye disminuyen cae caen cayo caida desciende descienden reduce reducen supera superan llega llegan alcanza alcanzan pasa pasan va van tiene tienen usa usan utiliza cuesta cuestan admite admiten obtiene obtienen registra registran representa representan supone suponen corresponde frente respecto comparado mitad doble triple tercio cuarto tercera cuarta quinta decima veces relativo relativos terminos porcentual porcentuales ciento igual convierte sustituye reemplaza anade elimina desaparece vuelve lleva empieza termina condicion bucle distinto python java javascript sql larga corta largo corto define consola interfaz sectores multiplicado multiplicada dividido cuadrado cubo raiz pp cero superior inferior encima debajo proporcion diez cuatro cinco tres dos ano anos mes meses
  chart graph bar bars column columns row rows table axis axes value values series data figure figures category categories item items element elements vertical horizontal diagram box boxes arrow arrows node nodes cycle code program formula equation total average takes time difference higher highest lower lowest greater greatest larger largest smaller smallest longest shortest maximum minimum rises rise rose increases increase increased grows grew growth falls fall fell decreases decrease decreased drops drop dropped declines reaches reach goes go has uses use costs cost gets stands represents accounts half double doubles twice triple third quarter fifth tenth times relative percentage percent equal becomes turns replaces adds removes starts ends condition loop different gone console interface define defines derived edit join path pie plus minus squared cubed square root equals pp zero above below exceeds year years month months`);

/** Words the app may write by itself, in any kind of scene. A test keeps this in step with the files that write lines. */
export const isOwnWord = (w: string) => FUNCTION.has(w) || TELLING.has(w) || TELLING_DATA.has(w) || NOT.test(w) || isNumberWord(w) || TREND.test(w) || w.length < 2;

const TREND = /^(?:sub|baj|aument|crec|disminu|desciend|descend|cay|cae|reduj|reduc|increment|alcanz|lleg|super|ris|rose|fall|fell|grow|grew|increas|decreas|drop|reach|exceed)/u;

/** Small words that change what a sentence claims. Two of the same group cannot stand for each other. */
interface Group { name: string; values: Array<[string, RegExp]>; strict: ReadonlySet<string>; keep: ReadonlySet<string> }
const GROUPS: Group[] = [
  { name: 'who', strict: set('all most few none'), keep: set('some few most'), values: [
    ['most', /\b(?:(?:la )?mayoria|casi tod[oa]s|(?:the )?majority|most(?= of| \p{L}+s\b)|nearly all|almost all)\b/gu],
    ['few', /\b(?:(?:la )?minoria|poc[oa]s|(?:the )?minority|few)\b/gu],
    ['none', /\b(?:ningun[oa]?s?|nadie|nobody|none|no one)\b/gu],
    ['all', /\b(?:tod[oa]s|tod[oa] (?:el|la)|cada|cualquier[a]?|all|every|each|any)\b/gu],
    ['some', /\b(?:algun[oa]?s?|vari[oa]s|some|several)\b/gu]] },
  { name: 'only', strict: set('only'), keep: set('only'), values: [['only', /(?<!\bno )(?<!\bnot )\b(?:solo|solamente|unicamente|exclusivamente|only|solely)\b/gu]] },
  { name: 'often', strict: set('always sometimes'), keep: set('sometimes'), values: [
    ['always', /\b(?:siempre|always)\b/gu], ['sometimes', /\b(?:a veces|en ocasiones|ocasionalmente|sometimes|occasionally)\b/gu]] },
  { name: 'duty', strict: set('must forbidden'), keep: set('may'), values: [
    ['must', /(?<!\bse )\b(?:debe|deben|debemos|debera|deberan)\b|\bse deben?(?! a(?:l|\b))|\b(?:hay que|tienen? que|obligatori[oa]s?|es (?:necesario|preciso)|must|has to|have to|mandatory|compulsory)\b/gu],
    ['forbidden', /\b(?:prohibid[oa]s?|prohibe|forbidden|banned|prohibited)\b/gu],
    ['may', /\b(?:puede|pueden|podra|podran|opcional(?:es)?|voluntari[oa]s?|permitid[oa]s?|may|might|can|optional|voluntary|allowed|permitted)\b/gu]] },
  { name: 'bound', strict: set('min max above below'), keep: set(''), values: [
    ['max', /\b(?:maxim[oa]s?|como maximo|no mas de|hasta (?=\d)|at most|up to|maximum|no more than)\b/gu],
    ['min', /\b(?:minim[oa]s?|como minimo|al menos|por lo menos|at least|minimum|no less than)\b/gu],
    ['above', /\b(?:mas de(?= [\d#]| la mitad)|superior(?:es)? a|por encima de|more than(?= [\d#]| half)|over(?= [\d#]| half)|above(?= [\d#]))/gu],
    ['below', /\b(?:menos de(?= [\d#]| la mitad)|inferior(?:es)? a|por debajo de|less than(?= [\d#]| half)|under(?= [\d#]| half)|below(?= [\d#])|fewer than(?= [\d#]))/gu]] },
];
/** Everyday words that can stand for each other. Only general ones: the terms of a subject are never exchanged. */
const ALIKE: RegExp[] = [
  /^(?:guard|almacen|stor(?:e|ing)|sav(?:e|ing))/u, /^(?:caus|provoc|produc|origin(?:a|o)|ocasion)/u, /^(?:us(?:a|o|e|an|ar|ado|ada|es|ed|ing)?$|utiliz|emple(?:a|o)|utilis)/u,
  /^(?:envi(?:a|o|e)|mand(?:a|o)|transmit|send|sent$)/u, /^(?:pid|ped(?:ir|ido|ida)|solicit|request)/u, /^(?:sub(?:e|i|o|a)|aument|crec|increment|elev(?:a|o)|rais|ris(?:e|ing)|rose$|increas|grow|grew$)/u,
  /^(?:baj(?:a|o|e)|reduc|reduj|reduz|disminu|desciend|descend|cae|cay|fall|fell$|decreas|drop|lower)/u, /^(?:permit|admit|allow)/u, /^(?:empez|empiez|comenz|comienz|inici(?:a|o)|start|beg[aiu]n)/u,
  /^(?:termin(?:a|o)|acab(?:a|o)|finaliz|concluy|end(?:s|ed)?$|finish)/u, /^(?:obten|obtien|obtuv|consig|consegu|logr|obtain|achiev|get(?:s)?$|got$)/u, /^(?:elimin|borr(?:a|o)|suprim|remov|delet)/u,
  /^(?:alumn|estudiante|student|pupil)/u, /^(?:profesor|docente|teacher|lecturer)/u, /^(?:ordenador|computador|computer)/u, /^(?:mejor(?:a|o)|improv)/u, /^(?:necesari|necesit|requier|requer|require|need|necessary)/u,
  /^(?:mostr|muestr|enseñ|ensen|show|display)/u, /^(?:rapid|veloz|fast|quick)/u, /^(?:construy|construi|constru|build|built)/u, /^(?:ayud|facilit|help)/u,
];
/** Pairs that say the opposite, cut to their roots. They only make the warning clearer: an unknown word is one anyway. */
const CONTRARY: Array<[RegExp, RegExp]> = [
  [/^(?:sub|aument|crec|increment|elev|rais|ris|increas|grow)/u, /^(?:baj|disminu|decrec|reduc|reduj|desc|cae|fall|decreas|drop|lower)/u],
  [/^(?:confirm|acept|accept|apr[ou]?[bv]|approv)/u, /^(?:rechaz|refut|reject|den[iy]|suspend)/u],
  [/^(?:mejor|improv|better)/u, /^(?:empeor|peor|wors)/u],
  [/^(?:activ|encend|enabl|abiert|abr|open)/u, /^(?:desactiv|apag|disabl|cerr|clos)/u],
  [/^(?:empez|empiez|comenz|comienz|inici|start|beg)/u, /^(?:termin|acab|finaliz|end|finish)/u],
  [/^(?:rapid|fast|quick)/u, /^(?:lent|slow)/u],
  [/^(?:positiv)/u, /^(?:negativ)/u],
  [/^(?:public)/u, /^(?:privad|privat)/u],
  [/^(?:intern)/u, /^(?:extern)/u],
  [/^(?:alt[oa]s?$|high)/u, /^(?:baj[oa]s?$|low)/u],
  [/^(?:izquierd|left)/u, /^(?:derech|right)/u],
];
/** Of those, the ones that tell two things apart when the screen itself uses them. */
const PLACE = /^(?:izquierd|derech|arriba|abajo|anterior|siguiente|primer|segund|ultim|nuev|left|right|top|bottom|first|second|last|next|previous|new)/u;
const NOT = /^(?:no|nunca|jamas|tampoco|not|never|without|sin)$/u;
const COPULA = '(?:es|son|era|eran|fue|fueron|ser|sido|sera|seran|esta|estan|is|are|was|were|be|been|being)';
/** Turns who does and who receives around: "is caused by", "is due to". */
const TURNED = new RegExp(`\\b${COPULA} (?:\\p{L}+ )?\\p{L}+(?:ad[oa]s?|id[oa]s?|t[oa]s?|ch[oa]s?|ed|en|wn|ht|lt|de) (?:por|by)\\b|---- a(?:l|\\b)|\\bdebid[oa]s? a(?:l|\\b)|\\ba causa del?\\b|\\bse \\p{L}+ por\\b|\\b(?:sub|baj|aument|crec|disminuy|ca)(?:e|en|a|an|io|o|ieron|aron|yo|yeron) por (?:el|la|los|las)\\b|\\b(?:due to|because of)\\b`, 'u');
const MORE = /\b(?:mas|mayor|mejor|more|higher|greater|better|larger|faster)\b.*\b(?:que|than)\b/u;
const LESS = /\b(?:menos|menor|peor|less|lower|worse|smaller|slower)\b.*\b(?:que|than)\b/u;
const WHEN: Array<[string, RegExp]> = [['before', /\b(?:antes de(?:l| que)?|before)\b/gu], ['after', /\b(?:despues de(?:l| que)?|tras|after)\b/gu]];

interface Word { w: string; raw: string; at: number }
interface Part { raw: string; low: string; words: Word[]; groups: Map<string, Set<string>>; denied: string[]; when: Array<[string, string]> }

const normal = (s: string) => plain(s).replace(/\bse deben? (?=a(?:l|\b))/gu, (m) => '-'.repeat(m.length - 1) + ' ').replace(/[’']/gu, "'").replace(/\bcan't|\bcannot\b/gu, 'can not').replace(/\bwon't\b/gu, 'will not').replace(/n't\b/gu, ' not');
const digit = (w: string) => /^\d/u.test(w);

function partOf(raw: string): Part {
  const low = normal(raw);
  const groups = new Map<string, Set<string>>();
  const taken: Array<[number, number]> = [];
  for (const g of GROUPS) for (const [value, pattern] of g.values) for (const m of low.matchAll(pattern)) {
    if (taken.some(([a, b]) => m.index < b && m.index + m[0].length > a)) continue;
    taken.push([m.index, m.index + m[0].length]);
    groups.set(g.name, (groups.get(g.name) ?? new Set()).add(value));
  }
  const words: Word[] = [];
  const denied: string[] = [];
  const all = [...low.matchAll(/[\p{L}\p{N}_]+(?:[.,]\d+)*/gu)];
  // The letters of the source are kept to tell "model A" from the preposition; both have the same length but for contractions.
  const capital = (m: RegExpMatchArray) => low.length === raw.length && /^\p{Lu}$/u.test(raw.slice(m.index, m.index! + m[0].length)) && m.index! > 0;
  all.forEach((m) => {
    if (taken.some(([a, b]) => m.index < b && m.index + m[0].length > a)) return;
    const w = m[0];
    if (!digit(w) && !capital(m) && (w.length < 2 || FUNCTION.has(w) || NOT.test(w))) return;
    words.push({ w, raw: low.length === raw.length ? raw.slice(m.index, m.index + w.length) : w, at: m.index });
  });
  all.forEach((m, i) => {
    if (!NOT.test(m[0]) || /^(?:no (?:solo|solamente|obstante|es mas que|son mas que|mas de)|not only|sin embargo|sin duda|no more than|no less than)\b/u.test(low.slice(m.index))) return;
    const next = words.find((x) => x.at > m.index);
    // Nothing between them but small words: "no se guardan", "is not safe".
    if (next && all.filter((x) => x.index > m.index && x.index < next.at).length <= 4) denied.push(next.w);
    else if (!next && i > 0) denied.push(words.at(-1)?.w ?? '');
  });
  const when = WHEN.flatMap(([value, pattern]) => [...low.matchAll(pattern)].map((m): [string, string] => [value, words.find((x) => x.at >= m.index + m[0].length && !digit(x.w))?.w ?? '']));
  return { raw, low, words, groups, denied: denied.filter(Boolean), when: when.filter(([, w]) => w) };
}

/** Two spellings of one word: "forma" and "formada", "clave" and "claves". */
function same(a: string, b: string): boolean {
  if (a === b) return true;
  if (digit(a) || digit(b)) return digit(a) && digit(b) && a.replace(',', '.') === b.replace(',', '.');
  const cut = (w: string) => w.replace(/(?:es|s)$/u, '').replace(/[aeo]n?$/u, '');
  return (cut(a).length > 1 && cut(a) === cut(b)) || sameRoot(a, b) || ALIKE.some((r) => r.test(a) && r.test(b));
}
const has = (words: readonly Word[], w: string) => words.some((x) => same(x.w, w));

const sentences = (s: string) => s.split(/(?<=[.!?…])\s+|\n+|;\s*/u).map((x) => x.trim()).filter(Boolean);
const pieces = (s: string) => s.split(/[;:()«»“”"→|]|,(?!\d)|\.(?!\d|\p{L})|\s[-–—]\s|\s(?:y|e|o|u|pero|mientras que|and|or|but|while)\s/u).map((x) => x.trim()).filter(Boolean);

/** "Is loose in the picture": one letter apart from a word the reader itself was not sure of. */
function misread(w: string, reading: Pick<FrameReading, 'phrases'>): boolean {
  return w.length >= 5 && reading.phrases.some((p) => p.conf < 90 && (plain(p.text).match(/[\p{L}\p{N}]+/gu) ?? []).some((x) => Math.abs(x.length - w.length) <= 1 && apart(x, w) <= 2));
}
function apart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}

export function checkWording(text: string, facts: readonly Fact[], reading: Pick<FrameReading, 'phrases'>, language: DescriptionLanguage, add: Add): void {
  const written = facts.filter((f) => f.kind !== 'structure' && f.kind !== 'derived' && f.label);
  const titles = facts.filter((f) => f.kind === 'title').map((f) => partOf(f.label));
  const prose = written.every((f) => f.kind === 'text' || f.kind === 'title') && !facts.some((f) => f.kind === 'structure');
  const sources = [
    ...written.flatMap((f) => [f.label, ...sentences(f.label)]),
    ...facts.filter((f) => f.from).map((f) => f.from!.operation),
    ...reading.phrases.map((p) => p.text),
    ...spokenFormulas(facts, language),
  ];
  // A sentence that goes on in the next line.
  reading.phrases.forEach((p, i) => {
    const next = reading.phrases[i + 1];
    if (next && (/:$/u.test(p.text) || (!/[.;!?]$/u.test(p.text) && /^[\p{Ll}\d(]/u.test(next.text)))) sources.push(`${p.text} ${next.text}`);
  });
  const seen = [...new Set(sources)].map(partOf);
  if (!seen.length) return;
  const lexicon = [...seen, ...facts.filter((f) => f.kind === 'structure' || f.series).map((f) => partOf(`${f.label} ${f.series ?? ''}`))].flatMap((s) => s.words);
  const everything = new Set((plain(sources.join(' ')).match(/[\p{L}\p{N}]+/gu) ?? []));

  const unknown: string[] = [];
  for (const sentence of sentences(text)) {
    const cut = pieces(sentence);
    // "RAM: fast memory": what is before the colon is what the rest is about.
    const [head, body] = /^([^:]{1,40}):\s+([^:]+)$/u.exec(sentence)?.slice(1).map((x) => pieces(x)) ?? [];
    if (prose && head?.length === 1 && body.length) cut.push(`${head[0]} ${body[0]}`);
    for (const piece of cut) {
      const part = partOf(piece);
      const told = part.words.filter((x) => !TELLING.has(x.w) && !(!prose && (TELLING_DATA.has(x.w) || TREND.test(x.w))));
      const fresh = told.filter((x) => !digit(x.w) && !has(lexicon, x.w) && !everything.has(x.w) && !isNumberWord(x.w) && !misread(x.w, reading));
      const known = part.words.filter((x) => has(lexicon, x.w));
      const near = seen.filter((s) => known.some((k) => has(s.words, k.w)));
      // "Is not accepted" for "is rejected", "unsafe" for "not safe".
      const turned = new Set(fresh.filter((x) => denies(x.w, part, near)));
      const contrary = fresh.filter((x) => !turned.has(x)).map((x) => [x, opposite(x.w, near)] as const).filter(([, o]) => o);
      for (const [x, o] of contrary) add({ code: 'wording-mismatch', excerpt: x.raw, expected: o });
      const strange = fresh.filter((x) => !turned.has(x));
      unknown.push(...strange.filter((x) => !contrary.some(([c]) => c === x)).map((x) => x.raw));
      // With a word nobody has seen, how the rest fits together is not known either: one warning is enough, and no blame.
      if (known.length && !strange.length && !turned.size) backed(part, known, seen, titles, prose, add);
    }
  }
  if (unknown.length) add({ code: 'not-on-screen', excerpt: [...new Set(unknown)].slice(0, 5).join(', ') });
  checkFormulas(text, facts, language, add);
  if (prose) checkConditions(text, written.flatMap((f) => sentences(f.label)), add);
  if (prose) checkNumbered(text, written.map((f) => f.label), reading, add);
}

function denies(w: string, part: Part, sources: readonly Part[]): boolean {
  const denied = part.denied.some((d) => same(d, w));
  return sources.some((s) => {
    const inner = /^(?:in|im|un|des|dis)(\p{L}{4,})$/u.exec(w)?.[1];
    if (!denied && inner && s.denied.some((d) => same(d, inner))) return true;
    return CONTRARY.some(([a, b]) => {
      const other = a.test(w) ? b : b.test(w) ? a : null;
      return other !== null && s.words.some((x) => other.test(x.w) && s.denied.some((d) => same(d, x.w)) !== denied);
    });
  });
}

function opposite(w: string, sources: readonly Part[]): string | undefined {
  for (const [a, b] of CONTRARY) {
    const other = a.test(w) ? b : b.test(w) ? a : null;
    const found = other && sources.flatMap((s) => s.words).find((x) => other.test(x.w));
    if (found) return found.raw;
  }
  return undefined;
}

/** One sentence of the screen has to hold all of this part, and say the same with it. */
function backed(part: Part, known: readonly Word[], sources: readonly Part[], titles: readonly Part[], prose: boolean, add: Add): void {
  const inTitle = (w: string) => titles.some((t) => has(t.words, w));
  const covers = (s: Part) => known.filter((x) => has(s.words, x.w)).length;
  const most = Math.max(...sources.map(covers));
  const best = sources.filter((s) => covers(s) === most);
  if (prose) {
    const missing = best.map((s) => known.filter((x) => !has(s.words, x.w) && !inTitle(x.w) && (!TELLING.has(x.w) || PLACE.test(x.w) || /^ (?:de|del|of)\b/u.test(part.low.slice(x.at + x.w.length)))));
    if (missing.every((m) => m.length > 0) && known.filter((x) => !inTitle(x.w)).length > 1) {
      add({ code: 'mixed-lines', excerpt: part.raw });
      return;
    }
  }
  // One repeated heading word is not enough to know which sentence is meant.
  if (most < Math.min(2, part.words.length)) return;
  let first: WordingIssue[] | null = null;
  for (const s of best) {
    const found = compare(part, s, titles, prose);
    if (!found.length) return;
    first ??= found;
  }
  for (const issue of first ?? []) add(issue);
}

function compare(part: Part, source: Part, titles: readonly Part[], prose: boolean): WordingIssue[] {
  const out: WordingIssue[] = [];
  const line = source.raw.slice(0, 90);
  // "No" in front of the same word, or no longer there.
  const gained = part.denied.filter((w) => has(source.words, w) && !source.denied.some((d) => same(d, w)));
  // A word the sentence both says and denies ("functional and not functional") proves nothing.
  const always = (w: string) => source.words.filter((x) => same(x.w, w)).length <= source.denied.filter((d) => same(d, w)).length;
  const lost = source.denied.filter((w) => always(w) && has(part.words, w) && !part.denied.some((d) => same(d, w)));
  if (gained.length || lost.length) out.push({ code: 'negation-mismatch', excerpt: part.raw, expected: line });

  if (prose) for (const g of GROUPS) {
    const mine = part.groups.get(g.name) ?? new Set<string>();
    const theirs = source.groups.get(g.name) ?? new Set<string>();
    // "Use gloves always", "observar el fenómeno": an order needs no "must".
    const order = g.name === 'duty' && (source.groups.has('often') || /^(?:\d+[.)] )?(?:no )?\p{L}+[aei]r(?:se)? /u.test(source.low));
    const wrong = [...mine].some((v) => !(order && v === 'must' && !theirs.size) && !theirs.has(v) && (theirs.size > 0 || (g.strict.has(v) && !titles.some((t) => t.groups.get(g.name)?.has(v)))));
    const whole = source.words.filter((x) => has(part.words, x.w)).length >= 0.8 * source.words.length;
    const dropped = whole && !mine.size && [...theirs].some((v) => g.keep.has(v));
    if ((wrong || dropped) && !out.length) out.push({ code: 'wording-mismatch', excerpt: part.raw, expected: line });
  }

  // Before and after, each with its own thing: "B after A" is the same as "A before B".
  for (const [value, thing] of part.when) for (const [other, theirs] of source.when) {
    if (!has(source.words, thing) || (value === other) === same(thing, theirs)) continue;
    out.push({ code: 'direction-contradiction', excerpt: part.raw, expected: line });
  }

  if (prose && !out.length) {
    const turned = TURNED.test(part.low) !== TURNED.test(source.low);
    // "La práctica la entregaron todos": the little pronoun says that what came first is what receives.
    const doubled = /^(?:el \p{L}+ lo|la \p{L}+ la|los \p{L}+ los|las \p{L}+ las) \p{L}+/u.test(part.low);
    // "Keys are kept on the server" and "the server keeps the keys": with "se" the doer is not said, so nothing is judged.
    const nobody = /\bse \p{L}+/u.test(part.low) !== /\bse \p{L}+/u.test(source.low) && !turned;
    // "In October the battle began": when and where may go first.
    const first = /^(?:en|durante|desde|in|on|at|during|since) (?:\p{L}{1,3} )?(\p{L}{3,})/u.exec(part.low);
    const fronted = first !== null && new RegExp(`(?:en|durante|desde|in|on|at|during|since) (?:\\p{L}{1,3} )?${first[1]}`, 'u').test(source.low.slice(1));
    const order = doubled || nobody || fronted ? 'unclear' : arrangement(part.words, source.words);
    const way = (p: Part) => (MORE.test(p.low) ? 1 : LESS.test(p.low) ? -1 : 0);
    const flipped = way(part) * way(source) === -1;
    if (turned || flipped ? order === 'kept' : order === 'swapped') out.push({ code: 'roles-swapped', excerpt: part.raw, expected: line });
  }
  return out;
}

/** Are the things on each side of a shared word still on their side? Repeated words prove nothing. */
function arrangement(mine: readonly Word[], theirs: readonly Word[]): 'kept' | 'swapped' | 'unclear' {
  const once = (list: readonly Word[], w: string) => list.filter((x) => same(x.w, w)).length === 1;
  const shared = mine.filter((x) => once(mine, x.w) && once(theirs, x.w)).map((x) => ({ here: mine.indexOf(x), there: theirs.findIndex((t) => same(t.w, x.w)) }));
  for (const p of shared) {
    const left = shared.filter((x) => x.there < p.there);
    const right = shared.filter((x) => x.there > p.there);
    if (left.some((x) => x.here > p.here) && right.some((x) => x.here < p.here)) return 'swapped';
  }
  if (shared.length < 2) return 'unclear';
  const [a, b] = [shared.reduce((x, y) => (y.there < x.there ? y : x)), shared.reduce((x, y) => (y.there > x.there ? y : x))];
  return a.here < b.here ? 'kept' : 'unclear';
}

const ONLY_IF: Array<[string, RegExp]> = [
  ['unless', /(?<!\p{L})(?:salvo|excepto|a menos que|a no ser que|unless|except)(?!\p{L})/u],
  ['although', /(?<!\p{L})(?:aunque|although|even if|even though)(?!\p{L})/u],
  ['if', /(?<!\p{L})(?:si|siempre que|solo cuando|if|provided)(?!\p{L})/u],
];
/** "If it rains, the match is off", in two: what has to happen and what follows from it. */
function conditionOf(raw: string): { kind: string; when: Part; then: Part } | null {
  // The accent tells "sí" from "si", so this looks at the letters as written.
  const low = raw.normalize('NFC').toLowerCase();
  for (const [kind, pattern] of ONLY_IF) {
    const m = pattern.exec(low);
    if (!m) continue;
    const comma = low.indexOf(',', m.index);
    const end = m.index < 3 && comma > 0 ? comma : low.length;
    const [when, then] = [partOf(raw.slice(m.index + m[0].length, end)), partOf(`${raw.slice(0, m.index)} ${raw.slice(end)}`)];
    if (when.words.length && then.words.length) return { kind, when, then };
  }
  return null;
}

/** An exception or a condition left out makes a rule say more than the screen does. */
function checkConditions(text: string, sources: readonly string[], add: Add): void {
  const all = partOf(text);
  for (const source of sources) {
    const rule = conditionOf(source);
    if (!rule) continue;
    for (const sentence of sentences(text)) {
      const part = partOf(sentence);
      const told = rule.then.words.filter((x) => has(part.words, x.w)).length;
      if (told < Math.max(1, 0.8 * rule.then.words.length)) continue;
      const mine = conditionOf(sentence);
      const named = rule.when.words.some((x) => has(all.words, x.w));
      if (!named || (mine && mine.kind !== rule.kind && rule.when.words.some((x) => has(mine.when.words, x.w)))) add({ code: 'wording-mismatch', excerpt: sentence.slice(0, 80), expected: source.slice(0, 90) });
    }
  }
}

const spokenFormulas = (facts: readonly Fact[], language: DescriptionLanguage): string[] => facts.flatMap((f) => {
  const tree = f.tex ? parseTex(f.tex) : null;
  return tree ? [sayTex(tree, language)] : [];
});

/** A formula in words: what the sentence says has to be in the formula, and in that order. */
function checkFormulas(text: string, facts: readonly Fact[], language: DescriptionLanguage, add: Add): void {
  const marks = (s: string) => normal(s).match(/\b(?:igual|equals|mas|plus|menos|minus|por|times|entre|over|dividido|divided|cuadrado|squared|cubo|cubed|raiz|root)\b|(?<!\p{L})\p{L}(?!\p{L})|\d+(?:[.,]\d+)?/gu)?.filter((m) => !/^[ayoe]$/u.test(m) || new RegExp(`(?<!\\p{L})${m.toUpperCase()}(?!\\p{L})`, 'u').test(s)) ?? [];
  const spoken = spokenFormulas(facts, language);
  if (!spoken.length) return;
  for (const sentence of sentences(text)) {
    if (!/\b(?:igual a|equals|is equal to)\b/u.test(normal(sentence))) continue;
    const mine = marks(sentence);
    const inside = spoken.some((s) => {
      let i = 0;
      for (const m of marks(s)) if (m === mine[i]) i++;
      return i === mine.length;
    });
    if (!inside) add({ code: 'wording-mismatch', excerpt: sentence.slice(0, 80), expected: spoken[0].slice(0, 90) });
  }
}

const NEXT = /\b(?:primero|en primer lugar|despues|luego|a continuacion|al final|finalmente|por ultimo|first|then|next|finally|lastly|afterwards)\b/u;

/** "1. … 2. … 3. …": the order is part of what the screen says. */
function checkNumbered(text: string, labels: readonly string[], reading: Pick<FrameReading, 'phrases'>, add: Add): void {
  const items = new Map<number, Part>();
  for (const l of [...labels, ...reading.phrases.map((p) => p.text)]) {
    const m = /^\s*(\d{1,2})[.)ºª]\s+(\p{L}.*)$/u.exec(l);
    if (m && !items.has(Number(m[1]))) items.set(Number(m[1]), partOf(m[2]));
  }
  if (items.size < 2 || ![...items.keys()].every((n) => n === 1 || items.has(n - 1))) return;
  const which = (p: Part) => [...items].find(([, i]) => i.words.length > 0 && i.words.filter((x) => has(p.words, x.w)).length >= 0.6 * i.words.length)?.[0];
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/u)) {
    const low = normal(sentence);
    const wrong = () => add({ code: 'direction-contradiction', excerpt: sentence.slice(0, 60) });
    const place = /\b(?:paso|step) (\d{1,2})\b/u.exec(low)?.[1] ?? (/\b(?:primer paso|first step)\b/u.test(low) ? '1' : /\b(?:ultimo paso|last step|final step)\b/u.test(low) ? String(items.size) : undefined);
    if (place) {
      const named = which(partOf(sentence));
      if (named !== undefined && named !== Number(place)) wrong();
      continue;
    }
    // Where each step is told, by the first of its words that no other step has.
    const told = [...items].flatMap(([n, i]) => {
      const p = partOf(sentence);
      const mine = p.words.filter((x) => has(i.words, x.w) && ![...items].some(([m, j]) => m !== n && has(j.words, x.w)));
      return mine.length && i.words.filter((x) => has(p.words, x.w)).length >= 0.6 * i.words.length ? [{ n, at: mine[0].at }] : [];
    }).sort((a, b) => a.at - b.at);
    for (let k = 1; k < told.length; k++) {
      const [a, b] = [told[k - 1], told[k]];
      const between = low.slice(a.at, b.at);
      const lead = low.slice(0, a.at);
      const back = /\b(?:despues de|tras|after)\b/u.test(between) || (k === 1 && /\b(?:antes de|before)\s+(?:\p{L}+ )?$/u.test(lead));
      const forth = /\b(?:antes de|before)\b/u.test(between) || (k === 1 && /\b(?:despues de|tras|after)\s+(?:\p{L}+ )?$/u.test(lead)) || NEXT.test(low);
      if (back ? a.n < b.n : forth && a.n > b.n) return wrong();
    }
  }
}
