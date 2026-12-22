import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { EduTrack } from '../src/edu/types';
import { DEFAULT_LECTURE_OPTIONS, LecturePlayer } from '../src/player/lecture';
import { TextSpeaker, type Speaker } from '../src/voice/speaker';

const track = (JSON.parse(readFileSync('public/demo/lecture-es.json', 'utf8')) as { track: EduTrack }).track;

describe('going on after a line', () => {
  it('does not say it again, however close to its start the video stopped, unless the person goes back', async () => {
    let frame: FrameRequestCallback = () => 0;
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => ((frame = f), 1));
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    const cue = track.cues[0];
    const video = Object.assign(new EventTarget(), { currentTime: cue.start - 0.02, volume: 1, paused: true, ended: false, play: async () => { video.paused = false; video.dispatchEvent(new Event('play')); }, pause: () => { video.paused = true; } });
    const said: string[] = [];
    const voice: Speaker = { speak: async (text) => void said.push(text), prepare() {}, stop() {} };
    const player = new LecturePlayer(video as unknown as HTMLVideoElement, () => track, voice, { ...DEFAULT_LECTURE_OPTIONS, includePending: true }, () => undefined);
    await video.play();
    video.currentTime = cue.start + 0.01;
    frame(0);
    await new Promise((r) => setTimeout(r, 5));
    expect(video.paused).toBe(false);
    for (let i = 0; i < 5; i++) {
      frame(0);
      await new Promise((r) => setTimeout(r, 1));
    }
    expect(said).toEqual([cue.text]);
    video.dispatchEvent(new Event('seeking'));
    video.currentTime = cue.start - 0.02;
    await video.play();
    video.currentTime = cue.start + 0.01;
    frame(0);
    await new Promise((r) => setTimeout(r, 5));
    expect(said).toEqual([cue.text, cue.text]);
    player.destroy();
    vi.unstubAllGlobals();
  });
});

describe('a voice that fails in the middle of a lecture', () => {
  it('is replaced by text, and the lecture goes on after the line', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const video = Object.assign(new EventTarget(), { currentTime: 9, volume: 1, paused: true, ended: false, play: async () => { video.paused = false; }, pause: () => { video.paused = true; } });
    const broken: Speaker = { speak: () => Promise.reject(new Error('no-sound')), prepare() {}, stop() {} };
    const shown: string[] = [];
    const player: LecturePlayer = new LecturePlayer(video as unknown as HTMLVideoElement, () => track, broken, { ...DEFAULT_LECTURE_OPTIONS, includePending: true }, (text) => shown.push(text), () => player.use(new TextSpeaker()));
    video.paused = false;
    void player.again();
    await vi.advanceTimersByTimeAsync(100);
    expect(video.paused).toBe(true);
    expect(shown.at(-1)).toBe(track.cues[0].text);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(video.paused).toBe(false);
    player.destroy();
    vi.useRealTimers();
  });
});
