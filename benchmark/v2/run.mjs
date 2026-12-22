// Runs the app's own code on a V2 set, in Chromium. Usage: [ENGINE=tesseract] node benchmark/v2/run.mjs <folder> <out.json>
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../scripts/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../..', import.meta.url));
const [folder, out] = process.argv.slice(2);
const moments = JSON.parse(readFileSync(join(folder, 'moments.json'), 'utf8'));
const { url, close } = await serve([join(root, 'dist-bench'), folder]);
const browser = await chromium.launch();
const outside = new Set();
const runs = [];
const todo = [...moments];
await Promise.all(Array.from({ length: Number(process.env.PAGES ?? 4) }, async () => {
  const page = await browser.newPage();
  page.on('request', (r) => { if (!r.url().startsWith(url) && /^https?:/.test(r.url())) outside.add(r.url()); });
  await page.goto(`${url}/benchmark.html?engine=${process.env.ENGINE ?? 'auto'}`);
  for (let m = todo.shift(); m; m = todo.shift()) {
    const r = await page.evaluate(([i, s, l, b]) => window.describeStill(i, s, l, b), [`/${m.image}`, m.said, m.lang, m.before && `/${m.before}`]);
    const cue = r.cues.at(-1);
    const scene = r.scenes.at(-1);
    runs.push({ id: m.id, engine: r.engine, ms: Math.round(r.milliseconds / r.scenes.length), kind: scene.kind, text: cue.text, longest: cue.levels.extended, status: cue.status, silentReason: cue.silentReason, issues: cue.issues, seconds: Math.max(0, cue.end - cue.start), facts: scene.facts.length, said: scene.reading.phrases.map((p) => p.text), reading: scene.reading, readingBefore: r.scenes.length > 1 ? r.scenes[0].reading : undefined });
  }
}));
runs.sort((a, b) => a.id.localeCompare(b.id));
const git = (c) => execSync(`git ${c}`, { cwd: root }).toString().trim();
writeFileSync(out, `${JSON.stringify({ meta: { commit: git('rev-parse --short HEAD'), uncommittedChanges: git('status --porcelain -- src') !== '', engine: runs[0].engine, browser: `Chromium ${browser.version()}`, cpu: cpus()[0].model, cores: cpus().length, requestsToOtherHosts: [...outside] }, runs }, null, 1)}\n`);
await browser.close();
close();
