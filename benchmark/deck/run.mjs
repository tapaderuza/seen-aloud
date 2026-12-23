// Reads lessons that have both a recording and the PDF of the slides, and writes each one twice from the same readings:
// without the PDF and with it. Everything stays in the work folder, outside the repository.
// Usage: npm run build:bench && node benchmark/deck/run.mjs <folder with ID.mp4 and ID.pdf> <output folder> [pages at once]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../scripts/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../..', import.meta.url));
const [work, out, many = '2'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const queue = readdirSync(work).filter((f) => f.endsWith('.mp4')).map((f) => f.slice(0, -4)).filter((id) => !process.env.ONLY || process.env.ONLY.split(',').includes(id));
const { url, close } = await serve([process.env.DIST ?? join(root, 'dist-bench'), work]);
const browser = await chromium.launch();
const outside = new Set();
await Promise.all(Array.from({ length: Number(many) }, async () => {
  for (let id; (id = queue.shift()); ) {
    const page = await browser.newPage();
    page.on('request', (r) => /^https?:/.test(r.url()) && !r.url().startsWith(url) && outside.add(r.url()));
    try {
      await page.goto(`${url}/benchmark.html`);
      const kept = join(out, `${id}.read.json`);
      if (!existsSync(kept)) {
        const r = await page.evaluate((v) => window.analyzeClip(`/${v}.mp4`, null, 'es', `/${v}.pdf`), id);
        writeFileSync(kept, JSON.stringify({ inputs: r.inputs, gaps: r.gaps, duration: r.track.duration, milliseconds: r.milliseconds }));
      }
      const { inputs, gaps, duration, milliseconds } = JSON.parse(readFileSync(kept, 'utf8'));
      const said = join(work, `${id}.said.json`);
      const captions = existsSync(said) ? JSON.parse(readFileSync(said, 'utf8')) : [];
      const write = (deck) => page.evaluate(([a, b, c, d]) => window.rewrite(a, b, c, d, 'es').catch((e) => ({ error: `${e.code ?? ''} ${e.message}` })), [inputs, deck, captions, gaps]);
      const [plain, paged] = [await write(null), await write(`/${id}.pdf`)];
      writeFileSync(join(out, `${id}.json`), JSON.stringify({ id, duration, milliseconds, plain, paged }));
      const count = (r) => r.error ?? ['supported', 'review', 'silent'].map((s) => r.cues.filter((c) => c.status === s).length).join('/');
      const notes = paged.scenes?.map((s) => s.reading.deck).filter(Boolean) ?? [];
      const sum = (k) => notes.reduce((n, d) => n + d[k], 0);
      console.log(`${id} ${Math.round(duration)} s, read in ${Math.round(milliseconds / 1000)} s; released/held/silent: ${count(plain)} -> ${count(paged)}; page found ${notes.length}/${paged.scenes?.length}; lines confirmed ${sum('confirmed')}, corrected ${sum('corrected')}, differ ${notes.reduce((n, d) => n + d.differs.length, 0)}`);
    } catch (e) { console.log(`${id} ERROR ${String(e).slice(0, 300)}`); }
    await page.close();
  }
}));
await browser.close();
close();
console.log('other hosts:', [...outside].length ? [...outside] : 'none');
