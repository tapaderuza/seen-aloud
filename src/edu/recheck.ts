import type { CaptionCue } from '../core/types';
import { buildCues, issuesFor, statusOf, type BuildOptions } from './build';
import { captionsDuring, compareWithSpeech, saidDuring } from './gap';
import { changed, evidenceOf, sameWords } from './review';
import type { EduCue, EduScene, EduTrack, Heard } from './types';

/**
 * What a person decided rests on what the picture shows and on what the voice says. When the transcript changes,
 * only the scenes where that changes something have to be decided again.
 */
export function retell(track: EduTrack, captions: readonly CaptionCue[], options: BuildOptions): EduTrack {
  return update(track, options, (s) => ({ ...s, gap: compareWithSpeech(s.facts, saidDuring(s, captions), captions.length > 0, track.language, captionsDuring(s, captions)) }));
}

/** Projects saved when any number heard anywhere counted as said: only the differences they were hiding are added. */
export function recheckOld(track: EduTrack, options: BuildOptions): EduTrack {
  return update(track, options, (s) => {
    if (!s.gap.hasTranscript || s.gap.heard) return s;
    const { heard = [] } = compareWithSpeech(s.facts, s.gap.said, true, track.language);
    const differs = heard.filter((x: Heard) => x.verdict === 'differs');
    if (!differs.length) return s;
    return { ...s, gap: { ...s.gap, heard: differs, status: { ...s.gap.status, ...Object.fromEntries(differs.flatMap((x) => (x.relation ? [] : x.facts.map((f) => [f, 'contradicted' as const])))) } } };
  });
}

function update(track: EduTrack, options: BuildOptions, again: (scene: EduScene) => EduScene): EduTrack {
  const scenes = track.scenes.map(again);
  const moved = scenes.map((s, i) => s !== track.scenes[i] && evidenceOf(s) !== evidenceOf(track.scenes[i]));
  if (!moved.some(Boolean)) return scenes.every((s, i) => s === track.scenes[i]) ? track : { ...track, scenes };
  const fresh = buildCues(scenes, options);
  return { ...track, scenes, cues: track.cues.map((c, i) => (moved[i] ? carry(c, fresh[i], scenes[i], track) : c)) };
}

/** The new proposal takes the place of the old one; words written by a person stay, and no old approval counts. */
function carry(old: EduCue, next: EduCue, scene: EduScene, track: EduTrack): EduCue {
  const own = old.text.trim() !== '' && !sameWords(old.text, old.levels[old.level]);
  const decided = old.review !== 'pending' && old.review !== 'edited';
  if (!own && !decided) return next;
  // The voice says it all now: whether an approved line is still wanted is for whoever approved it.
  const text = own || !next.text.trim() ? old.text : next.text;
  const issues = issuesFor(text, scene, track.language);
  const base: EduCue = { ...(text === next.text ? next : { ...old, levels: next.text.trim() ? next.levels : old.levels }), text, issues, status: text.trim() || issues.length ? statusOf(issues) : 'silent' };
  if (base.status !== 'silent') delete base.silentReason;
  if (base.status === 'silent') return next;
  return decided ? { ...changed(base, 'app'), review: 'outdated' } : { ...base, review: 'edited' };
}
