import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DescriptionEngine, type DeviceAvailability, type ModelProvider } from '../src/ai/engine';
import type { FrameReading } from '../src/edu/types';

// The video, the text reader and the soundtrack are replaced; the analysis, the engine and its privacy rules are the real ones.
const canvas = { width: 640, height: 360, toDataURL: () => 'data:image/jpeg;base64,AAAA', getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(640 * 360 * 4) }) }) };
vi.mock('../src/edu/frames', () => ({
  openFrames: async () => ({ duration: 30, at: async function* (times: number[]) { for (const _ of times) yield canvas; }, close: () => undefined }),
}));
vi.mock('../src/edu/reader', () => ({ FrameReader: class {}, READ_WIDTH: 1280, sampleGray: async () => ({ samples: [], width: 1, height: 1 }) }));
vi.mock('../src/edu/changes', () => ({
  filmedPart: () => null,
  movingRegions: () => [],
  stableScenes: () => [0, 10, 20].map((start) => ({ start, end: start + 10, keyframeTime: start + 5 })),
}));
vi.mock('../src/media/video', () => ({ decodeSoundtrack: async () => ({ state: 'silent' }) }));
const { analyzeLecture } = await import('../src/edu/analyze');

const box = { x0: 80, y0: 50, x1: 700, y1: 94 };
const reading = { width: 1280, height: 720, phrases: [{ text: 'Precisión del modelo', box, confidence: 96, words: [] }], shapes: [], flatness: 0.9, unread: [] } as unknown as FrameReading;
let turn = 0;
const reader = { read: async () => ({ ...reading, phrases: [{ ...reading.phrases[0], conf: 96, text: ['Precisión del modelo', 'Error por época', 'Conclusiones'][turn++ % 3] }] }) } as never;

let modes: string[];
let availability: DeviceAvailability;
let after: () => void;
const provider: ModelProvider = {
  model: (_task, mode) => ({
    generate: async () => {
      modes.push(mode);
      if (availability !== 'available') throw new Error('The model is gone.');
      after();
      return { text: '{"visual":"A slide.","onScreenText":""}', source: 'on_device' };
    },
  }),
  deviceAvailability: async () => availability,
  prepareDevice: async () => undefined,
};
const run = (engine: DescriptionEngine | null) =>
  analyzeLecture(new Blob(), { title: 't', fileName: 't.mp4', language: 'es', level: 'academic', captions: [{ start: 1, end: 2, text: 'Hola.' }], engine }, reader);
const base = { language: 'es' as const, frameMaxWords: 25 };

beforeEach(() => {
  modes = [];
  availability = 'available';
  after = () => undefined;
});

describe('the analysis when the model fails it', () => {
  it('runs with no model at all', async () => {
    const { track, ledger } = await run(null);
    expect(track.scenes).toHaveLength(3);
    expect(ledger).toMatchObject({ framesRead: 3, framesNano: 0, framesSent: 0, remoteRequests: 0, notes: [] });
  });
  it('in Private, goes on by local reading and says so when Gemini Nano was never there', async () => {
    availability = 'unavailable';
    const { track, ledger } = await run(new DescriptionEngine(provider, { ...base, mode: 'private' }));
    expect(track.scenes).toHaveLength(3);
    expect(ledger).toMatchObject({ framesRead: 3, framesNano: 0, framesSent: 0, remoteRequests: 0, notes: ['nano-gone'] });
    expect(modes).toEqual([]);
  });
  it('in Private, never asks the cloud when Gemini Nano disappears in the middle', async () => {
    after = () => (availability = 'unavailable');
    const { track, ledger } = await run(new DescriptionEngine(provider, { ...base, mode: 'private' }));
    expect(track.scenes).toHaveLength(3);
    expect(new Set(modes)).toEqual(new Set(['only_on_device']));
    expect(ledger.framesNano).toBe(1);
    expect(ledger.notes).toHaveLength(2);
    expect(ledger.framesSent + ledger.remoteRequests).toBe(0);
  });
  it('in Hybrid, sends nothing after a no and asks only once', async () => {
    availability = 'unavailable';
    const ask = vi.fn(async () => false);
    const { track, ledger } = await run(new DescriptionEngine(provider, { ...base, mode: 'hybrid', confirmCloudFrames: ask }));
    expect(track.scenes).toHaveLength(3);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(modes).toEqual([]);
    expect(ledger).toMatchObject({ framesRead: 3, framesSent: 0, remoteRequests: 0, notes: ['cloud-declined'] });
  });
});
