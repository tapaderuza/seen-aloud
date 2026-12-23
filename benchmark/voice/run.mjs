// What the voice says against what the screen shows, on cases written before the check existed.
//   node benchmark/voice/run.mjs [reserved.json] [--json out.json]
// Each case is a made-up screen, a sentence of the teacher and, for every datum, what may be claimed about it.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
const { buildScenes, buildCues } = (await runnerImport(`${root}/src/edu/build.ts`)).module;
const args = process.argv.slice(2);
const out = args.includes('--json') ? args.splice(args.indexOf('--json'), 2)[1] : null;
const set = JSON.parse(readFileSync(args[0] ?? `${root}/benchmark/voice/reserved.json`, 'utf8'));

const say = (v, lang) => (lang === 'en' ? String(v) : String(v).replace('.', ','));
const phrase = (text, x0, y0, h = 28) => ({ text, conf: 97, box: { x0, y0, x1: x0 + 0.5 * h * text.length, y1: y0 + h } });
const page = (phrases, shapes = []) => ({ width: 1280, height: 720, phrases, shapes, unread: [], flatness: 0.9 });
const PALETTE = [[40, 90, 180], [220, 140, 40]];

/** A bar chart, with one bar or one bar per series over each name. */
export function chart(title, unit, names, rows, series, lang) {
  const all = rows.flat();
  const top = Math.max(...all);
  const step = 1000 / names.length;
  const w = Math.min(110, (step - 40) / rows[0].length);
  const phrases = [phrase(title, 100, 40, 44)];
  const shapes = [];
  rows.forEach((r, i) => r.forEach((v, k) => {
    const x = 140 + i * step + k * (w + 8);
    const height = (380 * v) / top;
    shapes.push({ box: { x0: x, y0: 600 - height, x1: x + w, y1: 600 }, fill: 0.99, color: PALETTE[k] });
    const text = `${say(v, lang)}${unit}`;
    phrases.push(phrase(text, x + w / 2 - 6 * text.length, 600 - height - 36, 24));
  }));
  names.forEach((n, i) => phrases.push(phrase(n, 140 + i * step + (rows[0].length * (w + 8)) / 2 - 7 * n.length, 620)));
  series?.forEach((s, k) => {
    phrases.push({ ...phrase(s, 500 + k * 260, 650, 24), key: PALETTE[k] }); // the key of the colour, as the reader notes it
  });
  return page(phrases, shapes);
}
export function screen(c) {
  const lang = c.lang ?? 'es';
  if (c.chart) return chart(c.chart.title, c.chart.unit ?? '', c.chart.data.map((d) => d[0]), c.chart.data.map((d) => [d[1]]), null, lang);
  if (c.grid) return chart(c.grid.title ?? 'Ocupación por zona', ` ${c.grid.unit}`, c.grid.rows.map((r) => r[0]), c.grid.rows.map((r) => r.slice(1)), c.grid.series, lang);
  if (c.table) return page(c.table.flatMap((r, y) => r.map((t, x) => phrase(t, 100 + x * 350, 160 + y * 80))));
  return page(c.slide.map((t, i) => phrase(t, 100, 60 + i * 110, i ? 28 : 46)));
}

export function look(c) {
  const lang = c.lang ?? 'es';
  const step = 12 / c.said.length;
  const options = { language: lang, level: 'academic', captions: c.said.map((text, i) => ({ start: i * step, end: (i + 1) * step, text })), gaps: [{ start: 12.5, end: 30 }], wordsPerSecond: 2.6 };
  const scenes = buildScenes([{ range: { start: 0, end: 30, keyframeTime: 8 }, reading: screen(c) }], options);
  const [cue] = buildCues(scenes, options);
  return { scene: scenes[0], cue };
}
const factFor = (scene, name) => {
  const [label, series] = name.split('/');
  return scene.facts.find((f) => (f.kind === 'value' && f.label === label && (series === undefined || f.series === series)) || (f.kind === 'row' && f.label.split(' | ')[0] === name) || (f.kind === 'text' && f.label === name));
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const report = [];
  for (const [group, cases] of Object.entries(set).filter(([, v]) => Array.isArray(v))) {
    let [right, all, hidden, falseAlarm] = [0, 0, 0, 0];
    for (const c of cases) {
      const { scene, cue } = look(c);
      const seen = {};
      for (const [name, want] of Object.entries(c.expect)) {
        const f = factFor(scene, name);
        if (!f) { seen[name] = 'not-read'; all++; continue; }
        const s = scene.gap.status[f.id];
        const warned = cue.issues.some((i) => i.items?.some((x) => x.facts.includes(f.id)));
        const got = s === 'contradicted' || warned ? 'conflict' : s === 'spoken' ? 'spoken' : 'open';
        seen[name] = got;
        all++;
        if (got === want) right++;
        if (got === 'spoken' && want !== 'spoken') hidden++;
        if (got === 'conflict' && want !== 'conflict') falseAlarm++;
      }
      const ok = Object.entries(c.expect).every(([k, v]) => seen[k] === v);
      report.push({ id: c.id, group, about: c.about, ok, seen, silent: cue.status === 'silent', issues: cue.issues.map((i) => i.code) });
      if (!ok) console.log(`${c.id} ${c.about}\n   said ${c.said.join(' ')}\n   want ${JSON.stringify(c.expect)}\n   got  ${JSON.stringify(seen)}${cue.status === 'silent' ? '  SILENT' : ''}`);
    }
    const good = report.filter((r) => r.group === group && r.ok).length;
    console.log(`${group}: ${good}/${cases.length} cases, ${right}/${all} data; taken as said and it was not: ${hidden}; warned without reason: ${falseAlarm}\n`);
  }
  if (out) writeFileSync(out, `${JSON.stringify(report, null, 1)}\n`);
}
