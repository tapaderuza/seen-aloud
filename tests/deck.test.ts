import { describe, expect, it } from 'vitest';
import { compareLines, essence, findPage, toLines, withDeck, type Deck, type DeckLine, type DeckPage } from '../src/edu/deck';
import { buildCues, buildScenes, type BuildOptions } from '../src/edu/build';
import { evidenceOf } from '../src/edu/review';
import type { FrameReading, Phrase } from '../src/edu/types';

const W = 1280;
const H = 720;
const line = (text: string, y: number, x = 0.08, size = 0.05): DeckLine => ({ text, box: { x0: x, x1: x + text.length * size * 0.28, y0: y, y1: y + size } });
const page = (number: number, ...lines: DeckLine[]): DeckPage => ({ number, ratio: W / H, lines });
const deck = (...pages: DeckPage[]): Deck => ({ source: 'file', pages });
/** What a camera program would show of a line: moved, scaled, and spelt as the reader saw it. */
const seen = (l: DeckLine, text = l.text, conf = 95, k = 1, dx = 0, dy = 0): Phrase => ({ text, conf, box: { x0: dx + l.box.x0 * W * k, x1: dx + l.box.x1 * W * k, y0: dy + l.box.y0 * H * k, y1: dy + l.box.y1 * H * k } });
const reading = (phrases: Phrase[], more: Partial<FrameReading> = {}): FrameReading => ({ width: W, height: H, phrases, shapes: [], unread: [], flatness: 0.9, engine: 'pp-ocrv6', ...more });
const options: BuildOptions = { language: 'es', level: 'academic', captions: [], gaps: [{ start: 0, end: 60 }], wordsPerSecond: 2.6 };
const told = (r: FrameReading) => {
  const scenes = buildScenes([{ range: { start: 0, end: 60, keyframeTime: 30 }, reading: r }], options);
  return { scene: scenes[0], cue: buildCues(scenes, options)[0] };
};

const title = line('Resultados de la encuesta', 0.05, 0.08, 0.09);
const one = line('La participación llegó al 84 % en primavera', 0.3);
const two = line('Los estudiantes piden más ejemplos resueltos', 0.42);
const three = line('El coste por alumno baja con el tamaño del grupo', 0.54);
const results = page(2, title, one, two, three);
const others = [page(1, line('Accesibilidad en la educación superior', 0.4, 0.1, 0.1)), page(3, line('Conclusiones del trabajo', 0.05, 0.08, 0.09), line('Hacen falta más pruebas con personas', 0.3))];
const lesson = deck(others[0], results, others[1]);

describe('comparing a line of the picture with a line of the PDF', () => {
  it('lets the PDF mend a loose letter and an accent', () => {
    expect(compareLines('La participacion lleg6 al 84 % en primavera'.replace('6', 'o'), one.text)).toBe('same');
    expect(compareLines('Los estudiantes piden mas ejemplos resuettos', two.text)).toBe('same');
    expect(compareLines('Losestudiantes piden más ejemplos resueltos', two.text)).toBe('same');
  });
  it('never settles a figure, a sign or a syllable by itself', () => {
    expect(compareLines('La participación llegó al 34 % en primavera', one.text)).toBe('differs');
    expect(compareLines('Una variación de 5 puntos en el resultado', 'Una variación de -5 puntos en el resultado')).toBe('differs');
    expect(compareLines('Funciona bien con supervisión de un docente', 'Funciona bien sin supervisión de un docente')).toBe('differs');
    expect(compareLines('El coste por alumno sube con el tamaño del grupo', three.text)).toBe('differs');
    expect(compareLines('Se acepta la hipótesis si p < 0,05', 'Se acepta la hipótesis si p > 0,05')).toBe('differs');
  });
  it('tells two different lines', () => {
    expect(compareLines(one.text, two.text)).toBe('other');
  });
  it('does not take a bullet or a hyphen for a minus sign', () => {
    expect(essence('- Primer punto')).toBe(essence('Primer punto'));
    expect(essence('– 5 alumnos')).toBe(essence('5 alumnos'));
    expect(essence('varía -5 %')).not.toBe(essence('varía 5 %'));
  });
});

describe('finding the page of a frame', () => {
  it('finds it when the slide fills the recording', () => {
    expect(findPage(reading([title, one, two, three].map((l) => seen(l))), lesson)?.page.number).toBe(2);
  });
  it('finds it when the slide is smaller and moved, with a camera beside it', () => {
    const m = findPage(reading([...[title, one, two, three].map((l) => seen(l, l.text, 95, 0.7, 40, 100)), { text: 'Cámara del aula', conf: 90, box: { x0: 1000, y0: 30, x1: 1200, y1: 60 } }]), lesson);
    expect(m?.page.number).toBe(2);
    expect(m!.place.scaleX).toBeCloseTo(0.7 * W, -1);
    expect(m!.place.x).toBeCloseTo(40, -1);
  });
  it('chooses, of a slide that builds up, the page with least still to appear', () => {
    const steps = deck(page(1, title, one), page(2, title, one, two), page(3, title, one, two, three));
    expect(findPage(reading([title, one].map((l) => seen(l))), steps)?.page.number).toBe(1);
    expect(findPage(reading([title, one, two].map((l) => seen(l))), steps)?.page.number).toBe(2);
  });
  it('says nothing for a demonstration, a camera or a footer that is on every page', () => {
    expect(findPage(reading([seen(line('Archivo Editar Ver Insertar Formato', 0.01)), seen(line('const total = suma(valores);', 0.4))]), lesson)).toBeNull();
    expect(findPage(reading([title, one].map((l) => seen(l)), { camera: true }), lesson)).toBeNull();
    const foot = line('Universitat Oberta de Catalunya', 0.93, 0.1, 0.03);
    const footed = deck(...lesson.pages.map((p) => ({ ...p, lines: [...p.lines, foot] })));
    expect(findPage(reading([seen(foot)]), footed)).toBeNull();
  });
});

describe('what the PDF may change', () => {
  it('mends the spelling and says so', () => {
    const [r] = withDeck([reading([seen(title), seen(one), seen(two, 'Los estudiantes piden mas ejemplos resuettos', 61), seen(three)])], lesson);
    expect(r.phrases.map((p) => p.text)).toContain(two.text);
    expect(r.deck).toMatchObject({ page: 2, corrected: 1, confirmed: 3, differs: [] });
    expect(told(r).cue.status).toBe('supported');
  });
  it('never tells a point that has not appeared yet', () => {
    const [r] = withDeck([reading([title, one].map((l) => seen(l)))], lesson);
    expect(r.deck?.page).toBe(2);
    expect(told(r).cue.text).not.toContain('ejemplos');
    expect(told(r).cue.text).not.toContain('coste');
  });
  it('keeps the figure of the picture and asks a person when the PDF has another', () => {
    const [r] = withDeck([reading([seen(title), seen(one, one.text.replace('84', '48')), seen(two), seen(three)])], lesson);
    const { cue } = told(r);
    expect(cue.text).toContain('48 %');
    expect(cue.text).not.toContain('84 %');
    expect(cue.status).toBe('review');
    expect(cue.issues.map((i) => i.code)).toContain('deck-differs');
  });
  it('proposes what could not be read, and never as settled', () => {
    const mark = seen(three).box;
    const [r] = withDeck([reading([title, one, two].map((l) => seen(l)), { unread: [mark] })], lesson);
    const { cue } = told(r);
    expect(cue.text).toContain(three.text);
    expect(cue.issues.map((i) => i.code)).toContain('deck-differs');
    expect(cue.status).toBe('review');
  });
  it('leaves formulas to the reader made for them', () => {
    const f = line('E = mc2', 0.7);
    const [r] = withDeck([reading([...[title, one, two].map((l) => seen(l)), seen(f, 'E = mc²', 88)])], deck(page(1, title, one, two, f)));
    expect(r.phrases.map((p) => p.text)).toContain('E = mc²');
  });
  it('without a page it changes nothing', () => {
    const r = reading([seen(line('Otra cosa que no está en el fichero', 0.4))]);
    expect(withDeck([r], lesson)[0]).toBe(r);
  });
  it('an approval does not outlive another PDF', () => {
    const base = [seen(title), seen(one), seen(two)];
    const [a] = withDeck([reading(base)], lesson);
    const [b] = withDeck([reading(base)], { ...lesson, source: 'another' });
    expect(evidenceOf(told(a).scene)).not.toBe(evidenceOf(told(b).scene));
  });
});

describe('from the pieces of a PDF to lines', () => {
  const piece = (text: string, x0: number, x1: number, y = 0.5, upright = true) => ({ text, upright, box: { x0, x1, y0: y, y1: y + 0.05 } });
  it('joins words, and letters that come one by one', () => {
    expect(toLines([piece('Hola', 0.1, 0.16), piece('mundo', 0.17, 0.25)], W / H).map((l) => l.text)).toEqual(['Hola mundo']);
    expect(toLines([piece('T', 0.1, 0.112), piece('ema', 0.112, 0.15)], W / H).map((l) => l.text)).toEqual(['Tema']);
  });
  it('keeps columns and rows apart, and leaves out what is written upwards', () => {
    expect(toLines([piece('Antes', 0.1, 0.2), piece('Después', 0.6, 0.7), piece('Eje', 0.02, 0.03, 0.3, false), piece('Otra fila', 0.1, 0.2, 0.6)], W / H).map((l) => l.text)).toEqual(['Antes', 'Después', 'Otra fila']);
  });
});
