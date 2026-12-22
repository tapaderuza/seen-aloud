// Runs the real analysis on the demo lectures and saves the track and key frames that the demo page opens with.
// Needs: npm run build:bench, ffmpeg.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { serve } from '../serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../..', import.meta.url));
const { url, close } = await serve([`${root}dist-bench`]);
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`${url}/benchmark.html`);
for (const lang of ['es', 'en']) {
  const r = await page.evaluate(([v, c, l]) => window.analyzeClip(v, c, l), [`/demo/lecture-${lang}.mp4`, `/demo/lecture-${lang}.vtt`, lang]);
  r.track.title = lang === 'es' ? 'Clase de ejemplo' : 'Example lecture';
  r.track.fileName = `lecture-${lang}.mp4`;
  writeFileSync(`${root}public/demo/lecture-${lang}.json`, `${JSON.stringify({ browser: `Chromium ${browser.version()}`, milliseconds: r.milliseconds, ledger: r.ledger, track: r.track })}\n`);
  for (const s of r.track.scenes) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(s.keyframeTime), '-i', `${root}public/demo/lecture-${lang}.mp4`, '-frames:v', '1', '-q:v', '3', `${root}public/demo/${lang}-${s.id}.jpg`]);
  for (const c of r.track.cues) console.log(lang, c.sceneId, c.status, c.extended, c.start, c.text, '|', c.issues.map((i) => i.code).join());
  console.log(r.milliseconds, 'ms');
}
await browser.close();
close();
