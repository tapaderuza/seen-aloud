import type { ContentKind, EduScene, Issue, SilentReason, Heard } from '../edu/types';

export type Lang = 'es' | 'en';
const KEY = 'seen-aloud-ui-language';

function initial(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {
    // storage can be blocked; the browser's language still works
  }
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('en') ? 'en' : 'es';
}

export let lang: Lang = initial();

export function setLang(next: Lang): void {
  lang = next;
  document.documentElement.lang = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // the choice lasts until the page closes
  }
}

/** Both languages side by side where they are used, so neither can be forgotten. */
export const t = (es: string, en: string): string => (lang === 'es' ? es : en);

export const kindName = (k: ContentKind): string =>
  ({
    speaker: t('Persona hablando', 'Person speaking'),
    slide: t('Diapositiva', 'Slide'),
    chart: t('Gráfico', 'Chart'),
    table: t('Tabla', 'Table'),
    formula: t('Fórmula', 'Formula'),
    code: t('Código', 'Code'),
    diagram: t('Diagrama', 'Diagram'),
    interface: t('Programa', 'Software'),
    general: t('Imagen general', 'General picture'),
  })[k];

export function reasonText(code: string): string {
  const [key, detail = ''] = code.split(/:(.*)/su);
  const n = detail;
  switch (key) {
    case 'vertical-bars':
      return t(`${n} barras verticales medidas`, `${n} vertical bars measured`);
    case 'horizontal-bars':
      return t(`${n} barras horizontales medidas`, `${n} horizontal bars measured`);
    case 'count':
      return '';
    case 'aligned-columns':
      return t('texto alineado en filas y columnas', 'text aligned in rows and columns');
    case 'axis-ticks':
      return t('números alineados en un eje', 'numbers aligned on an axis');
    case 'equation':
      return t('símbolos de una ecuación', 'symbols of an equation');
    case 'code-syntax':
      return t('sintaxis de programación', 'programming syntax');
    case 'menu-words':
      return t('palabras de menú de un programa', 'menu words of a program');
    case 'boxes-with-text':
      return t('cajas con texto dentro', 'boxes with text inside');
    case 'flat-background':
      return t('fondo liso con texto', 'plain background with text');
    case 'much-text':
      return t('mucho texto en pantalla', 'a lot of text on screen');
    case 'little-text':
      return t('casi no hay texto legible', 'almost no legible text');
    case 'model-read':
      return t(`el modelo leyó algo distinto: ${detail}`, `the model read something different: ${detail}`);
    default:
      return key;
  }
}

export function reasons(scene: EduScene): string {
  const count = scene.kindReasons.find((r) => r.startsWith('count:'))?.slice(6);
  return scene.kindReasons
    .map((r) => (/^(vertical|horizontal)-bars$/u.test(r) ? reasonText(`${r}:${count ?? ''}`) : reasonText(r)))
    .filter(Boolean)
    .join('; ');
}

/** Both readings of one datum, side by side. The transcript may be the one that is wrong, so it is called by its name. */
export function clashText(x: Heard): string {
  // A figure of a chart: "Shower 45 L". A comparison or a sentence of a slide: the words themselves.
  if (x.relation) return t(`En pantalla, ${x.seen}. En la transcripción, «${x.quote}».`, `On screen, ${x.seen}. In the transcript, “${x.quote}”.`);
  if (!x.cell) return t(`En pantalla, «${x.seen}». En la transcripción, ${x.heard}.`, `On screen, “${x.seen}”. In the transcript, ${x.heard}.`);
  return t(`En pantalla, ${x.label} ${x.seen}. En la transcripción, ${x.label} ${x.heard}.`, `On screen, ${x.label} ${x.seen}. In the transcript, ${x.label} ${x.heard}.`);
}

export function issueText(issue: Issue): string {
  const x = issue.excerpt;
  switch (issue.code) {
    case 'voice-differs': {
      const all = issue.items ?? [];
      return `${t('La voz y la pantalla no coinciden.', 'The voice and the screen do not agree.')} ${all.map(clashText).join(' ')} ${all.length === 1 ? t('Revisa la diferencia.', 'Check the difference.') : t('Revisa las diferencias.', 'Check the differences.')}`;
    }
    case 'number-unsupported':
      return t(`«${x}» no aparece en la pantalla ni se deduce de ella.`, `“${x}” is not on the screen and does not follow from it.`);
    case 'unit-mismatch':
      return t(`«${x}» lleva una unidad distinta de la que hay en pantalla.`, `“${x}” has a different unit from the one on screen.`);
    case 'direction-contradiction':
      return t(`«${x}» contradice los valores leídos.`, `“${x}” contradicts the values that were read.`);
    case 'quote-unsupported':
      return t(`«${x}» está entre comillas y no se ha leído en la pantalla.`, `“${x}” is quoted but was not read on screen.`);
    case 'label-mismatch':
      return issue.expected
        ? t(`«${x}» no es lo que hay en pantalla: ahí pone ${issue.expected}.`, `“${x}” is not what the screen shows: it says ${issue.expected}.`)
        : t(`«${x}» une una cifra con algo que no es suyo.`, `“${x}” joins a figure to something it does not belong to.`);
    case 'relation-unverified':
      return t(`No queda claro a qué se refiere «${x}». Di de qué es la cifra.`, `It is not clear what “${x}” refers to. Say whose figure it is.`);
    case 'derived-unsupported':
      return t(`«${x}» no sale de los datos de la pantalla.`, `“${x}” does not follow from the data on the screen.`);
    case 'extreme-mismatch':
      return t(`«${x}» no es el valor más alto o más bajo${issue.expected ? `: es ${issue.expected}` : ''}.`, `“${x}” is not the highest or lowest value${issue.expected ? `: it is ${issue.expected}` : ''}.`);
    case 'sign-mismatch':
      return t(`«${x}» tiene el signo cambiado.`, `“${x}” has the wrong sign.`);
    case 'not-on-screen':
      return t(`No se ha leído en pantalla: ${x}. Comprueba que es cierto.`, `Not read on the screen: ${x}. Check that it is true.`);
    case 'negation-mismatch':
      return t(`«${x}» niega lo que la pantalla afirma, o al revés: ahí pone «${issue.expected}».`, `“${x}” denies what the screen says, or the other way round: it says “${issue.expected}”.`);
    case 'wording-mismatch':
      return t(`«${x}» cambia el sentido: en pantalla pone «${issue.expected}».`, `“${x}” changes the meaning: the screen says “${issue.expected}”.`);
    case 'mixed-lines':
      return t(`«${x}» junta partes de frases distintas de la pantalla.`, `“${x}” joins parts of different sentences on the screen.`);
    case 'roles-swapped':
      return t(`«${x}» cambia quién hace qué: en pantalla pone «${issue.expected}».`, `“${x}” changes who does what: the screen says “${issue.expected}”.`);
    case 'ambiguous-number':
      return t(`La coma o el punto de «${x}» se puede leer de dos formas. Comprueba la cifra.`, `The comma or point in “${x}” can be read two ways. Check the figure.`);
    case 'loose-figures':
      return t(`«${x}» se lee bien, pero no se sabe de qué es. Une cada cifra con su nombre.`, `“${x}” is read well, but not whose it is. Join each figure to its name.`);
    case 'deck-differs':
      return x
        ? t(`En la grabación se lee «${x}» y en tu PDF pone «${issue.expected}». Decide cuál vale.`, `The recording reads “${x}” and your PDF says “${issue.expected}”. Decide which one is right.`)
        : t(`En la grabación no se lee bien; en tu PDF pone «${issue.expected}». Comprueba que es lo que se ve.`, `It cannot be read well in the recording; your PDF says “${issue.expected}”. Check that it is what is shown.`);
    case 'low-ocr':
      return t(`Lectura dudosa${x ? `: «${x}»` : ''}. Compáralo con la imagen.`, `Doubtful reading${x ? `: “${x}”` : ''}. Compare it with the picture.`);
    case 'geometry-mismatch':
      return t(`El número leído${x ? ` en «${x}»` : ''} no concuerda con lo que mide el dibujo.`, `The number read${x ? ` in “${x}”` : ''} does not match the size of the drawing.`);
    case 'formula':
      return t('La lectura de esta fórmula no se ha podido confirmar. Compárala con la imagen, signo a signo.', 'The reading of this formula could not be confirmed. Compare it with the picture, sign by sign.');
    case 'no-values':
      return t('Es un gráfico y no se han podido leer sus valores. Escríbelos tú.', 'This is a chart and its values could not be read. Please write them.');
    case 'model-only':
      return t('Esta frase la ha escrito un modelo generativo y no se puede contrastar.', 'A generative model wrote this sentence and it cannot be checked.');
    case 'model-disagrees':
      return t(`El modelo generativo leyó algo distinto (${x}).`, `The generative model read something different (${x}).`);
    case 'arrows-unread':
      return t('Se leen las cajas, pero no hacia dónde van las flechas.', 'The boxes are read, but not where the arrows go.');
    case 'picture-untold':
      return t('Hay una foto o un dibujo que la aplicación no describe. Si importa para entender la clase, añade qué muestra.', 'There is a photo or drawing the app does not describe. If it matters for the lesson, add what it shows.');
    case 'unread-area':
      return t('Hay una parte pequeña de la pantalla que no se ha podido leer.', 'A small part of the screen could not be read.');
    case 'unread-cell':
      return t('Falta por leer una parte que puede cambiar el sentido.', 'A part that may change the meaning was not read.');
    case 'change-unread':
      return t('La pantalla ha cambiado, pero no se ha podido leer el qué.', 'The screen changed, but what changed could not be read.');
  }
}

export const silentText = (r: SilentReason | undefined): string =>
  r === 'farewell'
    ? t('Sin descripción: es la tarjeta final con las cuentas de la institución. Si importa, escribe tú la frase.', 'No description: it is the closing card with the accounts of the institution. If it matters, write the line yourself.')
    : r === 'already-described'
    ? t('Sin descripción: lo que se ve ya se describió antes.', 'No description: what is visible was already described.')
    : r === 'nothing-legible'
      ? t('Sin descripción: no hay texto ni datos legibles.', 'No description: there is no legible text or data.')
      : t('Sin descripción: el profesor ya dice lo que hay en pantalla.', 'No description: the teacher already says what is on screen.');

export const levelName = (l: string): string =>
  ({
    auto: t('La que publicó el profesor', 'As the teacher published it'),
    essential: t('Esencial', 'Essential'),
    detailed: t('Detallada', 'Detailed'),
    academic: t('Académica', 'Academic'),
    extended: t('Extendida', 'Extended'),
  })[l] ?? l;
