import { describe, expect, it } from 'vitest';
import { publishable } from '../src/edu/build';
import { droppedBeside, toPhrases } from '../src/edu/layout';
import { slideArea } from '../src/edu/pixels';
import type { OcrWord } from '../src/edu/types';

// Each case comes from a fault seen on recorded lectures (benchmark/real). The pictures themselves are not kept.
const word = (text: string, x0: number, y0: number, x1: number, y1: number, conf = 95): OcrWord => ({ text, conf, box: { x0, y0, x1, y1 } });

function picture(width: number, height: number, areas: Array<[number, number, number, number, number]>): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (const [x0, y0, x1, y1, grey] of areas)
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.fill(grey, (y * width + x) * 4, (y * width + x) * 4 + 3);
  return data;
}

describe('the slide inside a recording', () => {
  it('is told apart from the camera of the lecturer beside it', () => {
    expect(slideArea(picture(480, 240, [[0, 0, 320, 240, 250], [320, 75, 480, 165, 120]]), 480, 240)).toEqual({ x0: 0, y0: 0, x1: 320, y1: 240 });
  });
  it('is told apart from black bands', () => {
    expect(slideArea(picture(480, 270, [[60, 0, 420, 270, 240]]), 480, 270)).toEqual({ x0: 60, y0: 0, x1: 420, y1: 270 });
  });
  it('is the whole picture when nothing surrounds it, or when it cannot be told', () => {
    expect(slideArea(picture(480, 270, [[0, 0, 480, 270, 240]]), 480, 270)).toBeNull();
    expect(slideArea(picture(480, 270, [[100, 100, 160, 140, 240]]), 480, 270)).toBeNull(); // white words on a black slide
  });
});

describe('phrases that are not whole', () => {
  it('a dropped word right after the phrase is noticed: "Class I" is not "Class"', () => {
    const words = [word('occlusion', 100, 100, 200, 130), word('Class', 210, 100, 280, 130), word('I', 290, 100, 296, 130, 40)];
    const kept = words.slice(0, 2);
    const found = droppedBeside(toPhrases(kept), words, kept);
    expect(found.map((f) => [f.word.text, f.phrase.text])).toEqual([['I', 'occlusion Class']]);
  });
  it('a bullet before the phrase and a word far away are not part of it', () => {
    const words = [word('e', 80, 105, 90, 125, 40), word('Ideal', 100, 100, 160, 130), word('x', 600, 100, 610, 130, 40)];
    expect(droppedBeside(toPhrases([words[1]]), words, [words[1]])).toEqual([]);
  });
  it('one tall mark does not join two lines into one', () => {
    const lines = toPhrases([word('+', 80, 100, 92, 140), word('Markov', 100, 100, 160, 116), word('process', 166, 100, 230, 116), word('gradients', 100, 124, 170, 140)]);
    expect(lines.map((p) => p.text)).toContain('gradients');
  });
});

describe('what may leave the app', () => {
  const cue = { sceneId: 's1', start: 0, end: 1, extended: false, level: 'academic', levels: { essential: '', detailed: '', academic: 'Una frase.', extended: '' }, text: 'Una frase.', status: 'supported', issues: [], review: 'pending' } as const;
  it('a line without warnings still waits for a person', () => {
    expect(publishable({ ...cue, issues: [] })).toBe(false);
    expect(publishable({ ...cue, issues: [], review: 'approved' })).toBe(true);
    expect(publishable({ ...cue, issues: [], review: 'edited' })).toBe(true);
    expect(publishable({ ...cue, issues: [], review: 'edited', status: 'review' })).toBe(false);
  });
});
