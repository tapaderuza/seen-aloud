import { describe, expect, it } from 'vitest';
import { buildCues, buildScenes, type BuildOptions } from '../src/edu/build';
import { coloursAt, withoutPatch } from '../src/edu/pixels';
import type { FrameReading, Phrase, Shape } from '../src/edu/types';

type Rgb = [number, number, number];
const [WHITE, BLUE, ORANGE, GREEN]: Rgb[] = [[255, 255, 255], [40, 110, 220], [224, 122, 57], [58, 157, 93]];
const box = (cx: number, y: number, w: number, h: number) => ({ x0: cx - w / 2, y0: y, x1: cx + w / 2, y1: y + h });
const word = (text: string, cx: number, y: number, more: Partial<Phrase> = {}): Phrase => ({ text, conf: 96, box: box(cx, y, text.length * 13, 24), ground: WHITE, ...more });
const reading = (phrases: Phrase[], shapes: Shape[] = []): FrameReading => ({ width: 1280, height: 720, phrases: [word('Asistencia por grupo', 300, 40, { box: box(300, 30, 420, 40) }), ...phrases], shapes, flatness: 0.8, unread: [] });
const options: BuildOptions = { language: 'es', level: 'detailed', captions: [], gaps: [{ start: 2, end: 28 }], wordsPerSecond: 2.6 };
const say = (r: FrameReading) => {
  const scenes = buildScenes([{ range: { start: 0, end: 30, keyframeTime: 20 }, reading: r }], options);
  return { cue: buildCues(scenes, options)[0], scene: scenes[0] };
};

function grouped(values: number[][], colours: Rgb[] = [BLUE, ORANGE], key: Array<Rgb | undefined> = [BLUE, ORANGE]): FrameReading {
  const phrases: Phrase[] = [];
  const shapes: Shape[] = [];
  values.forEach((group, g) => {
    phrases.push(word(['Grupo A', 'Grupo B', 'Grupo C'][g], 250 + g * 340, 600));
    group.forEach((v, s) => {
      const cx = 200 + g * 340 + s * 104;
      shapes.push({ box: box(cx, 580 - v * 4, 98, v * 4), fill: 1, color: colours[s] });
      phrases.push(word(`${v} %`, cx, 580 - v * 4 - 36));
    });
  });
  ['Teoría', 'Prácticas'].forEach((n, s) => phrases.push(word(n, 500 + s * 260, 660 - 10, { key: key[s] })));
  return reading(phrases, shapes);
}

describe('groups of bars', () => {
  it('joins each figure to its group and, by colour, to its series', () => {
    const { cue, scene } = say(grouped([[37, 71], [89, 8], [45, 92]]));
    expect(cue.text).toBe('Asistencia por grupo. Grupo A: Teoría 37 %, Prácticas 71 %. Grupo B: Teoría 89 %, Prácticas 8 %. Grupo C: Teoría 45 %, Prácticas 92 %.');
    expect(cue.status).toBe('supported');
    expect(scene.facts.filter((f) => f.kind === 'value').map((f) => f.series)).toEqual(['Teoría', 'Prácticas', 'Teoría', 'Prácticas', 'Teoría', 'Prácticas']);
  });
  it('waits for a person when the names of the colours cannot be told apart', () => {
    expect(say(grouped([[37, 71], [89, 8], [45, 92]], undefined, [undefined, undefined])).cue.status).toBe('review');
    expect(say(grouped([[37, 71], [89, 8], [45, 92]], undefined, [BLUE, BLUE])).cue.status).toBe('review');
  });
});

describe('slices of a pie', () => {
  const pie = (shares: number[], key: Rgb[] = [BLUE, ORANGE, GREEN]) =>
    reading(shares.flatMap((v, i) => [word(`${v} %`, 300 + 60 * i, 250 + 90 * i, { ground: [BLUE, ORANGE, GREEN][i] }), word(['Mañana', 'Tarde', 'Noche'][i], 860, 220 + 70 * i, { key: key[i] })]));
  it('takes the owner from the colour under the figure, not from the closest name', () => {
    const { cue } = say(pie([11, 77, 12], [BLUE, ORANGE, GREEN]));
    expect(cue.text).toContain('Mañana, 11 %; Tarde, 77 %; Noche, 12 %');
    expect(cue.status).toBe('supported');
    expect(say(pie([11, 77, 12], [GREEN, ORANGE, BLUE])).cue.text).toContain('Noche, 11 %');
  });
  it('waits for a person when the shares do not add up', () => {
    expect(say(pie([11, 71, 12])).cue.status).toBe('review');
  });
});

describe('a line with a figure at each point', () => {
  const line = (values: number[], shown = values) => reading(values.flatMap((v, i) => [word(`${shown[i]} %`, 200 + 260 * i, 520 - 4 * v), word(['Bayes', 'Árbol', 'Bosque', 'Red'][i], 200 + 260 * i, 600)]));
  it('joins each figure to the name below it', () => {
    const { cue } = say(line([21, 59, 45, 57]));
    expect(cue.text).toContain('Bayes, 21 %; Árbol, 59 %; Bosque, 45 %; Red, 57 %');
    expect(cue.status).toBe('supported');
  });
  it('waits for a person when a figure is not where its height says', () => {
    expect(say(line([21, 59, 45, 57], [21, 59, 45, 17])).cue.issues.map((i) => i.code)).toContain('geometry-mismatch');
  });
});

it('never releases figures whose owner is not known', () => {
  const { cue } = say(reading([word('59 %', 300, 200), word('57 %', 700, 260), word('Bayes', 500, 420), word('Árbol', 940, 430)]));
  expect(cue.status).toBe('review');
  expect(cue.issues.map((i) => i.code)).toContain('loose-figures');
});

it('sees the patch of colour before a name and what a figure is written on', () => {
  const [w, h] = [200, 60];
  const px = new Uint8ClampedArray(w * h * 4).fill(255);
  const paint = (x0: number, y0: number, x1: number, y1: number, c: Rgb) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px.set(c, (y * w + x) * 4); };
  paint(20, 18, 44, 42, ORANGE);
  paint(70, 24, 74, 36, [0, 0, 0]);
  expect(coloursAt(px, w, h, { x0: 60, y0: 18, x1: 140, y1: 42 })).toEqual({ ground: WHITE, key: ORANGE });
  expect(coloursAt(px, w, h, { x0: 150, y0: 18, x1: 190, y1: 42 }).key).toBeUndefined();
  // The edge of the patch read as a letter goes; a letter that is there stays.
  expect(withoutPatch(px, w, h, { text: 'I Test', box: { x0: 42, y0: 18, x1: 140, y1: 42 } }, ORANGE)).toMatchObject({ text: 'Test', box: { x0: 44 } });
  expect(withoutPatch(px, w, h, { text: 'I trimestre', box: { x0: 60, y0: 18, x1: 140, y1: 42 } }, ORANGE).text).toBe('I trimestre');
  expect(withoutPatch(px, w, h, { text: 'I trimestre', box: { x0: 42, y0: 18, x1: 140, y1: 42 } }).text).toBe('I trimestre');
});
