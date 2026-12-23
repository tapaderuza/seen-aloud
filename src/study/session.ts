import { NOTICES, type EduCue, type EduTrack, type Issue } from '../edu/types';
import { compareWithSpeech } from '../edu/gap';
import { numbersSaid, sameNumber } from '../edu/numbers';
import { figureOutcome, names, orderOutcome, SCORING, sequence, type FigureKey, type Outcome } from './score';

/**
 * The two evaluations: how well a lecture is understood with and without description, and what it takes a
 * teacher to describe one by hand or from the app's proposal. Everything stays in this browser until the
 * person downloads it. No name, contact, diagnosis or age is asked for, so none can be kept.
 */
export type StudyKind = 'comprehension' | 'teacher';
export type Clip = 'a' | 'b';
/** `with`: descriptions, or the app's proposal. `without`: the plain lecture, or an empty page. */
export type Condition = 'with' | 'without';
export interface Turn { clip: Clip; condition: Condition }

/** Four groups, so that neither the lecture nor the order is mistaken for the effect. */
export const GROUPS: readonly [Turn, Turn][] = [
  [{ clip: 'a', condition: 'with' }, { clip: 'b', condition: 'without' }],
  [{ clip: 'a', condition: 'without' }, { clip: 'b', condition: 'with' }],
  [{ clip: 'b', condition: 'with' }, { clip: 'a', condition: 'without' }],
  [{ clip: 'b', condition: 'without' }, { clip: 'a', condition: 'with' }],
];

export interface Question { id: string; about: 'screen' | 'voice'; ask: string; options: string[]; right: number }
export interface Material { id: string; title: string; seconds: number; moments: number[]; needs: string[][]; questions: Question[] }

export interface ComprehensionPart extends Turn {
  playedSeconds: number;
  heardToEnd: boolean;
  pauses: number;
  repeats: number;
  questionSeconds: number;
  /** Position of the option chosen, or null for "I don't know". */
  answers: Record<string, number | null>;
  effort: number | null;
}

export interface TeacherPart extends Turn {
  activeSeconds: number;
  totalSeconds: number;
  lines: Array<{ start: number; text: string }>;
  unchanged: number;
  changed: number;
  leftOut: number;
  undecided: number;
  /** How the next figures were counted. Without it, the first way: see `counted`. The two are never put together. */
  scoring?: typeof SCORING;
  /** Mistakes put into the proposal on purpose, and how many were put right. Null when working by hand. */
  planted: number | null;
  plantedCaught: number | null;
  /** What became of each of them, in the order of PLANTED. */
  outcomes?: Outcome[] | null;
  /** Moments whose words allow two readings: a person has to say. They are not counted as complete. */
  momentsUnclear?: number;
  momentsComplete: number;
  moments: number;
  strangeFigures: number;
  ease: number | null;
  satisfaction: number | null;
}

export interface Session {
  format: 'seen-aloud-study';
  version: 1;
  id: string;
  kind: StudyKind;
  /** A trial run is never data. */
  rehearsal: boolean;
  date: string;
  consentText: string;
  group: number;
  /** Whether the picture was seen, chosen by the person; nothing about why. */
  picture: 'covered' | 'shown';
  parts: Array<ComprehensionPart | TeacherPart>;
  opinions: Record<string, number | string | null>;
  finished: boolean;
}

export interface Config { kind: StudyKind; lead: string; contact: string; reviewed: string; group: number | null }

/** An evaluation opens only with the link of whoever runs it. The link holds no data about the participant. */
export function configFrom(query: string): Config | null {
  const q = new URLSearchParams(query);
  const kind = { comprension: 'comprehension', docente: 'teacher' }[q.get('estudio') ?? ''] as StudyKind | undefined;
  const lead = q.get('responsable')?.trim().slice(0, 120) ?? '';
  const contact = q.get('contacto')?.trim().slice(0, 120) ?? '';
  const reviewed = q.get('revisado') ?? '';
  if (!kind || !lead || !contact || !/^\d{4}-\d{2}-\d{2}$/u.test(reviewed)) return null;
  const group = Number(q.get('grupo'));
  return { kind, lead, contact, reviewed, group: Number.isInteger(group) && group >= 1 && group <= 4 ? group : null };
}

export function linkFor(c: Config): string {
  const q = new URLSearchParams({ estudio: c.kind === 'teacher' ? 'docente' : 'comprension', responsable: c.lead, contacto: c.contact, revisado: c.reviewed });
  if (c.group) q.set('grupo', String(c.group));
  return `#/evaluar?${q}`;
}

/** Without look-alikes (0 and O, 1 and I), because it may have to be read aloud. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const random = (n: number) => {
  // Values past the last whole multiple would make some results likelier than others.
  const top = 256 - (256 % n);
  const b = new Uint8Array(1);
  do crypto.getRandomValues(b); while (b[0] >= top);
  return b[0] % n;
};
export const newId = () => Array.from({ length: 8 }, () => LETTERS[random(LETTERS.length)]).join('');

export function newSession(kind: StudyKind, config: Config | null, picture: Session['picture'] = 'shown'): Session {
  return { format: 'seen-aloud-study', version: 1, id: newId(), kind, rehearsal: !config, date: new Date().toISOString().slice(0, 10), consentText: config?.reviewed ?? '', group: config?.group ?? random(4) + 1, picture, parts: [], opinions: {}, finished: false };
}

// -------------------------------------------------------------------- results

export function rightAnswers(part: ComprehensionPart, material: Material, about: Question['about']): { right: number; of: number } {
  const asked = material.questions.filter((q) => q.about === about);
  return { right: asked.filter((q) => part.answers[q.id] === q.right).length, of: asked.length };
}

export const isTeacherPart = (p: ComprehensionPart | TeacherPart): p is TeacherPart => 'activeSeconds' in p;

/**
 * The part of quality that can be counted: which moments give every datum of the key, each to what it belongs to and
 * the steps in their order, and which figures are nowhere on the slide. It does not say whether the sentence is good:
 * that needs a person who does not know how it was made.
 */
export function quality(lines: ReadonlyArray<{ start: number; text: string }>, material: Material, track: EduTrack): { momentsComplete: number; moments: number; momentsUnclear: number; strangeFigures: number } {
  let momentsComplete = 0;
  let momentsUnclear = 0;
  let strangeFigures = 0;
  material.moments.forEach((from, i) => {
    const to = material.moments[i + 1] ?? Infinity;
    const text = lines.filter((l) => l.start >= from && l.start < to).map((l) => l.text).join(' ');
    const said = numbersSaid(text, 'es');
    const needs = material.needs[i];
    const has = (need: string) => (/^\d+$/u.test(need) ? said.some((n) => sameNumber(n, Number(need))) : names(text, need));
    const scene = track.scenes[i];
    if (text && needs.every(has)) {
      const steps = scene?.facts.filter((f) => f.id.startsWith('box-')).map((f) => f.label) ?? [];
      const order = steps.length > 1 && needs.every((n) => steps.includes(n)) ? sequence(text, steps) : 'right';
      // Every word may be there and still "shower 45, toilet 30" be false.
      const false_ = scene ? (compareWithSpeech(scene.facts, text, true, 'es').heard ?? []).some((x) => x.verdict === 'differs') : false;
      if (order === 'right' && !false_) momentsComplete++;
      else if (order === 'unclear' && !false_) momentsUnclear++;
    }
    const known = numbersSaid(`${track.cues[i]?.text ?? ''} ${scene?.reading.phrases.map((p) => p.text).join(' ') ?? ''}`, 'es');
    const base = [...known];
    for (const a of base) for (const b of base) known.push(Math.abs(a - b), a + b);
    known.push(...Array.from({ length: 6 }, (_, k) => k)); // counting and "one of them" are not figures of the slide
    strangeFigures += said.filter((n) => !known.some((k) => sameNumber(k, n))).length;
  });
  return { momentsComplete, moments: material.moments.length, momentsUnclear, strangeFigures };
}

interface Mistake { scene: number; from: string; to: string; figure?: FigureKey; order?: { steps: string[]; pair: [string, string] } }

/** Two false statements per lecture that the app does not point out, to see whether the proposal is read before it is approved. */
export const PLANTED: Record<Clip, Mistake[]> = {
  a: [
    { scene: 0, from: 'Inodoro, 45 L', to: 'Inodoro, 35 L', figure: { chart: [['Ducha', 30], ['Inodoro', 45], ['Cocina', 20], ['Lavadora', 15]], unit: 'L', label: 'Inodoro', put: 35 } },
    { scene: 3, from: 'Filtro; después, Cloro', to: 'Cloro; después, Filtro', order: { steps: ['Embalse', 'Filtro', 'Cloro', 'Depósito'], pair: ['Filtro', 'Cloro'] } },
  ],
  b: [
    { scene: 0, from: 'Metro, 48 min', to: 'Metro, 38 min', figure: { chart: [['Coche', 35], ['Autobús', 27], ['Metro', 48], ['Bicicleta', 22]], unit: 'min', label: 'Metro', put: 38 } },
    { scene: 3, from: 'Escanear; después, Pedalear', to: 'Pedalear; después, Escanear', order: { steps: ['Registrarse', 'Escanear', 'Pedalear', 'Devolver'], pair: ['Escanear', 'Pedalear'] } },
  ],
};

export function plant(track: EduTrack, clip: Clip): EduTrack {
  const cues = track.cues.map((c, i): EduCue => {
    const mistake = PLANTED[clip].find((p) => p.scene === i);
    if (!mistake) return c;
    const swap = (s: string) => s.replace(mistake.from, mistake.to);
    return { ...c, text: swap(c.text), levels: { essential: swap(c.levels.essential), detailed: swap(c.levels.detailed), academic: swap(c.levels.academic), extended: swap(c.levels.extended) } };
  });
  return { ...track, cues };
}

/** What became of each planted mistake. `undecided`: scenes the person neither approved nor left out. */
export function outcomesOf(published: ReadonlyArray<string | null>, clip: Clip, undecided: ReadonlySet<number> = new Set()): Outcome[] {
  return PLANTED[clip].map((p) => {
    if (undecided.has(p.scene)) return 'pending';
    const text = published[p.scene] ?? '';
    return p.figure ? figureOutcome(text, p.figure) : orderOutcome(text, p.order!.steps, p.order!.pair);
  });
}

/** Mistakes put right, with the right datum in the published line. A line that is gone corrects nothing. */
export const caught = (published: ReadonlyArray<string | null>, clip: Clip): number => outcomesOf(published, clip).filter((o) => o === 'corrected').length;

/** During the task the app must not point at a planted mistake: that would measure the app and not the reading. */
export function withoutHints(cues: readonly EduCue[], clip: Clip, warned: (cue: EduCue, scene: number) => Issue[]): EduCue[] {
  return cues.map((c, i) => {
    const mistake = PLANTED[clip].find((p) => p.scene === i);
    if (!mistake || !c.issues.length || outcomesOf(cues.map((x) => x.text), clip)[PLANTED[clip].indexOf(mistake)] !== 'kept') return c;
    const own = new Set(warned({ ...c, text: mistakeAlone(c, mistake) }, i).map((x) => `${x.code}|${x.expected ?? ''}`));
    const issues = c.issues.filter((x) => !own.has(`${x.code}|${x.expected ?? ''}`));
    return issues.length === c.issues.length ? c : { ...c, issues, status: issues.some((x) => !NOTICES.has(x.code)) ? 'review' : 'supported' };
  });
}
/** The proposal as it was handed over, with nothing wrong in it but the planted mistake. */
const mistakeAlone = (c: EduCue, m: Mistake) => (c.levels.academic.includes(m.to) ? c.levels.academic : m.to);

/** Sessions that can be used to conclude something, and why the others cannot. */
export function counted(sessions: readonly Session[]): { use: Session[]; rehearsals: number; unfinished: number; old: number } {
  const real = sessions.filter((s) => !s.rehearsal);
  const done = real.filter((s) => s.finished);
  const use = done.filter((s) => s.parts.every((p) => !isTeacherPart(p) || p.scoring === SCORING));
  return { use, rehearsals: sessions.length - real.length, unfinished: real.length - done.length, old: done.length - use.length };
}

// -------------------------------------------------------------------- files

const COMMON = ['id', 'estudio', 'ensayo', 'fecha', 'grupo', 'pantalla', 'terminada', 'turno', 'clase', 'condicion'];
export const OPINIONS: Record<StudyKind, string[]> = {
  comprehension: ['utilidad', 'cansancio', 'voz', 'manejo', 'preferencia', 'comentarios'],
  teacher: ['preferencia', 'volveria', 'recomendaria', 'comentarios'],
};

const OUTCOMES: Array<[Outcome, string]> = [['corrected', 'corregidos'], ['kept', 'conservados'], ['wrong', 'mal_cambiados'], ['omitted', 'omitidos'], ['pending', 'pendientes'], ['unclear', 'dudosos']];

/** One row per lecture. Opinions are about the whole session, so they are repeated in both rows. */
export function toCsv(sessions: readonly Session[], kind: StudyKind, materials: Record<Clip, Material>): string {
  const own = kind === 'comprehension'
    ? ['aciertos_pantalla', 'preguntas_pantalla', 'aciertos_voz', 'preguntas_voz', 'no_lo_se', 'segundos_escuchados', 'hasta_el_final', 'pausas', 'repeticiones', 'segundos_preguntas', 'esfuerzo_1a7']
    : ['segundos_activos', 'segundos_totales', 'lineas', 'sin_cambios', 'cambiadas', 'descartadas', 'sin_decidir', 'puntuacion', 'errores_puestos', ...OUTCOMES.map(([, name]) => `errores_${name}`), 'momentos_completos', 'momentos_dudosos', 'momentos', 'cifras_ajenas_a_la_pantalla', 'facilidad_1a5', 'satisfaccion_1a5', 'v1_errores_desaparecidos', 'v1_momentos_con_las_palabras'];
  const rows = sessions.filter((s) => s.kind === kind).flatMap((s) =>
    s.parts.map((p, i) => {
      const common = [s.id, s.kind === 'teacher' ? 'docente' : 'comprension', s.rehearsal ? 'si' : 'no', s.date, s.group, s.picture === 'covered' ? 'tapada' : 'visible', s.finished ? 'si' : 'no', i + 1, p.clip.toUpperCase(), kind === 'teacher' ? (p.condition === 'with' ? 'propuesta' : 'a mano') : p.condition === 'with' ? 'con' : 'sin'];
      let mine: unknown[];
      if (isTeacherPart(p)) {
        // The first way of counting took a deleted line for a correction: its figures go in columns of their own.
        const now = p.scoring === SCORING;
        const each = OUTCOMES.map(([o]) => (now && p.outcomes ? p.outcomes.filter((x) => x === o).length : null));
        mine = [p.activeSeconds, p.totalSeconds, p.lines.length, p.unchanged, p.changed, p.leftOut, p.undecided, p.scoring ?? 1, p.planted, ...each, now ? p.momentsComplete : null, now ? p.momentsUnclear : null, p.moments, p.strangeFigures, p.ease, p.satisfaction, now ? null : p.plantedCaught, now ? null : p.momentsComplete];
      }
      else {
        const screen = rightAnswers(p, materials[p.clip], 'screen');
        const voice = rightAnswers(p, materials[p.clip], 'voice');
        mine = [screen.right, screen.of, voice.right, voice.of, Object.values(p.answers).filter((a) => a === null).length, p.playedSeconds, p.heardToEnd ? 'si' : 'no', p.pauses, p.repeats, p.questionSeconds, p.effort];
      }
      return [...common, ...mine, ...OPINIONS[kind].map((o) => s.opinions[o])];
    }),
  );
  return `${[[...COMMON, ...own, ...OPINIONS[kind]], ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  // A comment that begins like a formula must stay a comment when a spreadsheet opens the file.
  if (typeof v === 'string' && /^[=+\-@\t\r]/u.test(s)) s = `'${s}`;
  return /[",\r\n]/u.test(s) ? `"${s.replace(/"/gu, '""')}"` : s;
}

export const toJson = (sessions: readonly Session[]) => `${JSON.stringify(sessions, null, 1)}\n`;

// -------------------------------------------------------------------- kept in this browser

const KEY = 'seen-aloud-study';

export function stored(): Session[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Session[];
    return Array.isArray(list) ? list.filter((s) => s?.format === 'seen-aloud-study' && Array.isArray(s.parts)) : [];
  } catch {
    return [];
  }
}

export function store(s: Session): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify([...stored().filter((x) => x.id !== s.id), s]));
    return true;
  } catch {
    return false; // private window or no room: the person can still download at the end
  }
}

/** Without an id, everything. */
export function erase(id?: string): void {
  try {
    const rest = id ? stored().filter((s) => s.id !== id) : [];
    if (rest.length) localStorage.setItem(KEY, JSON.stringify(rest));
    else localStorage.removeItem(KEY);
  } catch {
    // nothing was kept
  }
}
