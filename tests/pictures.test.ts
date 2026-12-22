import { expect, it } from 'vitest';
import { findPictures } from '../src/edu/pixels';

const [W, H] = [640, 360];
const slide = () => new Uint8ClampedArray(W * H * 4).fill(255);
const paint = (px: Uint8ClampedArray, x0: number, y0: number, x1: number, y1: number, tone: (x: number, y: number) => number) => {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px.fill(tone(x, y), (y * W + x) * 4, (y * W + x) * 4 + 3);
};

it('finds a photograph and where it is', () => {
  const px = slide();
  paint(px, 320, 80, 560, 280, (x, y) => 120 + 50 * Math.sin(x / 5) + 50 * Math.cos(y / 6));
  const [b, ...more] = findPictures(px, W, H, []);
  expect(more).toEqual([]);
  expect(Math.abs(b.x0 - 320) + Math.abs(b.x1 - 560) + Math.abs(b.y0 - 80) + Math.abs(b.y1 - 280)).toBeLessThan(64);
});
it('does not take bars, lines of text or a slow gradient for one', () => {
  const px = slide();
  paint(px, 0, 0, W, H, (x) => 255 - x / 8);
  paint(px, 40, 100, 120, 300, () => 60);
  for (let i = 0; i < 40; i++) paint(px, 200 + i * 8, 200, 204 + i * 8, 214, () => 0);
  expect(findPictures(px, W, H, [])).toEqual([]);
});
