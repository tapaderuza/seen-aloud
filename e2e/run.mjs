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
  // The buttons change colour in 150 ms: what is measured is how they end.
  await page.evaluate(() => Promise.race([Promise.allSettled(document.getAnimations().map((a) => a.finished)), new Promise((r) => setTimeout(r, 1000))]));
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
  async 'first screen: four ways in, and an example is heard with and without description'() {
    const page = await open('/');
    for (const name of ['Probar una clase de ejemplo', 'Soy docente', 'Soy estudiante', 'Participar en una evaluación']) assert.equal(await page.getByRole('link', { name }).count(), 1, name);
    await page.getByRole('link', { name: 'Probar una clase de ejemplo' }).click();
    await page.waitForSelector('#sample');
    await page.getByRole('button', { name: 'Escuchar la original' }).click();
    await page.waitForFunction(() => document.querySelector('.lecture video').currentTime > 0.5);
    assert.equal(await page.locator('.toggle').getAttribute('aria-pressed'), 'false');
    await page.getByRole('button', { name: 'Escuchar con audiodescripción' }).click();
    assert.equal(await page.locator('.toggle').getAttribute('aria-pressed'), 'true');
    for (const d of await page.locator('details > summary').all()) await d.click();
    await axe(page, 'examples');
    for (const [name, words] of [['Un cambio en un programa', /i menor que 5 pasa a i menor que 8/u], ['Una fórmula', /raíz de b al cuadrado menos 4 a c/u]]) {
      await page.getByRole('button', { name }).click();
      await page.getByRole('heading', { name }).waitFor();
      assert.match(await page.locator('.stage').textContent(), words);
    }
    await page.getByRole('link', { name: 'Corregirla y aprobarla como docente' }).click();
    await page.waitForSelector('.scene');
    assert.match(await page.locator('.summary').textContent(), /0 de 1 aprobadas/u);
    await page.locator('footer').getByRole('link', { name: /Qué falla/u }).click();
    await page.getByRole('heading', { name: 'Qué falla y qué se ha medido' }).waitFor();
    await axe(page, 'limits');
    clean(page);
  },
  async 'evaluation: a student goes through it, nothing is sent, and stopping deletes everything'() {
    const page = await open('/#/evaluar', { acceptDownloads: true });
    const kept = () => page.evaluate(() => localStorage.getItem('seen-aloud-study'));
    await axe(page, 'evaluation, none open');
    await page.getByRole('button', { name: 'Ensayar la de estudiantes' }).click();
    await axe(page, 'evaluation, consent');
    await page.getByRole('button', { name: 'Empezar' }).click();
    await page.getByText('Para empezar hay que marcar las tres casillas').waitFor();
    assert.equal(await kept(), null, 'nothing is kept before consent');
    const begin = async () => {
      for (const c of await page.locator('main input[type=checkbox]').all()) await c.check();
      await page.getByLabel('Solo con el sonido').check();
      await page.getByRole('button', { name: 'Empezar' }).click();
      await page.getByRole('heading', { name: 'Primero, una prueba' }).waitFor();
    };
    await begin();
    assert.ok(await kept());
    await page.getByRole('button', { name: 'Dejarlo y borrar mis respuestas' }).click();
    await page.getByRole('heading', { name: 'Lo has dejado' }).waitFor();
    assert.equal(await kept(), null, 'stopping deletes');
    await page.goto(`${url}/#/`);
    await page.goto(`${url}/#/evaluar`);
    await page.getByRole('button', { name: 'Ensayar la de estudiantes' }).click();
    await begin();
    await page.getByRole('button', { name: 'Escuchar', exact: true }).click();
    await page.waitForFunction(() => /Martes, 9 h/u.test(document.querySelector('.line').textContent), null, { timeout: 15_000 });
    assert.equal(await page.locator('.lecture video').isVisible(), false, 'the picture is covered');
    await page.getByRole('button', { name: 'Saltar esta descripción' }).click();
    await page.getByRole('button', { name: 'Empezar con la primera clase' }).click();
    await page.getByText('Falta una pregunta por contestar').waitFor();
    const all = async (n) => {
      for (const f of await page.locator('main fieldset').all()) await f.locator('input').nth(n).check();
    };
    await all(1);
    await axe(page, 'evaluation, practice');
    await page.getByRole('button', { name: 'Empezar con la primera clase' }).click();
    for (let i = 0; i < 2; i++) {
      await page.getByRole('heading', { name: `Clase ${i + 1} de 2` }).waitFor();
      const described = await page.getByText('Esta lleva descripción').count();
      assert.equal(await page.getByRole('button', { name: 'Repetir' }).count(), described, 'nothing to repeat without description');
      assert.doesNotMatch(await page.locator('main').innerText(), /45 L|48 min/u, 'the answers are not in writing');
      await page.getByRole('button', { name: 'Ya está: ir a las preguntas' }).click();
      if (!i) await axe(page, 'evaluation, questions');
      await all(2);
      await page.getByRole('button', { name: 'Seguir' }).click();
    }
    await all(1);
    await page.fill('#study-comments', '=SUMA(1;2)');
    await page.getByRole('button', { name: 'Terminar' }).click();
    await page.getByRole('heading', { name: 'Hemos terminado' }).waitFor();
    await page.getByText('Ver mis resultados').click();
    await axe(page, 'evaluation, end');
    const downloads = [];
    page.on('download', (d) => downloads.push(d));
    await page.getByRole('button', { name: 'Descargar mis respuestas' }).click();
    while (downloads.length < 2) await page.waitForTimeout(50);
    const files = Object.fromEntries(await Promise.all(downloads.map(async (d) => [d.suggestedFilename().split('.').pop(), readFileSync(await d.path(), 'utf8')])));
    const [data] = JSON.parse(files.json);
    assert.equal(data.rehearsal, true);
    assert.deepEqual(data.parts.map((p) => p.clip).sort(), ['a', 'b']);
    assert.deepEqual(data.parts.map((p) => p.condition).sort(), ['with', 'without']);
    assert.deepEqual(Object.keys(data).sort(), ['consentText', 'date', 'finished', 'format', 'group', 'id', 'kind', 'opinions', 'parts', 'picture', 'rehearsal', 'version'], 'nothing about the person');
    assert.match(files.csv, /'=SUMA/u);
    assert.equal(files.csv.trim().split('\r\n').length, 3);
    await page.getByRole('button', { name: 'Borrarlas de este navegador' }).click();
    assert.equal(await kept(), null);
    clean(page);
  },
  async 'evaluation: a teacher works by hand and from the proposal, and the report keeps time and quality apart'() {
    const page = await open('/#/evaluar');
    await page.getByText('Dirijo una evaluación').click();
    await axe(page, 'evaluation, whoever runs it');
    await page.getByRole('button', { name: 'Crear el enlace' }).click();
    await page.getByText('Faltan el nombre, el contacto o la fecha').waitFor();
    await page.selectOption('#lead-kind', 'teacher');
    await page.fill('#lead-name', 'Persona de prueba');
    await page.fill('#lead-contact', 'prueba@example.org');
    await page.fill('#lead-reviewed', '2027-01-20');
    await page.selectOption('#lead-group', '2');
    await page.getByRole('button', { name: 'Crear el enlace' }).click();
    await page.getByText('Confirma antes que se cumplen las condiciones').waitFor();
    await page.getByLabel(/He consultado si hace falta/u).check();
    await page.getByRole('button', { name: 'Crear el enlace' }).click();
    const link = await page.locator('main a[href*=estudio]').getAttribute('href');
    await page.goto('about:blank');
    await page.goto(link);
    await page.getByText('Persona de prueba. Contacto: prueba@example.org').waitFor();
    for (const c of await page.locator('main input[type=checkbox]').all()) await c.check();
    await page.getByRole('button', { name: 'Empezar' }).click();
    await page.getByRole('button', { name: 'Empezar con la primera clase' }).click();
    const rate = async () => {
      for (const f of await page.locator('main fieldset').all()) await f.locator('input').nth(2).check();
      await page.getByRole('button', { name: /Seguir|Terminar/u }).click();
    };
    // Group 2: lecture A by hand, then B from the proposal.
    await page.getByRole('button', { name: 'Añadir una descripción en este momento' }).click();
    await page.locator('.made textarea').fill('Lo que más gasta es el inodoro, 45 litros.');
    await axe(page, 'evaluation, by hand');
    await page.getByRole('button', { name: 'He terminado esta clase' }).click();
    await rate();
    await page.waitForSelector('.scene');
    assert.match(await page.inputValue('#scene-1-text'), /Metro, 38 min/u, 'a mistake put there on purpose');
    await page.fill('#scene-1-text', 'El metro es lo que más tarda: 48 minutos.');
    await approveTogether(page, 5);
    await page.waitForTimeout(300); // the buttons change colour in 150 ms
    await axe(page, 'evaluation, from the proposal');
    await page.getByRole('button', { name: 'He terminado esta clase' }).click();
    await rate();
    await rate();
    await page.getByRole('heading', { name: 'Hemos terminado' }).waitFor();
    const [data] = JSON.parse(await page.evaluate(() => localStorage.getItem('seen-aloud-study')));
    assert.equal(data.rehearsal, false);
    const [hand, proposal] = data.parts;
    assert.deepEqual([hand.condition, hand.momentsComplete, hand.planted], ['without', 1, null]);
    assert.deepEqual([proposal.condition, proposal.planted, proposal.plantedCaught, proposal.changed, proposal.unchanged], ['with', 2, 1, 1, 4]);
    assert.deepEqual([hand.outcomes, proposal.outcomes, proposal.scoring, proposal.momentsComplete], [null, ['corrected', 'kept'], 2, 4], 'the steps were left the wrong way round');
    assert.ok(proposal.activeSeconds > 0 && proposal.totalSeconds >= proposal.activeSeconds);
    await page.getByText('Ver mis resultados').click();
    assert.deepEqual(await page.locator('caption').allInnerTexts(), ['Tiempo', 'Cobertura', 'Los dos errores puestos a propósito', 'Cómo has trabajado', 'Facilidad y satisfacción, de 1 a 5']);
    assert.match(await page.locator('table', { hasText: 'errores puestos a propósito' }).innerText(), /Corregidos con el dato bueno\s+no había\s+1 de 2[^]*Siguen en la descripción\s+no había\s+1 de 2/u);
    await axe(page, 'evaluation, report');
    clean(page);
  },
  async 'teacher: a project opened with another video loses its approvals, and says so'() {
    const page = await open('/#/profesor?ejemplo=lecture', { acceptDownloads: true });
    await page.waitForSelector('.scene');
    await approveTogether(page, 3);
    const project = await save(page, /Proyecto/u);
    for (const [video, approved] of [['lecture-es.mp4', 3], ['lecture-en.mp4', 0]]) {
      await page.goto('about:blank');
      await page.goto(`${url}/#/profesor`);
      await page.waitForSelector('#te-video');
      await page.setInputFiles('#te-video', join(demo, video));
      await page.getByText('Seguir con un proyecto guardado').click();
      await page.setInputFiles('#te-project', project);
      await page.waitForSelector('.scene');
      assert.match(await page.locator('.summary').textContent(), new RegExp(`${approved} de 3 aprobadas`, 'u'));
      assert.equal(await page.getByText('Este vídeo no es el mismo').count(), approved ? 0 : 1);
    }
    clean(page);
  },
  async 'phone and tablet, emulated: every page fits and an example plays'() {
    const { devices } = require('playwright');
    for (const name of ['iPhone 13', 'Pixel 7', 'iPad Mini']) {
      const { defaultBrowserType: _, ...device } = devices[name];
      const page = await open('/', device);
      for (const path of ['/', '/#/ejemplos', '/#/profesor?ejemplo=lecture', '/#/estudiante', '/#/evaluar', '/#/limites']) {
        await page.goto(url + path);
        await page.waitForTimeout(400);
        await noSideScroll(page);
      }
      await page.goto(`${url}/#/ejemplos`);
      await page.waitForSelector('#sample');
      await page.getByRole('button', { name: 'Escuchar con audiodescripción' }).tap();
      await page.waitForFunction(() => document.querySelector('.lecture video').currentTime > 0.5);
      if (name === 'iPhone 13') await axe(page, 'examples on a phone (emulated)');
      clean(page);
      await page.context().close();
    }
  },
  async 'evaluation: a trial run by a teacher who deletes everything corrects nothing, and never joins the real sessions'() {
    const page = await open('/#/evaluar', { acceptDownloads: true });
    await page.getByRole('button', { name: 'Ensayar la de docentes' }).click();
    for (const c of await page.locator('main input[type=checkbox]').all()) await c.check();
    await page.getByRole('button', { name: 'Empezar' }).click();
    await page.getByRole('button', { name: 'Empezar con la primera clase' }).click();
    const rate = async () => {
      for (const f of await page.locator('main fieldset').all()) await f.locator('input').nth(2).check();
      await page.getByRole('button', { name: /Seguir|Terminar/u }).click();
    };
    for (let i = 0; i < 2; i++) {
      await page.getByRole('heading', { name: `Clase ${i + 1} de 2` }).waitFor();
      if (await page.locator('.scene').count()) {
        assert.doesNotMatch(await page.locator('main').innerText(), /puesto a propósito|puestos a propósito/u, 'the participant is not told');
        for (let k = 0; k < 5; k++) await page.locator('.scene').getByRole('button', { name: 'Descartar', exact: true }).first().click();
      }
      await page.getByRole('button', { name: 'He terminado esta clase' }).click();
      await rate();
    }
    await rate();
    await page.getByRole('heading', { name: 'Hemos terminado' }).waitFor();
    const [data] = JSON.parse(await page.evaluate(() => localStorage.getItem('seen-aloud-study')));
    const assisted = data.parts.find((p) => p.condition === 'with');
    assert.deepEqual([data.rehearsal, assisted.outcomes, assisted.plantedCaught, assisted.momentsComplete, assisted.leftOut], [true, ['omitted', 'omitted'], 0, 0, 5]);
    await page.goto(`${url}/#/`);
    await page.goto(`${url}/#/evaluar`);
    await page.getByText('Dirijo una evaluación').click();
    await page.getByText('Sirven para sacar conclusiones: 0. No cuentan: 1 de ensayo.').waitFor();
    clean(page);
  },
  async 'demo of 90 seconds, from the keyboard: a true voice, a crossed one, a decision, a missing figure, and the same project again'() {
    const page = await open('/#/voz', { acceptDownloads: true });
    await page.waitForSelector('.scene');
    const press = async (target) => {
      await target.focus();
      await page.keyboard.press('Enter');
    };
    const button = (name) => page.getByRole('button', { name });
    const status = page.locator('section[aria-labelledby=v1] [role=status]');
    const focused = () => page.evaluate(() => document.activeElement.textContent);
    // 1. The voice says it all: nothing is added.
    assert.match(await status.textContent(), /La voz ya lo dice todo/u);
    assert.equal(await page.locator('.clash').count(), 0);
    await axe(page, '90 seconds, faithful');
    // 2. The same words and the same figures, two of them crossed.
    await press(button('2. Cambia de sitio dos cifras'));
    assert.match(await status.textContent(), /no coinciden en 2 datos/u);
    assert.equal(await focused(), '2. Cambia de sitio dos cifras', 'the focus stays where it was');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    assert.equal(await focused(), 'Ir a la revisión');
    await page.keyboard.press('Enter');
    assert.match(await focused(), /Escena 1/u);
    const clash = page.locator('.clash');
    assert.match(await clash.innerText(), /En pantalla, Red, Entrenamiento 93 %\. En la transcripción, Red, Entrenamiento 84 %[^]*En pantalla, Red, Prueba 84 %\. En la transcripción, Red, Prueba 93 %/u);
    assert.doesNotMatch(await clash.innerText(), /Árbol, /u, 'only what the voice changed');
    await axe(page, '90 seconds, crossed');
    // 3. It cannot be published, it can be kept, and a person decides.
    await press(button('Pista de descripciones (WebVTT)'));
    await page.getByText('Falta decidir una cosa: en la escena 1, la voz y la pantalla no coinciden').waitFor();
    const draft = await save(page, 'Proyecto editable');
    assert.equal(JSON.parse(readFileSync(draft, 'utf8')).cues[0].review === 'approved', false);
    await press(button('Ir a la escena 1'));
    assert.match(await focused(), /Escena 1/u);
    await press(clash.getByRole('button').first());
    const at = await page.evaluate(() => document.querySelector('.lecture video').currentTime);
    assert.ok(at > 8 && at < 10, `at ${at}`);
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'VIDEO');
    await page.locator('#scene-1-text').focus();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('Ojo: en el gráfico, la red acierta un 93 % en entrenamiento y un 84 % en prueba.');
    await page.locator('.scene').getByText('No se ha leído en pantalla: Ojo').waitFor(); // a new warning can be read before anything is approved
    await press(button(/^Aprobar pese a/u));
    await page.locator('.scene').getByText('Aprobada por ti, con avisos.').waitFor();
    assert.match(readFileSync(await save(page, 'Pista de descripciones (WebVTT)'), 'utf8'), /la red acierta un 93 % en entrenamiento/u);
    // Kept, closed and opened: the decision is still there.
    await press(button('Guardar, cerrar y volver a abrir'));
    await page.getByText('Tu decisión sigue ahí y se puede publicar').waitFor();
    await page.locator('.scene').getByText('Aprobada por ti, con avisos.').waitFor();
    // 4. Another voice: that approval was about the other one.
    await press(button('3. Se deja una cifra'));
    assert.match(await status.textContent(), /La aprobación anterior ya no vale[^]*Falta esto en la voz/u);
    await press(button(/^Aprobar/u).first());
    await page.locator('.scene').getByText('Aprobada por ti').waitFor();
    await axe(page, '90 seconds, missing and approved');
    await page.locator('.lecture video').focus();
    await page.keyboard.press('Space');
    await page.waitForFunction(() => /Prueba 84 %|93 % en entrenamiento/u.test(document.querySelector('.line').textContent), null, { timeout: 40_000 });
    assert.match(await page.locator('.line').textContent(), /84 %/u, 'the student hears the figure the voice left out');
    const kept = await save(page, 'Proyecto editable');
    await press(button('1. Dice lo mismo que la pantalla'));
    await page.setInputFiles('#voice-project', draft);
    await page.getByText(/Abierto de nuevo\./u).waitFor();
    await press(button('3. Se deja una cifra'));
    await page.setInputFiles('#voice-project', kept);
    await page.getByText('Tu decisión sigue ahí y se puede publicar').waitFor();
    clean(page);
  },
  async 'teacher: a voice that contradicts the chart is shown with both readings and stops the exports, not the draft'() {
    const page = await open('/#/profesor', { acceptDownloads: true });
    await page.setInputFiles('#te-video', join(demo, 'voice-es-2.mp4'));
    await page.setInputFiles('#te-captions', join(demo, 'voice-es-2.vtt'));
    await page.selectOption('#te-language', 'es');
    await page.getByRole('button', { name: 'Buscar lo que la voz no cuenta' }).click();
    await page.waitForSelector('.clash', { timeout: 40_000 });
    assert.match(await page.locator('.clash').innerText(), /En pantalla, Red, Entrenamiento 93 %\. En la transcripción, Red, Entrenamiento 84 %/u);
    await page.locator('#scene-1-text').fill('');
    await page.waitForTimeout(400);
    assert.equal(await page.locator('.clash').count(), 1, 'an empty text does not take the warning away');
    await page.getByRole('button', { name: 'Vídeo con audiodescripción' }).click();
    await page.getByText('Falta decidir una cosa: en la escena 1').waitFor();
    await axe(page, 'teacher, voice and screen differ');
    const path = await save(page, 'Proyecto editable');
    const second = await open('/#/profesor');
    await second.setInputFiles('#te-video', join(demo, 'voice-es-2.mp4'));
    await second.setInputFiles('input[type=file][accept*=json]', path);
    await second.waitForSelector('.clash', { timeout: 40_000 });
    clean(page);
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
    await page.locator('#main').getByText('Todas las cifras de la frase están respaldadas').waitFor();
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
    await page.fill('#scene-1-text', 'La sensibilidad sube del sesenta y dos al noventa y uno por ciento.');
    await page.locator('#scene-1-issues').getByText('No se ha leído en pantalla: sensibilidad').waitFor();
    assert.doesNotMatch(await page.locator('#scene-1-issues').innerText(), /62|91/u, 'figures said in words are understood');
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
  async 'teacher: the PDF of the slides corrects nothing by itself, asks when it differs, and keeps notes out'() {
    // The second slide of the sample, with one figure changed and a line that never appears in the video.
    const at = [['Precisión del modelo', 89, 59, 34, 1], ['Antes', 382, 604, 24, 1], ['Después', 876, 604, 24, 1], ['62 %', 381, 309, 28, 1], ['91 %', 895, 197, 28, 1], ['Tiempo por imagen', 92, 60, 40, 2], ['Modelo', 123, 206, 32, 2], ['Tiempo', 426, 206, 32, 2], ['Memoria', 826, 206, 32, 2], ['Base', 116, 280, 30, 2], ['48 ms', 424, 280, 30, 2], ['310 MB', 820, 280, 30, 2], ['Ajustado', 118, 352, 30, 2], ['57 ms', 424, 352, 30, 2], ['325 MB', 820, 352, 30, 2], ['Reducido', 117, 424, 30, 2], ['19 ms', 424, 424, 30, 2], ['120 MB', 822, 424, 30, 2], ['Nota privada: preguntar a Marta', 116, 600, 30, 2]];
    const maker = await browser.newPage();
    await maker.setContent(`<style>@page{size:1280px 720px;margin:0}body{margin:0;font-family:sans-serif}section{position:relative;width:1280px;height:720px;overflow:hidden;break-after:page}p{position:absolute;margin:0;white-space:nowrap;line-height:1}</style>${[1, 2].map((n) => `<section>${at.filter((x) => x[4] === n).map(([text, x, y, h]) => `<p style="left:${x}px;top:${y}px;font-size:${h}px">${text}</p>`).join('')}</section>`).join('')}`);
    const slides = await maker.pdf({ width: '1280px', height: '720px', printBackground: true });
    await maker.close();
    const page = await open('/#/profesor', { acceptDownloads: true });
    await page.getByText('¿Tienes las diapositivas en PDF?').click();
    await axe(page, 'teacher, slides field open');
    await page.setInputFiles('#te-video', join(demo, 'lecture-es.mp4'));
    await page.setInputFiles('#te-deck', { name: 'clase.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
    await page.getByRole('button', { name: 'Buscar lo que la voz no cuenta' }).click();
    await page.getByText('No se ha podido abrir ese PDF').waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'te-deck', 'focus goes to the file that failed');
    page.problems.length = 0;
    await page.setInputFiles('#te-deck', { name: 'clase.pdf', mimeType: 'application/pdf', buffer: slides });
    await analyse(page);
    await page.getByText('Tu PDF se ha reconocido en 2 de 3 momentos').waitFor();
    await page.locator('#scene-2-issues').getByText('en tu PDF pone «57 ms»').waitFor();
    assert.match(await page.inputValue('#scene-2-text'), /52 ms/u, 'the figure on the screen stays');
    const project = readFileSync(await save(page, /Proyecto|proyecto/u), 'utf8');
    assert.doesNotMatch(project, /Marta/u, 'a line of the PDF that is not in the video is not kept');
    await axe(page, 'teacher, PDF and recording differ');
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
      for (const path of ['/', '/#/demo', '/#/ejemplos', '/#/profesor', '/#/estudiante', '/#/evaluar', '/#/limites']) {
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
