// What the app says of each presentation, from the readings that read.mjs saved. It reads nothing again, so it takes seconds.
// Usage: node benchmark/ocr/describe.mjs <folder> <engine>
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../scripts/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [folder, engine] = process.argv.slice(2);
const slides = JSON.parse(readFileSync(join(folder, 'truth.json'), 'utf8'));
const read = JSON.parse(readFileSync(join(folder, `${engine}.json`), 'utf8'));
const { url, close } = await serve([join(fileURLToPath(new URL('../..', import.meta.url)), 'dist-bench'), folder]);
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`${url}/benchmark.html`);
const decks = Map.groupBy(slides.filter((s) => read[s.id]), (s) => s.deck);
for (const deck of decks.values()) {
  deck.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  const r = await page.evaluate((readings) => window.describeDeck(readings, 'es'), deck.map((s) => read[s.id].reading));
  for (const [i, s] of deck.entries()) {
    const cues = r.cues.filter((c) => c.sceneId === `s${i + 1}`);
    // Lines the app leaves out or merges have no cue of their own.
    Object.assign(read[s.id], { kind: r.scenes[i].kind, status: cues.length ? (cues.some((c) => c.status === 'review') ? 'review' : 'supported') : 'none', text: cues.map((c) => c.text).join(' '), issues: cues.flatMap((c) => c.issues.map((x) => `${x.code}:${x.excerpt}`)) });
  }
}
await browser.close();
close();
writeFileSync(join(folder, `${engine}.json`), JSON.stringify(read));
