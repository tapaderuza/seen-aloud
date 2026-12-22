// The scenes the app held back, read again by the model of local-service: is its draft right, and does the check notice when it is not?
// Usage: ADDRESS=http://127.0.0.1:8765 KEY=<key> node benchmark/v2/second.mjs <moments folder> <run.json> <out.json>. Start the service with --origin http://localhost:5173
// ALL=1 also asks about charts without written figures, which the app does not do
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runnerImport } from 'vite';
const [folder, runFile, out] = process.argv.slice(2);
const load = async (f) => (await runnerImport(new URL(`../../src/edu/${f}.ts`, import.meta.url).pathname)).module;
const [{ draftFrom, taskFor }, { buildScenes, buildCues, editCue }, { NOTICES }] = [await load('second'), await load('build'), await load('types')];
const run = JSON.parse(readFileSync(runFile, 'utf8'));
const moments = new Map(JSON.parse(readFileSync(join(folder, 'moments.json'), 'utf8')).map((m) => [m.id, m]));
const runs = [];
for (const r of run.runs) {
  const task = r.status === 'review' && taskFor({ kind: r.kind, facts: process.env.ALL ? [] : [{ doubts: r.issues.map((i) => i.code) }] });
  if (!task) continue;
  const image = readFileSync(join(folder, moments.get(r.id).image));
  const res = await fetch(`${process.env.ADDRESS}/v1/read?task=${task}`, { method: 'POST', body: image, headers: { authorization: `Bearer ${process.env.KEY}`, 'content-type': 'image/png', origin: 'http://localhost:5173' } });
  const { text, milliseconds, error } = await res.json();
  if (error) { console.log(r.id, error); continue; }
  const o = { language: 'es', level: 'academic', captions: [], gaps: [{ start: 0, end: 30 }], wordsPerSecond: 2.6 };
  const scenes = buildScenes([{ range: { start: 0, end: 30, keyframeTime: 20 }, reading: r.reading }], o);
  const [cue] = buildCues(scenes, o);
  const draft = draftFrom(text, task, scenes[0], 'es');
  const issues = editCue(cue, draft.text, scenes[0], 'es').issues.filter((i) => !NOTICES.has(i.code) && i.code !== 'no-values');
  // "supported" here means only that the check had nothing against the draft; a person approves it all the same.
  runs.push({ ...r, text: draft.text, answer: text, unseen: draft.unseen, issues, milliseconds, status: issues.length || draft.unseen.length ? 'review' : 'supported' });
  console.log(r.id, `${Math.round(milliseconds / 1000)} s`, issues.map((i) => i.code).join() || 'no warning', draft.unseen.join() && `unseen ${draft.unseen}`, '|', draft.text);
  writeFileSync(out, JSON.stringify({ ...run, engine: 'second reading', runs }, null, 1));
}
