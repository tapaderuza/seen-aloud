// How often the app notices a false sentence about a chart or a table, and how often it doubts a true one.
// The sentences come from the drawing data, in wordings the app does not use itself. It needs a run made by run.mjs.
// Usage: node benchmark/v2/tamper.mjs <folder> <run.json> [-v]
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../scripts/serve.mjs';
import { wilson } from './wilson.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [folder, file] = process.argv.slice(2);
const moments = JSON.parse(readFileSync(join(folder, 'moments.json'), 'utf8')).filter((m) => m.answer?.[0].printed && m.answer[0].rows.length > 1);
const by = new Map(JSON.parse(readFileSync(file, 'utf8')).runs.map((r) => [r.id, r]));
const name = (r) => (r.series ? `${r.label}, ${r.series}` : r.label);
const WAYS = {
  colon: (rs) => rs.map((r) => `${r.series ? `${r.label}, ${r.series}` : r.label}: ${r.written}`).join('. ') + '.',
  prose: (rs) => rs.map((r) => (r.series ? `En ${r.label}, ${r.series} llega a ${r.written}` : `${r.label} llega a ${r.written}`)).join('. ') + '.',
  valueFirst: (rs) => rs.map((r) => (r.series ? `${r.written} en ${r.label} para ${r.series}` : `${r.written} en ${r.label}`)).join(' y ') + '.',
  joined: (rs) => `Se ve que ${rs.map((r) => `${name(r)} tiene ${r.written}`).join(' y ')}.`,
};
/** Programs that change and diagrams with arrows: sentences the app would not write itself. */
const SAY = { '<': 'menor que', '>': 'mayor que', '<=': 'menor o igual que', '>=': 'mayor o igual que' };
function moreCases(m) {
  if (m.type === 'diagram') {
    const n = m.items.map((x) => x.toLowerCase());
    const say = (l) => [`Primero ${l[0]}, luego ${l.slice(1, -1).join(', ')} y al final ${l.at(-1)}.`, `${l.join(' → ')}.`];
    return [...say(n).map((t) => ['true steps', t, false]), ...say([n[1], n[0], ...n.slice(2)]).map((t) => ['swapped steps', t, true]), ...say([...n].reverse()).map((t) => ['reversed steps', t, true])];
  }
  const [a, b] = m.change.map((l) => /([\w.]+)\s*(<=|>=|<|>)\s*([\w.]+)/u.exec(l));
  if (!a || !b) return [];
  const c = ([, x, o, y]) => `${x} ${SAY[o]} ${y}`;
  const other = { '<': '>', '>': '<', '<=': '>=', '>=': '<=' };
  return [['true change', `Ahora ${c(a)} se convierte en ${c(b)}.`, false], ['reversed change', `Ahora ${c(b)} se convierte en ${c(a)}.`, true], ['one sign change', `Ahora ${c(a)} se convierte en ${c([0, b[1], other[b[2]], b[3]])}.`, true]];
}
const nearFigure = (w) => w.replace(/\d(?=\D*$)/u, (d) => String((Number(d) + 3) % 10));
const more = JSON.parse(readFileSync(join(folder, 'moments.json'), 'utf8')).filter((m) => m.type === 'diagram' || m.type === 'edit');
const { url, close } = await serve([join(fileURLToPath(new URL('../..', import.meta.url)), 'dist-bench'), folder]);
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`${url}/benchmark.html`);
const score = {};
const add = (k, hit) => { const s = (score[k] ??= [0, 0]); s[0] += Number(hit); s[1]++; };
for (const m of moments) {
  const rows = m.answer[0].rows;
  // Two of different owner and different figure; the first and the last make the longest jump.
  const pairs = [[rows[0], rows[1]], [rows[0], rows.at(-1)]].filter(([a, b], i) => a !== b && a.written !== b.written && (i === 0 || rows.length > 2));
  const cases = [];
  for (const [a, b] of pairs) {
    for (const [w, say] of Object.entries(WAYS)) {
      cases.push([`true ${w}`, say([a, b]), false], [`swapped ${w}`, say([{ ...a, written: b.written }, { ...b, written: a.written }]), true], [`one digit ${w}`, say([{ ...a, written: nearFigure(a.written) }, b]), true]);
    }
    if (a.unit === b.unit) {
      const [hi, lo] = a.value > b.value ? [a, b] : [b, a];
      cases.push(['true comparison', `${name(hi)} es mayor que ${name(lo)}.`, false], ['reversed comparison', `${name(lo)} es mayor que ${name(hi)}.`, true]);
    }
  }
  await judgeAll(m, cases);
}
for (const m of more) await judgeAll(m, moreCases(m));
async function judgeAll(m, cases) {
  if (!cases.length) return;
  const r = by.get(m.id);
  const { issues } = await page.evaluate(([r, t, b]) => window.checkTexts(r, t, 'es', b), [r.reading, cases.map((c) => c[1]), r.readingBefore]);
  cases.forEach(([k, text, bad], i) => {
    const warned = issues[i].length > 0;
    add(k, warned); add(bad ? `ALL FALSE (${k.split(' ')[0]})` : 'ALL TRUE', warned);
    if (process.argv.includes('-v') && warned !== bad) console.log(m.id, k, '|', text, '|', issues[i].join(' '));
  });
}
await browser.close();
close();
for (const [k, [hit, n]] of Object.entries(score).sort()) console.log(`${k.padEnd(28)} warned ${hit}/${n} (${wilson(hit, n)})`);
