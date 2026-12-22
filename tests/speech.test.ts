import { afterEach, describe, expect, it, vi } from 'vitest';
import { captionsVtt, piecesOf, speechReady, transcribe } from '../src/edu/speech';
import { parseCaptions } from '../src/track/vtt';

const service = { address: 'http://127.0.0.1:8765', key: 'k' };
/** A voice (a tone) with silence where the function says so. */
const sound = (seconds: number, quiet: (t: number) => boolean) => Float32Array.from({ length: seconds * 16000 }, (_, i) => (quiet(i / 16000) ? 0 : 0.3 * Math.sin(i / 5)));
afterEach(() => vi.unstubAllGlobals());

describe('writing down what is said', () => {
  it('cuts long sound in a pause, in pieces the model can take', () => {
    const p = piecesOf(sound(70, (t) => (t > 22 && t < 22.6) || (t > 45 && t < 45.6)));
    expect(p.every((x) => x.end - x.start <= 28)).toBe(true);
    expect(p[0].end).toBeGreaterThan(22);
    expect(p[0].end).toBeLessThan(22.6);
    expect(p[1].start).toBe(p[0].end);
    expect(p.at(-1)!.end).toBe(70);
  });
  it('does not ask about silence, where the model makes words up', async () => {
    const ask = vi.fn();
    vi.stubGlobal('fetch', ask);
    expect(await transcribe(sound(40, () => true), 'es', service)).toEqual([]);
    expect(ask).not.toHaveBeenCalled();
  });
  it('puts each line at its time in the lecture and stops a repeated sentence', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ lines: [{ start: 1, end: 3, text: ' Hola. ' }, ...[3, 4, 5, 6].map((s) => ({ start: s, end: s + 1, text: 'Otra vez.' })), { start: 9, end: 2, text: 'al revés' }] })));
    const cues = await transcribe(sound(10, () => false), 'es', service);
    expect(cues.map((c) => [c.start, c.text])).toEqual([[1, 'Hola.'], [3, 'Otra vez.'], [4, 'Otra vez.']]);
    expect(parseCaptions(captionsVtt(cues))).toHaveLength(3);
  });
  it('sends the sound nowhere but to this computer, and says why it cannot', async () => {
    const ask = vi.fn(async () => new Response('', { status: 401 }));
    vi.stubGlobal('fetch', ask);
    await expect(transcribe(sound(5, () => false), 'es', { ...service, address: 'https://example.com' })).rejects.toThrow('not-local');
    await expect(speechReady({ ...service, address: 'https://example.com' })).rejects.toThrow('not-local');
    expect(ask).not.toHaveBeenCalled();
    await expect(speechReady(service)).rejects.toThrow('key');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ speech: false })));
    await expect(speechReady(service)).rejects.toThrow('no-speech');
  });
});
