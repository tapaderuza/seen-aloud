import type { CaptionCue } from '../core/types';
import { clashes, type BuildOptions } from '../edu/build';
import { recheckOld, retell } from '../edu/recheck';
import { stateOf } from '../edu/review';
import type { EduCue, EduTrack } from '../edu/types';
import { finalCues, openClashes, parseProject, serializeProject } from '../export/project';
import { gapsFromCaptions } from '../media/gaps';
import { parseCaptions } from '../track/vtt';
import type { View } from './app';
import { announce, clock, h, replace } from './dom';
import { exportSection } from './exports';
import { lang, t } from './i18n';
import { lecturePanel, type LecturePanel } from './lecturePanel';
import { reviewPanel, type ReviewPanel } from './review';
import type { Recorded } from './samples';

interface Version { captions: CaptionCue[]; file: File; url: string }

/**
 * One slide and three teachers: one tells it as it is, one crosses two figures and one leaves a figure out.
 * The videos and the reading of the picture were made before; everything that depends on the voice is worked out here.
 */
export async function voiceDemoView(): Promise<View> {
  const get = async (name: string) => {
    const r = await fetch(`demo/voice-${lang}${name}`);
    if (!r.ok) throw new Error(name);
    return r;
  };
  const [recorded, ...versions] = await Promise.all([
    get('.json').then((r) => r.json() as Promise<Recorded>),
    ...[1, 2, 3].map(async (n): Promise<Version> => {
      const [video, vtt] = await Promise.all([get(`-${n}.mp4`).then((r) => r.blob()), get(`-${n}.vtt`).then((r) => r.text())]);
      const file = new File([video], `voice-${lang}-${n}.mp4`, { type: 'video/mp4' });
      return { captions: parseCaptions(vtt), file, url: URL.createObjectURL(file) };
    }),
  ]);
  const frames = new Map(recorded.track.scenes.map((s) => [s.id, `demo/voice-${lang}-${s.id}.jpg`]));
  let track: EduTrack = recorded.track;
  let now = 0;
  let panel: LecturePanel | null = null;
  let review: ReviewPanel | null = null;
  const optionsFor = (n: number): BuildOptions => ({ language: track.language, level: 'academic', captions: versions[n].captions, gaps: gapsFromCaptions(versions[n].captions, track.duration), wordsPerSecond: 2.6 });

  const player = h('div', {});
  const reviewBox = h('div', {});
  const exportsBox = h('div', {});
  const transcript = h('blockquote', { lang });
  const result = h('p', { role: 'status', className: 'summary' });
  const goReview = h('button', { type: 'button', className: 'button', onclick: () => review?.goTo(0) }, t('Ir a la revisión', 'Go to the review'));

  const set = (cues: EduCue[]) => {
    track = { ...track, cues };
    panel?.refresh();
  };
  /** Everything on the page that depends on the version or on an opened project. The buttons above stay, and so does the focus. */
  function draw() {
    panel?.destroy();
    panel = lecturePanel(versions[now].url, () => track, { includePending: false });
    replace(player, panel.element);
    replace(transcript, versions[now].captions.map((c) => c.text).join(' '));
    review = reviewPanel({
      track: () => track,
      set,
      frames,
      build: optionsFor(now),
      onListen: () => panel?.video.pause(),
      onVoiceError: () => announce(t('La voz no ha podido cargarse.', 'The voice could not be loaded.')),
      seek: (second) => {
        panel!.video.currentTime = Math.max(0, second - 0.5);
        panel!.video.focus();
        panel!.element.scrollIntoView({ block: 'nearest' });
        announce(t(`Vídeo en ${clock(second)}. Pulsa reproducir para oírlo.`, `Video at ${clock(second)}. Press play to hear it.`));
      },
    });
    replace(reviewBox, review.element);
    replace(exportsBox, exportSection({ track: () => (review?.commit(), track), video: () => versions[now].file, saved: () => undefined, goTo: (i) => review?.goTo(i) }));
  }

  const names = [
    t('Dice lo mismo que la pantalla', 'Says what the screen says'),
    t('Cambia de sitio dos cifras', 'Swaps two figures'),
    t('Se deja una cifra', 'Leaves one figure out'),
  ];
  const buttons = names.map((name, n) => h('button', { type: 'button', className: 'button toggle', 'aria-pressed': 'false', onclick: () => choose(n) }, `${n + 1}. ${name}`));

  function choose(n: number) {
    review?.commit();
    const had = finalCues(track).length;
    const from = performance.now();
    now = n;
    const build = optionsFor(n);
    track = retell({ ...track, fileName: versions[n].file.name, gaps: [...build.gaps] }, versions[n].captions, build);
    const took = performance.now() - from;
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === n)));
    draw();
    result.textContent = [tell(had), t(`Comparado ahora, en ${took < 1 ? 'menos de 1' : Math.round(took)} ms.`, `Compared just now, in ${took < 1 ? 'less than 1' : Math.round(took)} ms.`)].join(' ');
  }
  function tell(had: number): string {
    const [scene, cue] = [track.scenes[0], track.cues[0]];
    const differs = clashes(scene).length;
    const expired = had > finalCues(track).length ? t('La aprobación anterior ya no vale, porque la voz ha cambiado.', 'The earlier approval no longer counts, because the voice has changed.') : '';
    const what = differs
      ? t(`Aviso: la voz y la pantalla no coinciden en ${differs === 1 ? 'un dato' : `${differs} datos`}. No se puede publicar hasta que lo decidas.`, `Warning: the voice and the screen do not agree on ${differs === 1 ? 'one datum' : `${differs} data`}. It cannot be published until you decide.`)
      : cue.status === 'silent' && stateOf(cue, scene) !== 'approved'
        ? t('La voz ya lo dice todo. No se añade nada, para no repetir.', 'The voice already says it all. Nothing is added, so nothing is repeated.')
        : t(`Falta esto en la voz: «${cue.text}» Se oirá cuando lo apruebes.`, `The voice leaves this out: “${cue.text}” It will be heard once you approve it.`);
    return [expired, what].filter(Boolean).join(' ');
  }

  const reopened = h('p', { role: 'status' });
  function openAgain(source: string) {
    track = recheckOld(parseProject(source), optionsFor(now));
    draw();
    const [ready, open] = [finalCues(track).length, openClashes(track).length];
    reopened.textContent = `${t('Abierto de nuevo.', 'Opened again.')} ${ready ? t('Tu decisión sigue ahí y se puede publicar.', 'Your decision is still there and can be published.') : open ? t('La diferencia sigue pendiente.', 'The difference is still to decide.') : t('No hay nada aprobado.', 'Nothing is approved.')}`;
  }
  const again = h('button', { type: 'button', className: 'button', onclick: () => {
    review?.commit();
    openAgain(serializeProject(track));
  } }, t('Guardar, cerrar y volver a abrir', 'Save, close and open again'));
  const fileInput = h('input', { type: 'file', id: 'voice-project', accept: '.json,application/json', onchange: async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      openAgain(await file.text());
    } catch {
      reopened.textContent = t('Ese fichero no es un proyecto de esta aplicación.', 'That file is not a project of this app.');
    }
  } });

  const element = h(
    'div',
    { className: 'demo' },
    h('h1', { tabindex: '-1' }, t('Cuando la voz y la pantalla no coinciden', 'When the voice and the screen do not agree')),
    h('p', { className: 'lead' }, t('Una diapositiva y tres formas de contarla. Comprueba qué oiría alguien que no ve la pantalla, y quién se entera del error antes.', 'One slide and three ways of telling it. Check what somebody who does not see the screen would hear, and who notices the mistake first.')),
    h('p', { className: 'note' }, t('Preparado de antemano: los tres vídeos y la lectura de la imagen. Hecho ahora, en este ordenador: la comparación con la voz, los avisos, la comprobación de lo que escribas, tu aprobación y los ficheros.', 'Made beforehand: the three videos and the reading of the picture. Made now, on this computer: the comparison with the voice, the warnings, the check of what you write, your approval and the files.')),
    h(
      'section',
      { 'aria-labelledby': 'v1' },
      h('h2', { id: 'v1' }, t('1. Elige cómo lo cuenta la clase', '1. Choose how the lecture tells it')),
      h('div', { className: 'actions', role: 'group', 'aria-labelledby': 'v1' }, buttons),
      result,
      h('p', { className: 'actions' }, goReview),
      h('p', {}, t('Lo que dice la voz:', 'What the voice says:')),
      transcript,
    ),
    h('section', { 'aria-labelledby': 'v2' }, h('h2', { id: 'v2' }, t('2. Escúchala como un estudiante', '2. Listen to it as a student')), h('p', { className: 'help' }, t('Aquí solo suena lo que hayas aprobado.', 'Only what you have approved is heard here.')), player),
    h('section', { 'aria-label': t('3. Decide', '3. Decide') }, reviewBox),
    h('section', { 'aria-labelledby': 'v4' }, h('h2', { id: 'v4' }, t('4. Publica o guárdalo para otro día', '4. Publish it or keep it for another day')), exportsBox,
      h('p', { className: 'actions' }, again),
      h('div', { className: 'field' }, h('label', { for: 'voice-project' }, t('O abre un proyecto guardado', 'Or open a saved project')), fileInput),
      reopened),
    h('p', { className: 'note' }, t('Clase sintética: el gráfico, las cifras y la voz están generados. Nada de esto se ha probado todavía con estudiantes.', 'Synthetic lecture: the chart, the figures and the voice are generated. None of this has been tried with students yet.')),
  );
  choose(0);
  return {
    title: t('Cuando la voz y la pantalla no coinciden', 'When the voice and the screen do not agree'),
    element,
    destroy: () => {
      panel?.destroy();
      versions.forEach((v) => URL.revokeObjectURL(v.url));
    },
  };
}
