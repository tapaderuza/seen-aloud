// The three flows, with the keyboard only. After each step it prints what Orca said. Called by run.sh.
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../scripts/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../..', import.meta.url));
const [log, ...only] = process.argv.slice(2);
const demo = join(root, 'public/demo');
const { url, close } = await serve([join(root, 'dist')]);
const chrome = spawn(process.env.CHROME, ['--no-sandbox', '--no-first-run', '--force-renderer-accessibility', '--lang=es-ES', '--remote-debugging-port=9333', '--autoplay-policy=no-user-gesture-required', `--user-data-dir=${process.env.HOME}/profile`, '--window-size=1280,880', '--disable-gpu', '--disable-component-update', '--proxy-bypass-list=127.0.0.1', `${url}/#/`], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 6000));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const page = browser.contexts()[0].pages().find((p) => p.url().startsWith(url));
await page.evaluate(() => navigator.language).then((l) => l.startsWith('es') || page.locator('#language').click());
page.on('dialog', (d) => d.accept());
const out = [];
let seen = 0;
const spoken = () => [...readFileSync(log, 'utf8').matchAll(/SPEECH OUTPUT: '(.*?)' \{/gu)].map((m) => m[1]);
const say = (line) => (out.push(line), console.log(line));
/** Does something, waits until Orca has been quiet for a while, and writes down what it said meanwhile. */
async function step(name, act, quiet = 1500, most = 20000) {
  await act();
  const start = Date.now();
  let [n, since] = [spoken().length, Date.now()];
  while (Date.now() - since < quiet && Date.now() - start < most) {
    await page.waitForTimeout(150);
    if (spoken().length !== n) [n, since] = [spoken().length, Date.now()];
  }
  const all = spoken();
  say(`\n> ${name}`);
  for (const l of all.slice(seen)) if (!/^(tab|return|space|escape)$/u.test(l)) say(`  ${l}`);
  seen = all.length;
}
// Keys go to the window as a person's would, so that Orca hears them too.
const key = (...k) => async () => { for (const x of k) { execFileSync('xdotool', ['key', x]); await page.waitForTimeout(700); } };
const press = (name, exact = true, role = 'button') => async () => { await page.getByRole(role, { name, exact }).first().focus(); await page.waitForTimeout(900); execFileSync('xdotool', ['key', 'Return']); };
const flows = {
  async demo() {
    await step('open the demo', press('Demostración', true, 'link'), 2500);
    await step('H, H: headings', key('h', 'h', 'h'));
    await step('answer "No se puede saber"', press('No se puede saber'), 3000);
    await step('listen with descriptions', press('Escuchar con audiodescripción'), 4000, 30000);
    await step('change 91 to 95', press('Cambiar 91 por 95'), 3000);
    await step('back to the original', press('Volver al original'), 2500);
    await step('approve', press('Aprobar esta descripción'), 2500);
  },
  async teacher() {
    await step('open the teacher page', press('Profesorado', true, 'link'), 2500);
    await step('analyse without a video', press('Buscar lo que la voz no cuenta'), 2500);
    await page.setInputFiles('#te-video', join(demo, 'lecture-es.mp4'));
    await page.setInputFiles('#te-captions', join(demo, 'lecture-es.vtt'));
    await step('analyse', press('Buscar lo que la voz no cuenta'), 9000, 90000);
    await step('Tab x6 through the results', key('Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab'));
    await step('edit a line with a wrong figure', async () => { await page.locator('.scene details > summary').first().click(); await page.locator('#scene-1-text').focus(); await page.locator('#scene-1-text').fill('La precisión sube del 62 % al 97 %.'); }, 3000);
    await step('leave the field', key('Tab'), 2500);
  },
  async student() {
    await step('open the student page', press('Estudiantes', true, 'link'), 2500);
    await step('try the example', press('Probar con la clase de ejemplo'), 4000);
    await page.locator('.settings summary').click();
    await step('choose text for the screen reader', async () => { await page.getByLabel('Quién lee las descripciones').focus(); await page.getByLabel('Quién lee las descripciones').selectOption('text'); }, 2500);
    await step('next scene', press('Escena siguiente'), 2500);
    await step('K in browse mode: Orca keeps the letter', key('k'), 1500);
    await step('play with the button, until a description', async () => { await page.locator('.lecture video').focus(); await page.waitForTimeout(900); await key('space')(); }, 9000, 45000);
    await step('button: descriptions off', press('Audiodescripción'), 2500);
    await step('button: repeat', press('Repetir'), 2500);
  },
};
for (const [name, flow] of Object.entries(flows)) if (!only.length || only.includes(name)) { say(`\n## ${name}`); await flow().catch((e) => say(`  !! ${String(e.message).split('\n')[0]}`)); }
writeFileSync(join(root, 'e2e/results/orca.txt'), `Orca ${execFileSync(process.env.PY, ['-c', 'from orca import orca_platform as p; print(p.version)'], { encoding: 'utf8' }).trim()}, Chromium ${browser.version()}, ${new Date().toISOString().slice(0, 10)}. What Orca sent to the voice; nobody listened to it.\n${out.join('\n')}\n`);
await browser.close();
chrome.kill();
close();
process.exit(0);
