import type { Cue } from '../core/types';
import { publishable, reconcile, sceneOf } from '../edu/review';
import type { EduCue, EduTrack } from '../edu/types';

/** What leaves the app as a finished description: approved by a person as it stands, nothing else. */
export function finalCues(track: EduTrack): EduCue[] {
  return track.cues.filter((c) => publishable(c, sceneOf(track, c))).sort((a, b) => a.start - b.start);
}

export function pendingCount(track: EduTrack): number {
  return track.cues.filter((c) => c.review !== 'rejected' && !publishable(c, sceneOf(track, c)) && (c.status === 'review' || Boolean(c.text.trim()))).length;
}

/** Scenes where the voice and the screen differ and nobody has decided. A finished file is not made while there is one. */
export function openClashes(track: EduTrack): number[] {
  return track.cues.flatMap((c, i) => (c.review !== 'rejected' && !publishable(c, sceneOf(track, c)) && c.issues.some((x) => x.code === 'voice-differs') ? [i] : []));
}

/** The shape the hackathon's WebVTT and script writers take. */
export function toCues(track: EduTrack): Cue[] {
  return finalCues(track).map((c) => ({
    sceneId: c.sceneId,
    budgetWords: 0, // only the planner of the first version uses it
    start: c.start,
    end: c.end,
    text: c.text,
    extended: c.extended,
    source: c.text === c.levels[c.level] ? 'on_device' as const : 'manual' as const,
  }));
}

/** The project can be opened again to go on editing. It holds text and positions, never pictures. */
export function serializeProject(track: EduTrack): string {
  return JSON.stringify(track, null, 1);
}

export function parseProject(source: string): EduTrack {
  let data: Partial<EduTrack>;
  try {
    data = JSON.parse(source) as Partial<EduTrack>;
  } catch {
    throw new Error('not-a-project');
  }
  const ok =
    data?.format === 'seen-aloud-edu' &&
    ((data.version as number) === 1 || data.version === 2) &&
    typeof data.duration === 'number' &&
    (data.language === 'es' || data.language === 'en') &&
    Array.isArray(data.scenes) &&
    Array.isArray(data.cues) &&
    data.cues.every(
      (c) =>
        typeof c?.text === 'string' && Number.isFinite(c.start) && Number.isFinite(c.end) && typeof c.levels === 'object' && c.levels !== null &&
        Array.isArray(c.issues) && data.scenes!.some((s) => s?.id === c.sceneId),
    ) &&
    data.scenes.every((s) => Array.isArray(s?.facts) && Array.isArray(s.reading?.phrases) && Array.isArray(s.reading.shapes) && Array.isArray(s.kindReasons) && Boolean(s.gap?.status));
  if (!ok) throw new Error('not-a-project');
  // Version 1 let an edit pass for an approval, so nothing it calls finished is taken as such.
  return reconcile(data as EduTrack);
}

export function baseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/u, '').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/gu, '') || 'video';
}
