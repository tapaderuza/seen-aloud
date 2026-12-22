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
    h('p', { className: 'lead' }, t('Seen Aloud encuentra lo que una clase grabada muestra y no dice, lo redacta como audiodescripción y enseña de dónde sale cada dato. En modo Privado nada sale de tu ordenador.', 'Seen Aloud finds what a recorded lecture shows but does not say, writes it as audio description, and shows where each figure comes from. In Private mode nothing leaves your computer.')),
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
      h('div', {}, h('dt', {}, t('Comprueba cada cifra', 'It checks every figure')), h('dd', {}, t('Un número tiene que estar en la pantalla o salir de una resta que puedes ver. Si no, la frase lleva un aviso. Ninguna se publica hasta que una persona la aprueba.', 'A number has to be on the screen or come from a subtraction you can see. Otherwise the sentence carries a warning. None is published until a person approves it.'))),
    ),
    h('h2', {}, t('Dónde está la inteligencia artificial', 'Where the artificial intelligence is')),
    h('p', {}, t('Una red neuronal lee el texto y un sistema de visión mide barras, sectores y cajas, los dos en tu navegador. Un sistema de reglas decide qué falta por decir, redacta la frase y la comprueba. Lo que no cuadra se señala, y nada se publica sin que lo apruebe una persona.', 'A neural network reads the text and a vision system measures bars, sectors and boxes, both in your browser. A system of rules decides what was left unsaid, writes the sentence and checks it. What does not add up is flagged, and nothing is published until a person approves it.')),
    h('p', {}, t('Un modelo generativo (Gemini Nano en tu ordenador, o Gemini en la nube con tu permiso) puede añadir lo que no es texto ni datos. Sus frases siempre esperan a una persona.', 'A generative model (Gemini Nano on your computer, or Gemini in the cloud with your permission) can add what is neither text nor data. Its sentences always wait for a person.')),
    h('h2', {}, t('Lo que no hace', 'What it does not do')),
    h(
      'ul',
      {},
      h('li', {}, t('No sustituye a un profesional de la audiodescripción ni la revisión del profesor.', 'It does not replace a professional audio describer or the review of the teacher.')),
      h('li', {}, t('Con diapositivas de clases reales todavía se equivoca a menudo, a veces sin avisar. Lee cada frase antes de aprobarla.', 'With slides from real lectures it is still often wrong, sometimes without a warning. Read every sentence before you approve it.')),
      h('li', {}, t('No lee fórmulas con seguridad: siempre las tiene que confirmar una persona. Tampoco sabe hacia dónde van las flechas de un diagrama.', 'It does not read formulas reliably: a person always has to confirm them. It does not know where the arrows of a diagram go either.')),
      h('li', {}, t('Aún no se ha probado con estudiantes ciegos. Lo que se ha medido es cuánta información recupera, no cuánto se comprende.', 'It has not been tested with blind students yet. What is measured is how much information it recovers, not how much is understood.')),
    ),
  );
  return { title: t('Audiodescripción para clases grabadas', 'Audio description for recorded lectures'), element };
}
