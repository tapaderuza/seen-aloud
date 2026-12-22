import { describe, expect, it } from 'vitest';
import { buildCues, buildScenes, changeLevel, editCue, type BuildOptions } from '../src/edu/build';
import { Effort } from '../src/edu/effort';
import { approve, approvedText, approveLonger, publishable, reject, stateOf, withdraw } from '../src/edu/review';
import type { EduCue, EduTrack, FrameReading, HumanReview } from '../src/edu/types';
import { finalCues, parseProject, pendingCount, serializeProject, toCues } from '../src/export/project';
import { audible, lineFor } from '../src/player/lecture';

const phrase = (text: string, x: number, y: number, h = 26) => ({ text, conf: 95, box: { x0: x, y0: y, x1: x + text.length * h * 0.5, y1: y + h } });
const slide = (...lines: string[]): FrameReading => ({ width: 1280, height: 720, shapes: [], unread: [], flatness: 0.9, phrases: lines.map((l, i) => phrase(l, 100, 60 + i * 90, i ? 28 : 44)) });
const bars = (after: string): FrameReading => ({
  width: 1280, height: 720, unread: [], flatness: 0.9,
  phrases: [phrase('Precisión del modelo', 80, 50, 44), phrase('62 %', 330, 300), phrase(after, 830, 184), phrase('Antes', 325, 600), phrase('Después', 815, 600)],
  shapes: [{ box: { x0: 300, y0: 332, x1: 420, y1: 580 }, fill: 1, color: [40, 90, 180] }, { box: { x0: 800, y0: 216, x1: 920, y1: 580 }, fill: 1, color: [40, 90, 180] }],
});
const options: BuildOptions = { language: 'es', level: 'academic', captions: [], gaps: [{ start: 0, end: 60 }], wordsPerSecond: 2.6 };
const track = (): EduTrack => {
  const scenes = buildScenes([
    { range: { start: 0, end: 20, keyframeTime: 10 }, reading: bars('91 %') },
    { range: { start: 20, end: 40, keyframeTime: 30 }, reading: slide('Fases', 'Análisis de requisitos', 'Diseño de la arquitectura') },
    { range: { start: 40, end: 60, keyframeTime: 50 }, reading: bars('19 %') },
  ], options);
  return { format: 'seen-aloud-edu', version: 2, title: 'x', fileName: 'x.mp4', duration: 60, language: 'es', createdAt: '2026-01-01T00:00:00Z', speechFrom: 'silent', scenes, cues: buildCues(scenes, options) };
};
const edit = (t: EduTrack, i: number, text: string) => (t.cues[i] = editCue(t.cues[i], text, t.scenes[i], 'es'));

describe('nothing is approved by accident', () => {
  it('lines start waiting, whatever the checks say', () => {
    const t = track();
    expect(t.cues.map((c, i) => stateOf(c, t.scenes[i]))).toEqual(['draft', 'draft', 'needs-review']);
    expect(finalCues(t)).toEqual([]);
    expect(pendingCount(t)).toBe(3);
  });
  it('a space, a word or a perfect rewrite is an edit, not an approval', () => {
    for (const text of ['Gráfico de barras. ', 'La precisión sube del 62 % al 91 %.', 'Otra cosa sin cifras.']) {
      const t = track();
      edit(t, 0, `${t.cues[0].text} `);
      expect(finalCues(t)).toEqual([]);
      edit(t, 0, text);
      expect(finalCues(t), text).toEqual([]);
      expect(stateOf(t.cues[0], t.scenes[0])).toMatch(/edited|needs-review/u);
    }
  });
  it('no order of actions reaches an export unless the last one is an approval of that text', () => {
    // Every sequence of four actions on a line, checked against the rule written the short way.
    const actions = ['approve', 'edit', 'level', 'reject', 'withdraw', 'save'] as const;
    let run = 0;
    const walk = (t: EduTrack, approvedAs: string | null, depth: number) => {
      const c = t.cues[0];
      expect(finalCues(t).map((x) => x.text)).toEqual(approvedAs === null ? [] : [approvedAs]);
      if (c.review === 'pending') expect(finalCues(t)).toEqual([]);
      if (!depth) return void run++;
      for (const a of actions) {
        const n = { ...t, cues: [...t.cues] };
        let as = approvedAs;
        if (a === 'approve') { n.cues[0] = approve(c, t.scenes[0]); as = c.text; }
        if (a === 'edit') { n.cues[0] = editCue(c, `${c.text} Fin ${depth}.`, t.scenes[0], 'es'); as = null; }
        if (a === 'level') { n.cues[0] = changeLevel(c, c.level === 'extended' ? 'essential' : 'extended', t.scenes[0], options); as = null; }
        if (a === 'reject') { n.cues[0] = reject(c); as = null; }
        if (a === 'withdraw') { n.cues[0] = withdraw(c); as = null; }
        walk(a === 'save' ? parseProject(serializeProject(n)) : n, as, depth - 1);
      }
    };
    walk(track(), null, 4);
    expect(run).toBe(6 ** 4);
  });
});

describe('an approval stops counting', () => {
  const approved = () => {
    const t = track();
    t.cues = t.cues.map((c, i) => approve(c, t.scenes[i]));
    expect(finalCues(t)).toHaveLength(3);
    return t;
  };
  it('when the words change, but not for a space nobody hears', () => {
    const t = approved();
    edit(t, 1, `${t.cues[1].text}  `);
    expect(finalCues(t)).toHaveLength(3);
    edit(t, 1, t.cues[1].text.replace('requisitos', 'riesgos'));
    expect(stateOf(t.cues[1], t.scenes[1])).toBe('outdated');
    expect(finalCues(t)).toHaveLength(2);
    // Writing the old words again does not bring it back.
    edit(t, 1, track().cues[1].text);
    expect(finalCues(t)).toHaveLength(2);
  });
  it('when the level of detail changes, also back and forth', () => {
    const t = approved();
    t.cues[0] = changeLevel(t.cues[0], 'essential', t.scenes[0], options);
    expect(stateOf(t.cues[0], t.scenes[0])).toBe('outdated');
    t.cues[0] = changeLevel(t.cues[0], 'academic', t.scenes[0], options);
    expect(publishable(t.cues[0], t.scenes[0])).toBe(false);
  });
  it('when the picture is read again and says something else', () => {
    const t = approved();
    const [again] = buildScenes([{ range: { start: 0, end: 20, keyframeTime: 10 }, reading: bars('95 %') }], options);
    t.scenes[0] = again;
    expect(stateOf(t.cues[0], again)).toBe('outdated');
    expect(finalCues(t)).toHaveLength(2);
    // The same reading once more keeps it.
    [t.scenes[0]] = buildScenes([{ range: { start: 0, end: 20, keyframeTime: 10 }, reading: bars('91 %') }], options);
    expect(finalCues(t)).toHaveLength(3);
  });
});

describe('opening a project', () => {
  const open = (change: (t: EduTrack) => void) => {
    const t = track();
    change(t);
    return parseProject(serializeProject(t));
  };
  it('never turns what was waiting into approved', () => {
    for (const review of ['pending', 'edited', 'approved', 'outdated', 'APPROVED', 'yes', null] as HumanReview[]) {
      expect(finalCues(open((t) => (t.cues[0] = { ...t.cues[0], review }))), String(review)).toEqual([]);
    }
  });
  it('keeps a real approval and drops one whose text was changed in the file', () => {
    expect(finalCues(open((t) => (t.cues[0] = approve(t.cues[0], t.scenes[0]))))).toHaveLength(1);
    const forged = open((t) => (t.cues[0] = { ...approve(t.cues[0], t.scenes[0]), text: 'La precisión baja.' }));
    expect(stateOf(forged.cues[0], forged.scenes[0])).toBe('outdated');
  });
  it('a project of the first version is reviewed again', () => {
    const t = track();
    const old = JSON.stringify({ ...t, version: 1, cues: t.cues.map((c, i) => ({ ...c, review: ['approved', 'edited', 'pending'][i] })) });
    expect(finalCues(parseProject(old))).toEqual([]);
    expect(parseProject(old).version).toBe(2);
  });
});

describe('what a student hears', () => {
  it('is only what was approved, at any level of detail', () => {
    const t = track();
    t.cues[0] = approve(t.cues[0], t.scenes[0]);
    const [line] = audible(t, false);
    t.cues[0].levels.extended = 'Versión larga que nadie ha leído.';
    expect(audible(t, false)).toHaveLength(1);
    expect(lineFor(line, 'extended')).toBe(line.text);
    t.cues[0] = approveLonger(t.cues[0], true);
    expect(lineFor(t.cues[0], 'extended')).toBe('Versión larga que nadie ha leído.');
    expect(approvedText(approveLonger(t.cues[0], false), 'extended')).toBe(line.text);
  });
  it('the exported track says who wrote each line', () => {
    const t = track();
    edit(t, 1, 'Dos fases: análisis y diseño.');
    t.cues = t.cues.map((c, i) => approve(c, t.scenes[i]));
    expect(toCues(t).map((c) => c.source)).toEqual(['on_device', 'manual', 'on_device']);
  });
  it('remembers the warnings that were there', () => {
    const t = track();
    const c: EduCue = approve(t.cues[2], t.scenes[2]);
    expect(c.approval?.warnings).toContain('geometry-mismatch');
  });
});

describe('time spent', () => {
  it('counts work and leaves out breaks', () => {
    let now = 0;
    const e = new Effort(() => now);
    e.touch();
    now = 10_000; e.touch('1');
    now = 15_000; e.touch('1');
    now = 600_000; e.touch();
    now = 604_000; e.touch();
    expect(e.report(60)).toMatchObject({ reviewSeconds: 19, editSeconds: 15, editedLines: 1, reviewSecondsPerVideoMinute: 19 });
  });
});
