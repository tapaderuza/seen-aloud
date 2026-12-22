// Draws the judged sample from the results of benchmark/ocr/videos.mjs and saves, apart, the pictures and the lines.
// Usage: node benchmark/real/exam/sample.mjs <results folder> <out folder>
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [from, out] = process.argv.slice(2);
let state = 2033; // mulberry32: the same draw anywhere
const random = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const draw = (list, n) => { const rest = [...list]; const got = []; while (got.length < n && rest.length) got.push(...rest.splice(Math.floor(random() * rest.length), 1)); return got; };
mkdirSync(join(out, 'pictures'), { recursive: true });
const items = [];
for (const file of readdirSync(from).filter((f) => f.endsWith('.json')).sort()) {
  const run = JSON.parse(readFileSync(join(from, file), 'utf8'));
  const cues = new Map(run.cues.map((c) => [c.sceneId, c]));
  const status = (s) => cues.get(s.id)?.status ?? 'silent';
  for (const [kind, n] of [['supported', 3], ['review', 2], ['silent', 1]]) for (const s of draw(run.scenes.filter((x) => status(x) === kind), n)) items.push({ video: run.file.replace(/\.\w+$/u, ''), at: s.keyframeTime, status: kind, text: cues.get(s.id)?.text ?? '', issues: cues.get(s.id)?.issues ?? [], picture: join(from, `${run.file}-${s.id}.jpg`) });
}
for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; } // so that the order tells nothing
items.forEach((x, i) => { x.id = `m${String(i + 1).padStart(2, '0')}`; copyFileSync(x.picture, join(out, 'pictures', `${x.id}.jpg`)); delete x.picture; });
writeFileSync(join(out, 'items.json'), JSON.stringify(items.map(({ id, text }) => ({ id, text })), null, 1)); // what a person who judges may see
writeFileSync(join(out, 'closed.json'), JSON.stringify(items, null, 1)); // not to be opened until the key is written
console.log(`${items.length} moments from ${new Set(items.map((x) => x.video)).size} videos`);
