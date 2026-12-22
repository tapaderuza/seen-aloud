import type { PrivacyLedger } from '../edu/ledger';
import type { EduTrack } from '../edu/types';
import { parseCaptions } from '../track/vtt';
import { t, type Lang } from './i18n';

export interface Recorded {
  browser: string;
  milliseconds: number;
  ledger: PrivacyLedger;
  track: EduTrack;
}

/** The example lectures: drawn slides, invented figures, and what the app wrote about them, uncorrected. */
export const SAMPLES = ['lecture', 'code', 'formula'] as const;
export type Sample = (typeof SAMPLES)[number];

export const isSample = (x: string | null): x is Sample => (SAMPLES as readonly (string | null)[]).includes(x);
export const sampleVideo = (s: Sample, lang: Lang) => `demo/${s}-${lang}.mp4`;
export const samplePicture = (s: Sample, lang: Lang, scene: string) => `demo/${s === 'lecture' ? '' : `${s}-`}${lang}-${scene}.jpg`;
export const sampleName = (s: Sample): string => ({ lecture: t('Un gráfico, una tabla y un programa', 'A chart, a table and a program'), code: t('Un cambio en un programa', 'A change in a program'), formula: t('Una fórmula', 'A formula') })[s];

async function get(url: string): Promise<Response> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url);
  return r;
}

export const loadSample = async (s: Sample, lang: Lang): Promise<Recorded> => (await get(`demo/${s}-${lang}.json`)).json() as Promise<Recorded>;

/** Everything the teacher's page needs to work on an example as if it had just been analysed. */
export async function sampleForReview(s: Sample, lang: Lang): Promise<{ file: File; recorded: Recorded; captions: ReturnType<typeof parseCaptions>; frames: Map<string, string> }> {
  const [recorded, video, captions] = await Promise.all([loadSample(s, lang), get(sampleVideo(s, lang)).then((r) => r.blob()), get(`demo/${s}-${lang}.vtt`).then((r) => r.text())]);
  return {
    recorded,
    file: new File([video], recorded.track.fileName, { type: 'video/mp4' }),
    captions: parseCaptions(captions),
    frames: new Map(recorded.track.scenes.map((x) => [x.id, samplePicture(s, lang, x.id)])),
  };
}
