import { describe, expect, it } from 'vitest';
import type { CaptionCue } from '../src/core/types';
import { buildCues, buildScenes, changeLevel, editCue, timing, type BuildOptions } from '../src/edu/build';
import { movingRegions, stableScenes, type GraySample } from '../src/edu/changes';
import { sayFormula } from '../src/edu/compose';
import { extract, geometryMismatches } from '../src/edu/extract';
import { compareWithSpeech } from '../src/edu/gap';
import { approve, publishable } from '../src/edu/review';
import { toPhrases } from '../src/edu/layout';
import { otherHosts } from '../src/edu/ledger';
import { formatNumber, numbersSaid, parseWritten, quantitiesIn } from '../src/edu/numbers';
import { findShapes, unreadInk } from '../src/edu/pixels';
import type { FrameReading, Phrase, Shape } from '../src/edu/types';
import { disagreement, verifyLine } from '../src/edu/verify';

const phrase = (text: string, x: number, y: number, conf = 95, h = 26): Phrase => ({ text, conf, box: { x0: x, y0: y, x1: x + text.length * h * 0.5, y1: y + h } });
const bar = (x: number, height: number, w = 120): Shape => ({ box: { x0: x, y0: 580 - height, x1: x + w, y1: 580 }, fill: 1, color: [40, 90, 180] });
const reading = (phrases: Phrase[], shapes: Shape[] = [], unread: FrameReading['unread'] = []): FrameReading => ({ width: 1280, height: 720, phrases, shapes, flatness: 0.9, unread });

/** The example of the brief: 62 % before, 91 % after. */
const precision = (after = '91 %', height = 364) =>
  reading(
    [phrase('Precisión del modelo', 80, 50, 96, 44), phrase('62 %', 330, 300), phrase(after, 830, 184), phrase('Antes', 325, 600), phrase('Después', 815, 600)],
    [bar(300, 248), bar(800, height)],
  );

const cue = (start: number, end: number, text: string): CaptionCue => ({ start, end, text });
const captions = [cue(0.4, 4, 'Como podéis observar, el resultado mejora considerablemente.'), cue(5, 7, 'Seguimos.')];
const options: BuildOptions = { language: 'es', level: 'academic', captions, gaps: [{ start: 4.1, end: 4.9 }, { start: 7.1, end: 30 }], wordsPerSecond: 2.6 };
const range = { start: 0, end: 30, keyframeTime: 20 };
const one = (r: FrameReading, o: Partial<BuildOptions> = {}) => {
  const build = { ...options, ...o };
  const scenes = buildScenes([{ range, reading: r }], build);
  return { scene: scenes[0], cue: buildCues(scenes, build)[0], build };
};

describe('numbers', () => {
  it('reads Spanish and English notation', () => {
    expect(parseWritten('1.250,5', 'es')).toBe(1250.5);
    expect(parseWritten('1,250.5', 'en')).toBe(1250.5);
    expect(parseWritten('2,4', 'es')).toBe(2.4);
    expect(formatNumber(2.4, 'es')).toBe('2,4');
  });
  it('keeps the unit written next to the number', () => {
    expect(quantitiesIn('Coste: 45 €', 'es')[0]).toMatchObject({ value: 45, unit: '€' });
    expect(quantitiesIn('91 %', 'es')[0]).toMatchObject({ value: 91, unit: '%' });
  });
  it('understands numbers said as words', () => {
    expect(numbersSaid('pasa del sesenta y dos al noventa y uno por ciento', 'es')).toEqual(expect.arrayContaining([62, 91]));
    expect(numbersSaid('cuatrocientos diez kilovatios', 'es')).toContain(410);
    expect(numbersSaid('from sixty-two to ninety one', 'en')).toEqual(expect.arrayContaining([62, 91]));
  });
});

describe('the chart of the brief', () => {
  it('says the values, the direction and the difference in percentage points', () => {
    const { cue: line, scene } = one(precision());
    expect(scene.kind).toBe('chart');
    expect(line.text).toBe('Gráfico de barras. Precisión del modelo: sube del 62 % (Antes) al 91 % (Después), 29 puntos porcentuales más.');
    expect(line.status).toBe('supported');
    expect(scene.facts.find((f) => f.kind === 'derived')?.from?.operation).toMatch(/91.*62/);
    expect(scene.gap.pointers.length).toBeGreaterThan(0);
  });
  it('waits for a person when a number does not match the height of its bar', () => {
    const { cue: line, scene } = one(precision('19 %'));
    expect(line.status).toBe('review');
    expect(line.issues.map((i) => i.code)).toContain('geometry-mismatch');
    expect(publishable(line, scene)).toBe(false);
    expect(publishable(approve(line, scene), scene)).toBe(true);
  });
  it('stays silent when the teacher already said both values', () => {
    const { cue: line } = one(precision(), { captions: [cue(0, 5, 'Sube del sesenta y dos por ciento antes al noventa y uno por ciento después en la precisión del modelo.')] });
    expect(line.status).toBe('silent');
    expect(line.silentReason).toBe('already-spoken');
  });
  it('says that it cannot compare when there is no transcript', () => {
    const { scene } = one(precision(), { captions: [] });
    expect(scene.gap.hasTranscript).toBe(false);
    expect(Object.values(scene.gap.status)).toContain('unknown');
  });
  it('flags a wrong edit at once, and accepts a right one', () => {
    const { cue: line, scene } = one(precision());
    const wrong = editCue(line, 'La precisión sube del 62 % al 95 %.', scene, 'es');
    expect(wrong.issues).toEqual([expect.objectContaining({ code: 'number-unsupported', excerpt: expect.stringContaining('95') })]);
    expect(publishable(wrong, scene)).toBe(false);
    expect(editCue(line, 'La precisión sube 29 puntos porcentuales.', scene, 'es').status).toBe('supported');
  });
  it('offers four levels and re-times the line', () => {
    const { cue: line, scene, build } = one(precision());
    const brief = changeLevel(line, 'essential', scene, build);
    expect(brief.text.length).toBeLessThan(line.text.length);
    expect(brief.end - brief.start).toBeLessThan(line.end - line.start);
  });
});

describe('verification', () => {
  const { scene } = one(precision());
  const codes = (text: string) => verifyLine(text, scene.facts, scene.reading, 'es').map((i) => i.code);
  it('catches invented numbers, wrong units and wrong direction', () => {
    expect(codes('Sube hasta el 97 %.')).toContain('number-unsupported');
    expect(codes('Sube 29 %.')).toContain('unit-mismatch');
    expect(codes('La precisión baja del 62 % al 91 %.')).toContain('direction-contradiction');
    expect(codes('La precisión sube del 62 % al 91 %.')).toEqual([]);
  });
  it('compares what a language model read with the text recogniser', () => {
    expect(disagreement('Antes 62 % Después 97 %', scene.reading, 'es').join(' ')).toContain('97');
    expect(disagreement('Antes 62 % Después 91 %', scene.reading, 'es')).toEqual([]);
  });
  it('checks proportions without assuming the axis starts at zero', () => {
    expect(geometryMismatches([62, 91], [248, 364])).toEqual([]);
    expect(geometryMismatches([62, 19], [248, 364]).length).toBeGreaterThan(0);
  });
});

describe('other content', () => {
  it('reads a table with its headers', () => {
    const cells = [['Algoritmo', 'Tiempo', 'Memoria'], ['Burbuja', '840 ms', '2 MB'], ['Mezcla', '35 ms', '9 MB'], ['Montón', '28 ms', '4 MB']];
    const { cue: line, scene } = one(reading([phrase('Ordenación', 80, 50, 96, 44), ...cells.flatMap((r, y) => r.map((c, x) => phrase(c, 100 + x * 350, 200 + y * 70)))]));
    expect(scene.kind).toBe('table');
    expect(line.text).toContain('Burbuja: tiempo 840 ms, memoria 2 MB');
  });
  it('sends every formula to a person', () => {
    const { cue: line } = one(reading([phrase('Ley de Ohm', 80, 50, 96, 44), phrase('V = I · R', 500, 300, 90, 60)]));
    expect(line.status).toBe('review');
    expect(line.issues.map((i) => i.code)).toContain('formula');
    expect(sayFormula('V = I · R', 'es')).toBe('V igual a I por R');
  });
  it('does not claim to know arrows or people', () => {
    const boxes = [100, 500, 900].map((x) => ({ box: { x0: x, y0: 300, x1: x + 240, y1: 400 }, fill: 0.95, color: [40, 90, 180] as [number, number, number] }));
    const { cue: line, scene } = one(reading([phrase('Entrada', 160, 335), phrase('Cálculo', 560, 335), phrase('Salida', 960, 335)], boxes));
    expect(scene.kind).toBe('diagram');
    expect(line.issues.map((i) => i.code)).toEqual(['arrows-unread']);
    expect(line.status).toBe('supported');
  });
  it('holds a table back when one of its cells was not read', () => {
    const cells = [['Grupo', 'Valor'], ['Uno', '84'], ['Dos', '35'], ['Tres', '28']];
    const { cue: line } = one(reading(cells.flatMap((r, y) => r.map((c, x) => phrase(c, 100 + x * 350, 200 + y * 70))), [], [{ x0: 800, y0: 270, x1: 830, y1: 296 }]));
    expect(line.status).toBe('review');
    expect(line.issues.map((i) => i.code)).toContain('unread-cell');
  });
  it('says nothing about a picture with no legible text', () => {
    const { cue: line } = one({ ...reading([]), flatness: 0.05 });
    expect(line).toMatchObject({ status: 'silent', silentReason: 'nothing-legible', text: '' });
  });
  it('does not repeat a bullet already described', () => {
    const title = phrase('Fases', 80, 50, 96, 44);
    const scenes = buildScenes(
      [
        { range: { start: 0, end: 5, keyframeTime: 4 }, reading: reading([title, phrase('Diseño inicial', 100, 200)]) },
        { range: { start: 5, end: 12, keyframeTime: 11 }, reading: reading([title, phrase('Diseño inicial', 100, 200), phrase('Pruebas con usuarios', 100, 280)]) },
      ],
      { ...options, captions: [] },
    );
    const cues = buildCues(scenes, { ...options, captions: [] });
    expect(cues[1].text).toBe('Pruebas con usuarios.');
  });
});

describe('timing', () => {
  it('uses a pause that is long enough, and otherwise stops the video between sentences', () => {
    expect(timing(range, 'Cinco palabras caben aquí bien', options)).toMatchObject({ start: 7.1, extended: false });
    const tight = timing({ start: 0, end: 7 }, 'Una frase demasiado larga para la única pausa que deja el profesor', { ...options, gaps: [{ start: 4.1, end: 4.9 }] });
    expect(tight).toMatchObject({ start: 4.1, extended: true });
  });
  it('compares speech only within the scene', () => {
    const facts = extract(precision(), 'es').facts;
    expect(compareWithSpeech(facts, '', true, 'es').status[facts.find((f) => f.kind === 'value')!.id]).toBe('unspoken');
  });
});

describe('pixels and layout', () => {
  const image = (w: number, h: number, rects: Array<[number, number, number, number, number[]]>) => {
    const d = new Uint8ClampedArray(w * h * 4).fill(255);
    for (const [x0, y0, x1, y1, c] of rects) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d.set([...c, 255], (y * w + x) * 4);
    return d;
  };
  it('measures bars', () => {
    const { shapes, background } = findShapes(image(320, 180, [[40, 100, 80, 160, [40, 90, 180]], [140, 60, 180, 160, [220, 140, 40]]]), 320, 180);
    expect(shapes.map((s) => s.box.y1 - s.box.y0).sort((a, b) => a - b)).toEqual([60, 100]);
    expect(background[0]).toBeGreaterThan(245);
  });
  it('joins the rim of a bar with its body', () => {
    const { shapes } = findShapes(image(320, 180, [[40, 60, 80, 160, [145, 67, 44]], [43, 63, 77, 157, [120, 50, 40]]]), 320, 180);
    expect(shapes).toHaveLength(1);
  });
  it('notices ink nobody read', () => {
    const d = image(320, 180, [[40, 40, 60, 52, [0, 0, 0]], [200, 40, 210, 52, [0, 0, 0]]]);
    expect(unreadInk(d, 320, 180, [252, 252, 252], [{ x0: 38, y0: 38, x1: 62, y1: 54 }])).toHaveLength(1);
  });
  it('separates chart columns that share a line', () => {
    const words = ['2019', '2020', '2021'].map((text, i) => ({ text, conf: 95, box: { x0: i * 300, y0: 10, x1: i * 300 + 60, y1: 35 } }));
    expect(toPhrases(words)).toHaveLength(3);
  });
});

describe('changes on screen', () => {
  const W = 320;
  const H = 180;
  const samples = (paint: (d: Uint8Array, i: number) => void, n = 24): GraySample[] =>
    Array.from({ length: n }, (_, i) => {
      const luma = new Uint8Array(W * H).fill(255);
      paint(luma, i);
      return { time: i * 0.5, luma };
    });
  const box = (d: Uint8Array, x: number, y: number, w: number, h: number, v: number) => {
    for (let r = y; r < y + h; r++) d.fill(v, r * W + x, r * W + x + w);
  };
  it('notices one changed digit and keeps the last frame before it', () => {
    const scenes = stableScenes(samples((d, i) => box(d, i < 12 ? 100 : 112, 80, 8, 12, 0)), W, H, 12);
    expect(scenes).toHaveLength(2);
    expect(scenes[0].keyframeTime).toBeLessThan(6);
  });
  it('ignores a webcam that never stops moving', () => {
    const s = samples((d, i) => {
      for (let y = 130; y < 170; y += 4) for (let x = 250; x < 300; x += 4) box(d, x, y, 4, 4, ((x * 7 + y * 3 + i * 61) % 200) + 20);
    });
    expect(stableScenes(s, W, H, 12)).toHaveLength(1);
    expect(movingRegions(s, W, H)).toHaveLength(1);
  });
});

it('lists only the hosts that are not the app', () => {
  expect(otherHosts([{ name: 'https://app.test/a.js' }, { name: 'https://x.example/y' }, { name: 'blob:https://app.test/1' }, { name: 'data:image/png,1' }], 'https://app.test')).toEqual(['x.example']);
});
