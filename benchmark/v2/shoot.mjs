// Photographs the HTML slides of a set.
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = resolve(process.argv[2]);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
for (const f of readdirSync(join(out, 'html'))) {
  await page.goto(`file://${join(out, 'html', f)}`);
  await page.screenshot({ path: join(out, f.replace('.html', '.png')) });
}
await browser.close();
