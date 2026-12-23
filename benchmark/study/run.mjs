// Does the study count a teacher's line for what it is? Usage: node benchmark/study/run.mjs [answers2.json]
import { readFileSync } from 'node:fs';
import { runnerImport } from 'vite';
const { PLANTED } = (await runnerImport(new URL('../../src/study/session.ts', import.meta.url).pathname)).module;
const { figureOutcome, orderOutcome } = (await runnerImport(new URL('../../src/study/score.ts', import.meta.url).pathname)).module;
let [same, person, worst] = [0, 0, 0];
const all = JSON.parse(readFileSync(new URL(process.argv[2] ?? 'answers.json', import.meta.url), 'utf8'));
for (const [clip, kind, text, want] of all) {
  const p = PLANTED[clip][kind === 'figure' ? 0 : 1];
  const got = kind === 'figure' ? figureOutcome(text, p.figure) : orderOutcome(text, p.order.steps, p.order.pair);
  if (got === want) { same++; continue; }
  if (got === 'unclear') person++;
  if ((got === 'corrected') !== (want === 'corrected') && got !== 'unclear') worst++;
  console.log(`${want} -> ${got}: ${text}`);
}
console.log(`${same}/${all.length} as written down beforehand; left for a person: ${person}; counted as put right or not, and it was the other: ${worst}`);
