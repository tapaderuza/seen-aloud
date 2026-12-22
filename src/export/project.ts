import type { Cue } from '../core/types';
import { publishable } from '../edu/build';
import type { EduCue, EduTrack } from '../edu/types';

/** What leaves the app as a finished description: backed by the frame or approved by a person, nothing else. */
export function finalCues(track: EduTrack): EduCue[] {
  return track.cues.filter(publishable).sort((a, b) => a.start - b.start);
}

export function pendingCount(track: EduTrack): number {
  return track.cues.filter((c) => c.status === 'review' && c.review !== 'approved' && c.review !== 'rejected').length;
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
    source: c.review === 'edited' ? 'manual' as const : 'on_device' as const,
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
    data.version === 1 &&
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
  return data as EduTrack;
}

export function baseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/u, '').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/gu, '') || 'video';
}
