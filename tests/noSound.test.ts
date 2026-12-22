import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PicoVoice } from '../src/voice/pico';

class FakeContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  createBuffer = () => ({ copyToChannel() {} });
  createGain = () => ({ gain: { value: 1 }, connect: () => ({}) });
  createBufferSource = () => ({ connect: (g: unknown) => g, start() {}, stop() {}, onended: null });
}
const voice = { synthesize: async () => new Float32Array(16_000) } as unknown as PicoVoice;

describe('a computer without a sound output', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('gives the line back as text instead of leaving the lecture stopped', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext', FakeContext);
    const { IncludedSpeaker } = await import('../src/voice/speaker');
    const said = expect(new IncludedSpeaker(voice, 'es').speak('Hola', { rate: 1, volume: 1 })).rejects.toThrow('no-sound');
    await vi.advanceTimersByTimeAsync(3100);
    await said;
  });

  it('waits for a voice that does sound', async () => {
    vi.useFakeTimers();
    let context: FakeContext | null = null;
    vi.stubGlobal('AudioContext', class extends FakeContext { constructor() { super(); context = this; } });
    const { IncludedSpeaker } = await import('../src/voice/speaker');
    let done = false;
    void new IncludedSpeaker(voice, 'es').speak('Hola', { rate: 1, volume: 1 }).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(100);
    context!.currentTime = 1;
    await vi.advanceTimersByTimeAsync(3100);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(done).toBe(true);
  });
});
