// Writes again, in seconds and with no browser, lessons already read by run.mjs: to see what a change in the rules does.
// Usage: node benchmark/deck/rewrite.mjs <folder with ID.pdf> <folder of run.mjs> <output folder>
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as pdf from 'pdfjs-dist/legacy/build/pdf.mjs';
import { runnerImport } from 'vite';
const [work, read, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const load = async (f) => (await runnerImport(new URL(`../../src/edu/${f}.ts`, import.meta.url).pathname)).module;
const [{ writeLecture }, { openDeck }] = [await load('analyze'), await load('deckfile')];
for (const f of readdirSync(read).filter((x) => x.endsWith('.read.json'))) {
  const id = f.slice(0, 8);
  const { inputs, gaps, duration, milliseconds } = JSON.parse(readFileSync(join(read, f), 'utf8'));
  const said = join(work, `${id}.said.json`);
  const captions = existsSync(said) && !process.env.MUTE ? JSON.parse(readFileSync(said, 'utf8')) : [];
  const build = { language: 'es', level: 'academic', captions, gaps, wordsPerSecond: 2.6 };
  const bytes = readFileSync(join(work, `${id}.pdf`));
  const deck = await openDeck(pdf, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), id).catch((e) => ({ error: e.code }));
  const [plain, paged] = [writeLecture(inputs, build), writeLecture(inputs, build, deck.error ? undefined : deck)];
  writeFileSync(join(out, `${id}.json`), JSON.stringify({ id, duration, milliseconds, plain, paged, deck }));
  const count = (r) => ['supported', 'review', 'silent'].map((s) => r.cues.filter((c) => c.status === s).length).join('/');
  const notes = paged.scenes.map((s) => s.reading.deck).filter(Boolean);
  const sum = (k) => notes.reduce((n, d) => n + d[k], 0);
  console.log(`${id} ${count(plain)} -> ${count(paged)}; page ${notes.length}/${paged.scenes.length}; confirmed ${sum('confirmed')} corrected ${sum('corrected')} differ ${notes.reduce((n, d) => n + d.differs.length, 0)} ${deck.error ?? ''}`);
}
