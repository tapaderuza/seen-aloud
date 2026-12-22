// The whole way to a virtual campus, with a Moodle that you run yourself: describe, review, approve, export, upload, play, live text, keyboard.
// docs/spinuoc/MOODLE_VALIDATION.md says how to start one. Usage: npm run build && node e2e/moodle.mjs <moodle address> <course id> <folder for pictures>
// Users "profe" (teacher) and "estudiante" (student), with the password in MOODLE_PASSWORD.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../scripts/serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [moodle, course, pictures] = process.argv.slice(2);
mkdirSync(pictures, { recursive: true });
const root = fileURLToPath(new URL('..', import.meta.url));
const demo = join(root, 'public/demo');
const { url, close } = await serve([join(root, 'dist')]);
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const steps = [];
let broken = false;
const step = async (name, work) => { if (broken) return; const from = performance.now(); try { const note = await work(); steps.push({ name, ok: true, note, seconds: Math.round((performance.now() - from) / 100) / 10 }); console.log('ok  ', name, note ?? ''); } catch (e) { steps.push({ name, ok: false, note: e.message.split('\n')[0] }); broken = true; console.log('FAIL', name, e.message.split('\n').slice(0, 4).join(' | ')); } };
const login = async (user) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(25_000);
  await page.goto(`${moodle}/login/index.php`);
  await page.fill('#username', user);
  await page.fill('#password', process.env.MOODLE_PASSWORD ?? '');
  await page.press('#password', 'Enter');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  return page;
};
let zip, activity, student, frame;
const app = await (await browser.newContext({ locale: 'es-ES' })).newPage();
await step('1 describe the lesson', async () => {
  await app.goto(`${url}/#/profesor`);
  await app.waitForSelector('#te-video', { state: 'attached', timeout: 10_000 });
  await app.setInputFiles('#te-video', join(demo, 'lecture-es.mp4'));
  await app.setInputFiles('#te-captions', join(demo, 'lecture-es.vtt'));
  await app.getByRole('button', { name: 'Buscar lo que la voz no cuenta' }).click();
  await app.waitForSelector('.scene', { timeout: 60_000 });
  return `${await app.locator('.scene').count()} scenes`;
});
await step('2 nothing leaves without approval', async () => {
  let left = false;
  app.once('download', () => (left = true));
  await app.getByRole('button', { name: 'Paquete para el campus virtual' }).click();
  await app.getByText('No hay ninguna descripción aprobada').waitFor();
  assert.equal(left, false);
});
await step('3 review and approve', async () => {
  for (let i = 0; i < await app.locator('.scene').count(); i++) {
    const b = app.locator('.scene').nth(i).getByRole('button', { name: /^Aprobar/u }).first();
    if (await b.isVisible()) await b.click();
  }
  return await app.locator('.review .summary').textContent();
});
await step('4 export the package', async () => {
  const [file] = await Promise.all([app.waitForEvent('download', { timeout: 90_000 }), app.getByRole('button', { name: 'Paquete para el campus virtual' }).click()]);
  zip = join(mkdtempSync(join(tmpdir(), 'moodle-')), file.suggestedFilename());
  await file.saveAs(zip);
  return `${file.suggestedFilename()}, ${Math.round(readFileSync(zip).length / 1024)} KB`;
});
await step('5 the teacher uploads it as a SCORM activity', async () => {
  const page = await login('profe');
  await page.goto(`${moodle}/course/modedit.php?add=scorm&course=${course}&section=1`);
  await page.fill('#id_name', 'Clase con audiodescripción');
  await page.locator('#fitem_id_packagefile .fp-btn-add a').click();
  await page.locator('.fp-repo-name', { hasText: /Upload a file/u }).first().click();
  await page.setInputFiles('.fp-upload-form input[type=file]', zip);
  await page.locator('.fp-upload-btn').click();
  await page.locator('#fitem_id_packagefile .fp-filename', { hasText: '.zip' }).first().waitFor();
  await page.screenshot({ path: join(pictures, '1-upload.png') });
  await page.click('#id_submitbutton');
  await page.waitForURL(/mod\/scorm\/view\.php/u, { timeout: 15_000 }).catch(async (e) => { await page.screenshot({ path: join(pictures, 'failure.png') }); throw new Error(`${page.url()} ${await page.locator('.invalid-feedback:visible, .alert:visible').allTextContents()} ${e.message}`); });
  activity = page.url();
  assert.equal(await page.locator('.alert-danger').count(), 0);
});
await step('6 the student opens it and the video plays', async () => {
  student = await login('estudiante');
  await student.goto(activity);
  const enter = student.locator('#scormviewform input[type=submit], #scormviewform button[type=submit]').first();
  const [popup] = await Promise.all([student.context().waitForEvent('page', { timeout: 4000 }).catch(() => null), enter.click()]);
  if (popup) student = popup;
  await student.waitForSelector('#scorm_object', { timeout: 25_000 });
  frame = student.frameLocator('#scorm_object');
  await frame.locator('video').waitFor();
  const seconds = await frame.locator('video').evaluate(async (v) => { await v.play(); await new Promise((r) => setTimeout(r, 2500)); v.pause(); return v.currentTime; });
  assert.ok(seconds > 1, `only ${seconds} s`);
  await student.screenshot({ path: join(pictures, '2-student.png') });
  return `${await frame.locator('ol li').count()} descriptions as text, played ${seconds.toFixed(1)} s`;
});
await step('7 the live text shows the description being said', async () => {
  await frame.locator('#live').check();
  await frame.locator('[data-t]').first().click();
  const now = frame.locator('#now');
  await student.waitForTimeout(1500);
  const text = await now.textContent();
  assert.ok(text.length > 10 && (await frame.locator('ol li').first().textContent()).includes(text));
  await student.screenshot({ path: join(pictures, '3-live-text.png') });
  return text;
});
await step('8 everything works with the keyboard alone', async () => {
  await frame.locator('video').evaluate((v) => { v.pause(); v.currentTime = 0; });
  await frame.locator('#live').focus();
  await student.keyboard.press('Space');
  assert.equal(await frame.locator('#live').isChecked(), false);
  await student.keyboard.press('Tab');
  assert.equal(await frame.locator('[data-t]').first().evaluate((b) => b === document.activeElement), true);
  await student.keyboard.press('Enter');
  await student.waitForTimeout(600);
  assert.ok(await frame.locator('video').evaluate((v) => !v.paused && v.currentTime > 0));
});
await step('9 axe inside the package, and the end is recorded', async () => {
  const f = student.frames().find((x) => /loadSCO|pluginfile|index\.html/u.test(x.url()) && x !== student.mainFrame());
  const inner = student.frames().find((x) => /index\.html/u.test(x.url())) ?? f;
  await inner.evaluate(readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'));
  const r = await inner.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }));
  assert.deepEqual(r.violations.map((v) => v.id), []);
  await inner.evaluate(async () => { const v = document.querySelector('video'); v.currentTime = v.duration - 0.5; await v.play(); await new Promise((ok) => v.addEventListener('ended', ok)); });
  await student.waitForTimeout(1500);
  const teacher = await login('profe');
  await teacher.goto(activity.replace('view.php', 'report.php').replace(/&.*$/u, ''));
  const report = await teacher.locator('body').textContent();
  await teacher.screenshot({ path: join(pictures, '4-report.png') });
  assert.match(report, /estudiante/u);
  return `axe 0 violations (${r.passes.length} rules), incomplete: ${r.incomplete.map((v) => v.id).join(' ') || 'none'}`;
});
writeFileSync(join(pictures, 'steps.json'), `${JSON.stringify({ browser: browser.version(), steps }, null, 1)}\n`);
await browser.close();
close();
process.exit(steps.every((s) => s.ok) ? 0 : 1);
