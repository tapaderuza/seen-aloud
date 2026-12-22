import { expect, it } from 'vitest';
import { withoutFurniture } from '../src/edu/furniture';
import { plainAccents, zeroes } from '../src/edu/spelling';
import type { FrameReading } from '../src/edu/types';

it('takes back an accent Spanish never has in those endings', () => {
  expect(plainAccents('clíente ínmedíato necesídades residencía usuaríos vacacíones educatívo entídades')).toBe('cliente ínmedíato necesidades residencia usuarios vacaciones educativo entidades');
});
it('leaves every right one', () => {
  const right = 'índice línea límite título artículo energía día días tenían había vacío ríos frío química tímido síndico estímulo legítima García Martínez Rodríguez envío varío guía crías íbamos continúa poderío griterío sensoria sabíamos encías alcancía mercancía amorío desvarío señorío período dígito cardíaco oído raíz POLICÍA';
  expect(plainAccents(right)).toBe(right);
});
it('leaves out what is on every slide and keeps the titles', () => {
  const p = (text: string, x0: number, y0: number, w: number) => ({ text, conf: 90, box: { x0, y0, x1: x0 + w, y1: y0 + 20 } });
  const slide = (title: string, logo: string, n: number): FrameReading => ({ width: 1280, height: 720, shapes: [], flatness: 0.9, unread: [], phrases: [p(title, 80, 40, title.length * 14), p('Contenido ' + title, 100, 300, 400), p(logo, 1100, 30, 120), p(String(n), 1230, 690, 14)] });
  const out = withoutFurniture(['Objetivos', 'Método seguido', 'Resultados', 'Conclusiones'].map((t, i) => slide(t, ['UOc nivenitat', 'UOC Oberta', 'UOc universitat', 'UOc nivensitat'][i], i + 1)));
  expect(out.map((r) => r.phrases[0].text)).toEqual(['Objetivos', 'Método seguido', 'Resultados', 'Conclusiones']);
  expect(out.flatMap((r) => r.phrases.map((x) => x.text)).filter((t) => /^\d|UOc/u.test(t))).toEqual([]);
});

it('writes the zeros of old-style figures as zeros, and leaves ordinals and words alone', () => {
  expect(zeroes('5.ooo empleados, 7o% y 8o %, 6.o00.000 €, 1o5')).toBe('5.000 empleados, 70% y 80 %, 6.000.000 €, 105');
  expect(zeroes('2o de ESO, 3 o 4, 4oC, H2O, 1ooo')).toBe('2o de ESO, 3 o 4, 4oC, H2O, 1000');
});
