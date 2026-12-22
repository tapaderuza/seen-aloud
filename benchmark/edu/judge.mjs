/**
 * The relational judge. It answers one question: does the text join each figure to the thing it belongs to?
 *
 * It shares nothing with the app: it does not import from src/, it knows the answer key (truth.json, written by
 * the drawing calls) and not the app's readings, and it reads the text its own way, with strict patterns.
 * A figure whose owner is not clear to it gives no credit, so a vague text cannot score.
 */
const WORD = String.raw`[\p{L}\p{N}]`;
const flat = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('−', '-').replaceAll('\u00a0', ' ');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
const NUM = /(?<![\p{L}\p{N}.,])-?\d+(?:[.,]\d+)*/gu;

export function value(written, lang) {
  const [group, decimal] = lang === 'es' ? ['.', ','] : [',', '.'];
  let s = written.replaceAll('−', '-');
  // A slide can be written in the other notation; "2.4" is never two thousand four hundred.
  if (new RegExp(`^-?[1-9]\\d{0,2}([${group}]\\d{3})+([${decimal}]\\d+)?$`, 'u').test(s)) s = s.replaceAll(group, '');
  return Number(s.replace(',', '.'));
}
const near = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a));

/** Rows of the key with their figure as a number. Text cells ("sí", "alto") are kept as text. */
export function keyOf(slide, lang) {
  return slide.flatMap((block) =>
    block.rows.map((r) => {
      const written = r.written ?? String(r.value);
      const m = flat(written).match(/^\s*([€$])?\s*(-?\d+(?:[.,]\d+)*)\s*(.*)$/u);
      // An account number or a date is not a figure of the table.
      const figure = m && !/\d/u.test(m[3]);
      // Drawn values are exact numbers; written ones may use either notation.
      const v = r.value ?? (figure ? (/^-?\d+\.\d{1,2}$/u.test(m[2]) ? Number(m[2]) : value(m[2], lang)) : null);
      return { type: block.type, label: r.label, series: r.series ?? null, value: v, unit: (r.unit ?? (m ? (m[1] ?? m[3]) : '')).trim(), written, printed: block.printed };
    }),
  );
}

const CHANGE = /^\s*(?:%|\p{L}{1,3}\b|€)?\s*(?:mas|menos|more|less|higher|lower|puntos?|(?:percentage )?points?|de diferencia|veces|times)\b/u;
const COUNT = /^\s*(?:filas?|columnas?|elementos?|lineas?|barras?|rows?|columns?|elements?|lines?|bars?)\b/u;

export function judge(text, key, lang) {
  const cells = key.filter((k) => k.value !== null);
  const names = [...new Set(cells.map((k) => k.label))].sort((a, b) => b.length - a.length);
  const heads = [...new Set(cells.map((k) => k.series).filter(Boolean))].sort((a, b) => b.length - a.length);
  const told = new Set();
  const wrong = [];
  const untied = [];
  const wrongUnit = [];
  for (const sentence of flat(text).split(/(?<=[.!?])\s+|;/u)) {
    // Mark names and numbers by position. Longer names first, so "modelo base" is not "base".
    const spots = [];
    const free = (a, b) => spots.every((s) => b <= s.at || a >= s.end);
    const find = (list, type) => {
      for (const n of list) {
        for (const m of sentence.matchAll(new RegExp(`(?<!${WORD})${esc(flat(n))}(?!${WORD})(?![.,]\\d)`, 'gu'))) if (free(m.index, m.index + m[0].length)) spots.push({ type, name: n, at: m.index, end: m.index + m[0].length });
      }
    };
    find(names, 'label');
    find(heads, 'series');
    for (const m of sentence.matchAll(NUM)) if (free(m.index, m.index + m[0].length)) spots.push({ type: 'number', at: m.index, end: m.index + m[0].length, value: value(m[0], lang), raw: m[0] });
    spots.sort((a, b) => a.at - b.at);
    const numbers = spots.filter((s) => s.type === 'number');
    const labels = spots.filter((s) => s.type === 'label');
    for (const n of numbers) {
      const rest = sentence.slice(n.end);
      if (CHANGE.test(rest) || COUNT.test(rest)) continue;
      // 1. "508 (2019)". 2. "2019, 508" with no other name in between. 3. "508 en 2019".
      const paren = labels.find((l) => l.at > n.end && /^\s*[^\s\d(]{0,4}\s*\($/u.test(sentence.slice(n.end, l.at)));
      const before = [...labels].reverse().find((l) => l.end <= n.at);
      const inParen = before && /\($/u.test(sentence.slice(0, before.at)) && /^\)/u.test(sentence.slice(before.end));
      const after = labels.find((l) => l.at > n.end && /^\s*\S{0,4}\s*(?:en|in|de|del|for|of|para)\s+(?:el |la |los |las |the )?$/u.test(sentence.slice(n.end, l.at)));
      const owner = paren ?? (before && !inParen ? before : after);
      if (!owner) {
        if (cells.some((c) => near(c.value, n.value))) untied.push(n.raw);
        continue;
      }
      let mine = cells.filter((c) => c.label === owner.name);
      const head = [...spots].reverse().find((s) => s.type === 'series' && s.end <= n.at && s.at > owner.at);
      if (head) mine = mine.filter((c) => c.series === head.name);
      else if (heads.length > 1) {
        // No column named: the figures of a row count only in the order of the columns.
        const place = numbers.filter((o) => o.at < n.at && o.at > owner.at).length;
        mine = mine.slice(place, place + 1);
      }
      const right = mine.find((c) => near(c.value, n.value));
      if (!right) {
        wrong.push(`${owner.name}${head ? ` / ${head.name}` : ''}: ${n.raw}`);
        continue;
      }
      const unit = flat(right.unit).split(/\s/u)[0];
      const said = /^\s*([%€$]|[\p{L}°]+(?:\/\p{L}+)?)/u.exec(rest)?.[1] ?? '';
      const lead = /[€$]\s*$/u.exec(sentence.slice(0, n.at))?.[0].trim();
      if (unit && /^[%€$]$|^[a-z]{1,3}$/u.test(unit) && /^[%€$]$|^(?:ms|s|h|min|kg|g|mg|km|m|cm|mm|gb|mb|kb)$/u.test(lead ?? said) && (lead ?? said) !== unit) wrongUnit.push(`${owner.name}: ${n.raw} ${said}`);
      else told.add(cells.indexOf(right));
    }
    // Highest and lowest.
    for (const m of sentence.matchAll(/\b(?:(mas alt[oa]|maxim[oa]|highest|largest)|(mas baj[oa]|minim[oa]|lowest|smallest))\b/gu)) {
      const who = labels.find((l) => l.at > m.index) ?? labels.at(-1);
      if (!who || heads.length > 1) continue;
      const best = (m[1] ? Math.max : Math.min)(...cells.map((c) => c.value));
      if (!cells.some((c) => c.label === who.name && c.value === best)) wrong.push(`${m[0]}: ${who.name}`);
    }
    // "Rises from A to B": the two figures must go that way.
    const way = /\b(?:(sube|aumenta|crece|rises|increases|grows)|(baja|disminuye|cae|falls|drops|decreases))\b/u.exec(sentence);
    const pair = way && numbers.filter((n) => n.at > way.index && !CHANGE.test(sentence.slice(n.end))).slice(0, 2);
    if (pair?.length === 2 && (way[1] ? pair[1].value <= pair[0].value : pair[1].value >= pair[0].value)) wrong.push(sentence.slice(way.index, way.index + 40).trim());
  }
  return {
    pairs: cells.filter((c) => c.printed).length,
    told: cells.filter((c, i) => c.printed && told.has(i)).length,
    missed: cells.filter((c, i) => c.printed && !told.has(i)).map((c) => `${c.label}${c.series ? ` / ${c.series}` : ''}: ${c.written}`),
    wrong: [...new Set(wrong)],
    wrongUnit,
    untied: [...new Set(untied)],
  };
}
