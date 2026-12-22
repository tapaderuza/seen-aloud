import { parseProject, serializeProject } from '../export/project';
import type { EduTrack } from '../edu/types';

/** The review in progress, kept in this browser in case the page closes. Text and positions only, no pictures. */
const KEY = 'seen-aloud-review';

export interface Kept {
  at: string;
  track: EduTrack;
}

export function keep(track: EduTrack): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: new Date().toISOString(), project: serializeProject(track) }));
    return true;
  } catch {
    return false; // private window or no room: the review goes on without a safety copy
  }
}

export function kept(): Kept | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { at: string; project: string } | null;
    return saved && { at: saved.at, track: parseProject(saved.project) };
  } catch {
    forget();
    return null;
  }
}

export function forget(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing was kept
  }
}
