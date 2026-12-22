import { describe, expect, it } from 'vitest';
import { checkRelations } from '../src/edu/claims';
import { buildCues, buildScenes, issuesFor, statusOf, type BuildOptions } from '../src/edu/build';
import type { FrameReading, Phrase, Shape } from '../src/edu/types';

/** The right figure next to the wrong label: every number is on the screen and the sentence is false. */

const phrase = (text: string, x: number, y: number, h = 26): Phrase => ({ text, conf: 95, box: { x0: x, y0: y, x1: x + Math.max(20, text.length * h * 0.5), y1: y + h } });
const chart = (title: string, data: Array<[string, number]>, unit = '', written = (n: number) => `${n}${unit}`): FrameReading => {
  const top = Math.max(...data.map(([, v]) => Math.abs(v)));
  const phrases = [phrase(title, 80, 40, 44)];
  const shapes: Shape[] = [];
  data.forEach(([label, v], i) => {
    const x = 120 + i * 210;
    const height = (380 * Math.abs(v)) / top;
    shapes.push({ box: { x0: x, y0: 600 - height, x1: x + 110, y1: 600 }, fill: 1, color: [40, 90, 180] });
    const value = written(v);
    const at = x + 55 - (value.length * 13) / 2;
    phrases.push(phrase(value, at, 600 - height - 34), phrase(label, x + 55 - (label.length * 13) / 2, 612));
  });
  return { width: 1280, height: 720, phrases, shapes, flatness: 0.9, unread: [] };
};
const table = (rows: string[][]): FrameReading => ({
  width: 1280, height: 720, shapes: [], flatness: 0.9, unread: [],
  phrases: rows.flatMap((r, i) => r.map((c, j) => phrase(c, 100 + j * 330, 160 + i * 70))),
});
const slide = (...lines: string[]): FrameReading => ({ width: 1280, height: 720, shapes: [], flatness: 0.9, unread: [], phrases: lines.map((l, i) => phrase(l, 100, 60 + i * 90, i ? 28 : 44)) });

const options = (language: 'es' | 'en'): BuildOptions => ({ language, level: 'academic', captions: [], gaps: [], wordsPerSecond: 2.6 });
const sceneOf = (reading: FrameReading, language: 'es' | 'en' = 'es') => buildScenes([{ range: { start: 0, end: 20, keyframeTime: 10 }, reading }], options(language))[0];
const check = (reading: FrameReading, text: string, language: 'es' | 'en' = 'es') => issuesFor(text, sceneOf(reading, language), language).map((i) => i.code);
const good = (reading: FrameReading, text: string, language: 'es' | 'en' = 'es') => expect(check(reading, text, language), text).toEqual([]);
const bad = (reading: FrameReading, text: string, language: 'es' | 'en' = 'es') => {
  const issues = issuesFor(text, sceneOf(reading, language), language);
  expect(issues.length, text).toBeGreaterThan(0);
  expect(statusOf(issues), text).toBe('review');
};

const YEARS: Array<[string, number]> = [['2019', 508], ['2020', 545], ['2021', 522], ['2022', 744]];
const attendance = chart('Asistencia a clase', YEARS);

function* permutations<T>(items: readonly T[]): Generator<T[]> {
  if (items.length < 2) yield [...items];
  else for (let i = 0; i < items.length; i++) for (const rest of permutations([...items.slice(0, i), ...items.slice(i + 1)])) yield [items[i], ...rest];
}

describe('two names for each figure', () => {
  const cell = (label: string, series: string, value: number) => ({ id: `${label}-${series}`, kind: 'value' as const, label, series, quantities: [{ value, unit: '%', raw: String(value) }], boxes: [], doubts: [] });
  const facts = [cell('Lineal', 'Prueba', 43), cell('Lineal', 'Entrenamiento', 18), cell('Red', 'Prueba', 78), cell('Red', 'Entrenamiento', 91)];
  it('reads a sentence that says the figure first', () => {
    expect(checkRelations('18 % en Lineal para Entrenamiento y 78 % en Red para Prueba.', facts, 'es')).toEqual([]);
    expect(checkRelations('78 % en Lineal para Entrenamiento y 18 % en Red para Prueba.', facts, 'es').map((i) => i.code)).toContain('label-mismatch');
  });
  it('compares across columns', () => {
    expect(checkRelations('Lineal, Prueba es mayor que Lineal, Entrenamiento.', facts, 'es')).toEqual([]);
    expect(checkRelations('Lineal, Entrenamiento es mayor que Lineal, Prueba.', facts, 'es').map((i) => i.code)).toContain('direction-contradiction');
    expect(checkRelations('Red, Prueba es mayor que Red, Entrenamiento.', facts, 'es').map((i) => i.code)).toContain('direction-contradiction');
  });
});

describe('the audit case', () => {
  it('two figures that changed places are caught', () => {
    good(attendance, 'Gráfico de barras. Asistencia a clase: sube de 508 (2019) a 744 (2022), 236 más. 2019, 508; 2020, 545; 2021, 522; 2022, 744.');
    bad(attendance, 'Gráfico de barras. Asistencia a clase: sube de 508 (2019) a 744 (2022), 236 más. 2019, 508; 2020, 522; 2021, 545; 2022, 744.');
  });
  it('says what the screen has instead', () => {
    const issue = issuesFor('2019, 508; 2020, 522.', sceneOf(attendance), 'es').find((i) => i.code === 'label-mismatch');
    expect(issue).toMatchObject({ excerpt: '2020: 522', expected: '545' });
  });
});

describe('every way of putting the figures in the wrong place', () => {
  const ways: Array<['es' | 'en', (d: Array<[string, string]>) => string]> = [
    ['es', (d) => `${d.map(([l, v]) => `${l}, ${v}`).join('; ')}.`],
    ['es', (d) => `${d.map(([l, v]) => `${l}: ${v}`).join('. ')}.`],
    ['es', (d) => `En ${d.map(([l, v]) => `${l} fueron ${v}`).join(', en ')}.`],
    ['es', (d) => `Hubo ${d.map(([l, v]) => `${v} en ${l}`).join(', ')}.`],
    ['es', (d) => `${d.map(([l, v]) => `${v} (${l})`).join(', ')}.`],
    ['es', (d) => `${d.map(([l]) => l).join(', ')} tienen ${d.map(([, v]) => v).join(', ')} respectivamente.`],
    ['en', (d) => `${d.map(([l, v]) => `${l} was ${v}`).join(', ')}.`],
    ['en', (d) => `${d.map(([l, v]) => `${v} in ${l}`).join(' and ')}.`],
  ];
  const sets: Array<[string, Array<[string, number]>, string]> = [
    ['years', YEARS, ''],
    ['names', [['Madrid', 62], ['Lisboa', 91], ['Roma', 45]], ' %'],
    ['two', [['Antes', 420], ['Después', 105]], ' ms'],
    ['five', [['Tren', 12], ['Metro', 48], ['Coche', 230], ['Bicicleta', 31], ['Autobús', 77]], ' km'],
  ];
  it.each(sets)('%s', (_, data, unit) => {
    let wrong = 0;
    for (const [language, say] of ways) {
      const reading = chart('Resultado', data, unit);
      for (const order of permutations(data.map(([, v]) => v))) {
        const text = say(data.map(([l], i) => [l, `${order[i]}${unit}`]));
        if (order.every((v, i) => v === data[i][1])) good(reading, text, language);
        else {
          bad(reading, text, language);
          wrong++;
        }
      }
    }
    expect(wrong).toBeGreaterThan(7);
  });
  it('labels that changed places are the same mistake', () => {
    bad(attendance, '2020, 508; 2019, 545; 2021, 522; 2022, 744.');
  });
});

describe('tables', () => {
  const t = table([['Algoritmo', 'Tiempo', 'Memoria'], ['Burbuja', '840 ms', '2 MB'], ['Mezcla', '35 ms', '9 MB'], ['Rápida', '28 ms', '4 MB']]);
  const n = table([['Ciudad', 'Altas', 'Bajas'], ['Soria', '41', '17'], ['Lugo', '53', '22'], ['Teruel', '38', '29']]);
  it('accepts what the table says', () => {
    good(t, 'Tabla. Burbuja: tiempo 840 ms, memoria 2 MB. Mezcla: tiempo 35 ms, memoria 9 MB. Rápida: tiempo 28 ms, memoria 4 MB.');
    good(n, 'Soria: altas 41, bajas 17. Lugo: altas 53, bajas 22. Teruel: altas 38, bajas 29.');
  });
  it('catches rows and columns that changed places', () => {
    bad(t, 'Burbuja: tiempo 35 ms, memoria 9 MB. Mezcla: tiempo 840 ms, memoria 2 MB.');
    bad(n, 'Soria: altas 17, bajas 41.');
    bad(n, 'Lugo: altas 53, bajas 17.');
  });
  it('without column names, the figures keep their order', () => {
    const bare = table([['Soria', '41', '17'], ['Lugo', '53', '22'], ['Teruel', '38', '29']]);
    good(bare, 'Soria: 41, 17. Lugo: 53, 22.');
    bad(bare, 'Soria: 17, 41.');
  });
  it('catches the wrong maximum', () => {
    good(t, 'El tiempo más alto es el de Burbuja, 840 ms.');
    bad(t, 'El tiempo más alto es el de Mezcla.');
    bad(n, 'Teruel tiene el máximo de altas.');
  });
});

describe('units, signs, trends and arithmetic', () => {
  const percent = chart('Precisión', [['Antes', 62], ['Después', 91]], ' %');
  const speed = chart('Latencia', [['Algoritmo A', 420], ['Algoritmo B', 105]], ' ms');
  const cold = table([['Mes', 'Media'], ['Enero', '−12 °C'], ['Febrero', '7 °C'], ['Marzo', '11 °C']]);
  it('percentage points are not a percentage', () => {
    good(percent, 'Sube del 62 % (Antes) al 91 % (Después), 29 puntos porcentuales más.');
    bad(percent, 'Sube del 62 % (Antes) al 91 % (Después), un 29 % más.');
    good(percent, 'Sube del 62 % (Antes) al 91 % (Después), un 46,8 % más en términos relativos.');
    bad(percent, 'Sube del 62 % (Antes) al 91 % (Después), 46,8 puntos porcentuales más.');
    bad(percent, 'Sube del 62 % (Antes) al 91 % (Después), 31 puntos porcentuales más.');
  });
  it('a wrong unit, year or sign', () => {
    bad(speed, 'Algoritmo A tarda 420 s; Algoritmo B, 105 s.');
    bad(attendance, '2018, 508.');
    good(cold, 'Enero, −12 °C; Febrero, 7 °C.');
    bad(cold, 'Enero, 12 °C; Febrero, 7 °C.');
    good(cold, 'Enero, 12 °C bajo cero; Febrero, 7 °C.');
  });
  it('a trend that goes the other way', () => {
    good(attendance, 'La asistencia sube de 2019 a 2022.');
    bad(attendance, 'La asistencia baja de 2019 a 2022.');
    bad(attendance, 'La asistencia baja.');
    bad(attendance, 'Entre 2020 y 2021 aumenta.');
    good(attendance, 'Entre 2020 y 2021 desciende.');
  });
  it('the wrong maximum or minimum', () => {
    good(attendance, 'El valor más alto es 2022, 744. El más bajo es 2019, 508.');
    bad(attendance, 'El valor más alto es 2020, 545.');
    bad(attendance, 'El mínimo es 2021.');
    bad(attendance, 'The highest value is 2019, 508.', 'en');
  });
  it('comparisons said in words are worked out', () => {
    good(speed, 'Algoritmo B tarda 105 ms frente a 420 ms de Algoritmo A, una cuarta parte del tiempo.');
    bad(speed, 'Algoritmo B tarda 105 ms frente a 420 ms de Algoritmo A, la mitad del tiempo.');
    bad(speed, 'Algoritmo B tarda más que Algoritmo A.');
    good(speed, 'Algoritmo B tarda menos que Algoritmo A.');
    good(speed, 'Algorithm A is four times Algorithm B.'.replaceAll('Algorithm', 'Algoritmo'), 'en');
  });
  it('a separator that can be read two ways waits for a person', () => {
    bad(chart('Coste', [['Norte', 1250], ['Sur', 2500]], '', (n) => `${n / 1000 >= 2 ? '2,500' : '1,250'}`), 'Norte, 1,25; Sur, 2,5.');
    good(chart('Coste', [['Norte', 1.25], ['Sur', 2.5]], '', (n) => String(n).replace('.', ',')), 'Norte, 1,25; Sur, 2,5.');
  });
});

describe('figures inside sentences of a slide', () => {
  const s = slide('Requisitos', 'Latencia máxima: 420 ms', 'Memoria disponible: 105 MB', 'Usuarios simultáneos: 300');
  it('keeps each one with its own words', () => {
    good(s, 'Requisitos. Latencia máxima: 420 ms. Memoria disponible: 105 MB. Usuarios simultáneos: 300.');
    bad(s, 'Requisitos. Latencia máxima: 300 ms. Memoria disponible: 105 MB. Usuarios simultáneos: 420.');
    bad(s, 'Usuarios simultáneos: 105.');
  });
  it('also when one line has two', () => {
    const two = slide('Plan', 'El tren tarda 40 minutos y el autobús 95 minutos');
    good(two, 'Plan. El tren tarda 40 minutos y el autobús 95 minutos.');
    bad(two, 'Plan. El tren tarda 95 minutos y el autobús 40 minutos.');
  });
});

describe('what the app writes about its own readings', () => {
  it.each([
    ['es', attendance], ['es', chart('Uso', [['Tren', 12], ['Metro', 48], ['Coche', 230]], ' km')], ['en', chart('Accuracy', [['Before', 62], ['After', 91]], '%')],
    ['es', table([['Grupo', 'Valor', 'Total'], ['Vidrio', '33 %', '720 kg'], ['Papel', '51 %', '418 kg'], ['Metal', '87 %', '150 kg']])],
  ] as const)('carries no warning (%s)', (language, reading) => {
    const scene = sceneOf(reading, language);
    const [line] = buildCues([scene], options(language));
    for (const text of Object.values(line.levels)) expect(issuesFor(text, scene, language), text).toEqual([]);
  });
});
