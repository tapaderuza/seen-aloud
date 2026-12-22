import { describe, expect, it } from 'vitest';
import { buildCues, buildScenes, type BuildOptions } from '../src/edu/build';
import { checkRelations } from '../src/edu/claims';
import { approve, approvedText, approveLonger, evidenceOf, publishable, stateOf } from '../src/edu/review';
import type { EduScene, EduTrack, Fact, FrameReading } from '../src/edu/types';
import { finalCues, parseProject, serializeProject } from '../src/export/project';

const box = (x: number, y: number) => ({ x0: x, y0: y, x1: x + 80, y1: y + 30 });
const value = (id: string, series: string, label: string, n: number, x: number): Fact => ({ id, kind: 'value', series, label, quantities: [{ value: n, unit: '%', raw: `${n} %` }], boxes: [box(x, 300)], doubts: [] });
const options: BuildOptions = { language: 'es', level: 'academic', captions: [], gaps: [{ start: 0, end: 60 }], wordsPerSecond: 2.6 };
const reading: FrameReading = { width: 1280, height: 720, shapes: [], unread: [], flatness: 0.9, phrases: [{ text: 'Precisión', conf: 95, box: box(80, 40) }] };
const scene = (): EduScene => ({
  id: 's1', index: 0, start: 0, end: 20, keyframeTime: 10, kind: 'chart', kindReasons: ['bars'], producers: ['pixels'], reading: structuredClone(reading),
  gap: { hasTranscript: true, said: 'Como veis', pointers: [], status: { 'v-1': 'unspoken' } },
  facts: [value('v-1', 'Prueba', 'Lineal', 43, 100), value('v-2', 'Prueba', 'Red', 78, 300), value('v-3', 'Entrenamiento', 'Lineal', 18, 500), value('v-4', 'Entrenamiento', 'Red', 91, 700)],
});
const text = 'En Prueba, Lineal 43 % y Red 78 %. En Entrenamiento, Lineal 18 % y Red 91 %.';
const approved = (s: EduScene) => approve({ sceneId: 's1', start: 5, end: 9, extended: true, level: 'academic', levels: { essential: text, detailed: text, academic: text, extended: `${text} Más.` }, text, status: 'supported', issues: [], review: 'pending' }, s);

describe('an approval holds for one exact piece of evidence', () => {
  it('stops counting when the names of the series are swapped (the case of the second audit)', () => {
    const s = scene();
    const cue = approved(s);
    expect(publishable(cue, s)).toBe(true);
    const swapped = scene();
    swapped.facts.forEach((f) => (f.series = f.series === 'Prueba' ? 'Entrenamiento' : 'Prueba'));
    expect(checkRelations(text, swapped.facts, 'es').length).toBeGreaterThan(0);
    expect(publishable(cue, swapped)).toBe(false);
    expect(stateOf(cue, swapped)).toBe('outdated');
  });

  const changes: Array<[string, (s: EduScene) => void]> = [
    ['a label', (s) => (s.facts[0].label = 'Logística')],
    ['a value', (s) => (s.facts[0].quantities[0].value = 44)],
    ['a unit', (s) => (s.facts[0].quantities[0].unit = 'kg')],
    ['a sign', (s) => (s.facts[0].quantities[0].value = -43)],
    ['the order of the facts', (s) => s.facts.reverse()],
    ['the row or column of a cell', (s) => (s.facts[0].id = 'v-9')],
    ['the place on the screen', (s) => (s.facts[0].boxes = [box(900, 300)])],
    ['the operation of a derived fact', (s) => (s.facts[0].from = { facts: ['v-1', 'v-2'], operation: 'difference' })],
    ['how many times larger', (s) => (s.facts[0].times = { factor: 2, larger: 'Red', smaller: 'Lineal' })],
    ['a new doubt', (s) => s.facts[0].doubts.push('low-ocr')],
    ['the moment', (s) => (s.keyframeTime = 11)],
    ['the kind of content', (s) => (s.kind = 'table')],
    ['words on the screen that are no fact', (s) => (s.reading.phrases[0].text = 'Error')],
    ['a bar that nobody printed a figure for', (s) => s.reading.shapes.push({ box: box(1000, 300), fill: 1, color: [1, 2, 3] })],
    ['the direction of an arrow', (s) => (s.reading.arrows = [{ from: box(0, 0), to: box(200, 0) }])],
    ['a photograph', (s) => (s.reading.pictures = [box(10, 10)])],
    ['the picture, with the same words on it', (s) => (s.reading.look = 'other')],
    ['an area that could not be read', (s) => s.reading.unread.push(box(10, 600))],
    ['what a model says', (s) => (s.modelVisual = 'Una persona señala')],
    ['what the teacher says about a fact', (s) => (s.gap.status['v-1'] = 'spoken')],
    ['something new that nobody could read', (s) => (s.changeUnread = true)],
    ['a field nobody has thought of yet', (s) => ((s.facts[0] as unknown as Record<string, unknown>).axis = 'log')],
  ];
  it.each(changes)('and stops with %s', (_, change) => {
    const s = scene();
    const cue = approved(s);
    const other = scene();
    change(other);
    expect(publishable(cue, other)).toBe(false);
  });

  it.each<[string, (s: EduScene) => void]>([
    ['the score of the reader', (s) => (s.reading.phrases[0].conf = 80)],
    ['a doubled space', (s) => (s.facts[0].label = ' Lineal ')],
    ['less than a pixel', (s) => (s.facts[0].boxes[0].x0 += 0.2)],
    ['a word of the teacher that changes nothing', (s) => (s.gap.said = 'Como podéis ver')],
    ['the order in which a file writes its fields', (s) => (s.facts[0] = Object.fromEntries(Object.entries(s.facts[0]).reverse()) as unknown as Fact)],
    ['a field left empty', (s) => (s.modelVisual = undefined)],
  ])('but not for %s', (_, change) => {
    const other = scene();
    change(other);
    expect(evidenceOf(other)).toBe(evidenceOf(scene()));
  });

  it('turns the arrow round', () => {
    const [a, b] = [scene(), scene()];
    a.reading.arrows = [{ from: box(0, 0), to: box(200, 0) }];
    b.reading.arrows = [{ from: box(200, 0), to: box(0, 0) }];
    expect(evidenceOf(a)).not.toBe(evidenceOf(b));
  });

  it('stops when the line is moved to another moment', () => {
    const s = scene();
    expect(publishable({ ...approved(s), start: 15 }, s)).toBe(false);
  });

  it('never speaks a longer version that is not the one approved', () => {
    const s = scene();
    const cue = approveLonger(approved(s), true);
    expect(approvedText(cue, 'extended')).toBe(`${text} Más.`);
    const rewritten = { ...cue, levels: { ...cue.levels, extended: 'Otra cosa.' } };
    expect(approvedText(rewritten, 'extended')).toBe(text);
  });
});

describe('a project that comes back', () => {
  const slide = (...lines: string[]): FrameReading => ({ ...reading, phrases: lines.map((t, i) => ({ text: t, conf: 95, box: { x0: 100, y0: 60 + i * 90, x1: 100 + t.length * 14, y1: 88 + i * 90 } })) });
  const track = (second = 'Diseño de la arquitectura'): EduTrack => {
    const scenes = buildScenes([
      { range: { start: 0, end: 20, keyframeTime: 10 }, reading: slide('Fases', 'Análisis de requisitos', 'Entrega final') },
      { range: { start: 20, end: 40, keyframeTime: 30 }, reading: slide('Partes', second, 'Pruebas de carga') },
    ], options);
    const cues = buildCues(scenes, options);
    return { format: 'seen-aloud-edu', version: 2, title: 'x', fileName: 'x.mp4', duration: 40, language: 'es', createdAt: '2026-01-01T00:00:00Z', speechFrom: 'silent', scenes, cues: cues.map((c, i) => approve(c, scenes[i])) };
  };
  it('keeps its approvals after saving and opening', () => expect(finalCues(parseProject(serializeProject(track())))).toHaveLength(2));
  it('from a version that did not keep all the evidence has to be approved again', () => {
    const old = JSON.parse(serializeProject(track()));
    old.cues.forEach((c: { approval: { evidence: string; start?: number } }) => { c.approval.evidence = '1abc'; delete c.approval.start; });
    const back = parseProject(JSON.stringify(old));
    expect(finalCues(back)).toEqual([]);
    expect(back.cues.map((c) => c.review)).toEqual(['outdated', 'outdated']);
  });
  it('with one scene analysed again keeps the approval of the others only', () => {
    const [before, after] = [track(), track('Diseño de la base de datos')];
    const mixed = { ...before, scenes: [before.scenes[0], after.scenes[1]] };
    expect(finalCues(mixed).map((c) => c.sceneId)).toEqual([before.scenes[0].id]);
    expect(finalCues({ ...before, scenes: track().scenes })).toHaveLength(2);
  });
});
