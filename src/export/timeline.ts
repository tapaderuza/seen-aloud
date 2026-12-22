import type { EduCue } from '../edu/types';

/** One stretch of the finished video. A `hold` keeps the last picture on screen while a description plays. */
export type Segment = { type: 'play'; from: number; to: number; at: number } | { type: 'hold'; time: number; seconds: number; at: number };

export interface PlacedLine {
  text: string;
  /** Start in the finished video. */
  at: number;
  seconds: number;
  hold: boolean;
}

export interface Timeline {
  segments: Segment[];
  lines: PlacedLine[];
  duration: number;
}

const TAIL = 0.35;

/**
 * Where everything goes in the exported video. The real length of each spoken
 * line is known, so a line is only laid over the video when it really fits
 * before the teacher speaks again. Otherwise the picture is held.
 */
export function planTimeline(
  cues: readonly Pick<EduCue, 'text' | 'start'>[],
  seconds: readonly number[],
  duration: number,
  speech: ReadonlyArray<{ start: number; end: number }>,
): Timeline {
  const order = cues.map((c, i) => ({ ...c, seconds: seconds[i] })).filter((c) => c.text.trim() && c.seconds > 0).sort((a, b) => a.start - b.start);
  const segments: Segment[] = [];
  const lines: PlacedLine[] = [];
  let from = 0;
  let added = 0;
  let busyUntil = 0; // in the time of the source video
  for (const cue of order) {
    const start = Math.min(Math.max(cue.start, busyUntil), duration);
    const free = speech.filter((s) => s.end > start + 0.05).reduce((m, s) => Math.min(m, Math.max(start, s.start)), duration) - start;
    if (cue.seconds <= free) {
      lines.push({ text: cue.text, at: start + added, seconds: cue.seconds, hold: false });
      busyUntil = start + cue.seconds;
      continue;
    }
    if (start > from) segments.push({ type: 'play', from, to: start, at: from + added });
    segments.push({ type: 'hold', time: start, seconds: cue.seconds + TAIL, at: start + added });
    lines.push({ text: cue.text, at: start + added, seconds: cue.seconds, hold: true });
    added += cue.seconds + TAIL;
    from = start;
    busyUntil = start;
  }
  if (duration > from) segments.push({ type: 'play', from, to: duration, at: from + added });
  return { segments, lines, duration: duration + added };
}

/** How much longer the lecture gets, before any voice is made: from the number of words and the pauses there are. */
export function addedSeconds(cues: readonly Pick<EduCue, 'text' | 'start'>[], duration: number, gaps: ReadonlyArray<{ start: number; end: number }> | undefined, wordsPerSecond: number): number {
  const spoken = cues.map((c) => c.text.split(/\s+/u).filter(Boolean).length / wordsPerSecond);
  return planTimeline(cues, spoken, duration, speechFrom(gaps, duration)).duration - duration;
}

/** Straight-line resampling: enough for a voice recorded at 16 kHz. */
export function resample(samples: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return samples;
  const out = new Float32Array(Math.round((samples.length * to) / from));
  for (let i = 0; i < out.length; i++) {
    const x = (i * from) / to;
    const a = Math.floor(x);
    const b = Math.min(samples.length - 1, a + 1);
    out[i] = samples[Math.min(a, samples.length - 1)] * (1 - (x - a)) + samples[b] * (x - a);
  }
  return out;
}

/** Builds the finished soundtrack. With no `original`, only the descriptions, in the same positions. */
export function mix(timeline: Timeline, voices: readonly Float32Array[], voiceRate: number, rate: number, original?: readonly Float32Array[]): Float32Array[] {
  const channels = original?.length ? original.length : 1;
  const out = Array.from({ length: channels }, () => new Float32Array(Math.ceil(timeline.duration * rate)));
  if (original?.length) {
    for (const s of timeline.segments) {
      if (s.type !== 'play') continue;
      const [a, b, at] = [Math.round(s.from * rate), Math.round(s.to * rate), Math.round(s.at * rate)];
      for (let c = 0; c < channels; c++) out[c].set(original[c].subarray(a, Math.min(b, original[c].length, a + out[c].length - at)), at);
    }
    // The teacher's track goes down under a line laid over it, with short ramps so it does not click.
    const ramp = 0.08 * rate;
    for (const l of timeline.lines.filter((x) => !x.hold)) {
      const [a, b] = [Math.round(l.at * rate), Math.round((l.at + l.seconds) * rate)];
      for (let i = Math.max(0, a - ramp); i < Math.min(out[0].length, b + ramp); i++) {
        const depth = Math.min(1, (i - (a - ramp)) / ramp, (b + ramp - i) / ramp);
        for (const ch of out) ch[Math.floor(i)] *= 1 - 0.75 * Math.max(0, depth);
      }
    }
  }
  timeline.lines.forEach((l, k) => {
    const voice = resample(voices[k], voiceRate, rate);
    const at = Math.round(l.at * rate);
    for (const ch of out) for (let i = 0; i < voice.length && at + i < ch.length; i++) ch[at + i] = Math.max(-1, Math.min(1, ch[at + i] + voice[i]));
  });
  return out;
}

export function wav(samples: Float32Array, rate: number): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Blob([view.buffer], { type: 'audio/wav' });
}

/** When the teacher speaks: whatever is not a pause. With no pauses measured, the whole video counts as speech. */
export function speechFrom(gaps: ReadonlyArray<{ start: number; end: number }> | undefined, duration: number): Array<{ start: number; end: number }> {
  const out: Array<{ start: number; end: number }> = [];
  let at = 0;
  for (const g of [...(gaps ?? [])].sort((a, b) => a.start - b.start)) {
    if (g.start > at) out.push({ start: at, end: g.start });
    at = Math.max(at, g.end);
  }
  if (at < duration) out.push({ start: at, end: duration });
  return out;
}
