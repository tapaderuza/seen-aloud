import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildCues, buildScenes, clashes, editCue, type BuildOptions } from '../src/edu/build';
import { recheckOld, retell } from '../src/edu/recheck';
import { approve, publishable, reject, stateOf } from '../src/edu/review';
import type { EduCue, EduScene, EduTrack } from '../src/edu/types';
import { finalCues, openClashes, parseProject, pendingCount, serializeProject } from '../src/export/project';
import { issueText, setLang } from '../src/ui/i18n';
import { claimOf, screen } from '../benchmark/voice/screens.mjs';

interface Case { id: string; about: string; lang?: 'es' | 'en'; said: string[]; expect: Record<string, string> }
setLang('es');

const json = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
const range = { start: 0, end: 16, keyframeTime: 8 };
const options = (text: string, over: Partial<BuildOptions> = {}): BuildOptions => ({ language: 'es', level: 'academic', captions: text ? [{ start: 0, end: 6, text }] : [], gaps: [{ start: 6, end: 16 }], wordsPerSecond: 2.6, ...over });
const CLIPS = [
  { clip: 'a', labels: ['Ducha', 'Inodoro', 'Cocina', 'Lavadora'], values: [30, 45, 20, 15], unit: 'litros', sign: 'L' },
  { clip: 'b', labels: ['Coche', 'Autobús', 'Metro', 'Bicicleta'], values: [35, 27, 48, 22], unit: 'minutos', sign: 'min' },
];
const reading = (clip: string): EduScene['reading'] => json(`public/study/${clip}-track.json`).track.scenes[0].reading;
const tell = (clip: string, text: string, over: Partial<BuildOptions> = {}): { scene: EduScene; cue: EduCue } => {
  const o = options(text, over);
  const scenes = buildScenes([{ range, reading: structuredClone(reading(clip)) }], o);
  return { scene: scenes[0], cue: buildCues(scenes, o)[0] };
};
const permutations = <T,>(xs: T[]): T[][] => (xs.length ? xs.flatMap((x, i) => permutations(xs.filter((_, k) => k !== i)).map((p) => [x, ...p])) : [[]]);

describe('the matrix of the external audit: every order of four values over every order of four names', () => {
  it.each(CLIPS)('clip $clip: 552 false sentences warned about, each datum by its name, and 24 true ones left in peace', ({ clip, labels, values, unit, sign }) => {
    for (const p of permutations(values)) {
      for (const order of permutations([0, 1, 2, 3])) {
        const text = `${order.map((i) => `${labels[i]} ${p[i]} ${unit}`).join(', ')}.`;
        const { scene, cue } = tell(clip, text);
        const right = labels.filter((_, i) => p[i] === values[i]);
        const wrong = labels.flatMap((l, i) => (p[i] === values[i] ? [] : [`${l}: ${values[i]} ${sign} / ${p[i]} ${sign}`]));
        const facts = scene.facts.filter((f) => f.kind === 'value');
        expect(facts.filter((f) => scene.gap.status[f.id] === 'spoken').map((f) => f.label), text).toEqual(right);
        // Not any warning: the one of each datum the voice changed, with its two readings.
        expect((cue.issues.find((i) => i.code === 'voice-differs')?.items ?? []).map((x) => `${x.label}: ${x.seen} / ${x.heard}`).sort(), text).toEqual(wrong.sort());
        expect(cue.status, text).toBe(wrong.length ? 'review' : 'silent');
        if (wrong.length) expect(cue.text, text).not.toBe('');
      }
    }
  });
  it.each(CLIPS)('clip $clip: other units and figures of something else are tied to nothing', ({ clip, labels, values }) => {
    for (const text of [`${labels.map((l, i) => `${l} ${values[i]} ${clip === 'a' ? 'euros' : 'litros'}`).join(', ')}.`, `La reunión duró ${values[0]} segundos y costó ${values[1]} euros.`]) {
      const { scene, cue } = tell(clip, text);
      expect(scene.facts.filter((f) => scene.gap.status[f.id] === 'spoken')).toEqual([]);
      expect(cue.issues).toEqual([]);
      expect(cue.status).not.toBe('silent');
    }
  });
});

describe('cases written before the check existed, now a regression', () => {
  /** Drawn with figures under zero, which the reader of charts does not take yet: nothing is claimed about them. */
  const UNREAD = new Set(['s10']);
  for (const file of ['reserved', 'second']) {
    const set = json(`benchmark/voice/${file}.json`) as Record<'clear' | 'review', Case[]>;
    it.each([...set.clear, ...set.review].filter((c) => !UNREAD.has(c.id)).map((c) => [c.id, c.about, c] as const))(`${file} %s: %s`, (_, __, c) => {
      const step = 12 / c.said.length;
      const o = options('', { language: c.lang ?? 'es', captions: c.said.map((text, i) => ({ start: i * step, end: (i + 1) * step, text })), gaps: [{ start: 12.5, end: 30 }] });
      const scenes = buildScenes([{ range: { start: 0, end: 30, keyframeTime: 8 }, reading: screen(c) }], o);
      const [cue] = buildCues(scenes, o);
      expect(Object.fromEntries(Object.keys(c.expect).map((k) => [k, claimOf(scenes[0], cue, k)]))).toEqual(c.expect);
    });
  }
});

describe('the warning a teacher reads', () => {
  const crossed = 'La ducha gasta 45 litros y el inodoro 30 litros.';
  it('gives both readings of each datum, the words and the second', () => {
    const { cue } = tell('a', crossed);
    const [issue] = cue.issues;
    expect(issueText(issue)).toBe('La voz y la pantalla no coinciden. En pantalla, Ducha 30 L. En la transcripción, Ducha 45 L. En pantalla, Inodoro 45 L. En la transcripción, Inodoro 30 L. Revisa las diferencias.');
    expect(issue.items!.every((x) => x.quote === crossed && x.at === 0)).toBe(true);
    expect(cue.text).toContain('Inodoro, 45 L');
  });
  it('gives the second of the caption that says it', () => {
    const { cue } = tell('a', '', { captions: [{ start: 0, end: 3, text: 'Vamos a verlo.' }, { start: 3, end: 6, text: 'La ducha gasta 45 litros.' }] });
    expect(cue.issues[0].items).toEqual([expect.objectContaining({ label: 'Ducha', at: 3 })]);
  });
  it('does not repeat what the voice got right when only half was said', () => {
    const { cue } = tell('a', 'La ducha gasta 30 litros y el inodoro 45.');
    expect(cue.text).not.toMatch(/Ducha|Inodoro/u);
    expect(cue.text).toMatch(/Cocina, 20 L; Lavadora, 15 L/u);
    // The highest of what is left is not the highest of the chart.
    expect(cue.levels.essential).not.toMatch(/alto/u);
    expect(cue.issues).toEqual([]);
  });
  it('is about the scene and not about the words: neither another sentence nor an empty one takes it away', () => {
    const { scene, cue } = tell('a', crossed);
    for (const text of ['Un gráfico.', '']) {
      const edited = editCue(cue, text, scene, 'es');
      expect(edited.issues.map((i) => i.code)).toContain('voice-differs');
      expect(edited.status).toBe('review');
      expect(stateOf(edited, scene)).toBe('needs-review');
    }
  });
  it('comes also when an earlier scene had already told the chart, and when there is no pause to speak in', () => {
    const o = options('', { captions: [{ start: 1, end: 5, text: 'Mirad.' }, { start: 17, end: 30, text: crossed }], gaps: [] });
    const scenes = buildScenes([0, 16].map((start) => ({ range: { start, end: start + 16, keyframeTime: start + 8 }, reading: structuredClone(reading('a')) })), o);
    const cues = buildCues(scenes, o);
    expect(cues[0].issues).toEqual([]);
    expect(cues[1].issues.map((i) => i.code)).toEqual(['voice-differs']);
    expect(cues[1]).toMatchObject({ status: 'review', extended: true });
    expect(cues[1].text).toMatch(/Ducha, 30 L; Inodoro, 45 L/u);
  });
  it('stands beside the one about a PDF that differs, and hides neither', () => {
    const r = structuredClone(reading('a'));
    const value = r.phrases.find((p) => /^45/u.test(p.text))!;
    r.deck = { page: 1, corrected: 0, confirmed: 3, recovered: 0, differs: [{ seen: '45 L', written: '54 L', boxes: [value.box] }] } as unknown as NonNullable<typeof r.deck>;
    const o = options(crossed);
    const scenes = buildScenes([{ range, reading: r }], o);
    const [cue] = buildCues(scenes, o);
    expect(cue.issues.map((i) => i.code).sort()).toEqual(['deck-differs', 'voice-differs']);
  });
  it('without a transcript claims nothing', () => {
    const { scene, cue } = tell('a', '');
    expect(new Set(Object.values(scene.gap.status))).toEqual(new Set(['unknown']));
    expect(scene.gap.heard).toBeUndefined();
    expect(cue.issues).toEqual([]);
  });
});

describe('a difference stops a finished file and never a draft', () => {
  const { scene, cue } = tell('a', 'La ducha gasta 45 litros y el inodoro 30 litros.');
  const track = (cues: EduCue[], scenes = [scene]): EduTrack => ({ format: 'seen-aloud-edu', version: 2, title: 'x', fileName: 'x.mp4', duration: 16, language: 'es', createdAt: '2026-12-23T00:00:00.000Z', gaps: [{ start: 6, end: 16 }], speechFrom: 'captions', scenes, cues });
  it('until a person decides', () => {
    expect(openClashes(track([cue]))).toEqual([0]);
    expect(pendingCount(track([cue]))).toBe(1);
    expect(openClashes(track([approve(cue, scene)]))).toEqual([]);
    expect(openClashes(track([reject(cue)]))).toEqual([]);
    expect(openClashes(track([editCue(approve(cue, scene), '', scene, 'es')]))).toEqual([0]);
  });
  it('a draft keeps it, and a decision is still there when it is opened again', () => {
    expect(openClashes(parseProject(serializeProject(track([cue]))))).toEqual([0]);
    const again = parseProject(serializeProject(track([approve(cue, scene)])));
    expect(finalCues(again)).toHaveLength(1);
    expect(again.cues[0].approval!.warnings).toEqual(['voice-differs']);
  });
  it('a new transcript takes back only the approvals it touches', () => {
    const captions = [{ start: 0, end: 6, text: 'La ducha gasta 30 litros y el inodoro 45 litros.' }, { start: 17, end: 22, text: 'El metro tarda 48 minutos.' }];
    const o = options('', { captions });
    const scenes = buildScenes([{ range, reading: structuredClone(reading('a')) }, { range: { start: 16, end: 32, keyframeTime: 24 }, reading: structuredClone(reading('b')) }], o);
    const done = { ...track(buildCues(scenes, o).map((c, i) => approve(c, scenes[i])), scenes), duration: 32 };
    expect(finalCues(done)).toHaveLength(2);
    // Another way of saying the same thing leaves both as they were.
    expect(finalCues(retell(done, [{ ...captions[0], text: 'El inodoro, 45 litros; la ducha, 30.' }, captions[1]], o))).toHaveLength(2);
    const now = retell(done, [{ ...captions[0], text: 'La ducha gasta 30 litros.' }, captions[1]], o);
    expect(now.cues.map((c) => c.review)).toEqual(['outdated', 'approved']);
    expect(now.cues[0].text).toMatch(/Inodoro, 45 L/u);
    expect(publishable(now.cues[1], now.scenes[1])).toBe(true);
  });
  it('a project saved when any number counted as said shows what it was hiding', () => {
    const { heard: _, ...gap } = scene.gap;
    const old: EduScene = { ...scene, gap: { ...gap, status: Object.fromEntries(scene.facts.map((f) => [f.id, f.kind === 'value' ? 'spoken' as const : 'unspoken' as const])) } };
    const silent: EduCue = { ...cue, text: '', levels: { essential: '', detailed: '', academic: '', extended: '' }, issues: [], status: 'silent', silentReason: 'already-spoken' };
    const opened = recheckOld(track([silent], [old]), options(''));
    expect(opened.cues[0].status).toBe('review');
    expect(clashes(opened.scenes[0])).toHaveLength(2);
    expect(openClashes(opened)).toEqual([0]);
    // Nothing to add: the same project, with its approvals.
    const fine = track([silent], [{ ...old, gap: { ...old.gap, said: 'Ducha 30 litros, inodoro 45 litros.' } }]);
    expect(recheckOld(fine, options(''))).toBe(fine);
  });
});
