// Does the check of a line notice a false sentence, and does it leave a true one alone?
// Usage: node benchmark/audit/run.mjs <set.json> [-v] [root of another version]
import { readFileSync } from 'node:fs';
import { runnerImport } from 'vite';
import { fileURLToPath } from 'node:url';
import { READ } from './screens.mjs';
const args = process.argv.slice(2);
const verbose = args.includes('-v');
const [file, root = fileURLToPath(new URL('../..', import.meta.url))] = args.filter((a) => a !== '-v');
const { buildScenes, issuesFor, statusOf } = (await runnerImport(`${root}/src/edu/build.ts`)).module;
const tally = {};
const add = (k, hit) => { const s = (tally[k] ??= [0, 0]); s[0] += Number(hit); s[1]++; };
for (const c of JSON.parse(readFileSync(file, 'utf8'))) {
  const kind = Object.keys(READ).find((k) => c[k]);
  const lang = c.lang ?? 'es';
  const [scene] = buildScenes([{ range: { start: 0, end: 20, keyframeTime: 10 }, reading: READ[kind](c[kind]) }], { language: lang, level: 'academic', captions: [], gaps: [], wordsPerSecond: 2.6 });
  for (const [category, text, bad] of [...c.t.map((t) => ['', t, false]), ...c.f.map(([k, t]) => [k, t, true])]) {
    const issues = issuesFor(text, scene, lang);
    const warned = statusOf(issues) === 'review';
    add(bad ? `false: ${category}` : 'TRUE, warned needlessly', warned);
    if (bad) add('FALSE, noticed', warned);
    if (verbose && warned !== bad) console.log(bad ? 'MISSED ' : 'NEEDLESS', text, issues.map((i) => `${i.code}(${i.excerpt})`).join(' '));
  }
}
for (const [k, [n, all]] of Object.entries(tally).sort()) console.log(`${k.padEnd(26)} ${n}/${all}`);
