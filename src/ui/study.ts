import { issuesFor, type BuildOptions } from '../edu/build';
import { Effort } from '../edu/effort';
import { publishable } from '../edu/review';
import type { EduCue, EduTrack } from '../edu/types';
import { configFrom, counted, erase, GROUPS, isTeacherPart, linkFor, newSession, outcomesOf, plant, PLANTED, quality, rightAnswers, store, stored, toCsv, toJson, withoutHints, type Clip, type ComprehensionPart, type Config, type Material, type Question, type Session, type StudyKind, type TeacherPart, type Turn } from '../study/session';
import { SCORING, type Outcome } from '../study/score';
import { speakerFor, wakeAudio } from '../voice/speaker';
import type { View } from './app';
import { announce, clock, download, h, replace } from './dom';
import { t } from './i18n';
import { lecturePanel, type LecturePanel } from './lecturePanel';
import { reviewPanel } from './review';
import { trackFromVtt } from './student';

const OUTCOME_NAMES = (): Array<[Outcome, string]> => [
  ['corrected', t('Corregidos con el dato bueno', 'Put right with the correct datum')],
  ['kept', t('Siguen en la descripción', 'Still in the description')],
  ['wrong', t('Cambiados por otra cosa que tampoco es', 'Changed into something else that is not right')],
  ['omitted', t('Frase quitada o sin el dato', 'Sentence left out or without the datum')],
  ['pending', t('Frase sin decidir', 'Sentence not decided')],
  ['unclear', t('No está claro: lo tiene que mirar una persona', 'Not clear: a person has to look')],
];

interface Loaded { material: Material; track: EduTrack }
type Ready = Record<Clip | 'practice', Loaded>;

async function loadAll(): Promise<Ready> {
  const json = async <T>(name: string): Promise<T> => {
    const r = await fetch(`study/${name}.json`);
    if (!r.ok) throw new Error(name);
    return (await r.json()) as T;
  };
  const one = async (name: string): Promise<Loaded> => ({ material: await json<Material>(name), track: (await json<{ track: EduTrack }>(`${name}-track`)).track });
  const [practice, a, b] = await Promise.all(['practice', 'a', 'b'].map(one));
  return { practice, a, b };
}

/** How many of the sessions here can be used to conclude something, and why the others cannot. */
function tellCounted(list: readonly Session[]): string {
  const { use, rehearsals, unfinished, old } = counted(list);
  const out = [
    rehearsals && t(`${rehearsals} de ensayo`, `${rehearsals} trial run${rehearsals === 1 ? '' : 's'}`),
    unfinished && t(`${unfinished} sin terminar`, `${unfinished} not finished`),
    old && t(`${old} con la puntuación anterior`, `${old} with the earlier scoring`),
  ].filter(Boolean).join(', ');
  return `${t(`Sirven para sacar conclusiones: ${use.length}.`, `Can be used to draw conclusions: ${use.length}.`)}${out ? ` ${t('No cuentan', 'Not counted')}: ${out}.` : ''}`;
}

const round = (n: number) => Math.round(n * 10) / 10;
const minutes = (s: number) => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);

// ------------------------------------------------------------------ questions

interface Asked<T> { element: HTMLElement; value: () => T | undefined; focus: () => void }

let names = 0;
/** One question per group, read whole by a screen reader. Nothing is chosen beforehand. */
function choice(ask: string, options: Array<[value: string, name: string]>, className = ''): Asked<string> {
  const name = `q-${++names}`;
  const inputs = options.map(([value]) => h('input', { type: 'radio', name, value }));
  const element = h('fieldset', {}, h('legend', {}, ask), h('div', { className }, options.map(([, label], i) => h('label', { className: 'check' }, inputs[i], label))));
  return { element, value: () => inputs.find((i) => i.checked)?.value, focus: () => inputs[0].focus() };
}
const scale = (ask: string, top: number, low: string, high: string, from = 1): Asked<string> =>
  choice(ask, Array.from({ length: top - from + 1 }, (_, i) => [String(i + from), i === 0 ? `${from}, ${low}` : i + from === top ? `${top}, ${high}` : String(i + from)]), 'scale');
const questionField = (q: Question) => choice(q.ask, [...q.options.map((o, i): [string, string] => [String(i), o]), ['no', t('No lo sé', 'I don’t know')]]);

/** Goes on only with everything answered, and takes the person to the first gap. */
function form(items: Array<Asked<string>>, done: string, next: () => void, ...before: Array<HTMLElement | null>): HTMLElement {
  const error = h('p', { role: 'alert', className: 'error' });
  return h(
    'form',
    {
      novalidate: true,
      onsubmit: (e: Event) => {
        e.preventDefault();
        const gaps = items.filter((i) => i.value() === undefined);
        if (!gaps.length) return next();
        error.textContent = gaps.length === 1 ? t('Falta una pregunta por contestar.', 'One question is not answered.') : t(`Faltan ${gaps.length} preguntas por contestar.`, `${gaps.length} questions are not answered.`);
        gaps[0].focus();
      },
    },
    ...before,
    items.map((i) => i.element),
    error,
    h('p', { className: 'actions' }, h('button', { type: 'submit', className: 'button primary' }, done)),
  );
}

// ------------------------------------------------------------------ the page

export function studyView(): View {
  const query = location.hash.split('?')[1] ?? '';
  const config = configFrom(query);
  const element = h('div', { className: 'study' });
  let session: Session | null = null;
  let ready: Ready | null = null;
  let panel: LecturePanel | null = null;
  let part = 0;

  const drop = () => {
    panel?.destroy();
    panel = null;
  };
  /** Each step is a page of its own: one heading, read when it arrives. */
  const step = (title: string, ...content: Array<Node | null | Array<Node | null>>) => {
    // The player of this same step was just made, and stays.
    if (panel && !content.flat().some((c) => c?.contains(panel!.element))) drop();
    const heading = h('h1', { tabindex: '-1' }, title);
    const inside = session && !session.finished;
    replace(
      element,
      session?.rehearsal ? h('p', { className: 'step' }, t('Ensayo. Lo que respondas no cuenta como dato.', 'Trial run. What you answer does not count as data.')) : null,
      heading,
      ...content,
      inside ? h('div', { className: 'leave' }, h('p', {}, t('Puedes dejarlo cuando quieras, sin dar explicaciones. Se borra todo lo que hayas respondido.', 'You can stop whenever you like, without giving reasons. Everything you answered is deleted.')), h('button', { type: 'button', className: 'button', onclick: withdraw }, t('Dejarlo y borrar mis respuestas', 'Stop and delete my answers'))) : null,
    );
    scrollTo(0, 0);
    setTimeout(() => heading.isConnected && heading.focus({ preventScroll: true }), 60);
  };
  const withdraw = () => {
    if (!session) return;
    erase(session.id);
    session = null;
    step(t('Lo has dejado', 'You have stopped'), h('p', {}, t('Tus respuestas están borradas de este navegador y no se han enviado a nadie. Gracias por tu tiempo.', 'Your answers are deleted from this browser and were not sent to anyone. Thank you for your time.')), h('p', {}, h('a', { href: '#/' }, t('Ir al inicio', 'Go to the start'))));
  };
  const save = () => {
    if (session && !store(session)) announce(t('Este navegador no deja guardar. Descarga el fichero al terminar.', 'This browser does not allow saving. Download the file at the end.'));
  };

  // ---------------------------------------------------------------- entrance
  const entrance = () => {
    session = null;
    if (config) return consent(config.kind, config);
    step(
      t('Participar en una evaluación', 'Take part in an evaluation'),
      h('p', { className: 'lead' }, t('Ahora mismo no hay ninguna abierta. Cuando la haya, recibirás un enlace de la persona responsable, con su nombre y su contacto.', 'There is none open right now. When there is, you will get a link from the person in charge, with their name and contact.')),
      h('p', {}, t('Mientras tanto puedes ver cómo son por dentro. En un ensayo no se recoge ningún dato que valga.', 'In the meantime you can see what they are like. A trial run collects no data of any value.')),
      h(
        'ul',
        { className: 'entries' },
        h('li', {}, h('h2', {}, t('Entender una clase', 'Understanding a lecture')), h('p', {}, t('Para estudiantes. Dos clases de un minuto, una con descripción y otra sin ella, y unas preguntas. De 15 a 20 minutos.', 'For students. Two lectures of one minute, one with description and one without, and some questions. 15 to 20 minutes.')), h('p', {}, h('button', { type: 'button', className: 'button', onclick: () => consent('comprehension', null) }, t('Ensayar la de estudiantes', 'Try the one for students')))),
        h('li', {}, h('h2', {}, t('Describir una clase', 'Describing a lecture')), h('p', {}, t('Para docentes. Una clase descrita a mano y otra a partir de la propuesta. De 20 a 30 minutos.', 'For teachers. One lecture described by hand and another from the proposal. 20 to 30 minutes.')), h('p', {}, h('button', { type: 'button', className: 'button', onclick: () => consent('teacher', null) }, t('Ensayar la de docentes', 'Try the one for teachers')))),
      ),
      h('p', { className: 'note' }, t('Las clases y las preguntas están en español. Los datos que aparecen en ellas son inventados.', 'The lectures and the questions are in Spanish. The figures in them are made up.')),
      lead(),
    );
  };

  // ---------------------------------------------------------------- whoever runs it
  function lead(): HTMLElement {
    const kind = h('select', { id: 'lead-kind' }, h('option', { value: 'comprehension' }, t('Entender una clase (estudiantes)', 'Understanding a lecture (students)')), h('option', { value: 'teacher' }, t('Describir una clase (docentes)', 'Describing a lecture (teachers)')));
    const name = h('input', { id: 'lead-name', type: 'text', autocomplete: 'off' });
    const contact = h('input', { id: 'lead-contact', type: 'text', autocomplete: 'off' });
    const reviewed = h('input', { id: 'lead-reviewed', type: 'date', 'aria-describedby': 'lead-reviewed-help' });
    const group = h('select', { id: 'lead-group' }, h('option', { value: '' }, t('Al azar', 'At random')), GROUPS.map((_, i) => h('option', { value: i + 1 }, String(i + 1))));
    const sure = h('input', { type: 'checkbox' });
    const out = h('div', { role: 'status' });
    const error = h('p', { role: 'alert', className: 'error' });
    const field = (label: string, control: HTMLElement, help?: string) => h('div', { className: 'field' }, h('label', { for: control.id }, label), control, help ? h('p', { className: 'help', id: `${control.id}-help` }, help) : null);
    const make = () => {
      error.textContent = '';
      replace(out);
      const c = configFrom(linkFor({ kind: kind.value as StudyKind, lead: name.value, contact: contact.value, reviewed: reviewed.value, group: Number(group.value) || null }).split('?')[1]);
      if (!c || !sure.checked) {
        error.textContent = c ? t('Confirma antes que se cumplen las condiciones.', 'First confirm that the conditions are met.') : t('Faltan el nombre, el contacto o la fecha.', 'The name, the contact or the date is missing.');
        (c ? sure : !name.value.trim() ? name : !contact.value.trim() ? contact : reviewed).focus();
        return;
      }
      const link = `${location.origin}${location.pathname}${linkFor(c)}`;
      replace(out, h('p', {}, t('Enlace para participantes: ', 'Link for participants: '), h('a', { href: link }, link)), h('button', { type: 'button', className: 'button', onclick: () => void navigator.clipboard.writeText(link).then(() => announce(t('Copiado', 'Copied'))) }, t('Copiar el enlace', 'Copy the link')));
    };
    return h(
      'details',
      {},
      h('summary', {}, t('Dirijo una evaluación', 'I run an evaluation')),
      h('h2', {}, t('Abrir una evaluación', 'Open an evaluation')),
      h('p', {}, t('La evaluación solo se abre con un enlace que hagas aquí. Tu nombre y tu contacto aparecen en el consentimiento.', 'An evaluation opens only with a link made here. Your name and contact appear in the consent form.')),
      h('div', { className: 'fields' }, field(t('Evaluación', 'Evaluation'), kind), field(t('Persona responsable', 'Person in charge'), name), field(t('Contacto', 'Contact'), contact), field(t('Fecha en que se revisó el consentimiento', 'Date on which the consent form was reviewed'), reviewed, t('La revisión la hace quien responda de la protección de datos en tu institución.', 'It is reviewed by whoever answers for data protection in your institution.')), field(t('Grupo', 'Group'), group)),
      h('label', { className: 'check' }, sure, t('He consultado si hace falta aprobación ética, y quien participe puede retirarse sin consecuencias.', 'I have asked whether ethical approval is needed, and participants can withdraw without consequences.')),
      error,
      h('p', { className: 'actions' }, h('button', { type: 'button', className: 'button', onclick: make }, t('Crear el enlace', 'Create the link'))),
      out,
      keptHere(),
    );
  }

  /** What this browser holds, for a session made with the person in the same room. */
  function keptHere(): HTMLElement {
    const box = h('div', {});
    const draw = () => {
      const list = stored();
      replace(
        box,
        h('h2', {}, t('Sesiones guardadas en este navegador', 'Sessions kept in this browser')),
        list.length
          ? [
              h('p', {}, tellCounted(list)),
              h('ul', { className: 'made' }, list.map((s) => h('li', {}, h('p', {}, h('strong', {}, s.id), `, ${s.kind === 'teacher' ? t('docente', 'teacher') : t('estudiante', 'student')}, ${s.date}${s.rehearsal ? t(', ensayo', ', trial run') : ''}${s.finished ? '' : t(', sin terminar', ', not finished')}`), h('button', { type: 'button', className: 'button', 'aria-label': t(`Borrar la sesión ${s.id}`, `Delete session ${s.id}`), onclick: () => {
                erase(s.id);
                draw();
                announce(t('Sesión borrada', 'Session deleted'));
              } }, t('Borrar', 'Delete'))))),
              h('p', { className: 'actions' }, h('button', { type: 'button', className: 'button', onclick: () => void everything(list) }, t('Descargar todas (JSON y CSV)', 'Download all (JSON and CSV)')), h('button', { type: 'button', className: 'button', onclick: () => {
                if (!confirm(t('¿Borrar todas las sesiones de este navegador? No se pueden recuperar.', 'Delete all the sessions in this browser? They cannot be recovered.'))) return;
                erase();
                draw();
                announce(t('Todo borrado', 'All deleted'));
              } }, t('Borrar todas', 'Delete all'))),
            ]
          : h('p', {}, t('Ninguna.', 'None.')),
      );
    };
    draw();
    return box;
  }

  /** Trial runs never travel in the same table as the sessions that count. */
  function everything(list: Session[]) {
    const { use, rehearsals } = counted(list);
    const real = list.filter((s) => !s.rehearsal);
    if (real.length) void files(real, 'sesiones');
    if (rehearsals) void files(list.filter((s) => s.rehearsal), 'ensayos');
    return use;
  }
  async function files(list: Session[], name: string) {
    const all = ready ?? (await loadAll());
    const materials = { a: all.a.material, b: all.b.material };
    download(new Blob([toJson(list)], { type: 'application/json' }), `${name}.json`);
    for (const [kind, what] of [['comprehension', 'comprension'], ['teacher', 'docente']] as const) {
      // Excel reads accents only with this mark at the start.
      if (list.some((s) => s.kind === kind)) download(new Blob(['\uFEFF', toCsv(list, kind, materials)], { type: 'text/csv;charset=utf-8' }), `${name}-${what}.csv`);
    }
  }

  // ---------------------------------------------------------------- consent
  function consent(kind: StudyKind, c: Config | null) {
    const teacher = kind === 'teacher';
    const boxes = [t('Tengo 18 años o más.', 'I am 18 or older.'), t('He leído esto y he podido preguntar lo que quería.', 'I have read this and could ask what I wanted.'), t('Quiero participar. Sé que puedo dejarlo en cualquier momento.', 'I want to take part. I know I can stop at any time.')].map((label) => ({ label, input: h('input', { type: 'checkbox' }) }));
    const picture = teacher ? null : choice(t('¿Cómo vas a seguir las clases?', 'How will you follow the lectures?'), [['covered', t('Solo con el sonido. Tapar la imagen', 'With the sound only. Cover the picture')], ['shown', t('Con el sonido y la imagen', 'With the sound and the picture')]]);
    const error = h('p', { role: 'alert', className: 'error' });
    const start = h('button', { type: 'button', className: 'button primary', onclick: async () => {
      const gap = boxes.find((b) => !b.input.checked);
      if (gap || (picture && !picture.value())) {
        error.textContent = gap ? t('Para empezar hay que marcar las tres casillas.', 'To start, the three boxes have to be ticked.') : t('Elige cómo vas a seguir las clases.', 'Choose how you will follow the lectures.');
        gap ? gap.input.focus() : picture!.focus();
        return;
      }
      start.disabled = true;
      try {
        ready ??= await loadAll();
      } catch {
        start.disabled = false;
        error.textContent = t('Las clases no se han podido cargar. Comprueba la conexión.', 'The lectures could not be loaded. Check the connection.');
        return;
      }
      session = newSession(kind, c, (picture?.value() as Session['picture'] | undefined) ?? 'shown');
      part = 0;
      save();
      practice();
    } }, t('Empezar', 'Start'));
    const li = (es: string, en: string) => h('li', {}, t(es, en));
    step(
      teacher ? t('Describir una clase', 'Describing a lecture') : t('Entender una clase', 'Understanding a lecture'),
      h('p', { className: 'lead' }, teacher ? t('Queremos saber si revisar una propuesta cuesta menos que escribirla, y si el resultado es igual de bueno. No te evaluamos a ti.', 'We want to know whether reviewing a proposal takes less than writing it, and whether the result is as good. We are not assessing you.') : t('Queremos saber si una clase descrita se entiende mejor. Evaluamos la herramienta, no a ti: no hay buenos ni malos resultados.', 'We want to know whether a described lecture is understood better. We are assessing the tool, not you: there are no good or bad results.')),
      h('h2', {}, t('Qué vas a hacer', 'What you will do')),
      teacher
        ? h('ol', { className: 'steps' }, li('Practicar un momento.', 'Practise for a moment.'), li('Describir una clase de un minuto a mano y otra a partir de la propuesta de la aplicación. El orden sale al azar.', 'Describe a one-minute lecture by hand and another from the app’s proposal. The order is random.'), li('Dar tu opinión.', 'Give your opinion.'))
        : h('ol', { className: 'steps' }, li('Practicar con una clase muy corta.', 'Practise with a very short lecture.'), li('Escuchar dos clases de un minuto, una con descripción y otra sin ella, y contestar siete preguntas de cada una. El orden sale al azar.', 'Listen to two one-minute lectures, one with description and one without, and answer seven questions on each. The order is random.'), li('Dar tu opinión.', 'Give your opinion.')),
      h('p', {}, teacher ? t('Son de 20 a 30 minutos. La propuesta puede tener errores, como cualquier otra.', 'It takes 20 to 30 minutes. The proposal can have mistakes, like any other.') : t('Son de 15 a 20 minutos, sin límite de tiempo.', 'It takes 15 to 20 minutes, with no time limit.')),
      h('h2', {}, t('Qué pasa con tus respuestas', 'What happens with your answers')),
      h(
        'ul',
        {},
        li('Se guardan solo en este navegador, con un código al azar. No se envían a ningún sitio.', 'They are kept only in this browser, with a random code. They are not sent anywhere.'),
        li('No se te pregunta el nombre, ni la edad, ni si tienes una discapacidad.', 'You are not asked your name, your age, or whether you have a disability.'),
        teacher ? li('Se guardan tus textos, los tiempos y tus opiniones.', 'Your texts, the times and your opinions are kept.') : li('Se guardan tus respuestas, cuánto has escuchado, y si has tapado la imagen.', 'Your answers, how much you listened, and whether you covered the picture are kept.'),
        li('Al terminar decides si entregas el fichero. Si lo entregas y luego te arrepientes, da tu código y se borrará.', 'At the end you decide whether to hand over the file. If you do and change your mind later, give your code and it will be deleted.'),
        li('Participar es voluntario. Dejarlo no tiene ninguna consecuencia.', 'Taking part is voluntary. Stopping has no consequences.'),
      ),
      h('h2', {}, t('Quién responde', 'Who is responsible')),
      h('p', {}, c ? `${c.lead}. ${t('Contacto', 'Contact')}: ${c.contact}. ${t('Texto revisado el', 'Text reviewed on')} ${c.reviewed}.` : t('Esto es un ensayo: nadie recoge estos datos. En una evaluación real, aquí están el nombre y el contacto de la persona responsable.', 'This is a trial run: nobody collects this data. In a real evaluation, the name and contact of the person in charge are here.')),
      picture?.element ?? null,
      h('div', {}, boxes.map((b) => h('label', { className: 'check' }, b.input, b.label))),
      error,
      h('p', { className: 'actions' }, start, h('a', { className: 'button', href: '#/' }, t('No quiero participar', 'I do not want to take part'))),
    );
  }

  // ---------------------------------------------------------------- listening
  /** The lecture on its own: play, stop, and repeat when there is something to repeat. */
  function player(loaded: Loaded, on: boolean) {
    drop();
    const p = (panel = lecturePanel(`study/${loaded.material.id}.mp4`, () => loaded.track, { includePending: true, on }, true));
    const seen = { played: 0, end: false, pauses: 0, repeats: 0 };
    let last = 0;
    const play = h('button', { type: 'button', className: 'button primary', onclick: () => {
      wakeAudio();
      if (p.video.paused && !p.player.speaking) void p.video.play();
      else if (p.player.speaking) p.player.skip(); // a line being said can be cut short
      else {
        seen.pauses++;
        p.video.pause();
      }
    } }, t('Escuchar', 'Listen'));
    const label = () => (play.textContent = p.player.speaking ? t('Saltar esta descripción', 'Skip this description') : p.video.paused ? t('Escuchar', 'Listen') : t('Parar', 'Stop'));
    for (const e of ['play', 'pause', 'ended', 'timeupdate']) p.video.addEventListener(e, () => setTimeout(label));
    p.video.addEventListener('timeupdate', () => {
      const d = p.video.currentTime - last;
      if (d > 0 && d < 1.5) seen.played += d;
      last = p.video.currentTime;
    });
    p.video.addEventListener('ended', () => (seen.end = true));
    p.element.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.bar button')) seen.repeats++;
    });
    if (session?.picture === 'covered') p.element.classList.add('covered');
    return { element: h('div', { className: session?.picture === 'covered' ? 'covered' : '' }, h('p', { className: 'actions' }, play), p.element), seen, stop: () => p.video.pause() };
  }

  function practice() {
    if (!session || !ready) return;
    if (session.kind === 'teacher') return teacherPractice();
    const p = player(ready.practice, true);
    const q = ready.practice.material.questions[0];
    const field = questionField(q);
    const told = h('p', { role: 'status' });
    step(
      t('Primero, una prueba', 'First, a practice'),
      h('p', {}, t('Pulsa Escuchar. Oirás al profesor y, cuando haga falta, otra voz que describe la pantalla. La clase se para mientras habla.', 'Press Listen. You will hear the teacher and, when needed, another voice that describes the screen. The lecture stops while it speaks.')),
      h('p', {}, t('Puedes parar, volver atrás y repetir. Si usas un lector de pantalla y prefieres que lea él las descripciones, cámbialo en «Voz y velocidad».', 'You can stop, go back and repeat. If you use a screen reader and prefer it to read the descriptions, change it in “Voice and speed”.')),
      p.element,
      form([field], t('Empezar con la primera clase', 'Start with the first lecture'), () => {
        p.stop();
        lecture();
      }),
      told,
    );
  }

  const turnNow = (): Turn => GROUPS[session!.group - 1][part];

  function lecture() {
    if (!session || !ready) return;
    const turn = turnNow();
    const loaded = ready[turn.clip];
    const p = player(loaded, turn.condition === 'with');
    step(
      `${t('Clase', 'Lecture')} ${part + 1} ${t('de', 'of')} 2: ${loaded.material.title}`,
      h('p', {}, turn.condition === 'with' ? t('Esta lleva descripción.', 'This one has description.') : t('Esta no lleva descripción: es la clase tal como se grabó.', 'This one has no description: it is the lecture as it was recorded.')),
      h('p', {}, t('Escúchala como estudiarías de verdad, las veces que quieras. Luego no podrás volver a ella.', 'Listen as you would really study, as many times as you want. You cannot come back to it later.')),
      p.element,
      h('p', { className: 'actions' }, h('button', { type: 'button', className: 'button', onclick: () => {
        p.stop();
        questions(turn, p.seen);
      } }, t('Ya está: ir a las preguntas', 'Done: go to the questions'))),
    );
  }

  function questions(turn: Turn, seen: { played: number; end: boolean; pauses: number; repeats: number }) {
    if (!session || !ready) return;
    const from = performance.now();
    const { material } = ready[turn.clip];
    const fields = material.questions.map(questionField);
    const effort = scale(t('¿Cuánto esfuerzo te ha costado seguir esta clase?', 'How much effort did it take to follow this lecture?'), 7, t('muy poco', 'very little'), t('muchísimo', 'a great deal'));
    step(
      `${t('Preguntas sobre', 'Questions about')} «${material.title}»`,
      h('p', {}, t('Si algo no se decía o no te acuerdas, elige «No lo sé». También es una respuesta útil.', 'If something was not said or you do not remember, choose “I don’t know”. That is a useful answer too.')),
      form([...fields, effort], t('Seguir', 'Go on'), () => {
        const p: ComprehensionPart = {
          ...turn,
          playedSeconds: round(seen.played),
          heardToEnd: seen.end,
          pauses: seen.pauses,
          repeats: seen.repeats,
          questionSeconds: round((performance.now() - from) / 1000),
          answers: Object.fromEntries(material.questions.map((q, i) => [q.id, fields[i].value() === 'no' ? null : Number(fields[i].value())])),
          effort: Number(effort.value()),
        };
        session!.parts.push(p);
        save();
        part++;
        if (part < 2) lecture();
        else opinions();
      }),
    );
  }

  // ---------------------------------------------------------------- describing
  function teacherPractice() {
    step(
      t('Antes de empezar', 'Before you start'),
      h('p', { className: 'lead' }, t('Describe para alguien que oye la clase y no ve la pantalla. Cuenta lo que hace falta para seguirla y la voz no dice.', 'Describe for someone who hears the lecture and does not see the screen. Tell what is needed to follow it and the voice does not say.')),
      h('ul', {}, h('li', {}, t('A mano: paras el vídeo donde quieras, escribes y se guarda ese momento. Lo puedes cambiar después.', 'By hand: you stop the video wherever you want, write, and that moment is kept. You can change it later.')), h('li', {}, t('Con propuesta: la aplicación trae una frase por escena. La apruebas, la corriges o la descartas.', 'With a proposal: the app brings one sentence per scene. You approve it, correct it or leave it out.'))),
      h('p', {}, t('Trabaja como lo harías de verdad. Se mide el tiempo mientras haces algo; una pausa de más de medio minuto no cuenta.', 'Work as you really would. Time is measured while you are doing something; a break of more than half a minute does not count.')),
      h('p', { className: 'actions' }, h('button', { type: 'button', className: 'button primary', onclick: describe }, t('Empezar con la primera clase', 'Start with the first lecture'))),
    );
  }

  function describe() {
    if (!session || !ready) return;
    const turn = turnNow();
    const { material, track: original } = ready[turn.clip];
    const assisted = turn.condition === 'with';
    const proposal = assisted ? plant(original, turn.clip) : null;
    let track = proposal ?? ({ ...original, cues: [], scenes: [] } as EduTrack);
    const effort = new Effort();
    const from = performance.now();
    const title = `${t('Clase', 'Lecture')} ${part + 1} ${t('de', 'of')} 2: ${material.title}`;
    const src = `study/${material.id}.mp4`;
    let work: HTMLElement;
    let commit = () => {};
    let lines: () => Array<{ start: number; text: string }>;

    // Drawn first, because the player belongs to the step.
    step(title, h('p', {}, assisted ? t('Con propuesta. Revisa cada frase y decide.', 'With a proposal. Review each sentence and decide.') : t('A mano. Añade una descripción donde haga falta.', 'By hand. Add a description wherever it is needed.')));
    const p = (panel = lecturePanel(src, () => track, { includePending: true }));
    p.video.addEventListener('timeupdate', () => !p.video.paused && effort.touch()); // watching is work too

    if (assisted) {
      const build: BuildOptions = { language: 'es', level: 'academic', captions: [], gaps: track.gaps ?? [], wordsPerSecond: 2.6 };
      const review = reviewPanel({
        track: () => track,
        set: (cues: EduCue[]) => {
          track = { ...track, cues: withoutHints(cues, turn.clip, (c, i) => issuesFor(c.text, track.scenes[i], 'es')) };
          p.refresh();
        },
        frames: new Map(track.scenes.map((s) => [s.id, `study/${material.id}-${s.id}.jpg`])),
        build,
        onListen: () => p.video.pause(),
        seek: (second) => { p.video.currentTime = Math.max(0, second - 0.5); p.video.focus(); },
        onVoiceError: () => announce(t('La voz no ha podido cargarse.', 'The voice could not be loaded.')),
      });
      work = review.element;
      commit = () => review.commit();
      lines = () => track.cues.filter((c, i) => publishable(c, track.scenes[i])).map((c) => ({ start: c.start, text: c.text }));
    } else {
      const made: Array<{ time: HTMLInputElement; text: HTMLTextAreaElement; row: HTMLElement }> = [];
      const list = h('ul', { className: 'made' });
      lines = () => made.map((m) => ({ start: Number(m.time.value), text: m.text.value.trim() })).filter((l) => l.text).sort((a, b) => a.start - b.start);
      const sync = () => {
        const l = lines();
        const stamp = (s: number) => new Date(s * 1000).toISOString().slice(11, 23);
        track = l.length ? { ...trackFromVtt(`WEBVTT\n\n${l.map((x, i) => `${stamp(x.start)} --> ${stamp(Math.max(x.start + 0.5, l[i + 1]?.start ?? x.start + 0.5))}\n${x.text.replace(/\s+/gu, ' ')}\n`).join('\n')}`, material.title, 'es'), duration: original.duration } : { ...original, cues: [], scenes: [] };
        p.refresh();
      };
      const add = () => {
        p.video.pause();
        const n = ++names;
        const time = h('input', { id: `made-${n}-time`, type: 'number', min: '0', max: String(Math.ceil(material.seconds)), step: '0.1', value: p.video.currentTime.toFixed(1), oninput: sync });
        const text = h('textarea', { id: `made-${n}`, rows: 2, lang: 'es', oninput: sync });
        const row = h(
          'li',
          {},
          h('div', { className: 'field' }, h('label', { for: time.id }, t('Segundo en que se dice', 'Second at which it is said')), time),
          h('div', { className: 'field wide' }, h('label', { for: text.id }, t('Descripción', 'Description')), text),
          h('p', { className: 'actions' },
            h('button', { type: 'button', className: 'button', onclick: () => { time.value = p.video.currentTime.toFixed(1); sync(); announce(clock(p.video.currentTime)); } }, t('Poner el momento actual del vídeo', 'Use the current moment of the video')),
            h('button', { type: 'button', className: 'button', onclick: () => { wakeAudio(); void speakerFor('included', 'es').speak(text.value, { rate: 1, volume: 1 }).catch(() => undefined); } }, t('Escuchar', 'Listen')),
            h('button', { type: 'button', className: 'button', onclick: () => { made.splice(made.findIndex((m) => m.row === row), 1); row.remove(); sync(); addButton.focus(); announce(t('Descripción borrada', 'Description deleted')); } }, t('Borrar', 'Delete'))),
        );
        made.push({ time, text, row });
        list.append(row);
        text.focus();
      };
      const addButton = h('button', { type: 'button', className: 'button primary', onclick: add }, t('Añadir una descripción en este momento', 'Add a description at this moment'));
      work = h('div', {}, h('p', { className: 'actions' }, addButton), list);
    }

    const ease = scale(t('¿Te ha resultado fácil hacerlo así?', 'Was it easy to do it this way?'), 5, t('nada', 'not at all'), t('mucho', 'very'));
    const satisfaction = scale(t('¿Estás satisfecho con el resultado?', 'Are you satisfied with the result?'), 5, t('nada', 'not at all'), t('mucho', 'very'));
    const area = h('div', { oninput: () => effort.touch(), onkeydown: () => effort.touch(), onpointerdown: () => effort.touch(), onfocusin: () => effort.touch(), onwheel: () => effort.touch() }, h('h2', {}, t('La clase', 'The lecture')), p.element, assisted ? null : h('h2', {}, t('Tus descripciones', 'Your descriptions')), work);
    const finish = h('button', { type: 'button', className: 'button primary', onclick: () => {
      commit();
      p.video.pause();
      effort.touch();
      const done = lines();
      const cues = track.cues;
      const outcomes = assisted
        ? outcomesOf(cues.map((c, i) => (publishable(c, track.scenes[i]) ? c.text : null)), turn.clip, new Set(cues.flatMap((c, i) => (c.review !== 'rejected' && !publishable(c, track.scenes[i]) ? [i] : []))))
        : null;
      const result: TeacherPart = {
        ...turn,
        activeSeconds: effort.report(material.seconds).reviewSeconds,
        totalSeconds: round((performance.now() - from) / 1000),
        lines: done,
        unchanged: assisted ? cues.filter((c, i) => publishable(c, track.scenes[i]) && c.text === proposal!.cues[i].text).length : 0,
        changed: assisted ? cues.filter((c, i) => publishable(c, track.scenes[i]) && c.text !== proposal!.cues[i].text).length : done.length,
        leftOut: assisted ? cues.filter((c) => c.review === 'rejected').length : 0,
        undecided: assisted ? cues.filter((c, i) => c.review !== 'rejected' && !publishable(c, track.scenes[i])).length : 0,
        planted: assisted ? PLANTED[turn.clip].length : null,
        scoring: SCORING,
        plantedCaught: outcomes && outcomes.filter((o) => o === 'corrected').length,
        outcomes,
        ...quality(done, material, original),
        ease: null,
        satisfaction: null,
      };
      step(
        t('¿Qué tal ha ido?', 'How did it go?'),
        form([ease, satisfaction], t('Seguir', 'Go on'), () => {
          session!.parts.push({ ...result, ease: Number(ease.value()), satisfaction: Number(satisfaction.value()) });
          save();
          part++;
          if (part < 2) describe();
          else opinions();
        }),
      );
    } }, t('He terminado esta clase', 'I have finished this lecture'));
    effort.touch();
    element.querySelector('.leave')!.before(area, h('p', { className: 'actions' }, finish));
  }

  // ---------------------------------------------------------------- opinions and end
  function opinions() {
    if (!session) return;
    const teacher = session.kind === 'teacher';
    const both: Array<[string, string]> = teacher ? [['propuesta', t('Con propuesta', 'With a proposal')], ['a mano', t('A mano', 'By hand')], ['igual', t('Me da igual', 'No preference')]] : [['con', t('Con descripción', 'With description')], ['sin', t('Sin descripción', 'Without description')], ['igual', t('Me da igual', 'No preference')]];
    const fields: Record<string, Asked<string>> = teacher
      ? {
          preferencia: choice(t('Si tuvieras que describir otra clase, ¿cómo lo harías?', 'If you had to describe another lecture, how would you do it?'), both),
          volveria: scale(t('¿Volverías a usarlo con una clase tuya?', 'Would you use it again with a lecture of yours?'), 5, t('seguro que no', 'certainly not'), t('seguro que sí', 'certainly')),
          recomendaria: scale(t('¿Se lo recomendarías a un compañero?', 'Would you recommend it to a colleague?'), 10, t('nada', 'not at all'), t('sin duda', 'without a doubt'), 0),
        }
      : {
          utilidad: scale(t('¿Te han servido las descripciones?', 'Were the descriptions of use to you?'), 5, t('nada', 'not at all'), t('mucho', 'a lot')),
          cansancio: scale(t('¿Te ha cansado escucharlas?', 'Was it tiring to listen to them?'), 5, t('nada', 'not at all'), t('mucho', 'a lot')),
          voz: scale(t('¿Qué te parece la voz?', 'What do you think of the voice?'), 5, t('muy mala', 'very bad'), t('muy buena', 'very good')),
          manejo: scale(t('¿Ha sido fácil moverse por esta página?', 'Was it easy to move around this page?'), 5, t('nada', 'not at all'), t('mucho', 'very')),
          preferencia: choice(t('Para estudiar, ¿cómo prefieres la clase?', 'For studying, how do you prefer the lecture?'), both),
        };
    const comments = h('textarea', { id: 'study-comments', rows: 4, 'aria-describedby': 'study-comments-help' });
    const wrap = h('div', { className: 'field wide' }, h('label', { for: 'study-comments' }, t('¿Algo que quieras contar? (opcional)', 'Anything you want to tell? (optional)')), comments, h('p', { className: 'help', id: 'study-comments-help' }, t('No pongas nombres ni datos personales.', 'Do not write names or personal data.')));
    const f = form(Object.values(fields), t('Terminar', 'Finish'), () => {
      for (const [k, v] of Object.entries(fields)) session!.opinions[k] = /^\d+$/u.test(v.value()!) ? Number(v.value()) : v.value()!;
      session!.opinions.comentarios = comments.value.trim().slice(0, 2000) || null;
      session!.finished = true;
      save();
      end();
    });
    f.querySelector('.error')!.before(wrap);
    step(t('Tu opinión', 'Your opinion'), f);
  }

  function end() {
    if (!session || !ready) return;
    const s = session;
    const gone = h('p', { role: 'status' });
    step(
      t('Hemos terminado. Gracias', 'We are done. Thank you'),
      h('p', { className: 'lead' }, t(`Tu código es ${s.id.split('').join(' ')}. Apúntalo: con él puedes pedir que se borre tu fichero.`, `Your code is ${s.id.split('').join(' ')}. Write it down: with it you can ask for your file to be deleted.`)),
      s.kind === 'teacher' ? h('p', {}, t('En la clase con propuesta pusimos dos errores a propósito, para saber si la propuesta se lee antes de aprobarla. No dice nada de ti: dice si la herramienta ayuda a verlos.', 'In the lecture with a proposal we put two mistakes on purpose, to know whether the proposal is read before it is approved. It says nothing about you: it says whether the tool helps to see them.')) : null,
      h('p', {}, config ? t(`Si quieres entregar tus respuestas, descarga el fichero y dáselo a ${config.lead} (${config.contact}). Aquí no se ha enviado nada.`, `If you want to hand over your answers, download the file and give it to ${config.lead} (${config.contact}). Nothing was sent from here.`) : t('Era un ensayo. Puedes ver el fichero que se generaría.', 'This was a trial run. You can see the file that would be made.')),
      h(
        'p',
        { className: 'actions' },
        h('button', { type: 'button', className: 'button primary', onclick: () => void files([s], `${s.rehearsal ? 'ensayo' : 'evaluacion'}-${s.id}`) }, t('Descargar mis respuestas', 'Download my answers')),
        h('button', { type: 'button', className: 'button', onclick: () => {
          erase(s.id);
          gone.textContent = t('Borradas de este navegador. Si las descargaste, borra también el fichero.', 'Deleted from this browser. If you downloaded them, delete the file too.');
        } }, t('Borrarlas de este navegador', 'Delete them from this browser')),
      ),
      gone,
      h('details', {}, h('summary', {}, t('Ver mis resultados', 'See my results')), report(s, ready)),
    );
  }

  function report(s: Session, all: Ready): HTMLElement {
    const name = (p: ComprehensionPart | TeacherPart) => (s.kind === 'teacher' ? (p.condition === 'with' ? t('Con propuesta', 'With a proposal') : t('A mano', 'By hand')) : p.condition === 'with' ? t('Con descripción', 'With description') : t('Sin descripción', 'Without description'));
    const table = (caption: string, rows: Array<[string, ...string[]]>) => h('table', {}, h('caption', {}, caption), h('thead', {}, h('tr', {}, h('td', {}), s.parts.map((p) => h('th', { scope: 'col' }, name(p))))), h('tbody', {}, rows.map(([head, ...cells]) => h('tr', {}, h('th', { scope: 'row' }, head), cells.map((c) => h('td', {}, c))))));
    const parts = s.parts;
    if (s.kind === 'comprehension') {
      const c = parts as ComprehensionPart[];
      const score = (about: Question['about']) => c.map((p) => { const r = rightAnswers(p, all[p.clip].material, about); return t(`${r.right} de ${r.of}`, `${r.right} of ${r.of}`); });
      return h('div', {}, table(t('Tus respuestas', 'Your answers'), [[t('Aciertos sobre la pantalla', 'Right about the screen'), ...score('screen')], [t('Aciertos sobre la voz', 'Right about the voice'), ...score('voice')], [t('Esfuerzo, de 1 a 7', 'Effort, 1 to 7'), ...c.map((p) => String(p.effort))]]), h('p', { className: 'note' }, t('Con una persona no se puede concluir nada.', 'Nothing can be concluded from one person.')));
    }
    const c = parts.filter(isTeacherPart);
    return h(
      'div',
      {},
      table(t('Tiempo', 'Time'), [[t('Trabajando', 'Working'), ...c.map((p) => minutes(p.activeSeconds))], [t('En total', 'In all'), ...c.map((p) => minutes(p.totalSeconds))]]),
      table(t('Cobertura', 'Coverage'), [
        [t('Momentos con todos los datos, cada uno donde toca', 'Moments with all the data, each where it belongs'), ...c.map((p) => t(`${p.momentsComplete} de ${p.moments}`, `${p.momentsComplete} of ${p.moments}`))],
        [t('Momentos que una persona tiene que juzgar', 'Moments a person has to judge'), ...c.map((p) => (p.momentsUnclear === undefined ? '-' : String(p.momentsUnclear)))],
        [t('Cifras que no salen en la pantalla', 'Figures that are not on the screen'), ...c.map((p) => String(p.strangeFigures))],
      ]),
      table(t('Los dos errores puestos a propósito', 'The two mistakes put on purpose'), OUTCOME_NAMES().map(([o, name]): [string, ...string[]] => [name, ...c.map((p) => (p.outcomes ? t(`${p.outcomes.filter((x) => x === o).length} de ${p.planted}`, `${p.outcomes.filter((x) => x === o).length} of ${p.planted}`) : t('no había', 'none')))])),
      h('p', { className: 'note' }, t('Contado por un programa, que puede equivocarse con las palabras. Antes de concluir nada, una persona que no sepa cómo se hizo cada frase tiene que leerlas.', 'Counted by a program, which can get the words wrong. Before concluding anything, a person who does not know how each line was made has to read them.')),
      table(t('Cómo has trabajado', 'How you worked'), [
        [t('Frases cambiadas o escritas por ti', 'Sentences changed or written by you'), ...c.map((p) => String(p.changed))],
        [t('Frases aprobadas sin cambios', 'Sentences approved unchanged'), ...c.map((p) => String(p.unchanged))],
      ]),
      table(t('Facilidad y satisfacción, de 1 a 5', 'Ease and satisfaction, 1 to 5'), [[t('Facilidad', 'Ease'), ...c.map((p) => String(p.ease))], [t('Satisfacción', 'Satisfaction'), ...c.map((p) => String(p.satisfaction))]]),
      h('p', { className: 'note' }, t('Ir más rápido no significa que haya salido bien: mira todas las tablas. Si la frase es buena lo tiene que juzgar otra persona, sin saber cómo se hizo.', 'Going faster does not mean it went well: look at all the tables. Whether a sentence is good has to be judged by someone else, without knowing how it was made.')),
    );
  }

  entrance();
  return {
    title: t('Evaluación', 'Evaluation'),
    element,
    canLeave: () => !session || session.finished || confirm(t('Si sales ahora, la evaluación queda a medias. ¿Salir?', 'If you leave now, the evaluation is left half done. Leave?')),
    destroy: drop,
  };
}
