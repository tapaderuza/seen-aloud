import { changed } from './review';
import type { EduTrack } from './types';

const PART = 1024 * 1024;

/**
 * Tells one video file from another: its size and its first and last MiB. It reads two MiB of a lecture of
 * several hundred, so it takes no time; it notices another recording, and it is no protection against forgery.
 */
export async function fingerprint(file: Blob): Promise<string> {
  const parts = [file.slice(0, PART), file.size > PART ? file.slice(Math.max(PART, file.size - PART)) : new Blob([])];
  const data = await new Blob([`${file.size}:`, ...parts]).arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Unknown for projects of earlier versions, which did not keep it. */
export const sameVideo = (track: EduTrack, print: string): boolean | null => (track.source ? track.source === print : null);

/** Nobody has approved anything about this other video: every approval has to be given again. */
export function withVideo(track: EduTrack, print: string): EduTrack {
  if (sameVideo(track, print) !== false) return { ...track, source: print };
  return { ...track, source: print, cues: track.cues.map((c) => (c.review === 'approved' ? changed(c, 'app') : c)) };
}
