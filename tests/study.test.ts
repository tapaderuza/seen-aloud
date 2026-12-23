import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import type { EduTrack } from '../src/edu/types';
import { caught, configFrom, erase, GROUPS, linkFor, newId, newSession, plant, PLANTED, quality, rightAnswers, store, stored, toCsv, type Clip, type ComprehensionPart, type Material, type Session, type TeacherPart } from '../src/study/session';

const read = <T>(f: string) => JSON.parse(readFileSync(`public/study/${f}.json`, 'utf8')) as T;
const materials = { a: read<Material>('a'), b: read<Material>('b') };
const tracks = { a: read<{ track: EduTrack }>('a-track').track, b: read<{ track: EduTrack }>('b-track').track };
const clips: Clip[] = ['a', 'b'];

describe('the plan of the evaluation', () => {
  it('gives each person both lectures and both conditions, and balances lecture and order', () => {
    for (const [x, y] of GROUPS) {
      expect(x.clip).not.toBe(y.clip);
      expect(x.condition).not.toBe(y.condition);
    }
    for (const i of [0, 1]) {
      expect(GROUPS.filter((g) => g[i].clip === 'a')).toHaveLength(2);
      expect(GROUPS.filter((g) => g[i].condition === 'with')).toHaveLength(2);
    }
    expect(new Set(GROUPS.map((g) => JSON.stringify(g))).size).toBe(4);
  });

  it('opens only with a complete link', () => {
    const c = { kind: 'teacher' as const, lead: 'Ana & Co', contact: 'x@example.org', reviewed: '2027-01-20', group: 3 };
    expect(configFrom(linkFor(c).split('?')[1])).toEqual(c);
    expect(configFrom('estudio=comprension')).toBeNull();
    expect(configFrom('estudio=comprension&responsable=A&contacto=b')).toBeNull();
    expect(configFrom('estudio=otro&responsable=A&contacto=b&revisado=2027-01-20')).toBeNull();
    expect(configFrom('estudio=comprension&responsable=A&contacto=b&revisado=2027-01-20&grupo=9')?.group).toBeNull();
  });

  it('marks a trial run, and uses ids that say nothing', () => {
    expect(newSession('teacher', null).rehearsal).toBe(true);
    expect(newSession('teacher', configFrom('estudio=docente&responsable=A&contacto=b&revisado=2027-01-20')).rehearsal).toBe(false);
    const ids = new Set(Array.from({ length: 200 }, newId));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(/^[A-HJKMNP-Z2-9]{8}$/u);
  });
});

describe('the two lectures', () => {
  it('ask the same number of things, and each answer is an option', () => {
    for (const c of clips) {
      const q = materials[c].questions;
      expect(q.filter((x) => x.about === 'screen')).toHaveLength(5);
      expect(q.filter((x) => x.about === 'voice')).toHaveLength(2);
      for (const x of q) expect(x.options[x.right]).toBeTruthy();
      expect(tracks[c].scenes).toHaveLength(5);
    }
    expect(Math.abs(materials.a.seconds - materials.b.seconds)).toBeLessThan(5);
  });

  it('answer about the screen nothing that the voice says', () => {
    for (const c of clips) {
      const captions = readFileSync(`public/study/${c}.vtt`, 'utf8').toLowerCase();
      for (const q of materials[c].questions.filter((x) => x.about === 'screen')) expect(captions.split(/[^\p{L}\p{N}]+/u)).not.toContain(q.options[q.right].toLowerCase().replace(/^el /u, ''));
    }
  });

  it('have descriptions that complete every moment', () => {
    for (const c of clips) {
      const lines = tracks[c].cues.map((x) => ({ start: x.start, text: x.text }));
      expect(quality(lines, materials[c], tracks[c])).toEqual({ momentsComplete: 5, moments: 5, momentsUnclear: 0, strangeFigures: 0 });
    }
  });
});

describe('the teacher', () => {
  it('gets two false statements, which count as caught only when the right thing is said', () => {
    for (const c of clips) {
      const bad = plant(tracks[c], c);
      const texts = bad.cues.map((x) => x.text);
      expect(texts.filter((x, i) => x !== tracks[c].cues[i].text)).toHaveLength(PLANTED[c].length);
      expect(caught(texts, c)).toBe(0);
      expect(caught(tracks[c].cues.map((x) => x.text), c)).toBe(2);
      expect(caught(texts.map(() => null), c)).toBe(0);
      expect(caught(texts.map(() => 'Aquí hay un gráfico.'), c)).toBe(0);
      expect(bad.cues.every((x) => !Object.values(x.levels).some((l) => PLANTED[c].some((p) => l.includes(p.from))))).toBe(true);
    }
  });

  it('may write the figures in words, and a figure from nowhere is counted', () => {
    const q = quality([{ start: 5, text: 'Lo que más gasta es el inodoro, cuarenta y cinco litros.' }, { start: 30, text: 'Baja de 128 a 96 litros, y ahorra 77 euros.' }], materials.a, tracks.a);
    expect(q).toEqual({ momentsComplete: 2, moments: 5, momentsUnclear: 0, strangeFigures: 1 });
  });
});

const part = (over: Partial<ComprehensionPart> = {}): ComprehensionPart => ({ clip: 'a', condition: 'with', playedSeconds: 60, heardToEnd: true, pauses: 1, repeats: 0, questionSeconds: 40, answers: { v1: 1, v2: 2, v3: null, v4: 0, v5: 3, h1: 1, h2: 0 }, effort: 3, ...over });

describe('results', () => {
  beforeEach(() => localStorage.clear());
  const session = (over: Partial<Session> = {}): Session => ({ ...newSession('comprehension', null, 'covered'), parts: [part(), part({ clip: 'b', condition: 'without' })], opinions: { utilidad: 4, comentarios: '=1+1, "raro"\nsí' }, finished: true, ...over });

  it('counts screen and voice apart', () => {
    expect(rightAnswers(part(), materials.a, 'screen')).toEqual({ right: 3, of: 5 });
    expect(rightAnswers(part(), materials.a, 'voice')).toEqual({ right: 1, of: 2 });
  });

  it('exports one row per lecture, and a comment cannot become a formula', () => {
    const csv = toCsv([session()], 'comprehension', materials);
    const [head] = csv.split('\r\n');
    expect(head.split(',')).toContain('aciertos_pantalla');
    expect(csv.match(/\r\n/gu)).toHaveLength(3);
    expect(csv).toContain(`"'=1+1, ""raro""\nsí"`);
    expect(csv).toContain(',tapada,');
    expect(toCsv([session()], 'teacher', materials).split('\r\n')).toHaveLength(2);
  });

  it('exports the teacher’s two ways of working', () => {
    const t: TeacherPart = { clip: 'a', condition: 'with', activeSeconds: 90, totalSeconds: 120, lines: [], unchanged: 3, changed: 2, leftOut: 0, undecided: 0, planted: 2, plantedCaught: 1, scoring: 2, outcomes: ['corrected', 'omitted'], momentsComplete: 4, momentsUnclear: 1, moments: 5, strangeFigures: 0, ease: 4, satisfaction: 4 };
    const csv = toCsv([{ ...session(), kind: 'teacher', parts: [t, { ...t, condition: 'without', planted: null, plantedCaught: null, outcomes: null }] }], 'teacher', materials);
    expect(csv).toContain('propuesta,90,120,0,3,2,0,0,2,2,1,0,0,1,0,0,4,1,5,0,4,4,,');
    expect(csv).toContain('a mano,90,120,0,3,2,0,0,2,,,,,,,,4,1,5,0,4,4,,');
  });

  it('is kept once per person and erased on request, one or all', () => {
    const [x, y] = [session(), session()];
    store(x);
    store({ ...x, group: 2 });
    store(y);
    expect(stored().map((s) => s.id)).toEqual([x.id, y.id]);
    erase(x.id);
    expect(stored().map((s) => s.id)).toEqual([y.id]);
    erase();
    expect(localStorage.length).toBe(0);
  });
});
