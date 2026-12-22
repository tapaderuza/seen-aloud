import type { CaptionCue, DescriptionLanguage } from '../core/types';
import { rmsWindows, toDb } from '../media/audio';
import { escapeCueText, formatTimestamp } from '../track/vtt';
import { isLocal, type SecondReader } from './second';

/**
 * What the teacher says, written down by the optional program on this same computer, for lectures without
 * captions. It mishears names and figures, so it only serves to compare with the screen and as a draft of captions.
 */
const RATE = 16000;
const WINDOW = 0.05;
const [SHORTEST, LONGEST] = [18, 28];
/** Below this level (dB) there is no voice, and the model makes words up. */
const SILENT = -45;

/** Pieces of at most 28 s, the most the model takes, each cut at the quietest moment. */
export function piecesOf(samples: Float32Array, rate = RATE): Array<{ start: number; end: number; silent: boolean }> {
  const loud = rmsWindows(samples, rate, WINDOW);
  const total = samples.length / rate;
  const pieces: Array<{ start: number; end: number; silent: boolean }> = [];
  for (let start = 0; start < total; ) {
    let end = total;
    if (total - start > LONGEST) {
      let quietest = Infinity;
      for (let i = Math.floor((start + SHORTEST) / WINDOW); i < (start + LONGEST) / WINDOW - 2; i++) {
        const level = loud[i] + loud[i + 1] + loud[i + 2];
        if (level < quietest) [quietest, end] = [level, (i + 1.5) * WINDOW];
      }
    }
    let silent = true;
    for (let i = Math.floor(start / WINDOW); i < Math.min(loud.length, end / WINDOW); i++) if (toDb(loud[i]) > SILENT) silent = false;
    pieces.push({ start, end, silent });
    start = end;
  }
  return pieces;
}

const headers = (key: string, type?: string) => ({ authorization: `Bearer ${key}`, ...(type && { 'content-type': type }) });
const failure = (status: number) => new Error(status === 401 ? 'key' : status === 429 ? 'busy' : 'service');

/** Asked before a long analysis starts, so that a wrong key does not show up ten minutes later. */
export async function speechReady({ address, key }: SecondReader): Promise<void> {
  if (!isLocal(address)) throw new Error('not-local');
  const response = await fetch(new URL('/v1/status', address), { headers: headers(key), redirect: 'error', credentials: 'omit' }).catch(() => null);
  if (!response) throw new Error('off');
  if (!response.ok) throw failure(response.status);
  if (!((await response.json()) as { speech?: unknown }).speech) throw new Error('no-speech');
}

export async function transcribe(samples: Float32Array, language: DescriptionLanguage, { address, key }: SecondReader, signal?: AbortSignal, onProgress: (fraction: number) => void = () => undefined): Promise<CaptionCue[]> {
  if (!isLocal(address)) throw new Error('not-local');
  const total = samples.length / RATE;
  const cues: CaptionCue[] = [];
  for (const { start, end, silent } of piecesOf(samples)) {
    signal?.throwIfAborted();
    onProgress(start / total);
    if (silent) continue;
    const part = samples.subarray(Math.floor(start * RATE), Math.floor(end * RATE));
    const pcm = Int16Array.from(part, (v) => Math.max(-1, Math.min(1, v)) * 32767);
    const response = await fetch(new URL(`/v1/transcribe?language=${language}`, address), { method: 'POST', body: pcm, headers: headers(key, 'audio/l16'), redirect: 'error', credentials: 'omit', signal });
    if (!response.ok) throw failure(response.status);
    const { lines } = (await response.json()) as { lines?: Array<{ start?: unknown; end?: unknown; text?: unknown }> };
    for (const line of lines ?? []) {
      const text = String(line.text ?? '').replace(/\s+/gu, ' ').trim();
      const from = start + Math.min(Math.max(0, Number(line.start) || 0), end - start);
      const to = Math.min(end, start + (Number(line.end) || end - start));
      // Stuck on one sentence: the usual way this model fails.
      if (!text || !(to > from) || (cues.at(-1)?.text === text && cues.at(-2)?.text === text)) continue;
      cues.push({ start: from, end: to, text });
    }
  }
  onProgress(1);
  return cues;
}

export const captionsVtt = (cues: readonly CaptionCue[]) => `WEBVTT\n\n${cues.map((c) => `${formatTimestamp(c.start)} --> ${formatTimestamp(c.end)}\n${escapeCueText(c.text)}\n`).join('\n')}`;
