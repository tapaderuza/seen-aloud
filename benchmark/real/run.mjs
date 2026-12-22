// Runs the lecture analysis on the sampled real moments. Results stay in the work folder, outside the repository.
// Usage: npm run build:bench && node benchmark/real/run.mjs <work folder> [name]
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../scripts/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../..', import.meta.url));
const [work, name = 'runs'] = process.argv.slice(2);
const queue = JSON.parse(readFileSync(join(work, 'sample.json'), 'utf8'));
const { url, close } = await serve([join(root, 'dist-bench'), work]);
const browser = await chromium.launch();
const outside = new Set();
const runs = [];
await Promise.all(Array.from({ length: 4 }, async () => {
  const page = await browser.newPage();
  page.on('request', (r) => /^https?:/.test(r.url()) && !r.url().startsWith(url) && outside.add(r.url()));
  await page.goto(`${url}/benchmark.html${process.env.ENGINE ? `?engine=${process.env.ENGINE}` : ''}`);
  for (let m; (m = queue.shift()); ) {
    try {
      const r = await page.evaluate(([v, c]) => window.analyzeClip(v, c, 'en'), [`/clips/${m.id}.mp4`, `/clips/${m.id}.vtt`]);
      runs.push({ id: m.id, type: m.type, milliseconds: r.milliseconds, track: r.track });
    } catch (e) { runs.push({ id: m.id, type: m.type, error: String(e).slice(0, 300) }); }
  }
}));
await browser.close();
close();
runs.sort((a, b) => a.id.localeCompare(b.id));
const commit = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim();
const changed = execSync('git status --porcelain -- src', { cwd: root }).toString().trim() !== '';
writeFileSync(join(work, `${name}.json`), JSON.stringify({ commit, uncommittedChanges: changed, otherHosts: [...outside], runs }, null, 1));
for (const r of runs) {
  if (r.error) { console.log(`${r.id} ERROR ${r.error}`); continue; }
  const cues = r.track.cues;
  if (!cues.length) console.log(`${r.id} ${r.type} -- no cue; scenes: ${r.track.scenes.map((s) => s.kind)}`);
  for (const c of cues) console.log(`${r.id} ${r.type} ${r.track.scenes.find((s) => s.id === c.sceneId).kind} [${c.status}${c.silentReason ? `:${c.silentReason}` : ''}] ${c.issues.map((i) => i.code).join(',')} | ${c.text.slice(0, 260)}`);
}
