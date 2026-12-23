// Made-up screens for the voice cases, with every line and bar where the reader would find them.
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

/** The datum a case speaks of: a bar, a bar of one series, a row or a line of a slide. */
export const factFor = (scene, name) => {
  const [label, series] = name.split('/');
  return scene.facts.find((f) => (f.kind === 'value' && f.label === label && (series === undefined || f.series === series)) || (f.kind === 'row' && f.label.split(' | ')[0] === name) || (f.kind === 'text' && f.label === name));
};

/** What the app claims about one datum. */
export function claimOf(scene, cue, name) {
  const f = factFor(scene, name);
  if (!f) return 'not-read';
  const s = scene.gap.status[f.id];
  if (s === 'contradicted' || cue.issues.some((i) => i.items?.some((x) => x.facts.includes(f.id)))) return 'conflict';
  return s === 'spoken' ? 'spoken' : 'open';
}
