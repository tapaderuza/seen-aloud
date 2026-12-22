// Judges a V2 run against the drawing data, with code the app does not share. Usage: node benchmark/v2/score.mjs <folder> <run.json> [-v]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { judge, keyOf } from '../edu/judge.mjs';
import { wilson } from './wilson.mjs';
const [folder, file] = process.argv.slice(2);
const verbose = process.argv.includes('-v');
const moments = JSON.parse(readFileSync(join(folder, 'moments.json'), 'utf8'));
const { runs, meta } = JSON.parse(readFileSync(file, 'utf8'));
const by = new Map(runs.map((r) => [r.id, r]));
const flat = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('−', '-').replace(/[“”]/gu, '"').replace(/\s+/gu, ' ').trim();
const tight = (s) => flat(s).replace(/[\s.]+/gu, '');
const numbers = (s) => (flat(s).match(/\d+(?:[.,]\d+)*/gu) ?? []).map((n) => n.replace(/\.(?=\d{3}\b)/gu, '').replace(',', '.'));

/** The formula as a person would read it, from its source. Fractions and roots have to be said as such. */
export function spokenFormula(tex) {
  const g = '\\{((?:[^{}]|\\{[^{}]*\\})*)\\}';
  let s = tex;
  s = s.replace(new RegExp(`\\\\frac${g}${g}`, 'gu'), ' ($1) entre ($2) ').replace(new RegExp(`\\\\sqrt${g}`, 'gu'), ' raiz de ($1) ').replaceAll('\\pi', 'π');
  s = s.replace(/\^2/gu, ' al cuadrado ').replace(/\^3/gu, ' al cubo ').replace(/\^\{?(\w)\}?/gu, ' elevado a $1 ').replace(/_(\w)/gu, ' sub $1 ').replaceAll('=', ' igual a ').replaceAll('+', ' mas ').replace(/-/gu, ' menos ');
  return s;
}
// The app closes long roots and fractions aloud ("fin de la raíz"), which the key does not write.
const formulaKey = (s) => flat(s).replace(/,? ?\bfin de la (?:raiz|fraccion)\b/gu, '').replace(/[()«».,:;]/gu, ' ').replace(/, todo entre|\btodo\b/gu, (m) => (m === 'todo' ? '' : ' entre')).replace(/\bpor\b|\bpi\b/gu, (m) => (m === 'pi' ? 'π' : ' ')).replace(/\s+/gu, '');

/** What a listener would be told: right pieces, missing pieces, and false ones. */
function mark(m, text) {
  const wrong = [];
  let [want, got] = [0, 0];
  const pieces = (list, how = flat) => { want += list.length; const t = how(text); for (const x of list) if (t.includes(how(x))) got++; };
  if (m.answer) {
    const key = m.answer.flatMap((b) => keyOf([b], m.lang));
    const j = judge(text, key, m.lang);
    const spoken = new Set(m.spoken ?? []);
    const need = key.filter((k) => k.printed && !spoken.has(k.label));
    want = need.length;
    const missed = new Set(j.missed);
    got = need.filter((k) => !missed.has(`${k.label}${k.series ? ` / ${k.series}` : ''}: ${k.written}`)).length;
    wrong.push(...j.wrong.map((w) => `owner ${w}`), ...j.wrongUnit.map((w) => `unit ${w}`), ...j.untied.map((w) => `untied ${w}`));
    // Figures that are neither on the slide nor the difference of two that are.
    const have = key.map((k) => k.value).filter((v) => v !== null);
    const allowed = new Set([...numbers(JSON.stringify(m.answer)), ...numbers(m.title), ...have.flatMap((a) => have.map((b) => String(Math.round(Math.abs(a - b) * 1e6) / 1e6))), String(m.answer[0].rows.length), String(new Set(key.map((k) => k.label)).size), ...key.flatMap((k) => numbers(k.label))].map(Number));
    if (m.answer[0].printed && /no están escritos|not written/u.test(text)) wrong.push('says that the figures are not written');
    if (m.answer[0].printed) wrong.push(...numbers(text).filter((n) => !allowed.has(Number(n))).map((n) => `invented ${n}`));
  } else if (m.tex) {
    want = 1;
    const said = /(?:pantalla|screen):\s*(.*?)\.(?:\s|$)/u.exec(text)?.[1] ?? text;
    if (formulaKey(said) === formulaKey(spokenFormula(m.tex))) got = 1;
    else if (text) wrong.push(`formula ${said}`);
  } else if (m.change) {
    want = 1;
    const [a, b] = m.change;
    const words = { '<': 'menor que', '>': 'mayor que', '<=': 'menor o igual que', '>=': 'mayor o igual que' };
    const said = (l) => tight(l.replace(/<=|>=|<|>/gu, (o) => ` ${words[o]} `));
    // What differs, in either way of saying it: the whole line, or the condition or value that changed.
    const part = (l) => [tight(l), said(l), ...[...l.matchAll(/[\w.]+\s*(?:<=|>=|<|>)\s*[\w.]+/gu)].map((x) => said(x[0])), ...[/=\s*([^=].*?);?$/u.exec(l)?.[1]].filter(Boolean).map((v) => tight(v))];
    const t = tight(text);
    const [x, y] = [part(a), part(b)].map((ps) => ps.map((p) => t.indexOf(p)).find((i) => i >= 0) ?? -1);
    if (x >= 0 && y >= 0) got = 1;
    if (x >= 0 && y >= 0 && t.lastIndexOf(part(b).find((p) => t.includes(p))) < x) wrong.push('change told backwards');
    const known = new Set([...numbers(a), ...numbers(b), ...m.lines.flatMap(numbers), ...numbers(String(m.lines.length)), '1'].map(Number));
    wrong.push(...numbers(text).filter((n) => !known.has(Number(n))).map((n) => `invented ${n}`));
  } else if (m.lines) {
    pieces(m.lines, tight);
    const known = new Set([...m.lines.flatMap(numbers), String(m.lines.length)].map(Number));
    wrong.push(...numbers(text).filter((n) => !known.has(Number(n))).map((n) => `invented ${n}`));
  } else {
    const need = m.items.filter((x) => !(m.spoken ?? []).includes(x));
    pieces(need);
    if (m.type === 'diagram' && /despues/u.test(flat(text))) {
      const places = m.items.map((x) => flat(text).lastIndexOf(flat(x)));
      if (places.some((p, i) => i > 0 && p < places[i - 1])) wrong.push('steps in another order');
    }
    const bag = new Set(flat([m.title, ...m.items].join(' ')).match(/[\p{L}\p{N}]+/gu));
    for (const w of 'diagrama con elementos pasos despues y vuelve a tambien en pantalla fila filas columnas tabla lineas codigo formula grafico'.split(' ')) bag.add(w);
    wrong.push(...(flat(text).match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !bag.has(w) && w !== String(m.items.length)).map((w) => `misread ${w}`));
  }
  return { want, got, wrong };
}

const types = {};
const all = { n: 0, right: 0, partial: 0, wrong: 0, held: 0, heldRight: 0, omitted: 0, quiet: 0, noisy: 0, want: 0, told: 0, toldHeld: 0, figures: 0 };
const add = (o, k, v = 1) => { o[k] = (o[k] ?? 0) + v; };
for (const m of moments) {
  const r = by.get(m.id);
  const x = mark(m, r.text);
  const t = (types[m.type] ??= { ...Object.fromEntries(Object.keys(all).map((k) => [k, 0])) });
  let outcome;
  if (r.status === 'silent' || !r.text) outcome = x.want ? 'omitted' : 'quiet';
  else if (r.status === 'review') outcome = 'held';
  else if (x.wrong.length) outcome = 'wrong';
  // A chart with no printed values: saying so is the right answer, and it always waits for a person.
  else if (!x.want) outcome = 'noisy';
  else outcome = x.got === x.want ? 'right' : 'partial';
  for (const o of [t, all]) {
    add(o, 'n'); add(o, outcome); add(o, 'want', x.want);
    if (outcome === 'right' || outcome === 'partial' || outcome === 'wrong') add(o, 'told', x.got);
    if (outcome === 'held') { add(o, 'toldHeld', x.got); if (!x.wrong.length && x.got === x.want) add(o, 'heldRight'); }
  }
  if (verbose && !['right', 'quiet'].includes(outcome)) console.log(`${m.id} ${outcome} ${x.got}/${x.want} ${x.wrong.join(', ')} [${r.issues.map((i) => `${i.code}:${i.excerpt}`).join(' ').slice(0, 90)}] ${r.kind} | ${r.text.slice(0, 200)}`);
}
const ms = runs.map((r) => r.ms).sort((a, b) => a - b);
console.log(`${meta.engine} @ ${meta.commit}${meta.uncommittedChanges ? '+' : ''}  ${moments.length} moments, median ${ms[ms.length >> 1]} ms per frame, other hosts: ${meta.requestsToOtherHosts.length}`);
const line = (k, o) => {
  const free = o.right + o.partial + o.wrong + o.noisy;
  console.log(`${k.padEnd(10)} n ${String(o.n).padStart(3)} | alone: right ${o.right}, partial ${o.partial}, WRONG ${o.wrong}${o.noisy ? `, needless ${o.noisy}` : ''} | held ${o.held} (already right ${o.heldRight}) | silent: rightly ${o.quiet}, omitted ${o.omitted} | facts alone ${o.told}/${o.want}, after review ≥ ${o.told + o.toldHeld}/${o.want}${k === 'ALL' ? ` | lines without warning that are true ${free - o.wrong}/${free} (${wilson(free - o.wrong, free)}), facts alone ${wilson(o.told, o.want)}` : ''}`);
};
for (const [k, o] of Object.entries(types)) line(k, o);
line('ALL', all);
