// Runs the real analysis on the example lectures and on those of the evaluation, and saves the track and the key
// frames that the pages open with. Nothing in them is corrected by hand. Needs: npm run build:bench, ffmpeg.
// Usage: node scripts/demo/analyze.mjs [name ...]
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { serve } from '../serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../..', import.meta.url));
const TITLES = { lecture: ['Clase de ejemplo', 'Example lecture'], code: ['Un cambio en un programa', 'A change in a program'], formula: ['Una fórmula', 'A formula'], a: ['El agua que usamos en casa'], b: ['Cómo vamos al trabajo'], practice: ['Clase de práctica'] };
const jobs = [
  ...['lecture', 'code', 'formula'].flatMap((n) => ['es', 'en'].map((lang, i) => ({ file: `demo/${n}-${lang}`, lang, title: TITLES[n][i], shot: (s) => `demo/${n === 'lecture' ? '' : `${n}-`}${lang}-${s}.jpg` }))),
  // One reading of the picture for the three versions of the voice: the page compares each of them when it is chosen.
  ...['es', 'en'].map((lang, i) => ({ file: `demo/voice-${lang}-1`, out: `demo/voice-${lang}`, lang, title: ['Acierto de dos modelos', 'Accuracy of two models'][i], shot: (s) => `demo/voice-${lang}-${s}.jpg` })),
  ...['a', 'b', 'practice'].map((n) => ({ file: `study/${n}`, out: `study/${n}-track`, lang: 'es', title: TITLES[n][0], shot: (s) => `study/${n}-${s}.jpg` })),
].filter((j) => process.argv.length < 3 || process.argv.slice(2).some((w) => j.file.includes(w)));
const { url, close } = await serve([`${root}dist-bench`]);
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`${url}/benchmark.html`);
for (const { file, out = file, lang, title, shot } of jobs) {
  const r = await page.evaluate(([v, c, l]) => window.analyzeClip(v, c, l), [`/${file}.mp4`, `/${file}.vtt`, lang]);
  r.track.title = title;
  r.track.fileName = `${file.split('/')[1]}.mp4`;
  writeFileSync(`${root}public/${out}.json`, `${JSON.stringify({ browser: `Chromium ${browser.version()}`, milliseconds: r.milliseconds, ledger: r.ledger, track: r.track })}\n`);
  for (const s of r.track.scenes) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(s.keyframeTime), '-i', `${root}public/${file}.mp4`, '-frames:v', '1', '-q:v', '3', `${root}public/${shot(s.id)}`]);
  console.log(`${file}: ${r.milliseconds} ms`);
  for (const c of r.track.cues) console.log('  ', c.sceneId, c.status, c.extended ? 'holds' : 'fits', c.start, c.text, '|', c.issues.map((i) => i.code).join());
}
await browser.close();
close();
