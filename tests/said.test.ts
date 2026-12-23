import { describe, expect, it } from 'vitest';
import { compareWithSpeech } from '../src/edu/gap';
import { quantitiesIn } from '../src/edu/numbers';
import type { Fact } from '../src/edu/types';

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
