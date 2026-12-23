import type { CaptionCue, DescriptionLanguage, TimeRange } from '../core/types';
import { wordOverlap } from '../ai/engine';
import { speechSeconds } from '../track/budget';
import { codeChanges } from './code';
import { compose } from './compose';
import { alike as lettersShared } from './deck';
import { extract } from './extract';
import { contains } from './layout';
import { captionsDuring, compareWithSpeech, pointsAtScreen, saidDuring } from './gap';
import type { StableScene } from './changes';
import {
  DETAIL_LEVELS,
  NOTICES,
  type DetailLevel,
  type EduCue,
  type EduScene,
  type Fact,
  type FrameReading,
  type Issue,
  type SilentReason,
} from './types';
import { changed, sameWords } from './review';
import type { Look } from './deck';
import { withoutFurniture } from './furniture';
import { newUnread } from './settle';
import { disagreement, verifyLine } from './verify';

/** What a generative model added for a scene, when one was allowed to run. */
export interface ModelNote {
  visual: string;
  onScreenText: string;
  producer: 'gemini-nano' | 'gemini-cloud';
}

export interface SceneInput {
  range: StableScene;
  reading: FrameReading;
  /** What was read on a second look, at the places where the PDF has a line and the first reading had nothing. */
  looks?: Look[];
  model?: ModelNote;
}

export interface BuildOptions {
  language: DescriptionLanguage;
  level: DetailLevel;
  captions: readonly CaptionCue[];
  /** Stretches without speech, from captions or from the soundtrack. */
  gaps: readonly TimeRange[];
  wordsPerSecond: number;
}

/** From readings to scenes: facts, what the teacher left unsaid, and where each piece came from. */
export function buildScenes(inputs: readonly SceneInput[], options: BuildOptions): EduScene[] {
  let shown: { lines: string[]; facts: Fact[] } | null = null;
  const readings = withoutFurniture(inputs.map((i) => i.reading));
  return inputs.map(({ range, model }, index) => {
    const reading = readings[index];
    const found = extract(reading, options.language);
    const hasTranscript = options.captions.length > 0;
    if (found.kind === 'code') {
      const now = found.facts.filter((f) => f.kind === 'code');
      if (shown) addEdits(found.facts, shown, now, options.language);
      shown = { lines: now.map((f) => f.label), facts: now };
    }
    const scene: EduScene = {
      id: `s${index + 1}`,
      index,
      ...range,
      kind: found.kind,
      kindReasons: found.reasons,
      reading,
      facts: found.facts,
      gap: compareWithSpeech(found.facts, saidDuring(range, options.captions), hasTranscript, options.language, captionsDuring(range, options.captions)),
      changeUnread: !reading.camera && reading.flatness > 0.3 && (index > 0 ? newUnread(reading, readings[index - 1]).length : reading.unread.length) > 0,
      producers: [reading.engine ?? 'tesseract', 'pixels', 'rules'],
    };
    if (model?.visual) {
      scene.modelVisual = model.visual;
      scene.producers.push(model.producer);
      const extra = disagreement(model.onScreenText, reading, options.language);
      if (extra.length) scene.kindReasons.push(`model-read:${extra.join(' ')}`);
    }
    return scene;
  });
}

/** The same program with something changed: the change is the news, not the whole program again. */
function addEdits(facts: Fact[], before: { lines: string[]; facts: Fact[] }, now: readonly Fact[], language: DescriptionLanguage): void {
  const changes = codeChanges(before.lines, now.map((f) => f.label), language) ?? [];
  changes.forEach((c, i) => {
    const pair = [before.facts.find((f) => f.label === c.before), now.find((f) => f.label === c.after)].filter((f) => f !== undefined);
    facts.push({
      id: `edit-${i + 1}`,
      kind: 'derived',
      label: c.text,
      quantities: pair.flatMap((f) => f.quantities),
      boxes: pair.filter((f) => f.label === c.after).flatMap((f) => f.boxes),
      from: { facts: pair.map((f) => f.id), operation: `${c.before || '∅'} → ${c.after || '∅'}` },
      doubts: [...new Set(pair.flatMap((f) => f.doubts))],
    });
  });
}

const factKey = (f: Fact) => `${f.kind === 'title' ? 'text' : f.kind}|${f.label.toLowerCase()}|${f.quantities.map((q) => q.value + q.unit).join(',')}`;

/** "Motivation (2/5)" goes on with "Motivation (1/5)": the heading is not news. */
const withoutPart = (label: string) => label.replace(/\s*\(\s*\d{1,2}(?:\s*(?:\/|de|of|-)\s*\d{1,2})?\s*\)\s*$/u, '').toLowerCase();

const squashed = (label: string) => label.toLowerCase().replace(/[^\p{L}\p{N}%€$.,=<>+-]|[.,]$/gu, '');

const sameHeight = ({ boxes: [a] }: Fact, { boxes: [b] }: Fact) => a !== undefined && b !== undefined && Math.abs(a.y0 - b.y0) < 2 * (b.y1 - b.y0);

/** The same bullet read twice can differ by a letter; the same number cannot. */
function alreadyTold(fact: Fact, told: readonly Fact[], heading = false): boolean {
  if (fact.kind === 'structure') return true; // never a reason to speak on its own
  return told.some((o) => {
    // The section announced in the index is news when the lesson gets there; the heading that stays on the page is not.
    if (heading && o.kind !== 'title' && !sameHeight(o, fact)) return false;
    if (factKey(o) === factKey(fact)) return true;
    if (/^(?:title|text)$/u.test(fact.kind) && withoutPart(fact.label) !== fact.label.toLowerCase() && withoutPart(o.label) !== o.label.toLowerCase() && withoutPart(o.label) === withoutPart(fact.label)) return true;
    // One symbol is a whole change in code: "x > 0" and "x >= 0".
    if (fact.kind === 'code') return o.kind === 'code' && o.label.replace(/\s+/gu, '') === fact.label.replace(/\s+/gu, '');
    if (o.quantities.length !== fact.quantities.length) return false;
    if (!o.quantities.every((q, i) => q.value === fact.quantities[i].value && q.unit === fact.quantities[i].unit)) return false;
    return fact.kind !== 'derived' && fact.label.length > 6 && wordOverlap(o.label, fact.label) >= 0.75 && !addsWord(o.label, fact.label);
  });
}

/** A word written over a sentence that was already up: all the words are there, and one more that is not a bad reading. */
function addsWord(before: string, after: string): boolean {
  const words = (s: string): string[] => s.toLowerCase().match(/\p{L}{4,}/gu) ?? [];
  const [a, b] = [words(before), words(after)];
  const near = (x: string, list: string[]) => list.some((y) => x.includes(y) || y.includes(x) || lettersShared(x, y) >= 0.6);
  return a.every((x) => b.includes(x)) && b.some((x) => !near(x, a)) && b.length > a.length;
}

/** Writes one cue per scene, saying only what is new and what the teacher did not say. */
export function buildCues(scenes: readonly EduScene[], options: BuildOptions): EduCue[] {
  const told: Fact[] = [];
  return scenes.map((scene) => {
    const alone = scene.facts.filter((f) => f.kind !== 'structure').length === 1;
    const heads = (f: Fact) => f.kind === 'title' || (alone && f.kind === 'text' && !f.quantities.length);
    const news = scene.facts.filter((f) => !alreadyTold(f, told, heads(f)));
    // All that is left is something told before, read again with a blank lost or cut short by what moves over it.
    const scrap = (f: Fact) => f.kind === 'text' && squashed(f.label).length >= 8 && told.some((o) => o.kind !== 'code' && (!heads(f) || sameHeight(o, f)) && squashed(o.label).includes(squashed(f.label)) && squashed(f.label).length >= 0.5 * squashed(o.label).length);
    const leftovers = !scene.changeUnread && news.every((f) => f.kind === 'structure' || scrap(f));
    const fresh = leftovers ? news.filter((f) => f.kind === 'structure') : news;
    // What the voice tells otherwise is told again even if an earlier scene did, and even if the voice got part of it right.
    const disputed = new Set(clashes(scene).flatMap((x) => x.facts));
    const worthy = scene.facts.filter((f) => disputed.has(f.id) || (fresh.includes(f) && scene.gap.status[f.id] !== 'spoken'));
    // "It has three parts:" followed by the only one the voice left out would say that there is just that one.
    const content = scene.facts.filter((f) => f.kind !== 'structure');
    const intro = (f: Fact) => f.kind === 'text' && /:$/u.test(f.label);
    const idle = (f: Fact) => {
      if (!intro(f)) return false;
      const rest = content.slice(content.indexOf(f) + 1);
      const end = rest.findIndex((x) => intro(x) || x.kind !== 'text');
      const list = end < 0 ? rest : rest.slice(0, end);
      return list.length > 0 && list.some((x) => scene.gap.status[x.id] === 'spoken');
    };
    // The heading repeated as the first point of the page is said once.
    const twice = (f: Fact, i: number) => f.kind === 'text' && worthy.slice(0, i).some((o) => factKey(o) === factKey(f));
    const worth = new Set(worthy.filter((f, i) => !idle(f) && !twice(f, i)).map((f) => f.id));
    const levels = compose({
      kind: scene.kind,
      facts: scene.facts,
      worth,
      language: options.language,
      modelVisual: scene.modelVisual,
    });
    told.push(...news.filter((f) => f.kind !== 'structure'));
    let silentReason: SilentReason | undefined;
    if (!levels.academic) {
      const content = scene.facts.filter((f) => f.kind !== 'structure');
      silentReason = content.length === 0 ? 'nothing-legible' : fresh.some((f) => f.kind !== 'structure') ? 'already-spoken' : 'already-described';
      // A chart whose values cannot be read is not "nothing": a person has to look at it.
      if (scene.facts.some((f) => f.doubts.includes('no-values'))) silentReason = undefined;
    }
    if (levels.academic && (isFarewell(scene.facts) || isPlate(scene))) silentReason = 'farewell';
    return placeCue(scene, levels, silentReason, options);
  });
}

/** The empty template that opens and closes a video: the name of the house at the foot of a blank page. */
export function isPlate({ facts, reading: r }: Pick<EduScene, 'facts' | 'reading'>): boolean {
  const said = facts.filter((f) => f.kind !== 'structure');
  const words = said.reduce((n, f) => n + f.label.split(/\s+/u).length, 0);
  return said.length > 0 && words <= 8 && !r.pictures?.length && !r.unread.length && r.flatness > 0.85
    && said.every((f) => ['text', 'title'].includes(f.kind) && !f.quantities.length && !/^(?:fuente|source|nota|note)\b/iu.test(f.label) && f.boxes.every((b) => b.y0 > 0.8 * r.height));
}

/** The card with the accounts of the house that closes a video: several "@name", and nothing that is a sentence. */
export function isFarewell(facts: readonly Fact[]): boolean {
  const said = facts.filter((f) => f.kind !== 'structure');
  if (said.some((f) => f.quantities.length > 0 || !['text', 'title'].includes(f.kind))) return false;
  const words = said.flatMap((f) => f.label.split(/\s+/u)).filter((w) => /\p{L}/u.test(w));
  const plain = words.filter((w) => !/^@\w|^\w[\w-]*\.\p{L}{2,}/u.test(w));
  return words.filter((w) => /^@\w/u.test(w)).length >= 2 && plain.length <= 6;
}

/** Where the voice and the screen do not say the same of the same thing. */
export const clashes = (scene: Pick<EduScene, 'gap'>) => (scene.gap.heard ?? []).filter((x) => x.verdict === 'differs');

/** Belongs to the scene and not to the words of the line: writing another sentence, or none, does not make it go away. */
export function voiceIssues(scene: EduScene): Issue[] {
  const items = clashes(scene);
  return items.length ? [{ code: 'voice-differs', excerpt: items.map((x) => `${x.label}: ${x.seen}`).join('; '), expected: items.map((x) => `${x.label}: ${x.heard}`).join('; '), items }] : [];
}

/** Doubts and failed checks for the text as it stands. Doubts only matter when the line uses that fact. */
export function issuesFor(text: string, scene: EduScene, language: DescriptionLanguage): Issue[] {
  const issues = [...voiceIssues(scene), ...verifyLine(text, scene.facts, scene.reading, language, scene.kindReasons)];
  // The picture changed, but what changed could not be read: silence here would hide it.
  if (!text && (scene.changeUnread ?? (scene.index > 0 && scene.reading.unread.length > 0 && scene.reading.flatness > 0.3))) issues.push({ code: 'change-unread', excerpt: '' });
  const lowered = text.toLowerCase();
  for (const fact of scene.facts) {
    const used =
      fact.doubts.includes('no-values') ||
      (fact.kind === 'structure' && lowered.length > 0) ||
      (fact.label.length > 1 && lowered.includes(fact.label.toLowerCase().slice(0, 40))) ||
      ((fact.kind === 'formula' || fact.tex !== undefined) && lowered.length > 0) ||
      fact.quantities.some((q) => text.includes(q.raw));
    if (!used) continue;
    for (const code of fact.doubts) {
      if (code === 'deck-differs') {
        // One notice for each place, with what the PDF says there.
        for (const d of scene.reading.deck?.differs ?? []) if (d.boxes.some((b) => fact.boxes.some((x) => contains(x, b, 2) || contains(b, x, 2))) && !issues.some((i) => i.code === code && i.expected === d.written)) issues.push({ code, excerpt: d.seen, expected: d.written });
        continue;
      }
      if (!issues.some((i) => i.code === code)) issues.push({ code, excerpt: fact.label || fact.quantities[0]?.raw || '' });
    }
  }
  // "8." says nothing on its own: the words around it were lost.
  if (text && !/\p{L}{3}/u.test(text) && !scene.facts.some((f) => f.kind === 'value' && f.label && text.includes(f.label)) && !issues.some((i) => i.code === 'low-ocr')) issues.push({ code: 'low-ocr', excerpt: text });
  if (scene.modelVisual && text.includes(scene.modelVisual.replace(/\.$/u, ''))) issues.push({ code: 'model-only', excerpt: scene.modelVisual });
  const read = scene.kindReasons.find((r) => r.startsWith('model-read:'));
  if (read && text) issues.push({ code: 'model-disagrees', excerpt: read.slice(11) });
  return issues;
}

export function statusOf(issues: readonly Issue[]): 'supported' | 'review' {
  return issues.some((i) => !NOTICES.has(i.code)) ? 'review' : 'supported';
}

function placeCue(
  scene: EduScene,
  levels: Record<DetailLevel, string>,
  silentReason: SilentReason | undefined,
  options: BuildOptions,
): EduCue {
  const text = levels[options.level];
  const issues = issuesFor(text, scene, options.language);
  const silent = !issues.some((i) => i.code === 'change-unread' || i.code === 'voice-differs') && (silentReason !== undefined || (!text && issues.length === 0));
  return {
    sceneId: scene.id,
    ...timing(scene, text, options),
    level: options.level,
    levels,
    text,
    status: silent ? 'silent' : statusOf(issues),
    ...(silent ? { silentReason: silentReason ?? 'already-spoken' } : {}),
    issues: silent ? [] : issues,
    review: 'pending',
  };
}

/**
 * The first pause of the scene the line fits in. When none is long enough the
 * video pauses, at a moment between two sentences rather than in the middle of one.
 */
export function timing(
  scene: TimeRange,
  text: string,
  options: Pick<BuildOptions, 'gaps' | 'captions' | 'wordsPerSecond' | 'level'> & { language?: DescriptionLanguage },
): { start: number; end: number; extended: boolean } {
  const seconds = spokenSeconds(text, options.wordsPerSecond);
  const all = options.gaps
    .map((g) => ({ start: Math.max(g.start, scene.start), end: Math.min(g.end, scene.end + 0.3) }))
    .filter((g) => g.end - g.start > 0.25);
  // "As you can see…" is when a listener needs the screen, so the line goes right after it.
  const pointer = options.language
    ? options.captions.find((c) => c.start >= scene.start - 0.3 && c.end < scene.end && pointsAtScreen(c.text, options.language!))
    : undefined;
  const after = pointer ? all.filter((g) => g.start >= pointer.end - 0.3) : [];
  const inside = after.length ? after : all;
  const fit = inside.find((g) => g.end - g.start >= seconds);
  if (fit) return { start: round(fit.start), end: round(fit.start + seconds), extended: false };
  const between = inside.find((g) => g.start > scene.start + 0.5);
  const spoken = options.captions.filter((c) => c.end > scene.start && c.start < scene.end);
  const sentence = spoken.find((c) => /[.!?…]["»”]?$/u.test(c.text) && c.end < scene.end - 0.1);
  const start = between?.start ?? sentence?.end ?? inside[0]?.start ?? Math.max(scene.start, scene.end - 0.3);
  return { start: round(start), end: round(Math.min(scene.end, start + Math.max(0.5, seconds))), extended: true };
}

/** Digits and symbols take longer to say than one word: "91 %" is five words in Spanish. */
export function spokenSeconds(text: string, wordsPerSecond: number): number {
  const digits = text.match(/\d+/gu)?.reduce((n, d) => n + Math.min(d.length, 4) * 0.8, 0) ?? 0;
  const symbols = text.match(/[%€$=+]/gu)?.length ?? 0;
  return speechSeconds(text, wordsPerSecond) + (digits + symbols * 1.5) / wordsPerSecond;
}

/** Applies a person's edit and checks the new words at once. Writing a line is not approving it. */
export function editCue(cue: EduCue, text: string, scene: EduScene, language: DescriptionLanguage): EduCue {
  if (sameWords(text, cue.text)) return cue;
  const issues = text.trim() ? issuesFor(text, scene, language) : voiceIssues(scene);
  return { ...changed(cue, 'person'), text, issues, status: text.trim() || issues.length ? statusOf(issues) : 'silent' };
}

export function changeLevel(cue: EduCue, level: DetailLevel, scene: EduScene, options: BuildOptions): EduCue {
  const text = cue.levels[level];
  if (level === cue.level || !text) return cue;
  const issues = issuesFor(text, scene, options.language);
  return { ...changed(cue, 'app'), level, text, ...timing(scene, text, options), issues, status: statusOf(issues) };
}

export function levelsDiffer(cue: EduCue): boolean {
  return new Set(DETAIL_LEVELS.map((l) => cue.levels[l])).size > 1;
}

const round = (n: number) => Math.round(n * 100) / 100;
