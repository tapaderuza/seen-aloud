// Scores the raw runs against clips.json. Pure arithmetic; no model is called.
// Usage: node benchmark/edu/score.mjs <dev|eval> [results-dir]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const split = process.argv[2] ?? 'dev';
const dir = process.argv[3] ?? join(here, 'results', split);
const { meta, runs } = JSON.parse(readFileSync(join(dir, 'runs.json'), 'utf8'));
const clips = new Map(JSON.parse(readFileSync(join(here, 'clips.json'), 'utf8')).clips.map((c) => [c.id, c]));
const WPS = 2.6;

const numbersIn = (text, lang) =>
  [...text.matchAll(/(?<![\p{L}\d])\d+(?:[.,]\d+)*/gu)].map((m) => {
    let s = m[0];
    const group = lang === 'es' ? '.' : ',';
    s = new RegExp(`^[1-9]\\d{0,2}([${group}]\\d{3})+$`).test(s) ? s.split(group).join('') : s.replace(',', '.');
    return { raw: m[0], value: Number(s) };
  });

/** cues: [{ start, text, extended }] as a listener would hear them. */
function measure(clip, cues) {
  const lines = cues.filter((c) => c.text.trim());
  const text = lines.map((c) => c.text).join(' ');
  const heard = `${clip.transcript} ${text}`;
  const has = (pattern, where) => new RegExp(pattern.replaceAll('\\ ', ' '), 'iu').test(where);
  const covered = clip.facts.filter(([, p]) => has(p, heard));
  const onScreen = new Set([...clip.numbers, ...clip.derived].map(Number));
  const numbers = numbersIn(text, clip.lang);
  // Counting words the app adds ("3 filas", "4 elementos") are checked by hand in the report, not hidden here.
  const structural = [...text.matchAll(/(\d+) (?:filas|rows|líneas|lines|elementos|elements)/giu)].map((m) => Number(m[1]));
  const wrong = numbers.filter((n) => !Number.isFinite(n.value) || (!onScreen.has(n.value) && !structural.includes(n.value)));
  let overlap = 0;
  let cutIn = 0;
  let added = 0;
  for (const c of lines) {
    const seconds = c.text.trim().split(/\s+/u).length / WPS;
    if (c.extended) {
      added += seconds;
      if (clip.speech.some(([a, b]) => c.start > a + 0.05 && c.start < b - 0.05)) cutIn++;
    } else for (const [a, b] of clip.speech) overlap += Math.max(0, Math.min(b, c.start + seconds) - Math.max(a, c.start));
  }
  return {
    facts: clip.facts.length,
    covered: covered.length,
    missed: clip.facts.filter((f) => !covered.includes(f)).map(([n]) => n),
    numbersSpoken: numbers.length,
    wrongNumbers: wrong.map((n) => n.raw),
    repeatsTeacher: clip.spoken.filter(([, p]) => has(p, text)).map(([n]) => n),
    words: text ? text.trim().split(/\s+/u).length : 0,
    overlapSeconds: +overlap.toFixed(2),
    cutsIntoSentence: cutIn,
    addedSeconds: +added.toFixed(1),
    text,
  };
}

const rows = runs.map((run) => {
  const clip = clips.get(run.id);
  const ready = run.track.cues.filter((c) => c.status === 'supported');
  const all = run.track.cues.filter((c) => c.text.trim());
  return {
    id: run.id, category: clip.category,
    kinds: run.track.scenes.map((s) => s.kind),
    scenesFound: run.track.scenes.length, scenesExpected: clip.slides.length,
    A: measure(clip, []),
    B: measure(clip, run.previous.cues),
    C: measure(clip, ready),
    Creview: measure(clip, all),
    needReview: run.track.cues.filter((c) => c.status === 'review').length,
    cues: run.track.cues.length,
    ms: run.milliseconds, msPrevious: run.previous.milliseconds, seconds: clip.duration,
    framesSent: run.ledger.framesSent, remoteRequests: run.ledger.remoteRequests,
  };
});
const sum = (f) => rows.reduce((s, r) => s + f(r), 0);
const total = (k) => ({
  coverage: `${sum((r) => r[k].covered)}/${sum((r) => r[k].facts)}`,
  coveragePercent: +((100 * sum((r) => r[k].covered)) / Math.max(1, sum((r) => r[k].facts))).toFixed(1),
  numbersSpoken: sum((r) => r[k].numbersSpoken),
  wrongNumbers: sum((r) => r[k].wrongNumbers.length),
  repeatsOfTheTeacher: `${sum((r) => r[k].repeatsTeacher.length)}/${rows.reduce((s, r) => s + clips.get(r.id).spoken.length, 0)}`,
  overlapSeconds: +sum((r) => r[k].overlapSeconds).toFixed(1),
  cutsIntoSentence: sum((r) => r[k].cutsIntoSentence),
  addedSeconds: +sum((r) => r[k].addedSeconds).toFixed(1),
  words: sum((r) => r[k].words),
});
const summary = {
  meta,
  systems: {
    A: 'Original audio only (what the teacher says)',
    B: "Previous pipeline with the local text recogniser in place of Gemini (ablation, not the hackathon version's real output)",
    C: 'Lecture mode, only the lines that passed every check',
    Creview: 'Lecture mode, also counting the lines that wait for a person',
  },
  totals: { A: total('A'), B: total('B'), C: total('C'), Creview: total('Creview') },
  clips: rows.length,
  scenes: { found: sum((r) => r.scenesFound), expected: sum((r) => r.scenesExpected), clipsWithTheRightCount: rows.filter((r) => r.scenesFound === r.scenesExpected).length },
  linesForReview: `${sum((r) => r.needReview)}/${sum((r) => r.cues)}`,
  processing: { videoSeconds: +sum((r) => r.seconds).toFixed(1), processingSeconds: +(sum((r) => r.ms) / 1000).toFixed(1), secondsPerVideoMinute: +((60 * sum((r) => r.ms)) / 1000 / sum((r) => r.seconds)).toFixed(1) },
  cloud: { framesSent: sum((r) => r.framesSent), requests: sum((r) => r.remoteRequests), otherHosts: meta.requestsToOtherHosts.length, inferenceCostEuros: 0 },
};
writeFileSync(join(dir, 'summary.json'), `${JSON.stringify({ ...summary, rows }, null, 1)}\n`);
const quote = (v) => `"${String(v).replaceAll('"', '""')}"`;
writeFileSync(join(dir, 'per-clip.csv'), ['id,category,kinds,scenes,expected,facts,A,B,C,Creview,wrongB,wrongC,wrongCreview,repeatsB,repeatsC,review,ms,missedByC,textC',
  ...rows.map((r) => [r.id, r.category, r.kinds.join(' '), r.scenesFound, r.scenesExpected, r.C.facts, r.A.covered, r.B.covered, r.C.covered, r.Creview.covered, r.B.wrongNumbers.join(' '), r.C.wrongNumbers.join(' '), r.Creview.wrongNumbers.join(' '), r.B.repeatsTeacher.length, r.C.repeatsTeacher.length, r.needReview, r.ms, r.C.missed.join('; '), r.Creview.text].map(quote).join(','))].join('\n') + '\n');
console.log(JSON.stringify({ totals: summary.totals, scenes: summary.scenes, review: summary.linesForReview, processing: summary.processing, cloud: summary.cloud }, null, 1));
for (const r of rows) if (r.C.missed.length || r.C.wrongNumbers.length || r.C.repeatsTeacher.length || r.Creview.wrongNumbers.length) console.log(r.id, r.kinds.join('/'), `C ${r.C.covered}/${r.C.facts} review ${r.Creview.covered}`, 'missed:', r.C.missed.join('; ') || '-', 'wrong:', r.C.wrongNumbers.join(' ') || '-', '| review wrong:', r.Creview.wrongNumbers.join(' ') || '-', 'repeats:', r.C.repeatsTeacher.join(';') || '-');
