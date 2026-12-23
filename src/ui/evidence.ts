import { formatQuantity } from '../edu/numbers';
import type { Box, EduScene, Fact, Issue } from '../edu/types';
import { clock, h } from './dom';
import { clashText, kindName, reasons, t } from './i18n';

const NS = 'http://www.w3.org/2000/svg';

/** The key frame with a mark on everything the description uses. */
export function frameWithBoxes(scene: EduScene, src: string | undefined, doubtful: readonly Box[] = []): HTMLElement {
  const { width, height } = scene.reading;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('aria-hidden', 'true');
  const mark = (b: Box, cls: string) => {
    const r = document.createElementNS(NS, 'rect');
    const p = 5;
    for (const [k, v] of Object.entries({ x: b.x0 - p, y: b.y0 - p, width: b.x1 - b.x0 + 2 * p, height: b.y1 - b.y0 + 2 * p, rx: 4, class: cls })) r.setAttribute(k, String(v));
    svg.append(r);
  };
  for (const f of scene.facts) {
    if (f.kind === 'structure') continue;
    for (const b of f.boxes) {
      const measured = scene.reading.shapes.some((s) => s.box.x0 === b.x0 && s.box.y0 === b.y0);
      mark(b, scene.gap.status[f.id] === 'spoken' ? 'said' : measured ? 'measured' : 'only-seen');
    }
  }
  for (const b of scene.reading.unread) mark(b, 'unread');
  for (const b of doubtful) mark(b, 'doubtful');
  return h(
    'figure',
    { className: 'frame' },
    h(
      'div',
      { className: 'frame-picture' },
      src
        ? h('img', { src, alt: t(`Fotograma del segundo ${Math.round(scene.keyframeTime)}. Lo que contiene se lista a continuación.`, `Frame at second ${Math.round(scene.keyframeTime)}. What it contains is listed below.`) })
        : h('p', { className: 'no-picture' }, t('El proyecto no guarda imágenes. Abre también el vídeo para verlas.', 'The project does not keep pictures. Open the video too to see them.')),
      svg as unknown as HTMLElement,
    ),
  );
}

const factText = (f: Fact, scene: EduScene, language: 'es' | 'en'): string => {
  const q = f.quantities.map((x) => formatQuantity(x, language)).join(', ');
  if (f.kind === 'derived') return f.from?.operation ?? q;
  if (f.kind === 'value') return f.label ? `${f.label}: ${q}` : q;
  if (f.kind === 'row') return f.label.split(' | ').join(' · ');
  return f.label || q || scene.kind;
};

/** The warning about the voice: every datum with its two readings, the words heard and a way to go and listen. */
export function clashList(issue: Issue, language: 'es' | 'en', seek?: (second: number) => void): HTMLElement {
  const items = issue.items ?? [];
  return h(
    'div',
    { className: 'clash' },
    h('p', {}, h('strong', {}, t('La voz y la pantalla no coinciden.', 'The voice and the screen do not agree.')), ' ', t('Escucha el momento y decide. La transcripción también puede estar mal.', 'Listen to the moment and decide. The transcript may be wrong too.')),
    h('ul', {}, items.map((x) => h('li', {},
      clashText(x),
      x.at === undefined ? null : h('span', { className: 'when' }, ' ', seek
        ? h('button', { type: 'button', className: 'link', 'aria-label': t(`Ir al ${clock(x.at)}, donde se habla de ${x.label}`, `Go to ${clock(x.at)}, where ${x.label} is mentioned`), onclick: () => seek(x.at!) }, t(`Ir al ${clock(x.at)}`, `Go to ${clock(x.at)}`))
        : t(`Minuto ${clock(x.at)}.`, `At ${clock(x.at)}.`)),
      x.relation ? null : h('blockquote', { lang: language }, x.quote)))),
  );
}

/** Two lists: what the voice already tells, and what only someone looking at the screen would know. */
export function saidAndSeen(scene: EduScene, language: 'es' | 'en', heading: 'h3' | 'h4' = 'h4'): HTMLElement {
  const facts = scene.facts.filter((f) => f.kind !== 'structure');
  const seen = facts.filter((f) => scene.gap.status[f.id] !== 'spoken');
  const said = facts.filter((f) => scene.gap.status[f.id] === 'spoken');
  const note = (f: Fact) => ({ contradicted: t(' (la voz dice otra cosa)', ' (the voice says something else)'), unclear: t(' (puede que la voz hable de esto, pero no queda claro)', ' (the voice may mention this, but it is not clear)') })[scene.gap.status[f.id] as string] ?? '';
  return h(
    'div',
    { className: 'compare' },
    h(
      'div',
      {},
      h(heading, {}, t('Lo que dice la clase', 'What the lecture says')),
      scene.gap.hasTranscript
        ? h('blockquote', { lang: language }, scene.gap.said || t('Nada en esta parte.', 'Nothing in this part.'))
        : h('p', {}, t('Sin subtítulos no se sabe qué dice el profesor. Se describe todo, y puede haber repeticiones.', 'Without captions the app cannot know what the teacher says. Everything is described, and some may be repeated.')),
      said.length ? h('p', {}, t('Ya explicado con la voz: ', 'Already explained aloud: '), h('span', { lang: language }, said.map((f) => factText(f, scene, language)).join('; '))) : null,
    ),
    h(
      'div',
      {},
      h(heading, {}, t('Lo que solo está en la pantalla', 'What is only on the screen')),
      seen.length
        ? h('ul', { className: 'seen', lang: language }, seen.map((f) => h('li', {}, h('mark', {}, factText(f, scene, language)), h('span', { lang: t('es', 'en') }, note(f)))))
        : h('p', {}, t('Nada nuevo.', 'Nothing new.')),
    ),
  );
}

const producerName = (p: string): string =>
  ({
    'pp-ocrv6': t('Lectura de texto en este ordenador (PP-OCRv6)', 'Text recognition on this computer (PP-OCRv6)'),
    tesseract: t('Lectura de texto en este ordenador (Tesseract)', 'Text recognition on this computer (Tesseract)'),
    pixels: t('Medida de formas en los píxeles', 'Shapes measured in the pixels'),
    rules: t('Reglas y aritmética, sin modelo generativo', 'Rules and arithmetic, no generative model'),
    'gemini-nano': t('Gemini Nano, en este ordenador', 'Gemini Nano, on this computer'),
    'gemini-cloud': t('Gemini en la nube', 'Gemini in the cloud'),
  })[p] ?? p;

/** Where each piece of a description comes from. */
export function provenance(scene: EduScene, language: 'es' | 'en'): HTMLElement {
  const read = (f: Fact) => {
    if (f.kind === 'derived') return t('calculado con los datos anteriores', 'worked out from the data above');
    const words = scene.reading.phrases.filter((p) => f.boxes.some((b) => b.x0 === p.box.x0 && b.y0 === p.box.y0));
    const low = words.length ? Math.round(Math.min(...words.map((w) => w.conf))) : null;
    return low === null ? t('leído en pantalla', 'read on screen') : t(`leído en pantalla; claridad de lectura ${low} de 100`, `read on screen; reading clarity ${low} of 100`);
  };
  const voice = (f: Fact) => {
    const own = (scene.gap.heard ?? []).filter((x) => x.facts.includes(f.id) && (f.kind !== 'derived' || x.relation));
    const status = scene.gap.status[f.id];
    const what = status === 'spoken' ? t('Lo dice', 'It says it') : status === 'contradicted' ? t('Dice otra cosa', 'It says something else') : status === 'unclear' ? t('No queda claro', 'Not clear') : status === 'unknown' ? t('No hay transcripción', 'No transcript') : t('No lo dice', 'It does not say it');
    const quotes = [...new Set(own.map((x) => x.quote))];
    return quotes.length ? [`${what}: `, ...quotes.map((q) => h('q', { lang: language }, q))] : [what];
  };
  return h(
    'div',
    { className: 'provenance' },
    h('p', {}, t('Tipo: ', 'Type: '), h('strong', {}, kindName(scene.kind)), `. ${t('Señales', 'Signals')}: ${reasons(scene)}.`),
    h(
      'table',
      {},
      h('caption', {}, t('Datos usados y su origen', 'Data used and where it comes from')),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, t('Dato', 'Datum')), h('th', { scope: 'col' }, t('Origen', 'Origin')), h('th', { scope: 'col' }, t('En la voz', 'In the voice')))),
      h('tbody', {}, scene.facts.filter((f) => f.kind !== 'structure').map((f) => h('tr', {}, h('td', { lang: language }, factText(f, scene, language)), h('td', {}, read(f)), h('td', {}, voice(f))))),
    ),
    h('p', {}, t('Hecho con: ', 'Made with: '), `${scene.producers.map(producerName).join('; ')}.`),
    h('p', { className: 'note' }, t('La claridad de lectura es la puntuación del lector de texto, no la probabilidad de que la frase sea correcta.', 'Reading clarity is the score of the text recogniser, not the chance that the sentence is right.')),
  );
}
