import { fingerprint } from './fingerprint';
import type { DescriptionEngine } from '../ai/engine';
import { CloudConsentDeclinedError, PrivacyGuardError } from '../ai/engine';
import { pausesFromSoundtrack, type PausesFrom } from '../app/pipeline';
import type { CaptionCue, DescriptionLanguage, TimeRange } from '../core/types';
import { gapsFromCaptions } from '../media/gaps';
import { decodeSoundtrack } from '../media/video';
import { buildCues, buildScenes, type BuildOptions, type ModelNote, type SceneInput } from './build';
import { filmedPart, movingRegions, stableScenes } from './changes';
import { clearest, doubtful, greyOf, samePixels, withoutLabels, withoutWindow, type Grey } from './continuity';
import { emptyPrivacyLedger, type PrivacyLedger } from './ledger';
import { openFrames } from './frames';
import { FrameReader, READ_WIDTH, sampleGray } from './reader';
import { withoutFurniture } from './furniture';
import { findPage, missedPlaces, repeated, withDeck, type Deck, type Look } from './deck';
import { settle } from './settle';
import type { DetailLevel, EduTrack, FrameReading } from './types';

export type EduStage = 'changes' | 'speech' | 'read' | 'write' | 'done';

export interface AnalyzeOptions {
  title: string;
  fileName: string;
  language: DescriptionLanguage;
  level: DetailLevel;
  captions: CaptionCue[];
  wordsPerSecond?: number;
  sampleIntervalSec?: number;
  /** Optional generative model. Without it the app describes only what it can read and measure. */
  engine?: Pick<DescriptionEngine, 'describeFrame' | 'startVideo' | 'ledger'> | null;
  /** Writes down what is said when there are no captions. The pauses are still measured on the sound. */
  transcribe?: (samples: Float32Array, onProgress: (fraction: number) => void) => Promise<CaptionCue[]>;
  /** The slides as the teacher wrote them, to correct what is read from the picture. Experimental. */
  deck?: Deck;
  signal?: AbortSignal;
  onStage?: (stage: EduStage, fraction: number) => void;
}

export interface AnalyzeResult {
  track: EduTrack;
  /** The key frame of each scene, kept in memory only. */
  frames: Map<string, string>;
  /** Every picture as it was read, before the PDF and before joining neighbours. */
  inputs: SceneInput[];
  build: BuildOptions;
  ledger: PrivacyLedger;
  milliseconds: number;
}

export const DEFAULT_WORDS_PER_SECOND = 2.6;

/** From what was read to what is said. It reads nothing, so it can be done again with another PDF or without it. */
export function writeLecture(inputs: readonly SceneInput[], build: BuildOptions, deck?: Deck) {
  const readings = deck ? withDeck(withoutFurniture(inputs.map((x) => x.reading)), deck, inputs.map((x) => x.looks)) : null;
  const settled = settle(readings ? inputs.map((x, k) => ({ ...x, reading: readings[k] })) : inputs);
  const scenes = buildScenes(settled, build);
  return { settled, scenes, cues: buildCues(scenes, build) };
}

export async function analyzeLecture(file: Blob, options: AnalyzeOptions, reader = new FrameReader()): Promise<AnalyzeResult> {
  const started = performance.now();
  const { signal } = options;
  const stage = options.onStage ?? (() => undefined);
  const ledger = emptyPrivacyLedger();
  const source = await openFrames(file);
  try {
    const { duration } = source;
    stage('changes', 0);
    // Long lectures are sampled less often, so a one-hour class stays within reach of a laptop.
    const interval = options.sampleIntervalSec ?? (duration > 1800 ? 2 : duration > 600 ? 1 : 0.5);
    const { samples, width, height } = await sampleGray(source, interval, (f) => stage('changes', f), signal);
    const ranges = stableScenes(samples, width, height, duration);

    stage('speech', 0);
    let gaps: TimeRange[];
    let from: PausesFrom;
    let { captions } = options;
    if (options.captions.length) {
      gaps = gapsFromCaptions(options.captions, duration, 0.1);
      from = 'captions';
    } else {
      const sound = await decodeSoundtrack(file);
      ({ gaps, from } = pausesFromSoundtrack(sound, duration));
      if (options.transcribe && sound.status === 'decoded') captions = await options.transcribe(sound.samples, (f) => stage('speech', f));
    }
    signal?.throwIfAborted();

    const inputs: SceneInput[] = [];
    const frames = new Map<string, string>();
    let engine = options.engine ?? null;
    await engine?.startVideo();
    let previous: string | undefined;
    stage('read', 0);
    let i = -1;
    let page = 0;
    const footers = options.deck && repeated(options.deck);
    let last: { grey: Grey; reading: FrameReading } | undefined;
    for await (const canvas of source.at(ranges.map((r) => r.keyframeTime), READ_WIDTH)) {
      const range = ranges[++i];
      signal?.throwIfAborted();
      stage('read', i / ranges.length);
      // Only what moves during this very scene is left out of the reading.
      const filmed = filmedPart(samples, width, height, range.start, range.end, range.keyframeTime);
      const whole = filmed !== null && filmed.x1 - filmed.x0 === 1;
      const moving = movingRegions(samples, width, height, range.start, range.end);
      const covered = filmed && !whole ? [...moving, filmed] : moving;
      const picture = canvas.toDataURL('image/jpeg', 0.8);
      let reading: FrameReading = await reader.read(canvas, options.language, covered);
      if (whole) reading.camera = true;
      ledger.framesRead++;
      ledger.localRequests++;
      frames.set(`s${i + 1}`, picture);
      const grey = greyOf(canvas);
      // What has not changed since the last scene was already read once, perhaps better.
      if (last && !whole) {
        const before = last;
        reading = clearest(reading, before.reading, (b) => samePixels(grey, before.grey, b));
      }
      if (range.secondTime !== undefined && doubtful(reading)) {
        for await (const again of source.at([range.secondTime], READ_WIDTH)) {
          const other = greyOf(again);
          reading = clearest(reading, await reader.read(again, options.language, covered), (b) => samePixels(grey, other, b));
          ledger.framesRead++;
          ledger.localRequests++;
        }
      }
      last = { grey, reading };
      reading = withoutLabels(withoutWindow(reading));
      let looks: Look[] | undefined;
      const match = options.deck && !whole ? findPage(reading, options.deck, page, footers) : null;
      if (match) {
        page = match.page.number;
        const missed = missedPlaces(reading, match, footers);
        if (missed.length) looks = await reader.look(canvas, missed);
      }
      let model: ModelNote | undefined;
      if (engine) {
        try {
          const small = canvas.width > 768 ? shrink(canvas, 768) : canvas;
          const data = small.toDataURL('image/jpeg', 0.85);
          const note = await engine.describeFrame(
            { id: `s${i + 1}`, index: i, ...range },
            ranges.length,
            { mimeType: 'image/jpeg', data: data.slice(data.indexOf(',') + 1) },
            previous,
          );
          previous = note.visual;
          model = { visual: note.visual, onScreenText: note.onScreenText, producer: note.source === 'on_device' ? 'gemini-nano' : 'gemini-cloud' };
        } catch (error) {
          signal?.throwIfAborted();
          // Gemini Nano went away, or the person said no to the cloud: nothing was sent, and the
          // local reading goes on by itself instead of the whole analysis failing.
          if (error instanceof PrivacyGuardError || error instanceof CloudConsentDeclinedError) {
            engine = null;
            ledger.notes.push(error instanceof PrivacyGuardError ? 'nano-gone' : 'cloud-declined');
            inputs.push({ range, reading, ...(looks && { looks }) });
            continue;
          }
          // The local reading stands on its own; a failed model call only means less visual detail.
          ledger.notes.push(`${i + 1}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      inputs.push({ range, reading, model, ...(looks && { looks }) });
    }
    signal?.throwIfAborted();
    stage('write', 0);
    const build: BuildOptions = {
      language: options.language,
      level: options.level,
      captions,
      gaps,
      wordsPerSecond: options.wordsPerSecond ?? DEFAULT_WORDS_PER_SECOND,
    };
    const { settled, scenes, cues } = writeLecture(inputs, build, options.deck);
    const taken = new Map(inputs.map((x, k) => [x.range.keyframeTime, frames.get(`s${k + 1}`)]));
    frames.clear();
    settled.forEach((x, k) => frames.set(`s${k + 1}`, taken.get(x.range.keyframeTime)!));
    if (options.engine) {
      const l = options.engine.ledger;
      ledger.framesNano = l.framesOnDevice;
      ledger.framesSent = l.framesInCloud + l.framesMaybeInCloud;
      ledger.localRequests += l.onDevice;
      ledger.remoteRequests = l.inCloud + l.retries + l.framesMaybeInCloud;
    }
    stage('done', 1);
    return {
      track: {
        format: 'seen-aloud-edu',
        version: 2,
        title: options.title,
        fileName: options.fileName,
        source: await fingerprint(file),
        duration,
        language: options.language,
        createdAt: new Date().toISOString(),
        speechFrom: from,
        scenes,
        cues,
        gaps,
      },
      frames,
      inputs,
      build,
      ledger,
      milliseconds: Math.round(performance.now() - started),
    };
  } finally {
    source.close();
  }
}

function shrink(source: HTMLCanvasElement, width: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((source.height * width) / source.width);
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}
