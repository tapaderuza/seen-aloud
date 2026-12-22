// The main path in real Firefox and in WebKitGTK, through WebDriver and without new dependencies.
// WebKitGTK shares its engine with Safari, not its media code or its version: passing here is not passing in Safari.
// Usage: npm run build && node e2e/browsers.mjs firefox <geckodriver> [firefox binary]
//        npm run build && node e2e/browsers.mjs webkit <WebKitWebDriver> <MiniBrowser>      (needs a display, e.g. xvfb-run)
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { serve } from '../scripts/serve.mjs';

const [, , kind, driverPath, binary] = process.argv;
const root = fileURLToPath(new URL('..', import.meta.url));
const { url, close } = await serve([`${root}dist`]);
const port = kind === 'firefox' ? 4455 : 4456;
const driver = spawn(driverPath, kind === 'firefox' ? ['--port', String(port)] : [`--port=${port}`], { stdio: 'ignore' });
const base = `http://127.0.0.1:${port}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function send(method, path, body) {
  const r = await fetch(base + path, { method, ...(body && { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) });
  const { value } = await r.json();
  if (!r.ok) throw new Error(`${value.error}: ${value.message}`);
  return value;
}
const caps = kind === 'firefox'
  ? { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless'], ...(binary && { binary }), prefs: { 'media.autoplay.default': 0 } } }
  : { browserName: 'MiniBrowser', 'webkitgtk:browserOptions': { binary, args: ['--automation'] } };
let session;
for (let i = 0; i < 40 && !session; i++) {
  await wait(250);
  session = await send('POST', '/session', { capabilities: { alwaysMatch: caps } }).catch((e) => (/fetch failed/u.test(e.message) ? null : Promise.reject(e)));
}
const at = `/session/${session.sessionId}`;
await send('POST', `${at}/timeouts`, { script: 60_000 });
const run = (script, ...args) => send('POST', `${at}/execute/sync`, { script, args });
const until = async (what, script, seconds = 20) => {
  for (let i = 0; i < seconds * 4; i++) {
    const v = await run(script);
    if (v) return v;
    await wait(250);
  }
  throw new Error(`never happened: ${what}`);
};
const element = async (css) => Object.values(await send('POST', `${at}/element`, { using: 'css selector', value: css }))[0];
const click = async (css) => send('POST', `${at}/element/${await element(css)}/click`, {});
const open = async (path, ready = 'h1') => {
  await send('POST', `${at}/url`, { url: 'about:blank' });
  await send('POST', `${at}/url`, { url: `${url}/${path}` });
  await until(`${path} opens`, `return !!document.querySelector('${ready}')`);
};
/** A button by its words, as a person finds it. */
const press = async (words) => {
  await until(`button ${words}`, `return [...document.querySelectorAll('button')].some((b) => b.offsetParent && b.textContent.trim() === ${JSON.stringify(words)})`);
  await run(`[...document.querySelectorAll('button')].find((b) => b.offsetParent && b.textContent.trim() === arguments[0]).setAttribute('data-hit', '')`, words);
  await click('[data-hit]');
  await run(`document.querySelectorAll('[data-hit]').forEach((b) => b.removeAttribute('data-hit'))`);
};

const results = [];
const check = async (name, act) => {
  const from = Date.now();
  try {
    const note = await act();
    results.push(true);
    console.log(`ok    ${name}${note ? `: ${note}` : ''} (${((Date.now() - from) / 1000).toFixed(1)} s)`);
  } catch (e) {
    results.push(false);
    console.log(`FAIL  ${name}: ${e.message.split('\n')[0].slice(0, 200)}`);
  }
};

console.log(`${session.capabilities.browserName} ${session.capabilities.browserVersion}`);
await run(`localStorage.clear()`).catch(() => {});
await check('home shows its four ways in', async () => {
  await open('#/');
  await run(`localStorage.setItem('seen-aloud-ui-language', 'es')`);
  await open('#/');
  const links = await run(`return [...document.querySelectorAll('main a')].map((a) => a.getAttribute('href'))`);
  for (const l of ['#/ejemplos', '#/profesor', '#/estudiante', '#/evaluar']) if (!links.includes(l)) throw new Error(l);
});
await check('an example plays, stops for its description and goes on', async () => {
  await open('#/ejemplos', '#sample');
  await press('Escuchar con audiodescripción');
  const line = await until('the description', `return document.querySelector('.line').textContent`, 30);
  await until('the lecture waits', `return document.querySelector('video').paused`);
  await until('the lecture goes on', `const v = document.querySelector('video'); return !v.paused && v.currentTime > 9`, 40);
  return line.slice(0, 60);
});
await check('the lecture is analysed in this browser', async () => {
  await open('#/demo', '#d1');
  await press('Saltar la pregunta');
  await press('Repetir el análisis ahora, en este navegador');
  const said = await until('the analysis ends', `const s = [...document.querySelectorAll('[role=status]')].map((x) => x.textContent).find((x) => /Hecho en|no ha podido/.test(x)); return s`, 90);
  if (!/Hecho en/u.test(said)) throw new Error(said);
  return said;
});
await check('a teacher analyses a file and gets sentences to review', async () => {
  await open('#/profesor', '#te-video');
  await send('POST', `${at}/element/${await element('#te-video')}/value`, { text: `${root}public/demo/lecture-es.mp4` });
  await send('POST', `${at}/element/${await element('#te-captions')}/value`, { text: `${root}public/demo/lecture-es.vtt` });
  await press('Buscar lo que la voz no cuenta');
  const n = await until('scenes', `return document.querySelectorAll('.scene').length || document.querySelector('.error').textContent`, 90);
  if (n !== 3) throw new Error(String(n));
  return `${n} scenes`;
});
await check('the evaluation can be done and leaves a result', async () => {
  await open('#/evaluar');
  await press('Ensayar la de estudiantes');
  await run(`document.querySelectorAll('main input[type=checkbox]').forEach((c) => c.click()); document.querySelector('main input[type=radio]').click()`);
  await press('Empezar');
  await until('practice', `return !!document.querySelector('video')`);
  const all = `document.querySelectorAll('main fieldset').forEach((f) => f.querySelector('input').click())`;
  await run(all);
  await press('Empezar con la primera clase');
  for (let i = 0; i < 2; i++) {
    await press('Ya está: ir a las preguntas');
    await run(all);
    await press('Seguir');
  }
  await run(all);
  await press('Terminar');
  const s = JSON.parse(await run(`return localStorage.getItem('seen-aloud-study')`));
  if (!s[0].finished || s[0].parts.length !== 2) throw new Error('not kept');
});
await send('DELETE', at).catch(() => {});
driver.kill();
close();
console.log(`${results.filter(Boolean).length} of ${results.length}`);
process.exit(results.every(Boolean) ? 0 : 1);
