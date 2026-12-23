import { describe, expect, it } from 'vitest';
import { compareWithSpeech } from '../src/edu/gap';
import { quantitiesIn } from '../src/edu/numbers';
import { buildCues, buildScenes } from '../src/edu/build';
import type { Fact, FrameReading, Phrase } from '../src/edu/types';

const said = (label: string, speech: string, language: 'es' | 'en' = 'es') => {
  const fact: Fact = { id: 'x', kind: 'text', label, quantities: quantitiesIn(label, language), boxes: [], doubts: [] };
  return compareWithSpeech([fact], speech, true, language).status.x;
};
/** How a program writes down a class: hardly any full stop. */
const talk = 'para empezar una explicación de qué es la inteligencia artificial que no es más que la creación de recursos que simulan algún tipo de capacidad humana y usaremos de manera principal bases de datos SQL con tablas dinámicas el aprendizaje profundo y como código de programación un lenguaje orientado a objetos';

describe('what the voice has already said, with speech that has no full stops', () => {
  it('recognises it with another ending and in another order', () => {
    expect(said('Tablas dinámicas, SQL.', talk)).toBe('spoken');
    expect(said('Lenguaje orientado a objetos', talk)).toBe('spoken');
    expect(said('Crear recursos que simulen la capacidad del ser humano', talk)).toBe('spoken');
  });
  it('a "no" somewhere else in the paragraph denies nothing', () => {
    expect(said('Tablas dinámicas, SQL.', `${talk} y si no se detecta elegiremos otra opción`)).toBe('spoken');
  });
  it('a "no" right before it does', () => {
    expect(said('Usar tablas dinámicas', 'en este proyecto no usamos tablas dinámicas porque son lentas')).toBe('unspoken');
    expect(said('El tratamiento reduce el dolor', 'el tratamiento no reduce el dolor en ningún caso')).toBe('unspoken');
  });
  it('a denial in the sentence before is of another sentence', () => {
    expect(said('El proyecto necesita un estudio de productos', 'esta parte del proyecto no necesita nada más. el proyecto necesita un estudio de los productos')).toBe('spoken');
  });
  it('the number of a list is not a fact', () => {
    expect(said('3. Objetivos', 'pasamos ahora a los objetivos del proyecto')).toBe('spoken');
    expect(said('3.2 Material y método', 'el material y el método han sido estos')).toBe('spoken');
    expect(said('3 alumnos suspensos', 'algunos alumnos suspensos')).toBe('unspoken');
  });
  it('words scattered over the class are not the sentence', () => {
    const filler = 'y después de esto seguimos adelante viendo otras muchas cuestiones que van saliendo poco a poco en este tema tan largo '.repeat(3);
    expect(said('Presión alta del depósito principal', `hablamos de la presión ${filler} una nota alta ${filler} el depósito ${filler} la idea principal`)).toBe('unspoken');
  });
  it('one word heard does for one word of the label', () => {
    expect(said('La célula vegetal tiene pared celular', 'esta es la célula vegetal fijaos en lo que tiene')).toBe('unspoken');
  });
  it('the contrary is still not the same', () => {
    expect(said('Las ventas suben en verano', 'pues en verano las ventas bajan como todos los años')).toBe('unspoken');
    expect(said('Dolor sin medicación', 'el dolor mejora gracias a la medicación')).toBe('unspoken');
    expect(said('Sales increase in summer', 'in summer sales decrease as they do every year', 'en')).toBe('unspoken');
  });
});

describe('what is left once the voice has said the rest', () => {
  const page = (...texts: string[]): FrameReading => ({ width: 1280, height: 720, shapes: [], unread: [], flatness: 0.9, phrases: texts.map((text, i): Phrase => ({ text, conf: 96, box: { x0: 100, x1: 100 + text.length * 14, y0: 60 + i * 80, y1: 60 + i * 80 + (i ? 28 : 46) } })) });
  const lines = (readings: FrameReading[], speech: string) => {
    const options = { language: 'es' as const, level: 'academic' as const, captions: [{ start: 1, end: readings.length * 30 - 1, text: speech }], gaps: [], wordsPerSecond: 2.6 };
    const scenes = buildScenes(readings.map((reading, i) => ({ reading, range: { start: i * 30, end: i * 30 + 30, keyframeTime: i * 30 + 20 } })), options);
    return buildCues(scenes, options).map((c) => c.text);
  };
  const users = page('Tipos de usuario', 'Existirán tres tipos de usuario:', 'Administrador del sitio', 'Vendedor de bicicletas', 'Comprador particular');
  it('does not announce a list that has already been told', () => {
    expect(lines([users], 'los tipos de usuario son el administrador del sitio el vendedor de bicicletas y el comprador particular')[0]).toBe('');
  });
  it('does not make the missing one look like the only one', () => {
    const [text] = lines([users], 'los tipos de usuario son el administrador del sitio y el vendedor de bicicletas');
    expect(text).toContain('Comprador particular');
    expect(text).not.toMatch(/tres tipos/u);
  });
  it('announces it when all of it is missing', () => {
    expect(lines([users], 'los tipos de usuario son varios')[0]).toMatch(/tres tipos de usuario.*Administrador/u);
  });
  it('does not stop for the second part of a heading', () => {
    const [first, second] = lines([page('Motivación (1/2)', 'Mejorar la salud de las personas'), page('Motivación (2/2)', 'Compartir el código')], 'bueno pues seguimos');
    expect(first).toContain('Motivación');
    expect(second).not.toMatch(/^Motivación/u);
    expect(second).toContain('Compartir el código');
  });
});
