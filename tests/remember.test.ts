import { describe, expect, it } from 'vitest';
import { lumaOf, Remembered, type Luma } from '../src/edu/engines/remember';

const page = (paint: (x: number, y: number) => number): Luma => {
  const [w, h] = [200, 60];
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) rgba.fill(paint(i % w, Math.floor(i / w)), i * 4, i * 4 + 4);
  return lumaOf(rgba, w, h);
};
const box = { x0: 20, y0: 20, x1: 120, y1: 40 };
/** Upright strokes, like letters. */
const text = (x: number, y: number) => (x >= 24 && x < 116 && y >= 24 && y < 36 && x % 8 < 2 ? 20 : 240);

describe('lines already read', () => {
  it('are found again when nothing changed, or only the noise of the video', () => {
    const r = new Remembered<string>();
    r.keep(page(text), box, 'a = 1');
    expect(r.find(page(text), box)).toBe('a = 1');
    expect(r.find(page((x, y) => text(x, y) + ((x * 7 + y * 3) % 5) - 2), { ...box, x1: 121 })).toBe('a = 1');
  });
  it('are read again when one small stroke changed, or when they moved', () => {
    const r = new Remembered<string>();
    r.keep(page(text), box, 'a = 1');
    expect(r.find(page((x, y) => (x >= 98 && x < 104 && y >= 29 && y < 31 ? 20 : text(x, y))), box)).toBeUndefined();
    expect(r.find(page(text), { x0: 20, y0: 30, x1: 120, y1: 50 })).toBeUndefined();
  });
  it('are forgotten little by little', () => {
    const r = new Remembered<string>(1);
    r.keep(page(text), box, 'one');
    r.keep(page((x, y) => 255 - text(x, y)), box, 'two');
    expect(r.find(page(text), box)).toBeUndefined();
  });
});
