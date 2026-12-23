import type { View } from './app';
import { h } from './dom';
import { t } from './i18n';

const list = (...items: string[]) => h('ul', {}, ...items.map((x) => h('li', {}, x)));

function table(caption: string, head: [string, string], rows: Array<[string, string]>): HTMLElement {
  return h('table', {}, h('caption', {}, caption),
    h('thead', {}, h('tr', {}, ...head.map((x) => h('th', { scope: 'col' }, x)))),
    h('tbody', {}, ...rows.map(([name, value]) => h('tr', {}, h('th', { scope: 'row' }, name), h('td', {}, value)))));
}

/** The figures are those of docs/spinuoc/V3_BENCHMARK.md, V4_SLIDES_AND_OMISSIONS.md and V5_AUDIT.md. Change them together. */
export function limitsView(): View {
  const title = t('Qué falla y qué se ha medido', 'What fails and what was measured');
  return {
    title,
    element: h('div', {},
      h('h1', { tabindex: '-1' }, title),
      h('p', {}, t(
        'Esta aplicación escribe borradores. En clases reales, la mayoría necesita que alguien los corrija. Por eso no publica nada que un docente no haya aprobado.',
        'This app writes drafts. In real lessons most of them need somebody to correct them. That is why it publishes nothing a teacher has not approved.')),

      h('h2', {}, t('Con qué vídeos funciona peor', 'Videos it handles badly')),
      list(
        t('Grabaciones de programas en uso: menús, simuladores de móvil, consolas con mucho texto. Lee trozos sueltos y tarda mucho. No la recomendamos para estas clases.', 'Recordings of programs in use: menus, phone simulators, dense consoles. It reads loose pieces and takes long. We do not recommend it for these lessons.'),
        t('Fotografías y dibujos: avisa de que hay una imagen, pero no la describe.', 'Photographs and drawings: it says there is a picture, but does not describe it.'),
        t('Pizarras y letra manuscrita.', 'Boards and handwriting.'),
        t('Gráficos de líneas y diagramas con flechas curvas o cruzadas: suele pedir ayuda.', 'Line charts, and diagrams with curved or crossed arrows: it usually asks for help.'),
        t('Texto muy pequeño, borroso o tapado por la cámara del docente.', 'Text that is very small, blurred or covered by the camera of the lecturer.')),

      h('h2', {}, t('Clases reales', 'Real lessons')),
      h('p', {}, t(
        'Pasamos la aplicación por 14 vídeos de la UOC que no se habían usado para construirla. Juzgamos 76 momentos elegidos por sorteo. El juicio lo hizo un asistente de inteligencia artificial, no una persona experta.',
        'We ran the app on 14 UOC videos that had not been used to build it, and judged 76 moments drawn by lot. The judge was an artificial intelligence assistant, not a human expert.')),
      table(t('Resultado de la primera pasada, sin corregir nada', 'Result of the first run, with nothing corrected'), [t('Qué se mide', 'What is measured'), t('Resultado', 'Result')], [
        [t('Frases sin aviso que decían algo falso', 'Lines without a warning that said something false'), t('1 de 35', '1 of 35')],
        [t('Frases sin aviso que se podían publicar tal cual', 'Lines without a warning that could be published as they were'), t('9 de 35', '9 of 35')],
        [t('Frases sin aviso incompletas o desordenadas', 'Lines without a warning, incomplete or out of order'), t('14 de 35', '14 of 35')],
        [t('Frases sin aviso que no aportaban nada', 'Lines without a warning that added nothing'), t('11 de 35', '11 of 35')],
        [t('Momentos con contenido resueltos sin ayuda', 'Moments with content solved without help'), t('9 de 63', '9 of 63')],
        [t('Frases detenidas que ya estaban bien', 'Lines held back that were already right'), t('3 de 27', '3 of 27')],
      ]),
      h('p', {}, t(
        'Después corregimos parte de los fallos de orden y de las frases sobrantes. Aún no hay una medida nueva con clases como estas que no hayamos visto.',
        'Afterwards we fixed some of the ordering faults and needless lines. There is no new measure yet on lessons like these that we have not seen.')),

      h('h2', {}, t('Con el PDF de las diapositivas', 'With the PDF of the slides')),
      h('p', {}, t(
        'Otros 15 vídeos, de trabajos finales de la UOC con diapositivas limpias. No se comparan con los anteriores: son más fáciles. Juzgó el mismo asistente.',
        'Another 15 videos, of UOC final projects with clean slides. They are not comparable with the ones above: they are easier. The judge was the same assistant.')),
      table(t('Primera pasada, sin corregir nada', 'First run, with nothing corrected'), [t('Qué se mide', 'What is measured'), t('Resultado', 'Result')], [
        [t('Frases sin aviso listas para publicar, solo con el vídeo', 'Lines without a warning ready to publish, from the video alone'), t('18 de 24', '18 of 24')],
        [t('Las mismas, con el PDF. La diferencia puede ser casualidad', 'The same, with the PDF. The difference may be chance'), t('21 de 26', '21 of 26')],
        [t('Datos que el docente no dijo y la app dio por dichos', 'Facts the teacher did not say and the app took as said'), t('1 de 140', '1 of 140')],
        [t('Datos que el docente sí dijo y la app repetiría', 'Facts the teacher did say and the app would repeat'), t('41 de 73', '41 of 73')],
      ]),

      h('h2', {}, t('Diapositivas de prueba', 'Test slides')),
      h('p', {}, t(
        'Son 132 momentos dibujados por nosotros, limpios y con respuesta conocida. Sirven para comprobar que nada se rompe; no dicen cómo irá en una clase real.',
        'These are 132 moments drawn by us, clean and with a known answer. They show that nothing broke; they do not say how a real lesson will go.')),
      table(t('Resultado actual, después de haber corregido fallos vistos en ellas', 'Current result, after fixing faults seen in them'), [t('Qué se mide', 'What is measured'), t('Resultado', 'Result')], [
        [t('Frases sin aviso correctas y completas', 'Lines without a warning, right and complete'), t('96 de 99', '96 of 99')],
        [t('Frases sin aviso con algo falso', 'Lines without a warning with something false'), t('0 de 99', '0 of 99')],
        [t('Frases detenidas para que las mire alguien', 'Lines held for somebody to look at'), t('26 de 132', '26 of 132')],
        [t('En otra prueba, también nuestra: frases que cambian el sentido sin tocar cifras y se detectan', 'In another test, also ours: sentences that change the meaning with no figure touched, and are noticed'), t('54 de 54', '54 of 54')],
        [t('En esa prueba: frases ciertas, dichas con otras palabras, que avisan sin necesidad', 'In that test: true sentences in other words that are doubted needlessly'), t('10 de 26', '10 of 26')],
        [t('En dos gráficos nuestros: frases de la voz con cifras cambiadas de sitio, y se avisa', 'In two charts of ours: spoken sentences with their figures swapped, and noticed'), t('1.104 de 1.104', '1,104 of 1,104')],
        [t('En casos nuestros nuevos, la primera vez: voz y pantalla bien comparadas', 'In new cases of ours, the first time: voice and screen compared rightly'), t('72 de 75', '72 of 75')],
        [t('Datos cambiados a propósito que se detectan', 'Data changed on purpose that is noticed'), t('1.269 de 1.270', '1,269 of 1,270')],
      ]),

      h('h2', {}, t('Lo que todavía no sabemos', 'What we do not know yet')),
      list(
        t('Si ayuda a aprender. No la ha probado ningún estudiante con discapacidad visual.', 'Whether it helps to learn. No student with a visual impairment has tried it.'),
        t('Cuánto tiempo ahorra a un docente, si lo ahorra. No la ha probado ningún docente.', 'How much time it saves a teacher, if any. No teacher has tried it.'),
        t('Cuánto se equivoca la transcripción de la voz. Si está mal, los avisos de que no coincide con la pantalla también.', 'How often the transcript of the speech is wrong. When it is, so are the warnings that it differs from the screen.'),
        t('Cómo se comporta con JAWS, NVDA y VoiceOver manejados por una persona. Solo se ha pasado Orca de forma automática.', 'How it behaves with JAWS, NVDA and VoiceOver in the hands of a person. Only Orca was run, automatically.')),
      h('p', {}, h('a', { href: '#/evaluar' }, t('Ayudar a probarla', 'Help to test it')))),
  };
}
