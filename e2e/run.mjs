// End-to-end checks in a real Chromium against the production build: the three experiences, axe on
// every state, keyboard, zoom, network, and the exported files. Usage: npm run build && npm run test:e2e
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../scripts/serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const root = fileURLToPath(new URL('..', import.meta.url));
const demo = join(root, 'public/demo');
const out = mkdtempSync(join(tmpdir(), 'seen-aloud-e2e-'));
const { url, close } = await serve([join(root, 'dist')]);
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const axeResults = [];

async function open(path, { locale = 'es-ES', viewport = { width: 1200, height: 850 }, ...more } = {}) {
  const context = await browser.newContext({ locale, viewport, ...more });
  const page = await context.newPage();
  page.problems = [];
  page.outside = [];
  // Requests of the whole context, so those made by workers are seen too.
  context.on('request', (r) => /^https?:/u.test(r.url()) && !r.url().startsWith(url) && page.outside.push(r.url()));
  page.on('console', (m) => m.type() === 'error' && page.problems.push(m.text()));
  page.on('pageerror', (e) => page.problems.push(e.message));
  await page.goto(url + path);
  await page.waitForSelector('h1');
  return page;
}

async function axe(page, state) {
  if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(axeSource);
  const r = await page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
  axeResults.push({ state, violations: r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(' ')) })), passes: r.passes.length, incomplete: r.incomplete.map((v) => v.id) });
  assert.deepEqual(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), [], state);
}
const clean = (page) => {
  assert.deepEqual(page.problems, [], 'console errors');
  assert.deepEqual(page.outside, [], 'requests to other hosts');
};
const skip = async (page) => {
  await page.getByRole('button', { name: /Saltar la pregunta|Skip the question/u }).click();
  await page.waitForSelector('#d5');
};
const noSideScroll = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no horizontal scrolling');
const analyse = async (page, language = 'es', captions = true) => {
  await page.setInputFiles('#te-video', join(demo, `lecture-${language}.mp4`));
  if (captions) await page.setInputFiles('#te-captions', join(demo, `lecture-${language}.vtt`));
  await page.selectOption('#te-language', language);
  await page.getByRole('button', { name: 'Buscar lo que la voz no cuenta' }).click();
  await page.waitForSelector('.scene', { timeout: 40_000 });
};
const save = async (page, name) => {
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name }).click()]);
  const path = join(out, file.suggestedFilename());
  await file.saveAs(path);
  return path;
};
const approveTogether = async (page, n) => {
  await page.getByRole('button', { name: `Leer y aprobar juntas las ${n}` }).click();
  await page.getByRole('button', { name: `Las he leído: aprobar ${n}` }).click();
  await page.locator('dialog').waitFor({ state: 'detached' }); // the browser closes it a moment after the click
};
const probe = (file, ...args) => execFileSync('ffprobe', ['-v', 'error', ...args, '-of', 'json', file]).toString();

const tests = {
  async 'home and demo pass axe in both languages and both colour schemes'() {
    for (const [locale, colorScheme] of [['es-ES', 'light'], ['en-GB', 'dark']]) {
      const page = await open('/', { locale, colorScheme });
      assert.equal(await page.evaluate(() => document.documentElement.lang), locale.slice(0, 2));
      await axe(page, `home ${locale} ${colorScheme}`);
      await page.goto(`${url}/#/demo`);
      await page.waitForSelector('#d1');
      await axe(page, `demo, question ${locale} ${colorScheme}`);
      await skip(page);
      for (const d of await page.locator('details > summary').all()) await d.click();
      await axe(page, `demo ${locale} ${colorScheme}`);
      clean(page);
      await page.context().close();
    }
  },
  async 'demo: the figure is missing, then heard, then a false one is caught'() {
    const page = await open('/#/demo');
    await page.waitForSelector('#d1');
    assert.equal(await page.locator('.lecture').isVisible(), false, 'the chart does not give the answer away');
    assert.doesNotMatch(await page.locator('main').innerText(), /62|91/u);
    await page.getByRole('button', { name: 'No se puede saber' }).click();
    await page.getByText('Exacto: con el sonido no se puede saber').first().waitFor();
    await page.getByRole('button', { name: 'Escuchar con audiodescripción' }).click();
    const line = page.locator('.line');
    await page.waitForFunction(() => document.querySelector('.line').textContent.includes('29 puntos'), null, { timeout: 15_000 });
    assert.equal(await page.evaluate(() => document.querySelector('.lecture video').paused), true, 'the video waits while a long line is said');
    await page.waitForFunction(() => !document.querySelector('.lecture video').paused, null, { timeout: 15_000 });
    assert.match(await line.textContent(), /62 %.*91 %/u);
    await page.getByRole('button', { name: 'Cambiar 91 por 95' }).click();
    await page.getByText('No se publicaría sin revisión').waitFor();
    assert.match(await page.locator('#d4 ~ .issues').textContent(), /95/u);
    await axe(page, 'demo with a caught mistake');
    await page.getByRole('button', { name: 'Cambiar los dos valores de sitio' }).click();
    await page.getByText('«Antes: 91 %» no es lo que hay en pantalla: ahí pone 62 %').waitFor();
    await page.getByRole('button', { name: 'Aprobar esta descripción' }).click();
    await page.getByText('Corrige antes los avisos').waitFor();
    assert.equal(await page.getByRole('button', { name: /WebVTT/u }).count(), 0, 'nothing to download before approving');
    await page.getByRole('button', { name: 'Volver al original' }).first().click();
    await page.getByText('Todas las cifras de la frase están respaldadas').waitFor();
    await page.getByRole('button', { name: 'Aprobar esta descripción' }).click();
    assert.match(readFileSync(await save(page, 'Descargar la descripción (WebVTT)'), 'utf8'), /^WEBVTT[^]*62 %[^]*91 %/u);
    await page.getByRole('button', { name: 'Cambiar «menor» por «mayor»' }).click();
    await page.getByText('ahí pone i < 8').waitFor();
    for (const d of await page.locator('[id^=ex-] ~ details > summary').all()) await d.click();
    await axe(page, 'demo with the three examples');
    clean(page);
  },
  async 'demo: the analysis repeats live, on this computer, with the same result'() {
    const page = await open('/#/demo');
    await skip(page);
    await page.getByRole('button', { name: 'Repetir el análisis ahora' }).click();
    await page.getByText('Las descripciones son las mismas que las guardadas').waitFor({ timeout: 40_000 });
    clean(page);
  },
  async 'teacher: analyse, review, edit, export video and course'() {
    const page = await open('/#/profesor', { acceptDownloads: true });
    await axe(page, 'teacher, empty');
    await page.getByRole('button', { name: 'Buscar lo que la voz no cuenta' }).click();
    await page.getByText('Elige primero un vídeo').waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'te-video', 'focus goes to the field that is missing');
    await axe(page, 'teacher, error');
    // Nobody has started the program that writes down the speech: the app says so before the long work, and goes on without it.
    await page.setInputFiles('#te-video', join(root, 'public/demo/lecture-es.mp4'));
    await page.getByText('¿No tienes subtítulos?').click();
    await page.getByLabel('Escribir lo que se dice, en este ordenador').check();
    await page.fill('#te-speech-address', 'http://127.0.0.1:9');
    await axe(page, 'teacher, speech option');
    await page.getByRole('button', { name: 'Buscar lo que la voz no cuenta' }).click();
    await page.getByText('El programa de este ordenador no responde').waitFor();
    assert.deepEqual([...new Set(page.outside)], ['http://127.0.0.1:9/v1/status'], 'it asked only this computer');
    page.outside.splice(0);
    page.problems.splice(0);
    await page.getByLabel('Escribir lo que se dice, en este ordenador').uncheck();
    await analyse(page);
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Revisa las descripciones', 'focus goes to the results');
    for (const d of await page.locator('details > summary').all()) await d.click();
    await axe(page, 'teacher, results');
    await page.fill('#scene-1-text', 'La precisión sube del 62 % al 97 %.');
    await page.locator('#scene-1-issues').getByText('97').waitFor();
    assert.match(await page.locator('.summary').textContent(), /0 de 3 aprobadas\. Quedan 3: 1 con avisos/u);
    await page.getByRole('button', { name: 'Vídeo con audiodescripción' }).click();
    await page.getByText('No hay ninguna descripción aprobada').waitFor();
    await page.fill('#scene-1-text', 'La precisión sube del 62 % al 91 %, 29 puntos porcentuales más.');
    await page.getByText('Editada por ti. Falta aprobarla').waitFor();
    await page.getByRole('button', { name: 'Vídeo con audiodescripción' }).click();
    await page.getByText('No hay ninguna descripción aprobada').waitFor();
    await approveTogether(page, 3);
    assert.match(await page.locator('.summary').textContent(), /3 de 3 aprobadas\. Nada pendiente/u);
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Revisa las descripciones', 'focus is not lost with the button');
    const video = await save(page, 'Vídeo con audiodescripción');
    const info = JSON.parse(probe(video, '-show_entries', 'format=duration:stream=codec_type'));
    assert.deepEqual(info.streams.map((s) => s.codec_type).sort(), ['audio', 'video']);
    assert.ok(Number(info.format.duration) > 35, `held pictures make it longer than 26 s (${info.format.duration})`);
    const zip = await save(page, 'Paquete para el campus virtual');
    const names = execFileSync('python3', ['-I', '-c', 'import sys,zipfile,xml.dom.minidom as m;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;m.parseString(z.read("imsmanifest.xml"));print(*z.namelist())', zip]).toString();
    assert.match(names, /imsmanifest\.xml index\.html descriptions\.vtt video\./u);
    clean(page);
  },
  async 'teacher: unread content waits, and stays out of the exports until approved'() {
    const page = await open('/#/profesor', { acceptDownloads: true });
    await analyse(page, 'en');
    assert.match(await page.locator('.summary').textContent(), /0 de 3 aprobadas\. Quedan 3: 0 con avisos/u);
    await page.fill('#scene-3-text', 'Python code. It prints 123.');
    await page.locator('#scene-3-issues').getByText('123').waitFor();
    assert.match(await page.locator('.summary').textContent(), /0 de 3 aprobadas\. Quedan 3: 1 con avisos/u);
    await page.getByRole('button', { name: /Leer y aprobar juntas las 2/u }).click();
    assert.match(await page.locator('dialog').innerText(), /Queda una con avisos/u);
    await axe(page, 'teacher, approving several');
    await page.getByRole('button', { name: 'Las he leído: aprobar 2' }).click();
    await page.locator('dialog').waitFor({ state: 'detached' });
    assert.match(await page.locator('.summary').textContent(), /2 de 3 aprobadas\. Quedan 1: 1 con avisos/u);
    assert.match(await page.evaluate(() => document.activeElement.textContent), /Escena 3/u, 'focus goes to the line that waits');
    assert.doesNotMatch(readFileSync(await save(page, 'Pista de descripciones'), 'utf8'), /print/u);
    await page.fill('#scene-3-text', 'Python code. The model is loaded and evaluated, and the score is printed.');
    await page.waitForTimeout(500);
    assert.doesNotMatch(readFileSync(await save(page, 'Pista de descripciones'), 'utf8'), /score is printed/u, 'writing is not approving');
    await page.locator('#scene-3-text').press('Control+Enter');
    await page.waitForFunction(() => /3 de 3 aprobadas/u.test(document.querySelector('.summary').textContent));
    assert.match(readFileSync(await save(page, 'Pista de descripciones'), 'utf8'), /score is printed/u);
    const project = await save(page, 'Proyecto editable');
    assert.doesNotMatch(readFileSync(project, 'utf8'), /data:image/u, 'the project has no pictures');
    const wav = await save(page, 'Solo la voz');
    assert.ok(Number(JSON.parse(probe(wav, '-show_entries', 'format=duration')).format.duration) > 30);
    // A student opens what the teacher exported.
    await page.goto(`${url}/#/estudiante`);
    await page.waitForSelector('#st-video');
    await page.setInputFiles('#st-video', join(demo, 'lecture-en.mp4'));
    await page.setInputFiles('#st-track', project);
    await page.getByRole('button', { name: 'Abrir la clase' }).click();
    await page.getByText('score is printed').first().waitFor();
    clean(page);
  },
  async 'teacher: an export pressed while typing never carries text nobody approved'() {
    const page = await open('/#/profesor', { acceptDownloads: true });
    await analyse(page);
    // One space and an immediate export: the bug the audit found, and the 350 ms in which the page had not caught up.
    await page.locator('#scene-1-text').press('End');
    await page.keyboard.type(' ');
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Pista de descripciones' }).click();
    await page.getByText('No hay ninguna descripción aprobada').waitFor();
    await approveTogether(page, 3);
    const press = (id, value, button) => page.evaluate(([i, v, b]) => {
      const box = document.querySelector(i);
      box.value = v;
      box.dispatchEvent(new Event('input', { bubbles: true }));
      [...document.querySelectorAll('button')].find((x) => x.textContent === b).click(); // same task: no timer can run in between
    }, [id, value, button]);
    const [track] = await Promise.all([page.waitForEvent('download'), press('#scene-1-text', 'La precisión sube al 97 %.', 'Pista de descripciones (WebVTT)')]);
    await track.saveAs(join(out, 'race.vtt'));
    const written = readFileSync(join(out, 'race.vtt'), 'utf8');
    assert.doesNotMatch(written, /97/u, 'the new words are not approved');
    assert.doesNotMatch(written, /62/u, 'and the old ones are no longer there');
    const [draft] = await Promise.all([page.waitForEvent('download'), press('#scene-2-text', 'Texto recién escrito.', 'Proyecto editable')]);
    assert.match(draft.suggestedFilename(), /-borrador\.seenaloud\.json$/u);
    await draft.saveAs(join(out, 'race.json'));
    const saved = JSON.parse(readFileSync(join(out, 'race.json'), 'utf8'));
    assert.deepEqual(saved.cues.map((c) => c.review), ['outdated', 'outdated', 'approved']);
    assert.equal(saved.cues[1].text, 'Texto recién escrito.');
    // Approving words whose warnings are not on the page yet shows the warnings instead.
    await page.evaluate(() => {
      const box = document.querySelector('#scene-3-text');
      box.value = 'Son 999 casos.';
      box.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelectorAll('.scene')[2].querySelector('.actions button').click();
    });
    await page.locator('#scene-3-issues').getByText('999').waitFor();
    assert.match(await page.locator('.scene').nth(2).locator('.state').textContent(), /Apruébala otra vez/u);
    clean(page);
  },
  async 'teacher: review from the keyboard, undo, and a review kept after the page closes'() {
    const page = await open('/#/profesor', { acceptDownloads: true });
    await analyse(page);
    const summary = () => page.locator('.summary').textContent();
    const state = (n) => page.locator('.scene').nth(n - 1).locator('.state').textContent();
    await page.getByRole('button', { name: 'Ir a la primera pendiente' }).click();
    assert.match(await page.evaluate(() => document.activeElement.textContent), /Escena 1/u);
    await page.keyboard.press('a');
    assert.match(await page.evaluate(() => document.activeElement.textContent), /Escena 2/u, 'goes on to the next one');
    await page.keyboard.press('x');
    assert.match(await state(2), /Descartada/u);
    await page.keyboard.press('z');
    assert.match(await state(2), /Compárala con la imagen/u);
    assert.match(await summary(), /1 de 3 aprobadas/u);
    await page.keyboard.press('z');
    assert.match(await summary(), /0 de 3 aprobadas/u);
    await page.getByRole('button', { name: 'Rehacer' }).click();
    assert.match(await summary(), /1 de 3 aprobadas/u);
    await page.fill('#scene-2-text', 'Texto mío.');
    await page.getByText('Texto de la aplicación:').waitFor();
    await page.getByRole('button', { name: 'Volver a este texto' }).click();
    assert.notEqual(await page.inputValue('#scene-2-text'), 'Texto mío.');
    await page.getByLabel('Ver primero las que tienen avisos').check();
    await page.fill('#scene-2-text', 'Texto que se recupera.');
    await page.waitForTimeout(1400);
    await page.context().newPage().then(async (other) => {
      await other.goto(`${url}/#/profesor`);
      await other.getByRole('heading', { name: 'Tienes una revisión sin terminar' }).waitFor();
      await axe(other, 'teacher, unfinished review');
      await other.getByRole('button', { name: 'Seguir con ella' }).click();
      await other.locator('.scene').first().waitFor();
      assert.equal(await other.inputValue('#scene-2-text'), 'Texto que se recupera.');
      assert.match(await other.locator('.summary').textContent(), /1 de 3 aprobadas/u, 'what was approved still is, and nothing else');
    });
    assert.match(await page.locator('.effort').textContent(), /Tiempo de revisión hasta ahora: \d+ s/u);
    clean(page);
  },
  async 'teacher: without captions the app says it cannot compare'() {
    const page = await open('/#/profesor');
    await analyse(page, 'es', false);
    await page.locator('.scene details > summary').first().click();
    await page.getByText('Sin subtítulos no se sabe qué dice el profesor').first().waitFor();
    clean(page);
  },
  async 'teacher: a Gemini Nano that vanishes in the middle leaves the local analysis standing'() {
    // A stand-in for Chrome's Prompt API: this Chromium has no Gemini Nano.
    const page = await open('/');
    await page.context().addInitScript(() => {
      let calls = 0;
      globalThis.LanguageModel = {
        availability: async () => (calls ? 'unavailable' : 'available'),
        create: async () => {
          if (calls) throw new Error('The model is gone.');
          return { prompt: async () => (calls++, JSON.stringify({ visual: 'Una diapositiva.', onScreenText: '' })), destroy: () => undefined };
        },
      };
    });
    await page.goto(`${url}/?nano#/profesor`);
    const box = page.locator('input[type=checkbox]:visible').first();
    await box.check();
    await analyse(page);
    assert.equal(await page.locator('.scene').count(), 3);
    assert.match(await page.locator('main').textContent(), /El modelo generativo falló en 2 de 3 imágenes/u);
    assert.match(await page.locator('main').textContent(), /Ninguna imagen, sonido ni texto de este vídeo salió/u);
    clean(page);
  },
  async 'teacher: cancelling leaves nothing behind, and a broken file is explained'() {
    const page = await open('/#/profesor');
    await page.setInputFiles('#te-video', join(demo, 'lecture-es.mp4'));
    await page.getByRole('button', { name: 'Buscar lo que la voz no cuenta' }).click();
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await page.waitForFunction(() => document.querySelector('.working').hidden);
    assert.equal(await page.locator('.scene').count(), 0);
    clean(page);
    await page.setInputFiles('#te-video', { name: 'broken.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not a video') });
    await page.getByRole('button', { name: 'Buscar lo que la voz no cuenta' }).click();
    await page.getByText('No se ha podido analizar este vídeo').waitFor({ timeout: 20_000 });
    assert.deepEqual(page.outside, []);
  },
  async 'student: the whole player works from the keyboard'() {
    const page = await open('/#/estudiante');
    const go = page.getByRole('button', { name: 'Probar con la clase de ejemplo' });
    await go.focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('.lecture');
    await axe(page, 'student with a lecture');
    const press = async (name) => (await page.getByRole('button', { name, exact: true }).focus(), page.keyboard.press('Enter'));
    await press('Escena siguiente');
    assert.ok(await page.evaluate(() => document.querySelector('.lecture video').currentTime > 10), 'next scene');
    const toggle = page.getByRole('button', { name: 'Audiodescripción', exact: true });
    await page.keyboard.press('d');
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
    await page.keyboard.press('d');
    await page.keyboard.press('k');
    await page.waitForFunction(() => document.querySelector('.line').textContent.includes('Tiempo por imagen'), null, { timeout: 15_000 });
    // Leaving the player, single keys do nothing (WCAG 2.1.4).
    await page.locator('#language').focus();
    await page.keyboard.press('d');
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
    // Text mode hands the line to the screen reader instead of speaking over it.
    await page.locator('.settings summary').click();
    await page.getByLabel('Quién lee las descripciones').selectOption('text');
    assert.equal(await page.locator('.line').getAttribute('aria-live'), 'assertive');
    await axe(page, 'student, settings open');
    clean(page);
  },
  async 'student: any WebVTT track can be opened, and a wrong file is explained'() {
    const page = await open('/#/estudiante');
    await page.setInputFiles('#st-video', join(demo, 'lecture-es.mp4'));
    await page.setInputFiles('#st-track', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
    await page.getByRole('button', { name: 'Abrir la clase' }).click();
    await page.getByText('Ese fichero de descripciones no se puede leer').waitFor();
    await page.setInputFiles('#st-track', { name: 'x.vtt', mimeType: 'text/vtt', buffer: Buffer.from('WEBVTT\n\n00:01.000 --> 00:03.000\nUna descripción de otra herramienta.\n') });
    await page.getByRole('button', { name: 'Abrir la clase' }).click();
    await page.getByText('Una descripción de otra herramienta').first().waitFor();
    clean(page);
  },
  async 'zoom: 200 % and 400 % need no sideways scrolling, and wider text spacing cuts nothing'() {
    for (const width of [640, 320]) {
      const page = await open('/', { viewport: { width, height: 640 } });
      for (const path of ['/', '/#/demo', '/#/profesor', '/#/estudiante']) {
        await page.goto(url + path);
        await page.waitForTimeout(250);
        await noSideScroll(page);
      }
      await page.goto(`${url}/#/demo`);
      await skip(page);
      await noSideScroll(page);
      await page.addStyleTag({ content: '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}' });
      await noSideScroll(page);
      const small = await page.evaluate(() => [...document.querySelectorAll('button, a.button, select, input[type=file]')].filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 24 || e.getBoundingClientRect().width < 24)).map((e) => e.textContent));
      assert.deepEqual(small, [], 'targets of at least 24 px');
      await page.context().close();
    }
  },
  async 'the language button keeps focus and translates the page'() {
    const page = await open('/#/demo');
    await page.locator('#language').click();
    await page.getByRole('heading', { name: 'Listen to this lecture without looking' }).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'language');
    clean(page);
  },
  async 'the hackathon version still opens'() {
    const page = await open('/classic.html', { locale: 'en-GB' });
    assert.equal(await page.locator('h1').first().textContent(), 'Seen Aloud');
    await axe(page, 'hackathon version, start screen');
    assert.deepEqual(page.problems.filter((p) => !/Failed to load resource/u.test(p)), []);
  },
};

const only = process.argv[2];
let failed = 0;
const queue = Object.entries(tests).filter(([n]) => !only || n.includes(only));
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let next; (next = queue.shift()); ) {
      const at = Date.now();
      try {
        await next[1]();
        console.log(`ok   ${next[0]} (${((Date.now() - at) / 1000).toFixed(1)} s)`);
      } catch (e) {
        failed++;
        console.log(`FAIL ${next[0]}\n     ${String(e.message).split('\n').slice(0, 14).join('\n     ')}`);
      }
    }
  }),
);
await browser.close();
close();
if (!only) {
  mkdirSync(join(root, 'e2e/results'), { recursive: true });
  writeFileSync(join(root, 'e2e/results/axe.json'), `${JSON.stringify({ date: new Date().toISOString(), axe: require('axe-core/package.json').version, note: 'Automated checks find only part of the barriers. They do not prove conformance.', states: axeResults }, null, 1)}\n`);
}
console.log(failed ? `${failed} failed` : `all passed; axe ran on ${axeResults.length} states`);
process.exit(failed ? 1 : 0);
