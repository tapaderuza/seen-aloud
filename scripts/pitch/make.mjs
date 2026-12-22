// Rehearsal of the 90-second pitch video, and the clean clips to cut into the real one.
// The voice of the rehearsal is synthetic and says so on screen: the rules ask for a member of the team on camera.
// Usage: npm run build && node scripts/pitch/make.mjs <output folder> [product name]
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { serve } from '../serve.mjs';

const run = promisify(execFile);
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../..', import.meta.url));
const out = resolve(process.argv[2] ?? 'pitch-video');
const NAME = process.argv[3] ?? 'Seen Aloud';
const work = mkdtempSync(join(tmpdir(), 'pitch-'));
mkdirSync(out, { recursive: true });
const lecture = join(root, 'public/demo/lecture-es.mp4');

// who: 'team' is for the camera, 'over' is the team's voice over a picture, 'app' is sound of the product.
const shots = [
  { id: '01', who: 'team', text: 'Cerrad los ojos un momento.' },
  { id: '02', who: 'app', card: 'dark', lecture: [3.4, 8.4], text: '«Como podéis ver, la diferencia entre ambos resultados es evidente.»' },
  { id: '03', who: 'team', text: '¿Cuál es la diferencia? No lo sabéis. Un estudiante ciego, tampoco. Ahora, la misma clase.' },
  { id: '04', who: 'app', card: 'chart', voice: true, text: 'Gráfico de barras. Precisión del modelo: sube del 62 por ciento al 91 por ciento.' },
  { id: '05', who: 'over', card: 'found', text: `${NAME} encuentra lo que el profesor enseña y no dice. Lee la pantalla, lo compara con su voz y propone la frase que falta.` },
  { id: '06', who: 'over', card: 'caught', text: '¿Por qué no usar cualquier inteligencia artificial? Porque puede inventar una cifra, y quien no ve no puede comprobarlo. La nuestra enseña de dónde sale cada dato y no publica nada sin el visto bueno del profesor. Y la clase no sale del ordenador.' },
  { id: '07', who: 'over', card: 'result', text: 'En clases de prueba recupera ochenta y cuatro de noventa y ocho datos. En sesenta momentos de clases reales, solo diez salieron bien sin ayuda: ese es el reto. Falta probarlo con estudiantes ciegos.' },
  { id: '08', who: 'team', text: 'Eso pedimos: un piloto en la UOC. Después, licencia anual para universidades y administraciones: las públicas europeas ya tienen la obligación. El estudiante no paga nunca.' },
  { id: '09', who: 'team', card: 'end', text: '«Como podéis ver» no debería dejar a nadie fuera.' },
];

const { url, close } = await serve([join(root, 'dist')]);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, locale: 'es-ES' });
await page.goto(url);
await page.waitForSelector('h1');

// 1. Sound.
const speak = (text) => page.evaluate(async (line) => {
  const base = new URL('voice/', document.baseURI).href;
  if (!window.pico) {
    window.pico = await (await import(`${base}pico.js`)).default({ locateFile: (f) => base + f });
    for (const [to, from] of [['/voice_ta.bin', 'es-ES_ta.bin'], ['/voice_sg.bin', 'es-ES_zl0_sg.bin']]) window.pico.FS.writeFile(to, new Uint8Array(await (await fetch(base + from)).arrayBuffer()));
    if (window.pico.ccall('voice_open', 'number', ['string', 'string'], ['/voice_ta.bin', '/voice_sg.bin'])) throw new Error('voice');
  }
  const count = window.pico.ccall('voice_say', 'number', ['string'], [line]);
  const at = window.pico.ccall('voice_pcm', 'number', [], []) / 2;
  const bytes = new Uint8Array(window.pico.HEAP16.slice(at, at + count).buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}, text);
for (const s of shots) {
  s.wav = join(work, `${s.id}.wav`);
  if (s.lecture) await run('ffmpeg', ['-y', '-loglevel', 'error', '-ss', `${s.lecture[0]}`, '-to', `${s.lecture[1]}`, '-i', lecture, '-vn', '-ac', '1', '-ar', '48000', s.wav]);
  else {
    const raw = join(work, `${s.id}.raw`);
    writeFileSync(raw, Buffer.from(await speak(s.text), 'base64'));
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', '16000', '-ac', '1', '-i', raw, '-af', 'apad=pad_dur=0.35', '-ar', '48000', s.wav]);
  }
  s.seconds = Number((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', s.wav])).stdout);
}

// 2. Pictures. The ones of the product are the product: screenshots of the real page.
const shoot = async (selector, file) => page.locator(selector).first().screenshot({ path: file });
const zoomed = await browser.newPage({ viewport: { width: 1100, height: 900 }, locale: 'es-ES', deviceScaleFactor: 2 });
await zoomed.goto(`${url}/#/demo`);
await zoomed.getByRole('button', { name: 'Saltar la pregunta' }).click();
await zoomed.waitForSelector('#d5');
const picture = async (locator) => `data:image/png;base64,${(await locator.screenshot()).toString('base64')}`;
const found = await picture(zoomed.locator('section[aria-labelledby=d3]'));
await zoomed.getByRole('button', { name: 'Cambiar 91 por 95' }).click();
await zoomed.waitForSelector('.stop');
const caught = await picture(zoomed.locator('section[aria-labelledby=d4]'));
const chart = `${url}/demo/es-s1.jpg`;
const css = `*{box-sizing:border-box;margin:0}body{width:1920px;height:1080px;font-family:'Atkinson Hyperlegible','DejaVu Sans',sans-serif;background:#fff;color:#14171c;display:grid;place-items:center;overflow:hidden}
.dark{background:#14171c;color:#fff}img{max-width:1640px;max-height:760px;object-fit:contain}.pair{display:grid;grid-template-columns:1fr 1fr;gap:40px 120px;text-align:center}.pair .num{font-size:170px}.pair .big{font-size:60px;margin-top:20px}.pair .small{grid-column:1/-1}.big{font-size:84px;font-weight:700;line-height:1.15;max-width:1500px;text-align:center}.small{font-size:40px;margin-top:36px;font-weight:400;color:#4b5563}.dark .small{color:#d1d5db}.num{font-size:240px;font-weight:700;line-height:1}
.cap{position:absolute;left:0;right:0;bottom:44px;text-align:center}.cap span{background:#14171c;color:#fff;font-size:38px;line-height:1.5;padding:8px 20px;box-decoration-break:clone;-webkit-box-decoration-break:clone}.tag{position:absolute;top:0;left:48px;background:#ffe04d;color:#14171c;font-size:30px;padding:8px 18px}.up{margin-bottom:150px}`;
const cards = {
  team: '<div class="big">Aquí sales tú<div class="small">Plano medio, mirando a cámara</div></div>',
  dark: '<div class="big">Solo sonido<div class="small">Así llega la clase a quien no ve la pantalla</div></div>',
  chart: `<img class="up" src="${chart}">`,
  found: `<img class="up" src="${found}">`,
  caught: `<img class="up" src="${caught}">`,
  result: '<div class="up pair"><div><div class="num">84 de 98</div><div class="big">datos en clases<br>sintéticas</div></div><div><div class="num">10 de 60</div><div class="big">momentos de<br>clases reales</div></div><div class="small">Sin ayuda de una persona. Aún sin probar con estudiantes ciegos.</div></div>',
  end: `<div class="big">«Como podéis ver»<br>no debería dejar a nadie fuera.<div class="small">${NAME}</div></div>`,
};
const split = (text, max = 84) => text.split(/(?<=[.?:!»]) /u).flatMap((sentence) => {
  const lines = [''];
  for (const word of sentence.split(' ')) (lines.at(-1).length + word.length > max ? lines.push(word) : (lines[lines.length - 1] = `${lines.at(-1)} ${word}`.trim()));
  return lines;
});
const draw = async (body, dark, file, caption = '', tag = '') => {
  await page.setContent(`<base href="${url}/"><style>${css}</style><body class="${dark ? 'dark' : ''}">${body}${tag && `<div class="tag">${tag}</div>`}${caption && `<div class="cap"><span>${caption}</span></div>`}`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth));
  await page.screenshot({ path: file });
};
const TAGS = { team: 'ENSAYO · voz sintética provisional: aquí hablas tú', over: 'ENSAYO · voz sintética provisional: tu voz sobre esta imagen', app: '' };
const clock = (t) => `${String(Math.floor(t / 3600)).padStart(2, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${(t % 60).toFixed(3).padStart(6, '0')}`;
let now = 0;
const cues = [];
const plan = [];
for (const s of shots) {
  const lines = split(s.text);
  const total = lines.reduce((n, l) => n + l.length, 0);
  const list = [];
  s.at = now;
  for (const [i, line] of lines.entries()) {
    const seconds = (s.seconds * line.length) / total;
    const file = join(work, `${s.id}-${i}.png`);
    await draw(cards[s.card ?? 'team'], s.card === 'dark', file, line, TAGS[s.who]);
    list.push(`file '${file}'\nduration ${seconds.toFixed(3)}`);
    cues.push(`${clock(now)} --> ${clock(now + seconds)}\n${line}`);
    now += seconds;
  }
  writeFileSync(join(work, `${s.id}.txt`), `${list.join('\n')}\nfile '${join(work, `${s.id}-${lines.length - 1}.png`)}'\n`);
  plan.push(`| ${s.at.toFixed(0)} s | ${{ team: 'Tú, a cámara', over: 'Tu voz sobre la imagen', app: 'Suena la aplicación' }[s.who]} | ${s.text} |`);
  if (s.card) await draw(cards[s.card], s.card === 'dark', join(work, `${s.id}-clean.png`));
}
await browser.close();
close();

// 3. Files: the rehearsal, and one clean clip per picture (with sound only when the product is what sounds).
const video = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', '25', '-preset', 'veryfast', '-crf', '20'];
await Promise.all(shots.flatMap((s) => [
  run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(work, `${s.id}.txt`), '-i', s.wav, ...video, '-c:a', 'aac', '-ar', '48000', '-t', `${s.seconds}`, join(work, `${s.id}.mp4`)]),
  ...(s.card ? [run('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-i', join(work, `${s.id}-clean.png`), ...(s.who === 'app' ? ['-i', s.wav, '-c:a', 'aac', '-t', `${s.seconds}`] : ['-t', `${Math.ceil(s.seconds) + 4}`]), ...video, join(out, `clip-${s.id}-${s.card}.mp4`)])] : []),
]));
writeFileSync(join(work, 'all.txt'), shots.map((s) => `file '${join(work, `${s.id}.mp4`)}'`).join('\n'));
await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(work, 'all.txt'), '-c', 'copy', join(out, 'ensayo-90s.mp4')]);
writeFileSync(join(out, 'subtitulos-ensayo.vtt'), `WEBVTT\n\n${cues.join('\n\n')}\n`);
writeFileSync(join(out, 'guion.md'), `# Guion del vídeo (${now.toFixed(0)} s con la voz de ensayo)\n\n| Empieza | Quién | Texto |\n| ---: | --- | --- |\n${plan.join('\n')}\n`);
console.log(`${now.toFixed(1)} s in ${shots.length} shots → ${out}`);
