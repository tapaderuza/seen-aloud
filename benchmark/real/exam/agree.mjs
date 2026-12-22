// Compares the verdicts of two people. Usage: node benchmark/real/exam/agree.mjs <first.csv> <second.csv>
import { readFileSync } from 'node:fs';
const read = (path) => new Map(readFileSync(path, 'utf8').trim().split(/\r?\n/u).slice(1).map((line) => { const [id, verdict, useful] = line.split(','); return [id, { verdict, useful }]; }));
const [a, b] = process.argv.slice(2).map(read);
const ids = [...a.keys()].filter((id) => b.has(id));
export function kappa(pairs) {
  const n = pairs.length;
  const same = pairs.filter(([x, y]) => x === y).length / n;
  const values = [...new Set(pairs.flat())];
  const chance = values.reduce((sum, v) => sum + (pairs.filter(([x]) => x === v).length / n) * (pairs.filter(([, y]) => y === v).length / n), 0);
  return { n, same, kappa: chance === 1 ? null : (same - chance) / (1 - chance) };
}
for (const key of ['verdict', 'useful']) {
  const pairs = ids.map((id) => [a.get(id)[key], b.get(id)[key]]).filter(([x, y]) => x && y);
  const r = kappa(pairs);
  console.log(`${key}: ${r.n} moments, same answer in ${(100 * r.same).toFixed(0)} %, kappa ${r.kappa === null ? 'not defined (one single answer)' : r.kappa.toFixed(2)}`);
}
for (const id of ids) if (a.get(id).verdict !== b.get(id).verdict) console.log(`  ${id}: ${a.get(id).verdict} / ${b.get(id).verdict}`);
