import { describe, expect, it } from 'vitest';
import { buildCues, buildScenes, type BuildOptions, type SceneInput } from '../src/edu/build';
import { codeChanges } from '../src/edu/code';
import { checkRelations } from '../src/edu/claims';
import { sayFormula } from '../src/edu/compose';
import { findFractions } from '../src/edu/fractions';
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

describe('formulas on two levels', () => {
  it('says what goes together', () => {
    expect(sayFormula('x = -b / 2a', 'es')).toBe('x igual a menos b entre 2a');
    expect(sayFormula('z = (x − 5) / 2', 'es')).toBe('z igual a x menos 5, todo entre 2');
  });
  it('finds the line of a fraction and not an equals sign or an underlined word', () => {
    const [w, h] = [300, 120];
    const px = new Uint8ClampedArray(w * h * 4).fill(255);
    const paint = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px.set([0, 0, 0], (y * w + x) * 4); };
    paint(40, 52, 60, 55); paint(40, 62, 60, 65); // =
    paint(100, 58, 150, 61); paint(115, 25, 135, 50); paint(112, 70, 138, 95); // a over b
    paint(200, 80, 280, 82); paint(205, 50, 275, 74); // underlined
    const found = findFractions(px, w, h, { x0: 0, y0: 0, x1: w, y1: h }, 30);
    expect(found).toHaveLength(1);
    expect(found[0].above).toEqual({ x0: 115, y0: 25, x1: 135, y1: 50 });
    expect(found[0].below).toEqual({ x0: 112, y0: 70, x1: 138, y1: 95 });
  });
});

describe('what is written is never denied', () => {
  it('waits for a person instead of saying that the values are not written', () => {
    const [cue] = lines([twoBars('Velocidad', ['Impreso', 'Audio'], ['3O8?1 pal', '9 7l pal'], [400, 100])]);
    expect(cue.text).not.toContain('no están escritos');
    expect(cue.status).toBe('review');
  });
  it('reads units nobody listed', () => {
    const [cue] = lines([twoBars('Velocidad', ['Impreso', 'Audio'], ['308 palabras/min', '97 palabras/min'], [400, 126])]);
    expect(cue.text).toContain('Impreso, 308 palabras/min');
  });
  it('reads a console as a console', () => {
    const [cue] = lines([code(['$ python media.py', 'Media: 7.4'])]);
    expect(cue.text).toBe('Consola: $ python media.py. Media: 7.4.');
    expect(cue.status).toBe('supported');
  });
});

describe('the closing card', () => {
  const say = (lines: string[]) => { const scenes = buildScenes([at(reading(lines.map((t, i) => phrase(t, 100, 80 + i * 60))))], options()); return buildCues(scenes, options())[0]; };
  it('with the accounts of the house is not read aloud', () => {
    expect(say(['UOC.universitat', '@UOCuniversitat', '@uocuniversitat', 'uoc.edu'])).toMatchObject({ status: 'silent', silentReason: 'farewell' });
  });
  it('is read when it also says something, or gives one address to write to', () => {
    expect(say(['Entrega: 12 de mayo', '@UOCuniversitat', '@uocuniversitat']).status).not.toBe('silent');
    expect(say(['Dudas: profe@uoc.edu', 'Síguenos en @UOCuniversitat']).status).not.toBe('silent');
    expect(say(['Los decoradores @property y @staticmethod cambian cómo se llama a un método']).status).not.toBe('silent');
  });
});

describe('what the reserved lessons showed', () => {
  const cues = (readings: FrameReading[]) => { const o = options(); return buildCues(buildScenes(readings.map((r, n) => at(r, n)), o), o); };
  const flat = (phrases: Phrase[], flatness = 0.95) => ({ ...reading(phrases), flatness });
  it('a title in two lines is one title, and comes before the author beside it', () => {
    const [cue] = cues([flat([phrase('Elasticsearch:', 53, 115, 61), phrase('Iraitz', 819, 112, 36), phrase('tutorial', 52, 194, 61)])]);
    expect(cue.text).toMatch(/^Elasticsearch: tutorial\. /u);
    const [cover] = cues([flat([phrase('Trabajo de Fin de Grado', 490, 70, 25), phrase('PRODUCCIÓN VIRTUAL CON', 360, 119, 50), phrase('UNREAL ENGINE', 470, 185, 48), phrase('Autor de la grabación', 180, 581, 22), phrase('Grado en Técnicas', 180, 612, 20), phrase('Curso 2025-2026', 180, 642, 20)])]);
    expect(cover.text).toMatch(/PRODUCCIÓN VIRTUAL CON UNREAL ENGINE/u);
    const [many] = cues([flat([phrase('PRODUCCIÓN VIRTUAL CON', 360, 119, 50), phrase('UNREAL ENGINE', 470, 185, 48), ...['Uso de composure', 'para realizar un croma', 'y asignarlo a un objeto'].map((x, i) => phrase(x, 100, 330 + i * 70, 45)), ...['Autor', 'Grado', 'Curso', 'Centro', 'Fecha', 'Lugar'].map((x, i) => phrase(x, 700, 330 + i * 40, 20))])]);
    expect(many.text).toMatch(/PRODUCCIÓN VIRTUAL CON UNREAL ENGINE/u);
  });
  it('points as large as the title are not swallowed by it', () => {
    const [cue] = cues([flat([phrase('Bases de datos', 100, 60, 40), phrase('Hadoop', 100, 110, 40), phrase('Spark', 100, 160, 40), phrase('Kafka', 100, 210, 40), phrase('Nifi', 100, 260, 40)])]);
    expect(cue.text).toMatch(/Bases de datos\. Hadoop/u);
  });
  it('the empty template with the name of the house is not read aloud, and a slide with something on it is', () => {
    const house = [phrase('Universitat Oberta', 52, 613, 26), phrase('de Catalunya', 150, 641, 26)];
    expect(cues([flat(house)])[0]).toMatchObject({ status: 'silent', silentReason: 'farewell' });
    expect(cues([flat([phrase('Capas de la arquitectura', 142, 123, 60), ...house])])[0].status).not.toBe('silent');
    expect(cues([flat([phrase('Fuente: elaboración propia', 52, 613, 26)])])[0].status).not.toBe('silent');
  });
  it('a line cut short by the camera of the lecturer is not news, and a new line is', () => {
    const slide = (points: string[]) => flat([phrase('Marco teórico', 100, 60, 40), ...points.map((p, i) => phrase(p, 100, 160 + i * 60))]);
    const [, cut, more] = cues([slide(['Calidad del programa formativo', 'Pertinencia de la información']), slide(['Calidad del programa', 'Pertinencia de la información']), slide(['Calidad del programa formativo', 'Eficacia de los sistemas'])]);
    expect(cut.status).toBe('silent');
    expect(more.text).toBe('Eficacia de los sistemas.');
  });
  it('a name on a strip in front of a filmed set is not a diagram', () => {
    const strip = (x: number, y: number, w: number): Shape => ({ box: box(x, y, w, 90), color: [30, 30, 30], fill: 1, area: w * 90 }) as unknown as Shape;
    const phrases = [phrase('Universitat Oberta', 340, 230), phrase('Interfaz web de control', 80, 570), phrase('Uso de Unreal Engine', 700, 570)];
    const shapes = [strip(320, 200, 460), strip(60, 540, 400), strip(680, 540, 400)];
    expect(cues([{ ...reading(phrases, shapes), flatness: 0.16 }])[0].text).not.toMatch(/Diagrama/u);
  });
});

describe('found on recorded lessons with their slides', () => {
  const stripe = (x: number, y: number, w: number, h: number): Shape => ({ box: box(x, y, w, h), color: [0, 140, 190], fill: 0.9 });
  const say = (r: FrameReading) => {
    const scenes = buildScenes([at(r)], options());
    return { scene: scenes[0], cue: buildCues(scenes, options())[0] };
  };
  it('does not take the stripes over a heading for a bar chart', () => {
    const r = reading([phrase('1. Índice', 560, 70, 46), phrase('Introducción', 225, 261, 30), phrase('Objetivos del trabajo', 225, 311, 30), phrase('Material y método', 225, 361, 30)], [stripe(171, 3, 498, 26), stripe(635, 3, 474, 21)]);
    const { scene, cue } = say(r);
    expect(scene.kind).toBe('slide');
    expect(cue.text).not.toMatch(/barra/iu);
    expect(cue.text).toContain('Material y método');
  });
  it('still sees a chart whose bars have a name each and no figures', () => {
    const { scene } = say(reading([phrase('Ventas', 100, 20, 40), phrase('Norte', 320, 620), phrase('Sur', 720, 620)], [stripe(300, 200, 160, 400), stripe(700, 400, 160, 200)]));
    expect(scene.kind).toBe('chart');
  });
  it('joins a sentence that cannot end where the line does, whatever its margin', () => {
    const h = 40;
    const right = (text: string, y: number): Phrase => ({ text, conf: 96, box: { x0: 1140 - text.length * h * 0.5, x1: 1140, y0: y, y1: y + h } });
    const { cue } = say(reading([phrase('Curso de verano', 100, 40, 30), right('DISEÑO DE UN SISTEMA DE', 300), right('MONITORIZACIÓN REMOTA', 370), phrase('Segundo semestre', 100, 600)]));
    expect(cue.text).toContain('DISEÑO DE UN SISTEMA DE MONITORIZACIÓN REMOTA');
  });
});
