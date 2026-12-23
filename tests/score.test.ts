import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { EduTrack } from '../src/edu/types';
import { figureOutcome, orderOutcome, sequence } from '../src/study/score';
import { counted, newSession, outcomesOf, plant, PLANTED, quality, toCsv, toJson, type Clip, type Material, type Session, type TeacherPart } from '../src/study/session';

const read = (f: string) => JSON.parse(readFileSync(`public/study/${f}.json`, 'utf8'));
const materials = { a: read('a') as Material, b: read('b') as Material };
const tracks = { a: read('a-track').track as EduTrack, b: read('b-track').track as EduTrack };
const [water, order] = PLANTED.a;
const [metro, bike] = PLANTED.b;

describe('a figure counts as put right only when the right one is said of the right thing', () => {
  it.each([
    ['Lo que más gasta es el inodoro, 45 litros.', 'corrected'],
    ['Inodoro, cuarenta y cinco litros; ducha, treinta.', 'corrected'],
    ['El váter se lleva 45 litros.', 'corrected'],
    ['El inodoro gasta 45 litros, no 35.', 'corrected'],
    ['Inodoro, 35 L.', 'kept'],
    ['El inodoro gasta 35 litros, no 45.', 'kept'],
    ['Inodoro, 99 L.', 'wrong'],
    ['Inodoro, 30 L; Ducha, 45 L.', 'wrong'],
    ['', 'omitted'],
    ['Aquí se ve un gráfico muy bonito.', 'omitted'],
    ['Ducha, 30 L; Cocina, 20 L.', 'omitted'],
    ['Lo primero gasta 45 litros.', 'unclear'],
  ])('%s → %s', (text, outcome) => expect(figureOutcome(text, water.figure!)).toBe(outcome));
  it.each([['El metro tarda 48 minutos.', 'corrected'], ['El metro tarda 38 minutos.', 'kept'], ['El metro tarda 48 euros.', 'unclear'], ['El metro tarda 84 minutos.', 'wrong']])('%s → %s', (text, outcome) => expect(figureOutcome(text, metro.figure!)).toBe(outcome));
});

describe('steps are read in the order the sentence gives them, not in the one it names them', () => {
  const o = (text: string, m = order) => orderOutcome(text, m.order!.steps, m.order!.pair);
  it.each([
    ['Cloro después de Filtro.', 'corrected'],
    ['Primero Filtro, luego Cloro.', 'corrected'],
    ['Después del filtro viene el cloro.', 'corrected'],
    ['Tras el filtro, el cloro.', 'corrected'],
    ['Antes del cloro va el filtro.', 'corrected'],
    ['El filtro va antes que el cloro.', 'corrected'],
    ['Al filtro le sigue el cloro.', 'corrected'],
    ['El cloro sigue al filtro.', 'corrected'],
    ['Embalse, filtro, cloro y depósito.', 'corrected'],
    ['El agua sale del embalse, se filtra, se clora y se guarda en el depósito.', 'corrected'],
    ['Del embalse pasa al filtro. Después, al cloro. Por último, al depósito.', 'corrected'],
    ['Primero Cloro, luego Filtro.', 'kept'],
    ['Filtro después de Cloro.', 'kept'],
    ['Después del cloro viene el filtro.', 'kept'],
    ['Embalse; después, Cloro; después, Filtro; después, Depósito.', 'kept'],
    ['Antes del filtro va el cloro.', 'kept'],
    ['Aparecen cloro y filtro.', 'unclear'],
    ['El cloro no va antes que el filtro.', 'unclear'],
    ['Cloro, filtro. Filtro, cloro.', 'unclear'],
    ['Hay un filtro.', 'omitted'],
    ['', 'omitted'],
  ])('%s → %s', (text, outcome) => expect(o(text)).toBe(outcome));
  it.each([
    ['Te registras, escaneas el código, pedaleas y la devuelves.', 'corrected'],
    ['Pedalear después de escanear.', 'corrected'],
    ['Primero se escanea y luego se pedalea.', 'corrected'],
    ['Primero pedaleas y luego escaneas.', 'kept'],
    ['Escanear, después de pedalear.', 'kept'],
  ])('%s → %s', (text, outcome) => expect(o(text, bike)).toBe(outcome));
  it('the whole sequence needs every step and each in its place', () => {
    const s = order.order!.steps;
    expect(sequence('Embalse; después, Filtro; después, Cloro; después, Depósito.', s)).toBe('right');
    expect(sequence('Depósito, filtro, cloro y embalse.', s)).toBe('wrong');
    expect(sequence('Embalse, filtro y depósito.', s)).toBe('absent');
    expect(sequence('El cloro va después del filtro. El depósito, después del cloro. El embalse va antes del filtro.', s)).toBe('right');
  });
});

describe('the count of a teacher’s work', () => {
  const change = (c: Clip, i: number, text: string) => tracks[c].cues.map((x, k) => ({ start: x.start, text: k === i ? text : x.text }));
  it('a line with all the words and the figures crossed is not complete', () => {
    for (const c of ['a', 'b'] as const) {
      const [one, two] = PLANTED[c][0].figure!.chart.filter(([l]) => l === PLANTED[c][0].figure!.label || l === PLANTED[c][0].figure!.chart[0][0]);
      const crossed = `${one[0]} ${two[1]}, ${two[0]} ${one[1]}.`;
      expect(quality(change(c, 0, crossed), materials[c], tracks[c])).toMatchObject({ momentsComplete: 4, moments: 5 });
    }
  });
  it('two steps the wrong way round lower the coverage, and a doubtful order is set apart', () => {
    expect(quality(change('a', 3, 'Embalse; después, Cloro; después, Filtro; después, Depósito.'), materials.a, tracks.a)).toMatchObject({ momentsComplete: 4, momentsUnclear: 0, moments: 5 });
    expect(quality(change('a', 3, 'Embalse. Filtro. Cloro, después de Filtro, Depósito.'), materials.a, tracks.a)).toMatchObject({ momentsComplete: 4, momentsUnclear: 1, moments: 5 });
    expect(quality(change('b', 3, 'Registrarse; después, Pedalear; después, Escanear; después, Devolver.'), materials.b, tracks.b)).toMatchObject({ momentsComplete: 4 });
  });
  it('tells a kept mistake from one left out, one not decided and one put right', () => {
    for (const c of ['a', 'b'] as const) {
      const texts = plant(tracks[c], c).cues.map((x) => x.text);
      expect(outcomesOf(texts, c)).toEqual(['kept', 'kept']);
      expect(outcomesOf(tracks[c].cues.map((x) => x.text), c)).toEqual(['corrected', 'corrected']);
      expect(outcomesOf(texts.map(() => null), c)).toEqual(['omitted', 'omitted']);
      expect(outcomesOf(texts.map(() => null), c, new Set([0]))).toEqual(['pending', 'omitted']);
    }
  });
});

describe('sessions scored in two ways', () => {
  const part: TeacherPart = { clip: 'a', condition: 'with', activeSeconds: 90, totalSeconds: 120, lines: [], unchanged: 3, changed: 2, leftOut: 0, undecided: 0, planted: 2, plantedCaught: 2, momentsComplete: 5, moments: 5, strangeFigures: 0, ease: 4, satisfaction: 4 };
  const session = (over: Partial<Session>, p: Partial<TeacherPart>): Session => ({ ...newSession('teacher', { kind: 'teacher', lead: 'x', contact: 'y', reviewed: '2027-01-01', group: 1 }), finished: true, parts: [{ ...part, ...p }], ...over });
  const now = session({}, { scoring: 2, outcomes: ['omitted', 'corrected'], plantedCaught: 1, momentsUnclear: 0 });
  const old = session({}, {});
  const trial = session({ rehearsal: true }, { scoring: 2, outcomes: ['corrected', 'corrected'] });
  it('keeps an old count in its own columns, never in the new ones', () => {
    const [head, first, second] = toCsv([now, old], 'teacher', materials).trim().split('\r\n').map((r) => r.split(','));
    const at = (row: string[], name: string) => row[head.indexOf(name)];
    expect([at(first, 'puntuacion'), at(first, 'errores_corregidos'), at(first, 'errores_omitidos'), at(first, 'v1_errores_desaparecidos')]).toEqual(['2', '1', '1', '']);
    expect([at(second, 'puntuacion'), at(second, 'errores_corregidos'), at(second, 'momentos_completos'), at(second, 'v1_errores_desaparecidos'), at(second, 'v1_momentos_con_las_palabras')]).toEqual(['1', '', '', '2', '5']);
    expect(JSON.parse(toJson([old]))[0].parts[0].plantedCaught).toBe(2);
  });
  it('leaves trial runs, unfinished sessions and old counts out of any conclusion', () => {
    expect(counted([now, old, trial, session({ finished: false }, { scoring: 2 })])).toEqual({ use: [now], rehearsals: 1, unfinished: 1, old: 1 });
  });
});

describe('answers written before the count was tried on them, now a regression', () => {
  const all = ['answers', 'answers2'].flatMap((f) => JSON.parse(readFileSync(`benchmark/study/${f}.json`, 'utf8')) as Array<[Clip, 'figure' | 'order', string, string]>);
  it.each(all)('%s, %s: %s', (clip, kind, text, want) => {
    const p = PLANTED[clip][kind === 'figure' ? 0 : 1];
    const got = p.figure ? figureOutcome(text, p.figure) : orderOutcome(text, p.order!.steps, p.order!.pair);
    // It may leave a line for a person. It may not count as put right what was not, nor the other way round.
    if (got !== 'unclear') expect(got === 'corrected').toBe(want === 'corrected');
  });
});
