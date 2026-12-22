import { DescriptionEngine, type ModelProvider } from '../ai/engine';
import { analyzeVideo } from '../app/pipeline';
import { DEFAULT_SETTINGS } from '../config/settings';
import type { CaptionCue, DescriptionLanguage } from '../core/types';
import { parseCaptions } from '../track/vtt';
import { analyzeLecture } from './analyze';
import { FrameReader } from './reader';

/**
 * Entry point for the reproducible benchmark (benchmark/edu/run.mjs): the same
 * analysis the interface runs, callable from a script. It is a separate page,
 * so the app does not carry it.
 */
const reader = new FrameReader();

async function run(video: string, captionsUrl: string | null, language: DescriptionLanguage) {
  const blob = await (await fetch(video)).blob();
  const captions: CaptionCue[] = captionsUrl ? parseCaptions(await (await fetch(captionsUrl)).text()) : [];
  const result = await analyzeLecture(
    blob,
    { title: video, fileName: video, language, level: 'academic', captions },
    reader,
  );
  return { track: result.track, ledger: result.ledger, milliseconds: result.milliseconds };
}

/**
 * System B': the hackathon pipeline, unchanged (scene cuts, one key frame, word budgets, trimming),
 * with this page's text recogniser standing in for Gemini. It isolates the effect of the new
 * lecture logic. It is NOT a measurement of the hackathon version with Gemini.
 */
async function runPrevious(video: string, captionsUrl: string | null, language: DescriptionLanguage) {
  const started = performance.now();
  const file = new File([await (await fetch(video)).blob()], 'clip.mp4', { type: 'video/mp4' });
  const captions = captionsUrl ? parseCaptions(await (await fetch(captionsUrl)).text()) : [];
  const provider: ModelProvider = {
    deviceAvailability: async () => 'available',
    prepareDevice: async () => undefined,
    model: (task) => ({
      generate: async (parts) => {
        if (task !== 'frameNote') throw new Error('no rewriting model in this comparison');
        const image = parts.find((p) => p.type === 'inlineData')!;
        const bitmap = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${image.inlineData.data}`)).blob());
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = Math.round((bitmap.height * 1280) / bitmap.width);
        canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const reading = await reader.read(canvas, language);
        const visual = language === 'es' ? 'Una pantalla' : 'A screen';
        return { text: JSON.stringify({ visual, onScreenText: reading.phrases.map((p) => p.text).join(' ') }), source: 'on_device' };
      },
    }),
  };
  const engine = new DescriptionEngine(provider, { mode: 'private', language, frameMaxWords: 30 });
  const none = () => undefined;
  const result = await analyzeVideo(file, engine, DEFAULT_SETTINGS, { onStage: none, onProgress: none, onScenes: none, onNote: none }, captions);
  return { cues: result.cues, milliseconds: Math.round(performance.now() - started) };
}

Object.assign(globalThis, { analyzeClip: run, analyzeClipPrevious: runPrevious });
