import type { View } from './app';
import { h } from './dom';
import { t } from './i18n';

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
    h('p', { className: 'lead' }, t('Seen Aloud encuentra lo que una clase grabada muestra y no dice, lo redacta como audiodescripción y enseña de dónde sale cada dato. El vídeo no sale de tu ordenador.', 'Seen Aloud finds what a recorded lecture shows but does not say, writes it as audio description, and shows where each figure comes from. The video never leaves your computer.')),
    h(
      'p',
      { className: 'actions' },
      h('a', { className: 'button primary', href: '#/demo' }, t('Ver la demostración', 'See the demonstration')),
      h('a', { className: 'button', href: '#/profesor' }, t('Describir una clase', 'Describe a lecture')),
      h('a', { className: 'button', href: '#/estudiante' }, t('Escuchar una clase', 'Listen to a lecture')),
    ),
    h('h2', {}, t('Cómo trabaja', 'How it works')),
    h(
      'dl',
      { className: 'how' },
      h('div', {}, h('dt', {}, t('Lee la pantalla', 'It reads the screen')), h('dd', {}, t('Gráficos, tablas, código, diagramas y diapositivas se leen en este ordenador, sin instalar nada.', 'Charts, tables, code, diagrams and slides are read on this computer, with nothing to install.'))),
      h('div', {}, h('dt', {}, t('Escucha al profesor', 'It listens to the teacher')), h('dd', {}, t('Compara la pantalla con los subtítulos y describe solo lo que la voz no cuenta.', 'It compares the screen with the captions and describes only what the voice leaves out.'))),
      h('div', {}, h('dt', {}, t('Comprueba cada cifra', 'It checks every figure')), h('dd', {}, t('Un número tiene que estar en la pantalla o salir de una resta que puedes ver. Si no, la frase no se publica hasta que una persona la revise.', 'A number has to be on the screen or come from a subtraction you can see. Otherwise the sentence is not published until a person reviews it.'))),
    ),
    h('h2', {}, t('Lo que no hace', 'What it does not do')),
    h(
      'ul',
      {},
      h('li', {}, t('No sustituye a un profesional de la audiodescripción ni la revisión del profesor.', 'It does not replace a professional audio describer or the review of the teacher.')),
      h('li', {}, t('No lee fórmulas con seguridad: siempre las tiene que confirmar una persona. Tampoco sabe hacia dónde van las flechas de un diagrama.', 'It does not read formulas reliably: a person always has to confirm them. It does not know where the arrows of a diagram go either.')),
      h('li', {}, t('Aún no se ha probado con estudiantes ciegos. Está midiendo cuánta información recupera, no cuánto se comprende.', 'It has not been tested with blind students yet. What is measured is how much information it recovers, not how much is understood.')),
    ),
  );
  return { title: t('Audiodescripción para clases grabadas', 'Audio description for recorded lectures'), element };
}
