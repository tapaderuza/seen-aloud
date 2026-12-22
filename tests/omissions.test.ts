import { describe, expect, it } from 'vitest';
import { buildCues, buildScenes, type BuildOptions, type SceneInput } from '../src/edu/build';
import { codeChanges } from '../src/edu/code';
import { checkRelations } from '../src/edu/claims';
import type { Fact, FrameReading, Phrase, Shape } from '../src/edu/types';

const box = (x0: number, y0: number, w: number, h: number) => ({ x0, y0, x1: x0 + w, y1: y0 + h });
const phrase = (text: string, x: number, y: number, h = 24): Phrase => ({ text, conf: 96, box: box(x, y, text.length * h * 0.5, h) });
const reading = (phrases: Phrase[], shapes: Shape[] = []): FrameReading => ({ width: 1280, height: 720, phrases, shapes, flatness: 0.8, unread: [] });
const options = (said = '', language: 'es' | 'en' = 'es'): BuildOptions => ({ language, level: 'detailed', captions: said ? [{ start: 1, end: 9, text: said }] : [], gaps: [{ start: 10, end: 30 }], wordsPerSecond: 2.6 });
const at = (r: FrameReading, n = 0): SceneInput => ({ range: { start: n * 30, end: n * 30 + 30, keyframeTime: n * 30 + 20 }, reading: r });

/** A bar chart with two bars and the figures over them. */
function twoBars(title: string, names: [string, string], values: [string, string], heights: [number, number]): FrameReading {
  const phrases = [phrase(title, 100, 40, 36)];
  const shapes: Shape[] = [];
  names.forEach((n, i) => {
    const x = 300 + i * 400;
    shapes.push({ box: box(x, 600 - heights[i], 160, heights[i]), color: [40, 90, 200], fill: 1, area: 160 * heights[i] } as unknown as Shape);
    phrases.push(phrase(values[i], x + 40, 600 - heights[i] - 40), phrase(n, x + 20, 615));
  });
  return reading(phrases, shapes);
}
const lines = (r: FrameReading[], o = options()) => buildCues(buildScenes(r.map(at), o), o);

describe('one figure as a share of another', () => {
  it('says that one value is a quarter of the other', () => {
    const [cue] = lines([twoBars('Tiempo de respuesta', ['Sin índice', 'Con índice'], ['420 ms', '105 ms'], [400, 100])]);
    expect(cue.text).toContain('420 ms');
    expect(cue.text).toContain('una cuarta parte');
    expect(cue.status).toBe('supported');
  });
  it('keeps the plain difference when the share is not a simple one', () => {
    const [cue] = lines([twoBars('Tiempo de respuesta', ['Sin índice', 'Con índice'], ['420 ms', '163 ms'], [400, 155])]);
    expect(cue.text).not.toMatch(/parte|mitad|veces/u);
    expect(cue.text).toContain('257');
  });
  it('talks of points, not of shares, when the figures are percentages', () => {
    const [cue] = lines([twoBars('Aprobados', ['Antes', 'Después'], ['90 %', '30 %'], [360, 120])]);
    expect(cue.text).toContain('60 puntos porcentuales');
    expect(cue.text).not.toContain('tercera');
  });
  it('is silent when the teacher has said the figures', () => {
    const [cue] = lines([twoBars('Tiempo de respuesta', ['Sin índice', 'Con índice'], ['420 ms', '105 ms'], [400, 100])], options('Sin índice son 420 milisegundos y con índice 105 milisegundos.'));
    expect(cue.status).toBe('silent');
  });
  it('catches the share told the wrong way round', () => {
    const [scene] = buildScenes([at(twoBars('Tiempo de respuesta', ['Sin índice', 'Con índice'], ['420 ms', '105 ms'], [400, 100]))], options());
    expect(checkRelations('Con índice, una cuarta parte de Sin índice.', scene.facts, 'es')).toEqual([]);
    expect(checkRelations('Sin índice, una cuarta parte de Con índice.', scene.facts, 'es')).not.toEqual([]);
    expect(checkRelations('Con índice, una tercera parte de Sin índice.', scene.facts, 'es')).not.toEqual([]);
  });
});

const code = (texts: string[]): FrameReading => reading(texts.map((t, i) => phrase(t, 120 + (/^\s*/u.exec(t)![0].length) * 12, 120 + i * 40)));
const BEFORE = ['def suma(lista):', 'total = 0', 'for i in range(5):', 'total = total + lista[i]', 'return total'];

describe('what changes between two versions of the code', () => {
  const pair = (a: string, b: string, language: 'es' | 'en' = 'es') => codeChanges([a], [b], language)?.map((c) => c.text);
  it('names the condition of a loop', () => {
    expect(pair('for (let i = 0; i < 5; i++) {', 'for (let i = 0; i < 8; i++) {')).toEqual(['En la condición del bucle, i menor que 5 pasa a i menor que 8']);
    expect(pair('while (n >= 10) {', 'while (n > 10) {')).toEqual(['En la condición del bucle, n mayor o igual que 10 pasa a n mayor que 10']);
    expect(pair('if (edad < 18) {', 'if (edad < 16) {', 'en')).toEqual(['In the condition, edad less than 18 becomes edad less than 16']);
  });
  it('names the value of a variable', () => {
    expect(pair('total = 0', 'total = 1')).toEqual(['El valor de total pasa de 0 a 1']);
  });
  it('reads both versions of the line when the change has no simple name', () => {
    expect(pair('return total', 'return total / n')).toEqual(['La línea «return total» pasa a «return total / n»']);
  });
  it('tells lines that come and go', () => {
    expect(codeChanges(BEFORE, [...BEFORE.slice(0, 4), 'print(total)', 'return total'], 'es')?.map((c) => c.text)).toEqual(['Nueva línea: print(total)']);
    expect(codeChanges(BEFORE, BEFORE.filter((_, i) => i !== 1), 'es')?.map((c) => c.text)).toEqual(['Ya no está la línea «total = 0»']);
  });
  it('is not a change of version when little is left of the first', () => {
    expect(codeChanges(BEFORE, ['import math', 'print(math.pi)'], 'es')).toBeNull();
    expect(codeChanges(BEFORE, BEFORE, 'es')).toEqual([]);
  });
  it('is what the second scene says, with evidence, and a wrong edit is caught', () => {
    const after = BEFORE.map((l) => (l.includes('range') ? 'for i in range(8):' : l));
    const o = options();
    const scenes = buildScenes([code(BEFORE), code(after)].map(at), o);
    const cues = buildCues(scenes, o);
    expect(cues[0].text).toContain('range(5)');
    expect(cues[1].text).toContain('«for i in range(5):» pasa a «for i in range(8):»');
    expect(cues[1].text).not.toContain('return total');
    expect(cues[1].status).toBe('supported');
    const change = scenes[1].facts.find((f: Fact) => f.id === 'edit-1')!;
    expect(change.from?.operation).toBe('for i in range(5): → for i in range(8):');
  });
});
