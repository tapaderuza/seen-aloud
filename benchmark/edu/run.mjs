// Runs the lecture analysis on the clips in a real Chromium and saves every raw result.
// Usage: node benchmark/edu/run.mjs <dev|eval> [out-dir] [--no-captions]
// Needs a build that includes the benchmark page: npm run build:bench
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../scripts/serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '../..');
const [split = 'dev', outArg] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const useCaptions = !process.argv.includes('--no-captions');
const out = outArg ?? join(here, 'results', `${split}${useCaptions ? '' : '-no-captions'}`);
const all = JSON.parse(readFileSync(join(here, 'clips.json'), 'utf8')).clips.filter((c) => c.split === split);
mkdirSync(out, { recursive: true });

const { url, close } = await serve([join(root, 'dist-bench'), here]);
const browser = await chromium.launch();
const outside = new Set();
const runs = [];
const queue = [...all];
await Promise.all(
  Array.from({ length: Math.min(4, cpus().length) }, async () => {
    const page = await browser.newPage();
    page.on('request', (r) => { if (!r.url().startsWith(url) && /^https?:/.test(r.url())) outside.add(r.url()); });
    await page.goto(`${url}/benchmark.html${process.env.ENGINE ? `?engine=${process.env.ENGINE}` : ''}`);
    for (let clip; (clip = queue.shift()); ) {
      const result = await page.evaluate(([v, c, l]) => window.analyzeClip(v, c, l), [`/clips/${clip.id}.mp4`, useCaptions ? `/clips/${clip.id}.vtt` : null, clip.lang]);
      const previous = await page.evaluate(([v, c, l]) => window.analyzeClipPrevious(v, c, l), [`/clips/${clip.id}.mp4`, useCaptions ? `/clips/${clip.id}.vtt` : null, clip.lang]);
      runs.push({ id: clip.id, ...result, previous });
    }
  }),
);
runs.sort((a, b) => a.id.localeCompare(b.id));
const meta = {
  split, captions: useCaptions, date: new Date().toISOString(),
  commit: execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(),
  uncommittedChanges: execSync('git status --porcelain -- src', { cwd: root }).toString().trim() !== '',
  browser: `Chromium ${browser.version()}`, cpu: cpus()[0].model, cores: cpus().length, node: process.version, pagesInParallel: Math.min(4, cpus().length),
  requestsToOtherHosts: [...outside],
};
await browser.close();
close();
writeFileSync(join(out, 'runs.json'), `${JSON.stringify({ meta, runs }, null, 1)}\n`);
console.log(`${runs.length} clips, ${(runs.reduce((s, r) => s + r.milliseconds, 0) / 1000).toFixed(1)} s of processing, other hosts contacted: ${outside.size}`);
for (const r of runs) for (const c of r.track.cues) console.log(`${r.id} ${r.track.scenes.find((s) => s.id === c.sceneId).kind} [${c.status}${c.silentReason ? ':' + c.silentReason : ''}] ${c.issues.map((i) => i.code).join(',')} ${c.extended ? 'EXT' : ''} ${c.start} | ${c.text}`);
