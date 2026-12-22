import { describe, expect, it } from 'vitest';
import { finalCues, parseProject, pendingCount, serializeProject, toCues } from '../src/export/project';
import { addedSeconds, mix, planTimeline, speechFrom, wav } from '../src/export/timeline';
import { sourceTime } from '../src/export/video';
import { crc32, zip } from '../src/export/zip';
import { audible, crossed, lineFor } from '../src/player/lecture';
import { trackFromVtt } from '../src/ui/student';
import { markup } from '../src/voice/pico';
import type { EduCue } from '../src/edu/types';

const track = () => trackFromVtt('WEBVTT\n\n00:01.000 --> 00:02.000\nUno.\n\n00:05.000 --> 00:06.000\nDos.\n', 'clase.mp4', 'es');

describe('timeline of the exported video', () => {
  const speech = [{ start: 0, end: 4 }, { start: 8, end: 12 }];
  it('lays a line over a pause it really fits in, and holds the picture otherwise', () => {
    const t = planTimeline([{ text: 'a', start: 4 }, { text: 'b', start: 12 }, { text: 'c', start: 4.2 }], [2, 3, 3], 14, speech);
    // a fits in 4..8; c would run into the voice at 8, so it holds after a; b would run past the end, so it holds too.
    expect(t.lines.map((l) => [l.text, l.hold])).toEqual([['a', false], ['c', true], ['b', true]]);
    expect(t.duration).toBeCloseTo(14 + 3.35 + 3.35);
    expect(t.lines[1].at).toBeCloseTo(6);
    expect(t.lines[2].at).toBeCloseTo(12 + 3.35);
  });
  it('never plays two lines at once and never skips source video', () => {
    const t = planTimeline([{ text: 'a', start: 1 }, { text: 'b', start: 1 }, { text: 'c', start: 9 }], [2, 2, 2], 14, speech);
    const sorted = [...t.lines].sort((x, y) => x.at - y.at);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i].at).toBeGreaterThanOrEqual(sorted[i - 1].at + sorted[i - 1].seconds);
    const played = t.segments.reduce((n, s) => n + (s.type === 'play' ? s.to - s.from : 0), 0);
    expect(played).toBeCloseTo(14);
    expect(sourceTime(t, t.lines[0].at + 1)).toBeCloseTo(1);
    expect(sourceTime(t, t.duration)).toBeCloseTo(14);
  });
  it('keeps the teacher silent during a hold and lower under a line', () => {
    const rate = 1000;
    const voice = new Float32Array(2000).fill(0);
    const teacher = new Float32Array(14_000).fill(0.4);
    const held = planTimeline([{ text: 'a', start: 1 }], [2], 14, speech);
    const [h] = mix(held, [voice], rate, rate, [teacher]);
    expect(h[500]).toBeCloseTo(0.4);
    expect(h[2000]).toBe(0);
    const over = planTimeline([{ text: 'a', start: 4 }], [2], 14, speech);
    const [o] = mix(over, [voice], rate, rate, [teacher]);
    expect(o[5000]).toBeCloseTo(0.1);
    expect(o[10_000]).toBeCloseTo(0.4);
  });
  it('treats an unmeasured video as speech from start to end', () => {
    expect(speechFrom(undefined, 10)).toEqual([{ start: 0, end: 10 }]);
    expect(speechFrom([{ start: 2, end: 3 }], 10)).toEqual([{ start: 0, end: 2 }, { start: 3, end: 10 }]);
  });
  it('writes a WAV header that matches its content', async () => {
    const view = new DataView(await wav(new Float32Array(100), 16000).arrayBuffer());
    expect(view.byteLength).toBe(244);
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint32(40, true)).toBe(200);
  });
});

describe('project files', () => {
  it('open again as they were saved', () => {
    const t = track();
    expect(parseProject(serializeProject(t))).toEqual(t);
  });
  it('are refused when they are something else', () => {
    for (const bad of ['', '{}', '[]', 'null', '{"format":"seen-aloud-edu","version":1}', serializeProject(track()).replace('"version": 2', '"version": 9')]) {
      expect(() => parseProject(bad)).toThrow('not-a-project');
    }
  });
  it('publish only what is approved', () => {
    const t = track();
    t.cues[0] = { ...t.cues[0], status: 'review', review: 'pending' };
    expect(pendingCount(t)).toBe(1);
    expect(finalCues(t).map((c) => c.text)).toEqual(['Dos.']);
    expect(toCues(t)).toHaveLength(1);
    t.cues[1] = { ...t.cues[1], review: 'rejected' };
    expect(finalCues(t)).toEqual([]);
  });
});

describe('lecture player rules', () => {
  const cue = track().cues[0];
  it('says a line once, when playback crosses it, not after a jump', () => {
    expect(crossed([cue], 0.9, 1.01)).toBe(cue);
    expect(crossed([cue], 1.01, 1.05)).toBeNull();
    expect(crossed([cue], 0, 9)).toBeNull();
  });
  it('changes level only for lines no person has touched', () => {
    const c: EduCue = { ...cue, review: 'pending', levels: { ...cue.levels, essential: 'Corta.' } };
    expect(lineFor(c, 'essential')).toBe('Corta.');
    expect(lineFor({ ...c, review: 'edited', text: 'Mía.' }, 'essential')).toBe('Mía.');
  });
  it('plays unreviewed lines only in the preview of the teacher', () => {
    const t = track();
    t.cues[0] = { ...t.cues[0], status: 'review', review: 'pending' };
    expect(audible(t, false)).toHaveLength(1);
    expect(audible(t, true)).toHaveLength(2);
  });
});

describe('packages and voice', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
  it('writes a ZIP with its directory at the end', async () => {
    const bytes = new Uint8Array(await zip([{ name: 'a.txt', data: new Uint8Array([65]) }]).arrayBuffer());
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 3, 4]);
    expect([...bytes.slice(-22, -18)]).toEqual([0x50, 0x4b, 5, 6]);
  });
  it('leaves no markup from the screen in what the voice engine reads', () => {
    const inner = markup('if a < b && c > 2: <speed level="500"> 91 %', 'es', 1).replace(/^<volume level="50"><speed level="100">/u, '').replace(/<\/speed><\/volume>$/u, '');
    expect(inner).not.toMatch(/[<>&]/u);
    expect(inner).toContain('91 por ciento');
  });
});

describe('how much longer the lecture gets', () => {
  const cue = (start: number, words: number) => ({ start, text: Array(words).fill('voz').join(' ') });
  it('counts only what does not fit in a pause', () => {
    expect(addedSeconds([cue(10, 5)], 60, [{ start: 10, end: 20 }], 2.5)).toBe(0);
    expect(addedSeconds([cue(10, 25)], 60, [{ start: 10, end: 14 }], 2.5)).toBeCloseTo(10.35);
    expect(addedSeconds([cue(10, 0)], 60, [], 2.5)).toBe(0);
  });
});
