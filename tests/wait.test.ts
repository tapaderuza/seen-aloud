import { expect, it } from 'vitest';
import { longWait } from '../src/ui/wait';

it('a long wait is announced early, once, and again when half of it is gone', () => {
  const say = longWait();
  expect(say(10, 0.01)).toBeNull();
  expect(say(30, 0.02)).toBe(25);
  expect(say(60, 0.04)).toBeNull();
  expect(say(800, 0.55)).toBe(11);
});

it('a short wait is not announced', () => {
  const say = longWait();
  expect([0.15, 0.5, 0.9].map((f) => say(100 * f + 8, f))).toEqual([null, null, null]);
});
