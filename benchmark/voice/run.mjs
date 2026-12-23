// What the voice says against what the screen shows, on cases written before the check existed.
//   node benchmark/voice/run.mjs [reserved.json] [--json out.json]
// Each case is a made-up screen, a sentence of the teacher and, for every datum, what may be claimed about it.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import { claimOf, screen } from './screens.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const { buildScenes, buildCues } = (await runnerImport(`${root}/src/edu/build.ts`)).module;
const args = process.argv.slice(2);
const out = args.includes('--json') ? args.splice(args.indexOf('--json'), 2)[1] : null;
const set = JSON.parse(readFileSync(args[0] ?? `${root}/benchmark/voice/reserved.json`, 'utf8'));

export function look(c) {
  const lang = c.lang ?? 'es';
  const step = 12 / c.said.length;
  const options = { language: lang, level: 'academic', captions: c.said.map((text, i) => ({ start: i * step, end: (i + 1) * step, text })), gaps: [{ start: 12.5, end: 30 }], wordsPerSecond: 2.6 };
  const scenes = buildScenes([{ range: { start: 0, end: 30, keyframeTime: 8 }, reading: screen(c) }], options);
  const [cue] = buildCues(scenes, options);
  return { scene: scenes[0], cue };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const report = [];
  for (const [group, cases] of Object.entries(set).filter(([, v]) => Array.isArray(v))) {
    let [right, all, hidden, falseAlarm] = [0, 0, 0, 0];
    for (const c of cases) {
      const { scene, cue } = look(c);
      const seen = {};
      for (const [name, want] of Object.entries(c.expect)) {
        const got = claimOf(scene, cue, name);
        seen[name] = got;
        all++;
        if (got === want) right++;
        if (got === 'spoken' && want !== 'spoken') hidden++;
        if (got === 'conflict' && want !== 'conflict') falseAlarm++;
      }
      const ok = Object.entries(c.expect).every(([k, v]) => seen[k] === v);
      report.push({ id: c.id, group, about: c.about, ok, seen, silent: cue.status === 'silent', issues: cue.issues.map((i) => i.code) });
      if (!ok) console.log(`${c.id} ${c.about}\n   said ${c.said.join(' ')}\n   want ${JSON.stringify(c.expect)}\n   got  ${JSON.stringify(seen)}${cue.status === 'silent' ? '  SILENT' : ''}`);
    }
    const good = report.filter((r) => r.group === group && r.ok).length;
    console.log(`${group}: ${good}/${cases.length} cases, ${right}/${all} data; taken as said and it was not: ${hidden}; warned without reason: ${falseAlarm}\n`);
  }
  if (out) writeFileSync(out, `${JSON.stringify(report, null, 1)}\n`);
}
