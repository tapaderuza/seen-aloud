import { DescriptionEngine, type ModelProvider } from '../ai/engine';
import { analyzeVideo } from '../app/pipeline';
import { DEFAULT_SETTINGS } from '../config/settings';
import type { CaptionCue, DescriptionLanguage } from '../core/types';
import { parseCaptions } from '../track/vtt';
import { analyzeLecture, writeLecture } from './analyze';
import { buildCues, buildScenes, editCue, type BuildOptions, type SceneInput } from './build';
import { readDeck } from './deckfile';
import { filmedPart, movingRegions, stableScenes } from './changes';
import { openFrames } from './frames';
import { FrameReader, READ_WIDTH, sampleGray, type EngineChoice } from './reader';

/**
 * Entry point for the reproducible benchmark (benchmark/edu/run.mjs): the same
 * analysis the interface runs, callable from a script. It is a separate page,
 * so the app does not carry it.
 */
const which = (new URLSearchParams(location.search).get('engine') ?? 'auto') as EngineChoice;
const reader = new FrameReader(which);

/** One picture of a slide, read and described as a lecture with that picture and those words would be. */
async function describeStill(image: string, said: string, language: DescriptionLanguage, before?: string) {
  const options: BuildOptions = { language, level: 'academic', captions: said ? [{ start: 0.5, end: 10.5, text: said }] : [], gaps: [{ start: 11, end: 30 }], wordsPerSecond: 2.6 };
  const started = performance.now();
  const inputs: SceneInput[] = [];
  for (const src of [before, image]) {
    if (!src) continue;
    const bitmap = await createImageBitmap(await (await fetch(src)).blob());
    const canvas = document.createElement('canvas');
    const k = Math.min(1, READ_WIDTH / bitmap.width);
    canvas.width = Math.round(bitmap.width * k);
    canvas.height = Math.round(bitmap.height * k);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const at = inputs.length * 30;
    inputs.push({ range: { start: at, end: at + 30, keyframeTime: at + 20 }, reading: await reader.read(canvas, language) });
  }
  const milliseconds = Math.round(performance.now() - started);
  const scenes = buildScenes(inputs, options);
  return { engine: reader.id, milliseconds, scenes, cues: buildCues(scenes, options) };
}

/** What the app would say of a whole presentation already read, one slide every 30 seconds, nobody speaking. */
function describeDeck(readings: SceneInput['reading'][], language: DescriptionLanguage) {
  const end = readings.length * 30;
  const options: BuildOptions = { language, level: 'academic', captions: [], gaps: [{ start: 0, end }], wordsPerSecond: 2.6 };
  const scenes = buildScenes(readings.map((reading, i) => ({ range: { start: i * 30, end: (i + 1) * 30, keyframeTime: i * 30 + 20 }, reading })), options);
  return { scenes, cues: buildCues(scenes, options) };
}

/** The warnings a teacher would get after writing each of these texts for a slide already read. */
function checkTexts(reading: SceneInput['reading'], texts: string[], language: DescriptionLanguage, before?: SceneInput['reading']) {
  const options: BuildOptions = { language, level: 'academic', captions: [], gaps: [{ start: 0, end: 30 }], wordsPerSecond: 2.6 };
  const scenes = buildScenes([before, reading].flatMap((r, i) => (r ? [{ range: { start: i * 30, end: i * 30 + 30, keyframeTime: i * 30 + 20 }, reading: r }] : [])), options);
  const cue = buildCues(scenes, options).at(-1)!;
  return { text: cue.text, issues: texts.map((x) => editCue(cue, x, scenes.at(-1)!, language).issues.map((i) => i.code)) };
}

async function run(video: string, captionsUrl: string | null, language: DescriptionLanguage, deckUrl?: string) {
  const blob = await (await fetch(video)).blob();
  const captions: CaptionCue[] = captionsUrl ? parseCaptions(await (await fetch(captionsUrl)).text()) : [];
  const deck = deckUrl ? await readDeck(await (await fetch(deckUrl)).blob()).catch(() => undefined) : undefined;
  const result = await analyzeLecture(
    blob,
    { title: video, fileName: video, language, level: 'academic', captions, ...(deck && { deck }), onStage: (stage, share) => { document.title = `${stage} ${share.toFixed(3)}`; } },
    reader,
  );
  return { track: result.track, inputs: result.inputs, gaps: result.build.gaps, ledger: result.ledger, milliseconds: result.milliseconds };
}

/** The same readings written again, with the PDF of the slides or without it: whatever changes is due to the PDF. */
async function rewrite(inputs: SceneInput[], deckUrl: string | null, captions: CaptionCue[], gaps: BuildOptions['gaps'], language: DescriptionLanguage) {
  const deck = deckUrl ? await readDeck(await (await fetch(deckUrl)).blob()) : undefined;
  const started = performance.now();
  const { scenes, cues } = writeLecture(inputs, { language, level: 'academic', captions, gaps, wordsPerSecond: 2.6 }, deck);
  return { scenes, cues, pages: deck?.pages, milliseconds: Math.round(performance.now() - started) };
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

/** Only when the screen changes and which moments would be read: seconds instead of minutes. */
async function whenItChanges(video: string, interval = 0.5) {
  const source = await openFrames(await (await fetch(video)).blob());
  const { samples, width, height } = await sampleGray(source, interval);
  source.close();
  return stableScenes(samples, width, height, source.duration).map((s) => ({ ...s, filmed: filmedPart(samples, width, height, s.start, s.end, s.keyframeTime), moving: movingRegions(samples, width, height, s.start, s.end) }));
}

Object.assign(globalThis, { rewrite, whenItChanges, describeStill, describeDeck, checkTexts, analyzeClip: run, analyzeClipPrevious: runPrevious });
