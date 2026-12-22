// Time to read one frame with each engine, in one page of a real Chromium. Usage: node benchmark/edu/speed.mjs <image...>
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../scripts/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const images = process.argv.slice(2);
const { url, close } = await serve([join(fileURLToPath(new URL('../..', import.meta.url)), 'dist-bench'), dirname(images[0])]);
const browser = await chromium.launch();
for (const engine of ['tesseract', 'pp-ocrv6']) {
  const page = await browser.newPage();
  await page.goto(`${url}/benchmark.html?engine=${engine}`);
  const times = [];
  for (const i of images) times.push((await page.evaluate((x) => window.describeStill(x, '', 'es'), `/${basename(i)}`)).milliseconds);
  console.log(engine, 'ms per frame (the first one loads the engine):', times.join(' '));
  await page.close();
}
await browser.close();
close();
