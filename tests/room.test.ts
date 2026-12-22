import { expect, it } from 'vitest';
import { filmedPart } from '../src/edu/changes';
import { withoutFurniture } from '../src/edu/furniture';
import { withoutRoom } from '../src/edu/room';
import type { FrameReading } from '../src/edu/types';

const shot = (texts: Array<[string, number]>, camera = true): FrameReading => ({ width: 1280, height: 720, flatness: 0.2, camera, shapes: [], unread: [{ x0: 0, y0: 0, x1: 50, y1: 50 }], phrases: texts.map(([text, conf], i) => ({ text, conf, box: { x0: 100, y0: 100 + i * 60, x1: 500, y1: 140 + i * 60 } })) });
const left = (r: FrameReading[]) => withoutRoom(r).map((x) => x.phrases.map((p) => p.text));

it('drops what a camera reads off the furniture, and a board seen again', () => {
  expect(left([shot([['EL PROCESO', 95], ['CREATIVO', 90], ['TNG s 9305', 20]]), shot([['EL PROCESO', 95], ['CREATIUO', 66]]), shot([['EL PRO', 98], ['CREATI', 98]])])).toEqual([['EL PROCESO', 'CREATIVO'], [], []]);
});
it('keeps new writing on the board, for a person to check', () => {
  const [, now] = withoutRoom([shot([['EL PROCESO', 95]]), shot([['EL PROCESO', 95], ['Incubación', 92]])]);
  expect(now.phrases.map((p) => [p.text, p.conf])).toEqual([['Incubación', 50]]);
});
it('leaves alone a board full of writing and anything that is a screen', () => {
  const board = shot([['x + 3 = 7', 90], ['x = 7 - 3', 90], ['x = 4', 90], ['4 + 3 = 7', 90]]);
  const slide = shot([['x = 4', 20]], false);
  expect(withoutRoom([board, slide])).toEqual([board, slide]);
});

it('tells a filmed person from a slide by how much keeps moving', () => {
  const [W, H] = [160, 96];
  const film = (moving: number, page: number) => Array.from({ length: 12 }, (_, i) => ({ time: i / 2, luma: Uint8Array.from({ length: W * H }, (_, k) => (k / (W * H) < page ? 250 : ((k % W) * 7 + Math.floor(k / W) * 13) % 200 + (k / (W * H) > 1 - moving && i % 2 ? 30 : 0))) }));
  expect(filmedPart(film(0.4, 0), W, H, 0, 6, 3)).toEqual({ x0: 0, y0: 0, x1: 1, y1: 1 });
  expect(filmedPart(film(0, 0), W, H, 0, 6, 3)).toBeNull(); // a photograph
  // slide on the left, lecturer on the right
  const both = Array.from({ length: 12 }, (_, i) => ({ time: i / 2, luma: Uint8Array.from({ length: W * H }, (_, k) => (k % W < 80 ? 250 : ((k % W) * 7 + Math.floor(k / W) * 13) % 200 + (i % 2 ? 30 : 0))) }));
  expect(filmedPart(both, W, H, 0, 6, 3)).toEqual({ x0: 0.5, y0: 0, x1: 1, y1: 1 });
});

it('leaves out the logo of a channel and the clock of a telephone, however they are read', () => {
  const at = (texts: Array<[string, number, number]>): FrameReading => ({ width: 1280, height: 720, flatness: 0.5, shapes: [], unread: [], phrases: texts.map(([text, x, y]) => ({ text, conf: 80, box: { x0: x, y0: y, x1: x + 90, y1: y + 40 } })) });
  const out = withoutFurniture([at([['UOC', 1180, 5], ['Uno', 300, 300]]), at([['U0C', 1180, 5], ['Dos', 300, 300]]), at([['0oC', 1180, 5], ['5:18', 700, 90]]), at([['u 5:19', 700, 90], ['Tres', 300, 300]]), at([['05:19', 700, 90], ['x = 4', 300, 300]])]);
  expect(out.map((r) => r.phrases.map((p) => p.text))).toEqual([['Uno'], ['Dos'], [], ['Tres'], ['x = 4']]);
});
