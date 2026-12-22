import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fingerprint, sameVideo, withVideo } from '../src/edu/fingerprint';
import { approve, publishable, stateOf } from '../src/edu/review';
import type { EduTrack } from '../src/edu/types';
import { finalCues, parseProject, serializeProject } from '../src/export/project';

const bytes = (n: number, change?: number) => {
  const b = new Uint8Array(n).map((_, i) => i % 251);
  if (change !== undefined) b[change] ^= 1;
  return new Blob([b]);
};
const track = (JSON.parse(readFileSync('public/demo/lecture-es.json', 'utf8')) as { track: EduTrack }).track;
const approved = (t: EduTrack): EduTrack => ({ ...t, cues: t.cues.map((c, i) => approve(c, t.scenes[i])) });

describe('which video a project was made from', () => {
  it('notices another file by its start, its end or its size', async () => {
    const size = 3 * 1024 * 1024;
    const print = await fingerprint(bytes(size));
    expect(print).toMatch(/^[0-9a-f]{32}$/u);
    expect(await fingerprint(bytes(size))).toBe(print);
    for (const other of [bytes(size, 10), bytes(size, size - 10), bytes(size + 1), bytes(size - 1)]) expect(await fingerprint(other)).not.toBe(print);
    expect(await fingerprint(bytes(100, 99))).not.toBe(await fingerprint(bytes(100)));
  });

  it('keeps every approval with the same video', () => {
    const t = approved({ ...track, source: 'x' });
    expect(sameVideo(t, 'x')).toBe(true);
    expect(finalCues(withVideo(t, 'x'))).toHaveLength(3);
  });

  it('takes every approval away with another video, and nothing of it is published', () => {
    const t = approved({ ...track, source: 'x' });
    const other = withVideo(t, 'y');
    expect(other.source).toBe('y');
    expect(finalCues(other)).toHaveLength(0);
    other.cues.forEach((c, i) => {
      expect(publishable(c, other.scenes[i])).toBe(false);
      expect(stateOf(c, other.scenes[i])).toBe('outdated');
      expect(c.text).toBe(t.cues[i].text);
    });
    // Going back to the first video does not bring them back by itself.
    expect(finalCues(withVideo(other, 'x'))).toHaveLength(0);
  });

  it('is saved with the project, and older projects say they do not know', () => {
    expect(parseProject(serializeProject({ ...track, source: 'x' })).source).toBe('x');
    const { source: _, ...old } = track;
    expect(sameVideo(old as EduTrack, 'x')).toBeNull();
    expect(finalCues(withVideo(approved(old as EduTrack), 'x'))).toHaveLength(3);
  });
});
