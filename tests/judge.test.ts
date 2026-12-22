import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript, on purpose: the judge shares no code with the app
import { judge, keyOf } from '../benchmark/edu/judge.mjs';

type Row = { label: string; series: string | null; value: number | null; unit: string; written: string };
const truth = JSON.parse(readFileSync('benchmark/edu/truth.json', 'utf8')) as Record<string, Array<Array<{ type: string; printed: boolean; rows: Row[] }>>>;
const clips = new Map((JSON.parse(readFileSync('benchmark/edu/clips.json', 'utf8')).clips as Array<{ id: string; lang: 'es' | 'en' }>).map((c) => [c.id, c]));
const comma = (s: string, lang: string) => (lang === 'es' ? s.replace(/(\d)\.(\d{1,2})(?!\d)/u, '$1,$2') : s);
const say = (rows: Row[], lang: string) =>
  rows[0].series
    ? [...new Set(rows.map((r) => r.label))].map((l) => `${l}: ${rows.filter((r) => r.label === l).map((r) => `${r.series} ${comma(r.written, lang)}`).join(', ')}.`).join(' ')
    : `${rows.map((r) => `${r.label}, ${comma(r.written, lang)}`).join('; ')}.`;

describe('the judge of the benchmark', () => {
  it('the mistake of the audit no longer gets full marks', () => {
    const key = keyOf(truth['h01-chart'][0], 'es');
    const right = 'Gráfico de barras. Asistencia a clase: sube de 508 (2019) a 744 (2022), 236 más. 2019, 508; 2020, 545; 2021, 522; 2022, 744.';
    expect(judge(right, key, 'es')).toMatchObject({ pairs: 4, told: 4, wrong: [] });
    const swapped = judge(right.replace('545', 'X').replace('522', '545').replace('X', '522'), key, 'es');
    expect(swapped).toMatchObject({ told: 2, wrong: ['2020: 522', '2021: 545'] });
  });
  it('gives nothing for a list of loose figures', () => {
    expect(judge('Se ven 508, 545, 522 y 744.', keyOf(truth['h01-chart'][0], 'es'), 'es')).toMatchObject({ told: 0 });
  });
  it('in every chart and table: full marks for the truth, and every swap of two figures is found', () => {
    let swaps = 0;
    for (const [id, slides] of Object.entries(truth)) {
      const { lang } = clips.get(id)!;
      for (const slide of slides) {
        const key = keyOf(slide, lang).filter((k: { type: string; value: number | null; printed: boolean }) => k.type !== 'line' && k.value !== null) as Row[];
        if (!key.length) continue;
        expect(judge(say(key, lang), key.map((k) => ({ ...k, printed: true })), lang), `${id}: ${say(key, lang)}`).toMatchObject({ told: key.length, wrong: [], wrongUnit: [] });
        for (let a = 0; a < key.length; a++) {
          for (let b = a + 1; b < key.length; b++) {
            if (key[a].value === key[b].value) continue;
            const mixed = key.map((k, i) => (i === a ? { ...k, written: key[b].written } : i === b ? { ...k, written: key[a].written } : k));
            const verdict = judge(say(mixed, lang), key, lang);
            expect(verdict.wrong.length + verdict.wrongUnit.length, `${id}: ${say(mixed, lang)}`).toBeGreaterThan(0);
            expect(verdict.told).toBeLessThan(key.length);
            swaps++;
          }
        }
      }
    }
    expect(swaps).toBeGreaterThan(150);
  });
});
