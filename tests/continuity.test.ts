import { describe, expect, it } from 'vitest';
import { clearest, doubtful, samePixels, withoutLabels, withoutWindow, type Grey } from '../src/edu/continuity';
import { filmedPart, stableScenes, type GraySample } from '../src/edu/changes';
import type { Box, FrameReading, Phrase } from '../src/edu/types';

const box = (x0: number, y0: number, x1: number, y1: number): Box => ({ x0, y0, x1, y1 });
const p = (text: string, conf: number, b = box(100, 100, 300, 130)): Phrase => ({ text, conf, box: b });
const r = (phrases: Phrase[], more: Partial<FrameReading> = {}): FrameReading => ({ width: 1280, height: 720, phrases, shapes: [], unread: [], flatness: 0.8, ...more });

describe('the same pixels say the same', () => {
  const grey = (paint: (x: number, y: number) => number): Grey => ({ width: 60, height: 40, luma: Uint8Array.from({ length: 2400 }, (_, i) => paint(i % 60, Math.floor(i / 60))) });
  const noise = (x: number, y: number) => 200 + ((x * 7 + y * 13) % 11);
  it('tells compression from one changed digit', () => {
    expect(samePixels(grey(noise), grey((x, y) => 200 + ((x * 5 + y * 3) % 11)), box(0, 0, 60, 40))).toBe(true);
    expect(samePixels(grey(noise), grey((x, y) => (x > 30 && x < 37 && y > 10 && y < 20 ? 40 : noise(x, y))), box(0, 0, 60, 40))).toBe(false);
    expect(samePixels(grey(noise), grey((x, y) => (x > 30 && x < 37 && y > 10 && y < 20 ? 40 : noise(x, y))), box(0, 24, 60, 40))).toBe(true);
  });
  const yes = () => true;
  it('takes the clearer reading of the same writing', () => {
    expect(clearest(r([p('Universitat Oberia', 40)]), r([p('Universitat Oberta', 96)]), yes).phrases[0]).toMatchObject({ text: 'Universitat Oberta', conf: 96 });
    expect(clearest(r([p('Plan de trabajo', 50)]), r([p('Plan de trabajo', 90)]), yes).phrases[0].conf).toBe(90);
  });
  it('takes nothing from another moment when the picture changed, or when the other is not clear', () => {
    expect(clearest(r([p('Uno', 40)]), r([p('Dos', 96)]), () => false).phrases[0].text).toBe('Uno');
    expect(clearest(r([p('Uno', 40)]), r([p('Dos', 60)]), yes).phrases[0].text).toBe('Uno');
  });
  it('leaves to a person a figure read in two ways', () => {
    expect(clearest(r([p('Precisión 62 %', 80)]), r([p('Precisión 82 %', 95)]), yes).phrases[0]).toMatchObject({ text: 'Precisión 62 %', conf: 50 });
  });
  it('looks twice only where it helps', () => {
    expect(doubtful(r([p('Plan', 95)]))).toBe(false);
    expect(doubtful(r([p('Plan', 40)]))).toBe(true);
    expect(doubtful(r([p('Plan', 40)], { pictures: [box(50, 50, 400, 300)] }))).toBe(false);
  });
});

describe('what is not the lesson', () => {
  it('leaves out the tabs, the address and the bookmarks of a browser', () => {
    const page = r([p('Pdf Web Tools', 60, box(20, 5, 200, 20)), p('localhost:7005/pdf-web-tools/users', 50, box(90, 28, 500, 44)), p('Acc', 40, box(20, 50, 60, 64)), p('MATAN', 40, box(90, 50, 160, 64)), p('Alfr', 40, box(200, 50, 240, 64)), p('Users management', 96, box(60, 120, 400, 150))]);
    expect(withoutWindow(page).phrases.map((x) => x.text)).toEqual(['Users management']);
    const slide = r([p('Más en www.uoc.edu', 95, box(100, 400, 400, 430)), p('Título', 95, box(100, 40, 300, 80))]);
    expect(withoutWindow(slide)).toBe(slide);
  });
  it('leaves to the photograph what is badly read inside it', () => {
    const pictures = [box(600, 200, 1000, 600)];
    expect(withoutLabels(r([p('TALBOG WWBER', 40, box(650, 300, 900, 330)), p('ENTRADA', 95, box(650, 400, 900, 430)), p('Texto', 40)], { pictures })).phrases.map((x) => x.text)).toEqual(['ENTRADA', 'Texto']);
  });
});

describe('the moment that is read', () => {
  const [w, h] = [64, 40];
  const slide = (k: number) => Uint8Array.from({ length: w * h }, (_, i) => ((Math.floor(i / w) >> 2) % 3 === k && i % 3 ? 30 : 230));
  const mix = (a: Uint8Array, b: Uint8Array, f: number) => a.map((v, i) => v * (1 - f) + b[i] * f);
  const film = (frames: Uint8Array[]): GraySample[] => frames.map((luma, i) => ({ time: i * 0.5, luma }));
  const [a, b] = [slide(0), slide(1)];
  it('is never halfway from one slide to the next', () => {
    const fade = [0.06, 0.12, 0.5, 0.8, 0.94].map((f) => mix(a, b, f));
    const samples = film([...Array<Uint8Array>(12).fill(a), ...fade, ...Array<Uint8Array>(16).fill(b)]);
    for (const s of stableScenes(samples, w, h, samples.length / 2)) expect(s.keyframeTime <= 5.5 || s.keyframeTime >= 8.5).toBe(true);
  });
  it('does not take the shots of a camera, nor a title that grows among them, for a passage', () => {
    const shot = (i: number) => slide(2).map((v, k) => {
      const x = k % w;
      return x > 18 && x < 46 ? 40 + ((k * 31 + i * 97) % 170) : (Math.floor(i / 5) % 2 ? 200 - v / 2 : v / 2 + 40) + ((k * 7919 + i * 104729) % 41) - 20;
    });
    const title = (i: number) => b.map((v, k) => (k % w > 8 + i * 6 ? 230 : v));
    const samples = film([...Array.from({ length: 20 }, (_, i) => shot(i)), ...[0, 1, 2, 3].map(title), ...Array.from({ length: 20 }, (_, i) => shot(i + 40))]);
    const scenes = stableScenes(samples, w, h, samples.length / 2);
    expect(scenes).toContainEqual(expect.objectContaining({ start: 10, end: 12, keyframeTime: 11.5 }));
    expect(Math.max(...scenes.map((x) => x.end - x.start))).toBeLessThan(3);
  });
  it('is not taken for a camera when slides fade often', () => {
    const show = film(Array.from({ length: 40 }, (_, i) => (i % 8 < 2 ? mix(i % 16 < 8 ? a : b, i % 16 < 8 ? b : a, 0.4 + (i % 8) * 0.3) : i % 16 < 8 ? b : a)));
    expect(filmedPart(show, w, h, 0, 20, 10)).toBeNull();
  });
});
