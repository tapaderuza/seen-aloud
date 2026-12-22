// Runs the whole analysis on recorded lessons, without captions, and saves each line with the picture it is about.
// Usage: node benchmark/ocr/videos.mjs <folder with videos> <out> [how many at once]
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../scripts/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [folder, out, workers = '2'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const todo = readdirSync(folder).filter((f) => new RegExp(process.env.ONLY ?? '', 'u').test(f) && !existsSync(join(out, `${f}.json`)));
const { url, close } = await serve([process.env.DIST ?? join(fileURLToPath(new URL('../..', import.meta.url)), 'dist-bench'), folder]);
const browser = await chromium.launch();
await Promise.all(Array.from({ length: Number(workers) }, async () => {
  const page = await browser.newPage();
  await page.goto(`${url}/benchmark.html`);
  let now = '';
  const watch = process.env.PROGRESS && setInterval(async () => console.log(new Date().toISOString().slice(11, 19), now, await page.title().catch(() => '')), 30000);
  for (let f = todo.shift(); f; f = todo.shift()) {
    now = f;
    try {
      const { track, milliseconds, ledger } = await page.evaluate((v) => window.analyzeClip(v, null, 'es'), `/${encodeURIComponent(f)}`);
      const memory = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? 0);
      for (const s of track.scenes) execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(s.keyframeTime), '-i', join(folder, f), '-frames:v', '1', '-vf', 'scale=960:-2', join(out, `${f}-${s.id}.jpg`)]);
      writeFileSync(join(out, `${f}.json`), JSON.stringify({ file: f, seconds: track.duration, milliseconds, memory, ledger, scenes: track.scenes.map((s) => ({ id: s.id, start: s.start, end: s.end, keyframeTime: s.keyframeTime, kind: s.kind, unread: s.reading.unread.length, reading: s.reading })), cues: track.cues.map((c) => ({ sceneId: c.sceneId, status: c.status, text: c.text, silent: c.silentReason, issues: c.issues.map((i) => `${i.code}:${i.excerpt}`) })) }, null, 1));
      console.log(f, `${Math.round(track.duration)} s, ${track.scenes.length} scenes, ${Math.round(milliseconds / 1000)} s`);
    } catch (e) { console.log(f, 'FAILED', e.message.split('\n')[0]); }
  }
  clearInterval(watch);
}));
await browser.close();
close();
