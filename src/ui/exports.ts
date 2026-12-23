import { baseName, finalCues, openClashes, pendingCount, serializeProject, toCues } from '../export/project';
import type { EduTrack } from '../edu/types';
import { serializeDescriptionsVtt, serializeScript } from '../track/vtt';
import { announce, download, h, replace } from './dom';
import { t } from './i18n';

interface Source {
  track: () => EduTrack;
  video: () => File | null;
  saved: () => void;
  /** Takes the person to a scene that stops the export. */
  goTo: (scene: number) => void;
}

export function exportSection({ track, video, saved, goTo }: Source): HTMLElement {
  const status = h('p', { role: 'status' });
  const bar = h('progress', { max: '1', value: '0', hidden: true, 'aria-label': t('Progreso de la exportación', 'Export progress') });
  const cancel = h('button', { type: 'button', className: 'button', hidden: true, onclick: () => abort?.abort() }, t('Cancelar', 'Cancel'));
  let abort: AbortController | null = null;
  const name = (extra: string) => `${baseName(track().fileName)}${extra}`;
  const text = (content: string, file: string, type: string) => download(new Blob([content], { type: `${type};charset=utf-8` }), file);

  /** Voice, exact places, and the finished video or sound. All of it runs in this page. */
  async function render(what: 'audio' | 'video' | 'course') {
    const tr = track();
    if (stopped(tr)) return;
    const file = video();
    const cues = finalCues(tr);
    if (!cues.length) return void nothing();
    if (!file && what !== 'audio') return void (status.textContent = t('Elige arriba el vídeo original para poder exportarlo.', 'Choose the original video above to be able to export it.'));
    abort = new AbortController();
    cancel.hidden = false;
    bar.hidden = false;
    bar.value = 0;
    status.textContent = t('Preparando la voz…', 'Preparing the voice…');
    const buttons = [...element.querySelectorAll<HTMLButtonElement>('li button')];
    buttons.forEach((b) => (b.disabled = true));
    try {
      const [{ planTimeline, mix, wav, speechFrom }, { sharedVoice }, { VOICE_RATE }] = await Promise.all([import('../export/timeline'), import('../voice/speaker'), import('../voice/pico')]);
      const voices: Float32Array[] = [];
      for (const c of cues) voices.push(await sharedVoice().synthesize(c.text, tr.language));
      const timeline = planTimeline(cues, voices.map((v) => v.length / VOICE_RATE), tr.duration, speechFrom(tr.gaps, tr.duration));
      if (what === 'audio') {
        download(wav(mix(timeline, voices, VOICE_RATE, VOICE_RATE)[0], VOICE_RATE), name(t('-descripciones.wav', '-descriptions.wav')));
      } else {
        status.textContent = t('Creando el vídeo en este ordenador…', 'Making the video on this computer…');
        const [{ renderVideo, soundOf }] = await Promise.all([import('../export/video')]);
        const result = await renderVideo(file!, timeline, voices, VOICE_RATE, await soundOf(file!), (f) => (bar.value = f), abort.signal);
        if (what === 'video') download(result.blob, name(t(`-audiodescrito.${result.extension}`, `-described.${result.extension}`)));
        else {
          const { coursePackage } = await import('../export/course');
          download(await coursePackage(tr, result, timeline.lines), name('-scorm.zip'));
        }
      }
      status.textContent = t('Descarga lista.', 'Download ready.');
    } catch (e) {
      if (abort.signal.aborted) status.textContent = t('Exportación cancelada.', 'Export cancelled.');
      else {
        console.error(e);
        status.textContent = t('No se ha podido exportar. Este navegador quizá no sabe crear vídeo; el audio, la pista y el guion sí están disponibles.', 'The export failed. This browser may not be able to make video; the sound, the track and the script are still available.');
      }
    } finally {
      abort = null;
      cancel.hidden = true;
      bar.hidden = true;
      buttons.forEach((b) => (b.disabled = false));
    }
  }

  const item = (label: string, help: string, act: () => void) => h('li', {}, h('button', { type: 'button', className: 'button', onclick: act }, label), h('p', { className: 'help' }, help));
  const nothing = () => (status.textContent = t('No hay ninguna descripción aprobada. Aprueba al menos una.', 'No description is approved. Approve at least one.'));
  /** A finished file would carry the difference to a student who cannot see it. A draft can always be saved. */
  const stopped = (tr: EduTrack): boolean => {
    const open = openClashes(tr);
    if (!open.length) return false;
    const which = open.map((i) => i + 1).join(', ');
    replace(status,
      open.length === 1
        ? t(`Falta decidir una cosa: en la escena ${which}, la voz y la pantalla no coinciden. Corrígela, apruébala o descártala. Mientras tanto puedes guardar el proyecto editable. `, `One thing is still to decide: in scene ${which}, the voice and the screen do not agree. Correct it, approve it or leave it out. In the meantime you can save the editable project. `)
        : t(`Falta decidir en las escenas ${which}: la voz y la pantalla no coinciden. Corrígelas, apruébalas o descártalas. Mientras tanto puedes guardar el proyecto editable. `, `Scenes ${which} are still to decide: the voice and the screen do not agree. Correct them, approve them or leave them out. In the meantime you can save the editable project. `),
      h('button', { type: 'button', className: 'button', onclick: () => goTo(open[0]) }, t(`Ir a la escena ${open[0] + 1}`, `Go to scene ${open[0] + 1}`)));
    return true;
  };
  const ready = (act: (tr: EduTrack) => void) => {
    const tr = track();
    if (stopped(tr)) return;
    if (!finalCues(tr).length) return void nothing();
    warnPending();
    act(tr);
  };
  const warnPending = () => {
    const n = pendingCount(track());
    if (n) announce(t(`${n} descripciones sin revisar no se han incluido`, `${n} descriptions still to review were not included`));
  };
  const element = h(
    'div',
    { className: 'exports' },
    h('p', {}, t('Solo se incluyen las descripciones que has aprobado, tal como las aprobaste.', 'Only the descriptions you approved are included, as you approved them.')),
    h(
      'ul',
      {},
      item(t('Proyecto editable', 'Editable project'), t('Para seguir otro día o dárselo a tus estudiantes. Contiene texto, no imágenes. Incluye también lo pendiente.', 'To go on another day or give to your students. It holds text, not pictures. It also includes what is still to review.'), () => {
        // A draft says so in its name, so nobody hands it out as the finished track.
        const tr = track();
        text(serializeProject(tr), name(`${pendingCount(tr) ? t('-borrador', '-draft') : ''}.seenaloud.json`), 'application/json');
        saved();
      }),
      item(t('Vídeo con audiodescripción', 'Video with audio description'), t('La voz va mezclada y la imagen se detiene cuando hace falta. Se crea aquí y tarda más o menos como el vídeo.', 'The voice is mixed in and the picture is held when needed. It is made here and takes about as long as the video.'), () => (openClashes(track()).length || warnPending(), void render('video'))),
      item(t('Paquete para el campus virtual (SCORM 1.2)', 'Package for the virtual campus (SCORM 1.2)'), t('El vídeo descrito y el texto de las descripciones en una página accesible. Pruébalo en tu campus antes de publicarlo.', 'The described video and the text of the descriptions in an accessible page. Try it on your campus before publishing.'), () => (openClashes(track()).length || warnPending(), void render('course'))),
      item(t('Solo la voz (WAV)', 'Voice only (WAV)'), t('Las descripciones en su sitio y silencio entre ellas, con los tiempos del vídeo exportado.', 'The descriptions in place with silence between them, timed to the exported video.'), () => (openClashes(track()).length || warnPending(), void render('audio'))),
      item(t('Pista de descripciones (WebVTT)', 'Description track (WebVTT)'), t('Para reproductores que la admiten. Tiempos del vídeo original.', 'For players that support it. Timed to the original video.'), () => ready((tr) => text(serializeDescriptionsVtt(toCues(tr), tr.title), name(`.${tr.language}.descriptions.vtt`), 'text/vtt'))),
      item(t('Guion', 'Script'), t('Texto con tiempos, para una locución profesional.', 'Text with times, for a professional voice.'), () => ready((tr) => text(serializeScript(toCues(tr)), name(t('-guion.txt', '-script.txt')), 'text/plain'))),
    ),
    bar,
    cancel,
    status,
  );
  return element;
}
