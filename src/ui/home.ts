import { BRAND } from '../brand';
import type { View } from './app';
import { h } from './dom';
import { t } from './i18n';

const entry = (href: string, name: string, what: string) => h('li', {}, h('a', { href }, name), h('p', {}, what));

export function homeView(): View {
  const element = h(
    'div',
    { className: 'home' },
    h('h1', { tabindex: '-1' }, t('Hay clases que solo se entienden mirando', 'Some lectures only make sense if you can see them')),
    h(
      'div',
      { className: 'hero' },
      h('p', { className: 'heard' }, h('span', { className: 'tag' }, t('Se oye', 'You hear')), t('«Como podéis ver, la diferencia entre ambos resultados es evidente.»', '“As you can see, the difference between the two results is obvious.”')),
      h('p', { className: 'missing' }, h('span', { className: 'tag' }, t('Falta', 'Missing')), h('mark', {}, t('La precisión sube del 62 % al 91 %, 29 puntos porcentuales más.', 'Accuracy rises from 62% to 91%, 29 percentage points more.'))),
    ),
    h('p', { className: 'lead' }, t(`${BRAND.name} encuentra lo que una clase grabada enseña y no dice, y propone cómo contarlo. El docente lo revisa. El vídeo no sale de su ordenador.`, `${BRAND.name} finds what a recorded lecture shows and does not say, and proposes how to tell it. The teacher reviews it. The video does not leave their computer.`)),
    h('p', {}, h('a', { className: 'button primary', href: '#/ejemplos' }, t('Probar una clase de ejemplo', 'Try an example lecture'))),
    h(
      'ul',
      { className: 'entries' },
      entry('#/profesor', t('Soy docente', 'I am a teacher'), t('Abre una clase tuya, revisa lo que falta por decir y descárgala con audiodescripción.', 'Open a lecture of yours, review what is left unsaid and download it with audio description.')),
      entry('#/estudiante', t('Soy estudiante', 'I am a student'), t('Escucha una clase con las descripciones que te haya dado tu profesor.', 'Listen to a lecture with the descriptions your teacher gave you.')),
      entry('#/evaluar', t('Participar en una evaluación', 'Take part in an evaluation'), t('Ayuda a comprobar si esto sirve de algo. Las respuestas se quedan en tu ordenador hasta que tú las envíes.', 'Help to find out whether this is of any use. The answers stay on your computer until you send them.')),
    ),
    h('h2', {}, t('Cómo trabaja', 'How it works')),
    h(
      'dl',
      { className: 'how' },
      h('div', {}, h('dt', {}, t('Lee la pantalla', 'It reads the screen')), h('dd', {}, t('Redes neuronales leen el texto y las fórmulas, y un sistema de visión mide barras, sectores y cajas. Todo en tu navegador, sin instalar nada.', 'Neural networks read the text and the formulas, and a vision system measures bars, slices and boxes. All in your browser, with nothing to install.'))),
      h('div', {}, h('dt', {}, t('Escucha al profesor', 'It listens to the teacher')), h('dd', {}, t('Compara la pantalla con los subtítulos y describe solo lo que la voz no cuenta.', 'It compares the screen with the captions and describes only what the voice leaves out.'))),
      h('div', {}, h('dt', {}, t('Comprueba cada cifra', 'It checks every figure')), h('dd', {}, t('Un número tiene que estar en la pantalla o salir de una resta que puedes ver. Si no, la frase lleva un aviso. Nada se publica hasta que una persona lo aprueba.', 'A number has to be on the screen or come from a subtraction you can see. If not, the sentence carries a warning. Nothing is published until a person approves it.'))),
    ),
    h('p', {}, t('Un modelo generativo (Gemini Nano en tu ordenador, o Gemini en la nube con tu permiso) puede añadir lo que no es texto ni datos. Sus frases siempre esperan a una persona.', 'A generative model (Gemini Nano on your computer, or Gemini in the cloud with your permission) can add what is neither text nor data. Its sentences always wait for a person.')),
    h('h2', {}, t('Lo que no hace', 'What it does not do')),
    h(
      'ul',
      {},
      h('li', {}, t('No sustituye a un profesional de la audiodescripción ni la revisión del profesor.', 'It does not replace a professional audio describer or the review of the teacher.')),
      h('li', {}, t('Con diapositivas de clases reales todavía se equivoca, a veces sin avisar. Lee cada frase antes de aprobarla.', 'With slides from real lectures it is still wrong at times, sometimes without a warning. Read every sentence before you approve it.')),
      h('li', {}, t('Aún no se ha probado con estudiantes ciegos.', 'It has not been tested with blind students yet.')),
    ),
    h('p', {}, h('a', { href: '#/limites' }, t('Qué falla y qué se ha medido, con cifras', 'What fails and what was measured, with figures'))),
  );
  return { title: t('Audiodescripción para clases grabadas', 'Audio description for recorded lectures'), element };
}
