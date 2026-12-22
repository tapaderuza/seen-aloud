import { expect, it } from 'vitest';
import { newUnread, settle } from '../src/edu/settle';
import type { FrameReading } from '../src/edu/types';

const frame = (texts: string[], more: Partial<FrameReading> = {}): FrameReading => ({ width: 1280, height: 720, shapes: [], flatness: 0.8, unread: [], phrases: texts.map((text, i) => ({ text, conf: 95, box: { x0: 100, y0: 100 + 60 * i, x1: 100 + text.length * 12, y1: 130 + 60 * i } })), ...more });
const at = (start: number, end: number, reading: FrameReading) => ({ range: { start, end, keyframeTime: end - 0.5 }, reading });

it('joins camera cuts with nothing to read', () => {
  const out = settle([at(0, 5, frame([])), at(5, 9, frame([])), at(9, 20, frame(['Objetivos del curso'])), at(20, 24, frame([]))]);
  expect(out.map((s) => [s.range.start, s.range.end])).toEqual([[0, 9], [9, 20], [20, 24]]);
});
it('keeps the finished title and not the one that was fading in', () => {
  const out = settle([at(0, 2, frame(['La formu problema'])), at(2, 9, frame(['La formulación de un problema', 'Albert Einstein']))]);
  expect(out).toHaveLength(1);
  expect(out[0].reading.phrases[1].text).toBe('Albert Einstein');
  expect(out[0].range.start).toBe(0);
});
it('keeps every step of a list and one symbol of a program', () => {
  expect(settle([at(0, 20, frame(['Uno más'])), at(20, 40, frame(['Uno más', 'Dos más']))])).toHaveLength(2);
  expect(settle([at(0, 20, frame(['while x > 0:'])), at(20, 40, frame(['while x >= 0:']))])).toHaveLength(2);
  expect(settle([at(0, 20, frame(['Precisión: 62 %'])), at(20, 40, frame(['Precisión: 91 %']))])).toHaveLength(2);
});
it('only counts as new the ink that was not there', () => {
  const mark = { x0: 600, y0: 300, x1: 660, y1: 330 };
  expect(newUnread(frame([], { unread: [mark] }), frame([], { unread: [mark] }))).toEqual([]);
  expect(newUnread(frame([], { unread: [mark] }), frame([]))).toHaveLength(1);
  expect(newUnread(frame([], { unread: [mark], pictures: [{ x0: 500, y0: 200, x1: 900, y1: 500 }] }), frame([]))).toEqual([]);
});
it('never loses a short slide because the one before was longer', () => {
  const long = frame(['Objetivo del proyecto', 'Plantear una solución para la reserva online de pistas deportivas y espacios comunes de una urbanización', 'Esta solución permitirá ahorrar a una comunidad de propietarios la parte de gestión de reservas']);
  const short = frame(['Contenido', 'Plan de trabajo', 'Análisis y especificación', 'Diseño', 'Resultados', 'Conclusiones']);
  expect(settle([at(0, 12, long), at(12, 18, short)])).toHaveLength(2);
  expect(settle([at(0, 12, long), at(12, 15, frame(['Objetivo del proy', 'Plantear una solución para la reserva onl']))])).toHaveLength(1); // the same, fading out
});
it('joins the quick steps of someone typing and keeps a state that stays', () => {
  const screen = (last: string) => frame(['Archivo', 'Editar', 'Ver', 'Usuarios', 'Nombre', last]);
  expect(settle([at(0, 2.5, screen('Ma')), at(2.5, 5, screen('Mar')), at(5, 30, screen('María'))]).map((s) => s.reading.phrases[5].text)).toEqual(['María']);
  expect(settle([at(0, 9, screen('Alta')), at(9, 30, screen('Baja'))])).toHaveLength(2);
});
