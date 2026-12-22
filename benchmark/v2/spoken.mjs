// Is a sentence on screen already said in other words? The rule of the app against a small multilingual model.
// Usage: MODULES=<folder with @huggingface/transformers> node benchmark/v2/spoken.mjs [model]. The threshold is chosen on "dev" and read on "test".
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { runnerImport } from 'vite';
const pairs = JSON.parse(readFileSync(new URL('./spoken.json', import.meta.url), 'utf8'));
const { module: gap } = await runnerImport(new URL('../../src/edu/gap.ts', import.meta.url).pathname);
const rule = pairs.map((p) => gap.compareWithSpeech([{ id: 'x', kind: 'text', label: p.screen, quantities: gap.quantitiesIn?.(p.screen, 'es') ?? [], boxes: [], doubts: [] }], p.said, true, 'es').status.x === 'spoken');
const table = (name, said) => {
  for (const part of ['dev', 'test']) {
    const rows = pairs.map((p, i) => ({ ...p, says: said[i] })).filter((p) => p.part === part);
    const yes = rows.filter((r) => r.spoken);
    const no = rows.filter((r) => !r.spoken);
    const lost = no.filter((r) => r.says);
    console.log(`${name} ${part}: recognised as said ${yes.filter((r) => r.says).length}/${yes.length}; missing content taken for said ${lost.length}/${no.length}${lost.length ? ` (${['pointer', 'topic', 'opposite'].map((k) => `${k} ${lost.filter((r) => r.kind === k).length}/${no.filter((r) => r.kind === k).length}`).join(', ')})` : ''}`);
  }
};
table('rule', rule);
const model = process.argv[2];
if (model) {
  const { pipeline } = await import(pathToFileURL(createRequire(`${process.env.MODULES}/x.js`).resolve('@huggingface/transformers')).href);
  const t0 = Date.now();
  const embed = await pipeline('feature-extraction', model, { dtype: 'q8' });
  const loaded = Date.now() - t0;
  const e5 = /e5/u.test(model);
  const t1 = Date.now();
  const vector = async (s, role) => (await embed(e5 ? `${role}: ${s}` : s, { pooling: 'mean', normalize: true })).data;
  const cos = [];
  for (const p of pairs) {
    const [a, b] = [await vector(p.screen, 'query'), await vector(p.said, 'passage')];
    cos.push(a.reduce((n, x, i) => n + x * b[i], 0));
  }
  console.log(model, `load ${loaded} ms, ${((Date.now() - t1) / pairs.length).toFixed(0)} ms a pair, RSS ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
  // Taking missing content for said is the serious mistake: at most one in twenty is allowed on "dev".
  const dev = pairs.map((p, i) => ({ ...p, c: cos[i] })).filter((p) => p.part === 'dev');
  const no = dev.filter((p) => !p.spoken).map((p) => p.c).sort((a, b) => b - a);
  const strict = no[Math.floor(no.length / 20)] + 1e-6;
  const best = [...cos].sort((a, b) => a - b).map((c) => [dev.filter((p) => p.c >= c === p.spoken).length, c]).sort((a, b) => b[0] - a[0])[0][1];
  table(`strict ≥ ${strict.toFixed(3)}`, cos.map((c) => c >= strict));
  table(`best ≥ ${best.toFixed(3)}`, cos.map((c) => c >= best));
  table('rule or strict', cos.map((c, i) => rule[i] || c >= strict));
}
