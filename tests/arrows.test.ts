import { expect, it } from 'vitest';
import { buildCues, buildScenes } from '../src/edu/build';
import { findArrows } from '../src/edu/pixels';
import type { Box, FrameReading } from '../src/edu/types';

const [W, H] = [640, 360];
const slide = () => new Uint8ClampedArray(W * H * 4).fill(255);
const ink = (px: Uint8ClampedArray, x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y < y1; y++) px.fill(0, (y * W + x0) * 4, (y * W + x1) * 4); };
const a: Box = { x0: 40, y0: 120, x1: 200, y1: 220 };
const b: Box = { x0: 300, y0: 120, x1: 460, y1: 220 };
const line = (px: Uint8ClampedArray) => ink(px, 201, 168, 299, 172);
const headRight = (px: Uint8ClampedArray) => { for (let i = 0; i < 16; i++) ink(px, 282 + i, 170 - (16 - i), 283 + i, 170 + (16 - i)); };
const headLeft = (px: Uint8ClampedArray) => { for (let i = 0; i < 16; i++) ink(px, 203 + i, 170 - i, 204 + i, 170 + i); };

it('reads where an arrow points', () => {
  const px = slide(); line(px); headRight(px);
  expect(findArrows(px, W, H, [a, b])).toEqual([{ from: a, to: b }]);
  const back = slide(); line(back); headLeft(back);
  expect(findArrows(back, W, H, [a, b])).toEqual([{ from: b, to: a }]);
});
it('claims nothing for a plain line, two heads or no line', () => {
  const plain = slide(); line(plain);
  const both = slide(); line(both); headRight(both); headLeft(both);
  for (const px of [plain, both, slide()]) expect(findArrows(px, W, H, [a, b])).toEqual([]);
});

const diagram = (arrows: FrameReading['arrows']): FrameReading => {
  const boxes = [0, 1, 2].map((i) => ({ x0: 40 + i * 420, y0: 250, x1: 340 + i * 420, y1: 400 }));
  return { width: 1280, height: 720, flatness: 0.9, unread: [], arrows, shapes: boxes.map((box) => ({ box, fill: 0.1, color: [0, 0, 0] })), phrases: ['Uno', 'Dos', 'Tres'].map((text, i) => ({ text, conf: 96, box: { x0: 150 + i * 420, y0: 310, x1: 230 + i * 420, y1: 340 } })) };
};
const say = (r: FrameReading) => {
  const options = { language: 'es' as const, level: 'academic' as const, captions: [], gaps: [{ start: 0, end: 30 }], wordsPerSecond: 2.6 };
  return buildCues(buildScenes([{ range: { start: 0, end: 30, keyframeTime: 20 }, reading: r }], options), options)[0];
};
it('tells the steps in the order of the arrows, and only then', () => {
  const [x, y, z] = diagram([]).shapes.map((s) => s.box);
  const right = say(diagram([{ from: z, to: y }, { from: y, to: x }]));
  expect(right.text).toBe('Diagrama con 3 pasos: Tres; después, Dos; después, Uno.');
  expect(right.issues).toEqual([]);
  expect(say(diagram([{ from: x, to: y }, { from: y, to: z }, { from: z, to: x }])).text).toContain('; y vuelve a Uno');
  expect(say(diagram([{ from: x, to: y }])).issues.map((i) => i.code)).toEqual(['arrows-unread']);
  expect(say(diagram([{ from: x, to: y }, { from: x, to: z }])).issues.map((i) => i.code)).toEqual(['arrows-unread']);
});
