// Draws two more moments for the demo page and saves what the app really says about them. Needs: npm run build:bench.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { serve } from '../serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../..', import.meta.url));
const { url, close } = await serve([`${root}dist-bench`]);
const browser = await chromium.launch();
const slide = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const css = `body{margin:0;width:1280px;height:720px;box-sizing:border-box;padding:60px 80px;font:34px 'Liberation Sans',Arial,sans-serif;background:#fff;color:#14213d}h1{font-size:46px;margin:0 0 50px}pre{font:36px/1.6 'Liberation Mono',monospace;margin:0}`;
const page = (body) => `<!doctype html><meta charset=utf-8><style>${css}</style>${body}`;
const loop = (n) => page(`<pre>total = 0\ni = 0\nwhile i &lt; ${n}:\n    total = total + i\n    i = i + 1\nprint(total)</pre>`);
const boxes = (title, names) => page(`<h1>${title}</h1><svg width="1120" height="420" font-size="32"><defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#14213d"/></marker></defs>${names.map((n, i) => `<rect x="${10 + i * 390}" y="130" width="290" height="130" rx="10" fill="none" stroke="#457b9d" stroke-width="5"/><text x="${155 + i * 390}" y="206" text-anchor="middle" fill="#14213d">${n}</text>${i < 2 ? `<line x1="${304 + i * 390}" y1="195" x2="${396 + i * 390}" y2="195" stroke="#14213d" stroke-width="5" marker-end="url(#a)"/>` : ''}`).join('')}</svg>`);
const EXAMPLES = {
  es: [
    { id: 'code', before: loop(5), body: loop(8), said: 'Y ahora, si cambiamos esto, el resultado es otro.', edits: [['8', '9'], ['menor', 'mayor']] },
    { id: 'diagram', body: boxes('Ciclo del agua', ['Evaporación', 'Condensación', 'Precipitación']), said: 'El proceso es este que tenéis en pantalla.', edits: [] },
  ],
  en: [
    { id: 'code', before: loop(5), body: loop(8), said: 'And now, if we change this, the result is another one.', edits: [['8', '9'], ['less', 'greater']] },
    { id: 'diagram', body: boxes('Water cycle', ['Evaporation', 'Condensation', 'Precipitation']), said: 'The process is this one you have on screen.', edits: [] },
  ],
};
const app = await browser.newPage();
await app.goto(`${url}/benchmark.html`);
for (const [lang, list] of Object.entries(EXAMPLES)) {
  const out = [];
  for (const { before, body, ...e } of list) {
    const shot = async (html, file) => {
      await slide.setContent(html);
      const bytes = await slide.screenshot({ type: 'jpeg', quality: 82, ...(file && { path: `${root}public/demo/${file}` }) });
      return `data:image/jpeg;base64,${bytes.toString('base64')}`;
    };
    const old = before && (await shot(before, `${lang}-${e.id}-before.jpg`));
    const now = await shot(body, `${lang}-${e.id}.jpg`);
    const r = await app.evaluate(([i, s, l, b]) => window.describeStill(i, s, l, b), [now, e.said, lang, old]);
    const cue = r.cues.at(-1);
    out.push({ ...e, hasBefore: Boolean(before), scene: r.scenes.at(-1), cue });
    console.log(lang, e.id, cue.status, '|', cue.text, '|', cue.issues.map((i) => i.code).join());
  }
  writeFileSync(`${root}public/demo/examples-${lang}.json`, `${JSON.stringify(out)}\n`);
}
await browser.close();
close();
