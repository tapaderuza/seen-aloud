// Reads each drawn formula with the whole app, as a slide, and compares it with the LaTeX it was drawn from.
// Usage: npm run build:bench && node benchmark/formulas/run.mjs <folder made by make.py> [out.json]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../scripts/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [folder, out] = process.argv.slice(2);
const items = JSON.parse(readFileSync(join(folder, 'formulas.json'), 'utf8'));
const { url, close } = await serve([join(fileURLToPath(new URL('../..', import.meta.url)), 'dist-bench'), folder]);
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('console', (m) => ['warning', 'error'].includes(m.type()) && !m.text().startsWith('Canvas2D') && console.log('  page:', m.text().slice(0, 200)));
await page.goto(`${url}/benchmark.html`);
/** Both ways of writing the same thing in LaTeX come to one. */
export function key(tex) {
  let t = tex.replace(/\\operatorname\*?\s*\{([^{}]*)\}/gu, (_, x) => `\\${x.replace(/\s/gu, '')} `);
  t = t.replace(/\\(?:left|right|mathrm|mathbf|mathit|bf|rm|limits|displaystyle|[,;!: ])(?![A-Za-z])|~/gu, ' ').replace(/\\[dt]frac/gu, '\\frac');
  t = t.replace(/\\underset\s*\{([^{}]*)\}\s*\{\s*\\overset\s*\{([^{}]*)\}\s*\{\s*\\sum\s*\}\s*\}/gu, '\\sum_{$1}^{$2}').replace(/\\mathop\s*\{([^{}]*)\}/gu, '$1').replace(/\\O(?![A-Za-z])/gu, '\\emptyset');
  for (const [a, b] of [['ne', 'neq'], ['le', 'leq'], ['ge', 'geq'], ['bar', 'overline'], ['varnothing', 'emptyset'], ['rightarrow', 'to'], ['mid', '|'], ['vert', '|'], ['Vert', '|\\!|'], ['prime', "'"]]) t = t.replace(new RegExp(`\\\\${a}(?![A-Za-z])`, 'gu'), b.length > 2 && /^[a-z]/u.test(b) ? `\\${b}` : b === 'to' ? '\\to' : b);
  t = t.replace(/\\\|/gu, '||').replace(/\|\\!\|/gu, '||').replace(/\s+/gu, '').replace(/\^\{('+)\}|\^(')/gu, '$1$2');
  for (let i = 0; i < 6; i++) t = t.replace(/\{([^{}\\]|\\[A-Za-z]+)\}/gu, '$1').replace(/(^|[=+(])\{((?:[^{}]|\{[^{}]*\})*)\}(?=$|[=+)\\A-Za-z0-9])/gu, '$1$2').replace(/\{(\\frac(?:[^{}]|\{[^{}]*\})*)\}(?=$|=|\+)/gu, '$1');
  return t;
}
const rows = [];
for (const x of items) {
  const { scenes, cues, milliseconds } = await page.evaluate(([i, l]) => window.describeStill(i, '', l), [`/${x.image}`, 'es']);
  const found = scenes[0].reading.formulas ?? [];
  const right = found.length === 1 && key(found[0].tex) === key(x.tex);
  rows.push({ id: x.id, tex: x.tex, right, sure: found.some((f) => f.sure), released: cues[0].status === 'supported', said: cues[0].text, issues: cues[0].issues.map((i) => i.code), read: found.map((f) => f.tex), words: scenes[0].reading.phrases.map((p) => p.text).join(' | '), ms: milliseconds });
}
const n = (f) => rows.filter(f).length;
console.log(JSON.stringify({ formulas: rows.length, readRight: n((r) => r.right), releasedAlone: n((r) => r.released), releasedRight: n((r) => r.released && r.right), releasedWrong: n((r) => r.released && !r.right), msMedian: rows.map((r) => r.ms).sort((a, b) => a - b)[rows.length >> 1] }));
if (process.env.SHOW) for (const r of rows) console.log(r.right ? 'ok ' : 'BAD', r.released ? 'released' : `held ${r.issues}`, '\n   ', r.tex, '\n   ', r.read.join(' ## '), '\n   ', r.said, '\n   ', r.words);
if (out) writeFileSync(out, JSON.stringify(rows, null, 1));
await browser.close();
close();
