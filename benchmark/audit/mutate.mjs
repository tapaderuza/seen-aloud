// True sentences from real slides, and the same ones made false by rule: nobody chooses them.
// The slides belong to other people, so neither they nor the sentences are published: only the counts.
// Usage: node benchmark/audit/mutate.mjs <folder of runs> [-v] [root of another version]
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
const args = process.argv.slice(2);
const verbose = args.includes('-v');
const [folder, root = fileURLToPath(new URL('../..', import.meta.url))] = args.filter((a) => a !== '-v');
const { issuesFor, statusOf } = (await runnerImport(`${root}/src/edu/build.ts`)).module;
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const VERB = /(?<![\p{L}])(es|son|está|están|permite|permiten|tiene|tienen|utiliza|utilizan|usa|incluye|contiene|debe|deben|puede|pueden|mejora|reduce|aumenta|genera|necesita|necesitan|ofrece|facilita|requiere|existe|existen|hace|realiza|muestra|depende|garantiza|evita|proporciona|provoca|causa|envía|recibe|crea|gestiona|controla)(?![\p{L}])/u;
const CONTRARY = [['mayor', 'menor'], ['más', 'menos'], ['alta', 'baja'], ['alto', 'bajo'], ['aumentar', 'reducir'], ['mejorar', 'empeorar'], ['mejora', 'empeora'], ['interna', 'externa'], ['interno', 'externo'], ['con', 'sin'], ['todos', 'algunos'], ['todas', 'algunas'], ['positivo', 'negativo'], ['máximo', 'mínimo'], ['antes', 'después'], ['siempre', 'nunca'], ['público', 'privado'], ['activar', 'desactivar'], ['fácil', 'difícil'], ['rápido', 'lento'], ['nuevo', 'antiguo'], ['obligatorio', 'opcional'], ['primera', 'última'], ['solo', 'también']];
const long = (s) => [...s.matchAll(/(?<![\p{L}\d])\p{L}{6,}(?![\p{L}\d])/gu)];
const pool = [];
const scenes = [];
for (const f of readdirSync(folder).filter((x) => /^[0-9a-f]{8}\.json$/.test(x)).sort()) {
  const run = JSON.parse(readFileSync(`${folder}/${f}`, 'utf8')).plain;
  run.scenes.forEach((scene, i) => {
    const cue = run.cues[i];
    if (cue.status !== 'supported' || !scene.facts.length || !scene.facts.every((x) => x.kind === 'text' || x.kind === 'title')) return;
    const lines = [...new Set(cue.text.split(/(?<=[.!?])\s+/u))].filter((s) => (s.match(/\p{L}{3,}/gu) ?? []).length >= 5);
    if (lines.length) scenes.push({ video: f.slice(0, 8), scene, lines, words: plain([...scene.facts.map((x) => x.label), ...scene.reading.phrases.map((p) => p.text)].join(' ')) });
    for (const l of lines) for (const w of long(l)) pool.push(w[0]);
  });
}
const tally = {};
const add = (k, hit) => { const s = (tally[k] ??= [0, 0]); s[0] += Number(hit); s[1]++; };
let turn = 0;
const videos = new Set();
for (const { video, scene, lines, words } of scenes) {
  videos.add(video);
  const cases = [];
  lines.forEach((l, i) => {
    cases.push(['true: as written', l, false], ['true: introduced', `En la pantalla se lee: ${l}`, false]);
    const sub = l.split(/,\s/u).find((x) => (x.match(/\p{L}{3,}/gu) ?? []).length >= 4);
    if (sub && sub !== l) cases.push(['true: a part', `${sub.replace(/\.$/u, '')}.`, false]);
    const no = /(?<!\p{L})no (?=\p{L}{3})/u;
    if (no.test(l)) cases.push(['false: "no" taken out', l.replace(no, ''), true]);
    else if (VERB.test(l)) cases.push(['false: "no" put in', l.replace(VERB, 'no $1'), true]);
    const own = long(l);
    const at = own[turn % (own.length || 1)];
    let other;
    for (let k = 0; k < pool.length && at; k++) { other = pool[(turn * 7919 + k * 13) % pool.length]; if (!words.includes(plain(other).slice(0, 5))) break; }
    if (at && other) cases.push(['false: another word', l.slice(0, at.index) + other.toLowerCase() + l.slice(at.index + at[0].length), true]);
    for (const [a, b] of CONTRARY) for (const [x, y] of [[a, b], [b, a]]) {
      const m = new RegExp(`(?<![\\p{L}])${x}(?![\\p{L}])`, 'u').exec(l);
      if (m) cases.push(['false: the contrary', l.slice(0, m.index) + y + l.slice(m.index + x.length), true]);
    }
    const next = lines[i + 1];
    const v = VERB.exec(l), u = next && VERB.exec(next);
    if (v && u && plain(l.slice(0, v.index)) !== plain(next.slice(0, u.index)) && long(l.slice(0, v.index)).length && long(next.slice(u.index)).length) cases.push(['false: two lines joined', `${l.slice(0, v.index)}${next.slice(u.index)}`, true]);
    turn++;
  });
  for (const [k, text, bad] of cases) {
    const warned = statusOf(issuesFor(text, scene, 'es')) === 'review';
    add(k, warned); add(bad ? 'FALSE, noticed' : 'TRUE, warned needlessly', warned);
    if (verbose && warned !== bad) console.log(video, k, '|', text.slice(0, 200), '|', issuesFor(text, scene, 'es').map((x) => `${x.code}[${x.excerpt}]`).join(' ').slice(0, 160));
  }
}
console.log(`${videos.size} videos, ${scenes.length} screens`);
for (const [k, [n, all]] of Object.entries(tally).sort()) console.log(`${k.padEnd(26)} ${n}/${all}`);
