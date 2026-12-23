// Does the check of a line notice a false sentence, and does it leave a true one alone?
// Usage: node benchmark/audit/run.mjs <set.json> [-v] [root of another version]
import { readFileSync } from 'node:fs';
import { runnerImport } from 'vite';
import { fileURLToPath } from 'node:url';
const args = process.argv.slice(2);
const verbose = args.includes('-v');
const [file, root = fileURLToPath(new URL('../..', import.meta.url))] = args.filter((a) => a !== '-v');
const { buildScenes, issuesFor, statusOf } = (await runnerImport(`${root}/src/edu/build.ts`)).module;
const phrase = (text, x, y, h = 26) => ({ text, conf: 95, box: { x0: x, y0: y, x1: x + Math.max(20, text.length * h * 0.5), y1: y + h } });
const frame = (phrases, shapes = []) => ({ width: 1280, height: 720, phrases, shapes, flatness: 0.9, unread: [] });
const READ = {
  slide: (lines) => frame(lines.map((l, i) => phrase(l, 100, 60 + i * 90, i ? 28 : 44))),
  table: (rows) => frame(rows.flatMap((r, i) => r.map((c, j) => phrase(c, 100 + j * 330, 160 + i * 70)))),
  chart: ({ title, data, unit = '' }) => {
    const top = Math.max(...data.map(([, v]) => v));
    const phrases = [phrase(title, 80, 40, 44)];
    const shapes = data.map(([label, v], i) => {
      const [x, height, value] = [120 + i * 210, (380 * v) / top, `${v}${unit}`];
      phrases.push(phrase(value, x + 55 - value.length * 6.5, 566 - height), phrase(label, x + 55 - label.length * 6.5, 612));
      return { box: { x0: x, y0: 600 - height, x1: x + 110, y1: 600 }, fill: 1, color: [40, 90, 180] };
    });
    return frame(phrases, shapes);
  },
};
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
