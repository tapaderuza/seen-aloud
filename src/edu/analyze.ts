import type { DescriptionEngine } from '../ai/engine';
import { CloudConsentDeclinedError, PrivacyGuardError } from '../ai/engine';
import { pausesFromSoundtrack, type PausesFrom } from '../app/pipeline';
import type { CaptionCue, DescriptionLanguage, TimeRange } from '../core/types';
import { gapsFromCaptions } from '../media/gaps';
import { decodeSoundtrack, loadVideo } from '../media/video';
import { buildCues, buildScenes, type BuildOptions, type ModelNote, type SceneInput } from './build';
import { movingRegions, stableScenes } from './changes';
import { emptyPrivacyLedger, type PrivacyLedger } from './ledger';
import { FrameReader, grabFrame, sampleGray } from './reader';
import type { DetailLevel, EduTrack } from './types';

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
  signal?: AbortSignal;
  onStage?: (stage: EduStage, fraction: number) => void;
}

export interface AnalyzeResult {
  track: EduTrack;
  /** The key frame of each scene, kept in memory only. */
  frames: Map<string, string>;
  build: BuildOptions;
  ledger: PrivacyLedger;
  milliseconds: number;
}

export const DEFAULT_WORDS_PER_SECOND = 2.6;

export async function analyzeLecture(file: Blob, options: AnalyzeOptions, reader = new FrameReader()): Promise<AnalyzeResult> {
  const started = performance.now();
  const { signal } = options;
  const stage = options.onStage ?? (() => undefined);
  const ledger = emptyPrivacyLedger();
  const url = URL.createObjectURL(file);
  try {
    const video = await loadVideo(url);
    const duration = video.duration;
    stage('changes', 0);
    // Long lectures are sampled less often, so a one-hour class stays within reach of a laptop.
    const interval = options.sampleIntervalSec ?? (duration > 1800 ? 2 : duration > 600 ? 1 : 0.5);
    const { samples, width, height } = await sampleGray(video, interval, (f) => stage('changes', f), signal);
    const ranges = stableScenes(samples, width, height, duration);
    const moving = movingRegions(samples, width, height);

    stage('speech', 0);
    let gaps: TimeRange[];
    let from: PausesFrom;
    if (options.captions.length) {
      gaps = gapsFromCaptions(options.captions, duration, 0.1);
      from = 'captions';
    } else {
      ({ gaps, from } = pausesFromSoundtrack(await decodeSoundtrack(file), duration));
    }
    signal?.throwIfAborted();

    const inputs: SceneInput[] = [];
    const frames = new Map<string, string>();
    if (options.engine) await options.engine.startVideo();
    let previous: string | undefined;
    for (const [i, range] of ranges.entries()) {
      signal?.throwIfAborted();
      stage('read', i / ranges.length);
      const canvas = await grabFrame(video, range.keyframeTime);
      const reading = await reader.read(canvas, options.language, moving);
      ledger.framesRead++;
      ledger.localRequests++;
      frames.set(`s${i + 1}`, canvas.toDataURL('image/jpeg', 0.8));
      let model: ModelNote | undefined;
      if (options.engine) {
        try {
          const small = canvas.width > 768 ? shrink(canvas, 768) : canvas;
          const data = small.toDataURL('image/jpeg', 0.85);
          const note = await options.engine.describeFrame(
            { id: `s${i + 1}`, index: i, ...range },
            ranges.length,
            { mimeType: 'image/jpeg', data: data.slice(data.indexOf(',') + 1) },
            previous,
          );
          previous = note.visual;
          model = { visual: note.visual, onScreenText: note.onScreenText, producer: note.source === 'on_device' ? 'gemini-nano' : 'gemini-cloud' };
        } catch (error) {
          if (error instanceof PrivacyGuardError || error instanceof CloudConsentDeclinedError) throw error;
          signal?.throwIfAborted();
          // The local reading stands on its own; a failed model call only means less visual detail.
          ledger.notes.push(`${i + 1}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      inputs.push({ range, reading, model });
    }
    signal?.throwIfAborted();
    stage('write', 0);
    const build: BuildOptions = {
      language: options.language,
      level: options.level,
      captions: options.captions,
      gaps,
      wordsPerSecond: options.wordsPerSecond ?? DEFAULT_WORDS_PER_SECOND,
    };
    const scenes = buildScenes(inputs, build);
    const cues = buildCues(scenes, build);
    if (options.engine) {
      const l = options.engine.ledger;
      ledger.framesNano = l.framesOnDevice;
      ledger.framesSent = l.framesInCloud + l.framesMaybeInCloud;
      ledger.localRequests += l.onDevice;
      ledger.remoteRequests = l.inCloud + l.retries + l.framesMaybeInCloud;
    }
    video.removeAttribute('src');
    video.load();
    stage('done', 1);
    return {
      track: {
        format: 'seen-aloud-edu',
        version: 1,
        title: options.title,
        fileName: options.fileName,
        duration,
        language: options.language,
        createdAt: new Date().toISOString(),
        speechFrom: from,
        scenes,
        cues,
      },
      frames,
      build,
      ledger,
      milliseconds: Math.round(performance.now() - started),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function shrink(source: HTMLCanvasElement, width: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((source.height * width) / source.width);
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}
