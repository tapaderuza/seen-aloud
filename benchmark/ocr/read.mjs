// Reads the slides with one engine, inside the app's own code in Chromium. Usage: node benchmark/ocr/read.mjs <folder> <engine> [workers]
// ONLY=<pattern> reads some of them, to try a change quickly.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { serve } from '../../scripts/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [folder, engine, workers = '3'] = process.argv.slice(2);
const slides = JSON.parse(readFileSync(join(folder, 'truth.json'), 'utf8'));
const { url, close } = await serve([join(fileURLToPath(new URL('../..', import.meta.url)), 'dist-bench'), folder]);
const browser = await chromium.launch();
const out = {};
const todo = slides.filter((s) => new RegExp(process.env.ONLY ?? '', 'u').test(s.id));
await Promise.all(Array.from({ length: Number(workers) }, async () => {
  const page = await browser.newPage();
  await page.goto(`${url}/benchmark.html?engine=${engine}`);
  for (let s = todo.shift(); s; s = todo.shift()) {
    const r = await page.evaluate((i) => window.describeStill(i, '', 'es'), `/${s.image}`);
    if (process.argv.includes('-v')) console.log(s.id, r.milliseconds, 'ms');
    const cue = r.cues[0];
    out[s.id] = { ms: r.milliseconds, kind: r.scenes[0].kind, status: cue.status, text: cue.text, phrases: r.scenes[0].reading.phrases.map((p) => ({ text: p.text, conf: p.conf, box: p.box })), unread: r.scenes[0].reading.unread.length, issues: cue.issues.map((i) => `${i.code}:${i.excerpt}`), reading: r.scenes[0].reading };
  }
}));
await browser.close();
close();
writeFileSync(join(folder, `${engine}.json`), JSON.stringify(out));
