import { describe, expect, it } from 'vitest';
import { extract } from '../src/edu/extract';
import { quantitiesIn } from '../src/edu/numbers';
import type { FrameReading, Phrase } from '../src/edu/types';

/** Faults that the frozen exam and the reserved presentations showed. The cases are rebuilt with other words. */
const p = (text: string, x: number, y: number, h = 20, conf = 99): Phrase => ({ text, conf, box: { x0: x, y0: y, x1: x + text.length * h * 0.5, y1: y + h } });
const page = (phrases: Phrase[], more: Partial<FrameReading> = {}): FrameReading => ({ width: 1280, height: 720, phrases, unread: [], shapes: [], flatness: 0.9, ...more }) as FrameReading;
const labels = (r: FrameReading, l: 'es' | 'en' = 'es') => extract(r, l).facts.map((f) => f.label).filter(Boolean);

describe('after the exam', () => {
  it('reads cards side by side one after another, not across', () => {
    const cards = [
      ['Lector', 'Medidor', 'Revisor'],
      ['Saca el texto de la pantalla y', 'Calcula la altura de cada barra', 'Muestra al docente cada frase'],
      ['guarda el lugar de cada palabra', 'para saber si coincide con las', 'con su origen antes de que se'],
      ['del fotograma analizado.', 'cifras escritas al lado.', 'pueda descargar nada.'],
    ].flatMap((row, i) => row.map((t, c) => p(t, 80 + c * 400, 200 + i * 40)));
    const r = page([p('Las tres piezas', 80, 40, 40), ...cards]);
    expect(extract(r, 'es').kind).toBe('slide');
    expect(labels(r)).toContain('Saca el texto de la pantalla y guarda el lugar de cada palabra del fotograma analizado.');
  });

  it('does not call an index in two columns a table', () => {
    const rows = [['01 Origen', '04 Pruebas'], ['02 Diseño', '05 Costes'], ['03 Código', '06 Final']].flatMap((row, i) => row.map((t, c) => p(t, 80 + c * 500, 200 + i * 60)));
    expect(extract(page([p('Índice', 80, 40, 40), ...rows]), 'es').kind).toBe('slide');
  });

  it('keeps a real table, and counts its rows without the names of the columns', () => {
    const rows = [['Gasto', 'Año 1', 'Año 2'], ['Personal', '787 €', '565 €'], ['Equipos', '950 €', '904 €'], ['Viajes', '947 €', '561 €']].flatMap((row, i) => row.map((t, c) => p(t, 80 + c * 300, 200 + i * 60)));
    const e = extract(page([p('Presupuesto', 80, 40, 40), ...rows]), 'es');
    expect(e.kind).toBe('table');
    expect(e.facts.find((f) => f.id === 'table')).toMatchObject({ label: 'Gasto | Año 1 | Año 2', quantities: [{ value: 3 }, { value: 3 }] });
  });

  it('takes the first line as the title even when the next is a little taller', () => {
    const r = page([p('Main components', 60, 60, 21), p('PCA changes many variables into', 60, 130, 26), p('a few that do not depend on each other', 60, 166, 21), p('The first ones carry most of the variance', 60, 230, 21)]);
    expect(labels(r, 'en')[0]).toBe('Main components');
    expect(labels(r, 'en')).toContain('PCA changes many variables into a few that do not depend on each other');
  });

  it('holds mathematics that looks like a call', () => {
    const e = extract(page([p('Update rule', 60, 40, 40), p('Q(s, a) = Q(s, a) + α error(s′)', 100, 200), p('= Q(s, a) + α (r(s, a) + γ max Q(s′))', 160, 250)]), 'en');
    expect(e.kind).toBe('formula');
    expect(e.facts.filter((f) => f.kind === 'formula').every((f) => f.doubts.includes('formula'))).toBe(true);
  });

  it('leaves out a scrap read inside a picture, and says that something was not read', () => {
    const text = [p('Types of loss', 60, 40, 40), p('It is more common in the lower jaw', 60, 150), p('There is a hollow sound when tapped', 60, 210), p('The tooth does not move at all', 60, 270)];
    const e = extract(page([...text, p('V2', 900, 400), p('h5 h6', 1000, 500)]), 'en');
    expect(e.facts.some((f) => /V2|h5/u.test(f.label))).toBe(false);
    expect(e.facts.find((f) => f.id === 'unread')?.doubts).toEqual(['unread-area']);
    expect(e.facts.some((f) => f.doubts.includes('low-ocr'))).toBe(false);
  });

  it('leaves out small print read badly inside a picture, but holds the page when the bad line is of normal size', () => {
    const text = [p('Types of loss', 60, 40, 40), p('It is more common in the lower jaw', 60, 150, 30), p('There is a hollow sound when tapped', 60, 210, 30)];
    const held = (h: number) => extract(page([...text, p('Crnfiguracion del eonsole', 800, 400, h, 40)]), 'en').facts.some((f) => f.doubts.includes('low-ocr'));
    expect([held(14), held(30)]).toEqual([false, true]);
  });

  it('does not leave out figures with a unit nor signs of a formula', () => {
    const text = [p('Types of loss', 60, 40, 40), p('It is more common in the lower jaw', 60, 150), p('There is a hollow sound when tapped', 60, 210)];
    for (const scrap of ['5 cm', 'W = A']) expect(labels(page([...text, p(scrap, 900, 400, 20, 40)]), 'en')).toContain(scrap);
  });

  it('holds a fraction written as one sign, however sure the reader is', () => {
    const e = extract(page([p('Introducción', 60, 40, 40), p('Se desperdicia ½ de los alimentos', 60, 150, 20, 100), p('La salud del planeta empeora', 60, 210)]), 'es');
    expect(e.facts.find((f) => f.label.includes('½'))?.doubts).toContain('low-ocr');
  });

  it('holds one formula among sentences, but not a figure with its name', () => {
    const doubts = (line: string) => extract(page([p('Revisión del método', 60, 40, 40), p('Queremos la derivada de este término', 60, 150), p(line, 60, 210), ...['El resultado se usa más adelante', 'Los datos son del curso pasado', 'No hay más grupos', 'Quedan dos dudas'].map((s, i) => p(s, 60, 270 + 60 * i))]), 'es').facts.find((f) => f.label === line)?.doubts;
    expect(doubts('∇φ Eq(z)[f(z)] = Eq(z)[f(z) ∇φ log q(z)]')).toContain('formula');
    expect(doubts('max Eqφ(z)[f(z)]')).toContain('formula');
    expect(doubts('N = 45 alumnos')).toEqual([]);
    expect(doubts('Los de corte (α-Expansion y α-β Swap) dan mejor resultado')).toEqual([]);
  });

  it('holds a table with joined cells that could not be put together', () => {
    const at = [80, 360, 700];
    const rows = [['Cara', 'Borde', 'Abertura'], ['Lateral', '', 'Fisura maxilar'], ['Medial', 'Lámina', 'Agujero'], ['Superior', 'Ala mayor', 'Fisura orbital'], ['Inferior', 'Apófisis', 'Conducto'], ['', 'Maxilar', '']].flatMap((r, i) => r.flatMap((s, c) => (s ? [p(s, at[c], 200 + i * 45)] : [])));
    const e = extract(page([p('Fosa', 80, 40, 40), ...rows]), 'es');
    expect(e.facts.some((f) => f.doubts.includes('unread-cell'))).toBe(true);
  });

  it('does not call the names of a drawing a table', () => {
    const rows = ['y', 'θ', 'x'].flatMap((n, i) => [1, 2, 3, 4].map((k, c) => p(`${n}${k}`, 100 + c * 150, 300 + i * 60)));
    expect(extract(page([p('Campos aleatorios', 80, 40, 40), ...rows]), 'es').kind).not.toBe('table');
  });

  it('knows units of the laboratory', () => {
    expect(quantitiesIn('578 mg/L, 21 mmol/l, 120 mmHg, 9,8 m/s² y 40 m²', 'es').map((q) => q.unit)).toEqual(['mg/L', 'mmol/l', 'mmHg', 'm/s²', 'm²']);
  });
});
