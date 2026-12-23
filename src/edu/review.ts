import { NOTICES, type Approval, type DetailLevel, type EduCue, type EduScene, type EduTrack } from './types';

/**
 * Who has answered for a line. Only a person approves, one exact text against one exact piece of evidence:
 * the approval keeps both, so a later change of either leaves it without effect wherever the change came from.
 */
export type ReviewState = 'draft' | 'needs-review' | 'edited' | 'approved' | 'rejected' | 'outdated';

export function stateOf(cue: EduCue, scene: EduScene | undefined): ReviewState {
  if (cue.review === 'rejected') return 'rejected';
  if (cue.review === 'approved') return publishable(cue, scene) ? 'approved' : 'outdated';
  if (cue.review === 'outdated') return 'outdated';
  if (cue.issues.some((i) => !NOTICES.has(i.code))) return 'needs-review';
  return cue.review === 'edited' ? 'edited' : 'draft';
}

/** Spaces at the ends or doubled are not heard. Anything else is a different sentence. */
export const sameWords = (a: string, b: string) => tidy(a) === tidy(b);
const tidy = (s: string) => s.normalize('NFC').replace(/\s+/gu, ' ').trim();

/**
 * What can change without changing what the line means: how sure the reader was, colours, which program did it,
 * and the exact words of the teacher (whether they already say each fact is kept, in `gap.status`).
 * Everything else counts, also what is added to the scene in the future: the first version listed what to look at
 * instead, and an approval outlived two series that swapped their names.
 */
const IRRELEVANT = new Set(['index', 'kindReasons', 'producers', 'said', 'pointers', 'quote', 'conf', 'line', 'ground', 'key', 'color', 'fill', 'flatness', 'engine', 'raw', 'corrected', 'confirmed', 'recovered']);

/** The whole of what the picture was read to contain. It notices changes; it is not a signature against forgery. */
export function evidenceOf(scene: EduScene): string {
  const { id: _, ...rest } = scene;
  return hash(JSON.stringify(canonical(rest)));
}

function canonical(v: unknown, field = ''): unknown {
  if (typeof v === 'string') return tidy(v);
  // Times to a hundredth of a second, factors to a hundredth, places to a pixel; values as they are.
  if (typeof v === 'number') return field === 'value' ? v : /^[xy][01]$/u.test(field) ? Math.round(v) : Math.round(v * 100) / 100;
  if (Array.isArray(v)) return v.map((x) => canonical(x, field));
  if (typeof v !== 'object' || v === null) return v;
  return Object.keys(v).filter((k) => !IRRELEVANT.has(k)).sort().flatMap((k) => {
    const x = (v as Record<string, unknown>)[k];
    // An empty list and a missing one say the same.
    return x === undefined || x === null || (Array.isArray(x) && !x.length) ? [] : [[k, canonical(x, k)]];
  });
}

export function approve(cue: EduCue, scene: EduScene, at = new Date().toISOString()): EduCue {
  if (!cue.text.trim()) return cue;
  const approval: Approval = { text: cue.text, level: cue.level, evidence: evidenceOf(scene), start: cue.start, at, warnings: [...new Set(cue.issues.map((i) => i.code))] };
  return { ...cue, review: 'approved', approval };
}

/** The longer version a listener can ask for is another text, so it is approved on its own. */
export function approveLonger(cue: EduCue, on: boolean): EduCue {
  if (cue.review !== 'approved' || !cue.approval) return cue;
  const { longer: _, ...approval } = cue.approval;
  return { ...cue, approval: on && cue.levels.extended ? { ...approval, longer: cue.levels.extended } : approval };
}

export function withdraw(cue: EduCue): EduCue {
  const { approval: _, ...rest } = cue;
  return { ...rest, review: 'pending' };
}

export const reject = (cue: EduCue): EduCue => ({ ...withdraw(cue), review: 'rejected' });

/** After a change of words or of evidence. */
export function changed(cue: EduCue, by: 'person' | 'app'): EduCue {
  const had = cue.review === 'approved' || cue.review === 'outdated';
  return { ...withdraw(cue), review: had ? 'outdated' : by === 'person' ? 'edited' : 'pending' };
}

/** The only gate to every export and to the student's player. */
export function publishable(cue: EduCue, scene: EduScene | undefined): boolean {
  const a = cue.approval;
  return Boolean(cue.text.trim()) && cue.review === 'approved' && a !== undefined && scene?.id === cue.sceneId && sameWords(a.text, cue.text) && a.level === cue.level && a.start === cue.start && a.evidence === evidenceOf(scene);
}

export const sceneOf = (track: EduTrack, cue: EduCue) => track.scenes.find((s) => s.id === cue.sceneId);

/** Text a listener may hear at a level: what was approved, and nothing nobody read. */
export function approvedText(cue: EduCue, level?: DetailLevel | 'auto'): string {
  const longer = cue.approval?.longer;
  return level === 'extended' && longer && sameWords(longer, cue.levels.extended) ? longer : cue.text;
}

/** A project read from a file: approvals that do not match what they were given to stop counting. */
export function reconcile(track: EduTrack): EduTrack {
  const known = new Set(['pending', 'edited', 'approved', 'rejected', 'outdated']);
  return {
    ...track,
    version: 2,
    cues: track.cues.map((c) => {
      if (!known.has(c.review)) return withdraw(c);
      if (c.review === 'approved') return publishable(c, sceneOf(track, c)) ? c : changed(c, 'app');
      if (!c.approval) return c;
      const { approval: _, ...rest } = c;
      return rest;
    }),
  };
}

/** cyrb53: short, stable and enough to notice a change. */
function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
