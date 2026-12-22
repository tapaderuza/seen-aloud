import { BRAND } from '../brand';
import { fingerprint, sameVideo } from '../edu/fingerprint';
import { approve } from '../edu/review';
import type { EduTrack } from '../edu/types';
import { finalCues, parseProject } from '../export/project';
import { parseCaptions } from '../track/vtt';
import type { View } from './app';
import { loadRecorded } from './demo';
import { announce, h, replace } from './dom';
import { lang, t } from './i18n';
import { lecturePanel, type LecturePanel } from './lecturePanel';

/** A description track from any tool, without evidence: one scene per line. */
export function trackFromVtt(source: string, fileName: string, language: 'es' | 'en'): EduTrack {
  const cues = parseCaptions(source);
  if (!cues.length) throw new Error('empty');
  const track: EduTrack = {
    format: 'seen-aloud-edu',
    version: 2,
    title: fileName,
    fileName,
    duration: cues[cues.length - 1].end,
    language,
    createdAt: new Date().toISOString(),
    speechFrom: 'unknown',
    scenes: cues.map((c, i) => ({
      id: `s${i + 1}`,
      index: i,
      start: c.start,
      end: cues[i + 1]?.start ?? c.end,
      keyframeTime: c.start,
      kind: 'general',
      kindReasons: [],
      reading: { width: 1280, height: 720, phrases: [], shapes: [], unread: [], flatness: 0 },
      facts: [],
      gap: { hasTranscript: false, said: '', pointers: [], status: {} },
      producers: [],
    })),
    // The track was made elsewhere and published by its author, so its lines count as approved.
    // They always hold the video: how long the gap is cannot be known from the track.
    cues: cues.map((c, i) => ({
      sceneId: `s${i + 1}`,
      start: c.start,
      end: c.end,
      extended: true,
      level: 'academic',
      levels: { essential: c.text, detailed: c.text, academic: c.text, extended: c.text },
      text: c.text,
      status: 'supported',
      issues: [],
      review: 'pending',
    })),
  };
  return { ...track, cues: track.cues.map((c, i) => approve(c, track.scenes[i])) };
}

export function studentView(): View {
  let track: EduTrack | null = null;
  let url: string | null = null;
  let panel: LecturePanel | null = null;
  const stage = h('div', {});
  const error = h('p', { role: 'alert', className: 'error' });
  const videoInput = h('input', { type: 'file', id: 'st-video', accept: 'video/*' });
  const trackInput = h('input', { type: 'file', id: 'st-track', accept: '.json,.vtt,application/json,text/vtt' });

  const show = (src: string, tr: EduTrack, example = false, warning = '') => {
    panel?.destroy();
    track = tr;
    // The example is shown as the app wrote it, with nobody's corrections.
    panel = lecturePanel(src, () => track, { includePending: example });
    const heading = h('h2', { tabindex: '-1' }, tr.title);
    replace(stage, heading, warning ? h('p', { className: 'note' }, warning) : null, panel.element);
    heading.focus();
  };
  const open = async () => {
    error.textContent = '';
    const video = videoInput.files?.[0];
    const file = trackInput.files?.[0];
    if (!video || !file) {
      error.textContent = t('Faltan ficheros: elige el vídeo y el fichero de descripciones.', 'Files are missing: choose the video and the description file.');
      (video ? trackInput : videoInput).focus();
      return;
    }
    try {
      const source = await file.text();
      const tr = file.name.toLowerCase().endsWith('.vtt') ? trackFromVtt(source, video.name, lang) : parseProject(source);
      if (!finalCues(tr).length) {
        error.textContent = t('Ese proyecto no tiene ninguna descripción aprobada por el profesor. Pídele el fichero terminado.', 'That project has no description approved by the teacher. Ask for the finished file.');
        trackInput.focus();
        return;
      }
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(video);
      // A copy compressed again by the campus is another file too, so this tells and does not stop.
      const other = sameVideo(tr, await fingerprint(video)) === false;
      show(url, tr, false, other ? t('Este vídeo no es el mismo fichero con el que trabajó el profesor. Si es una copia comprimida, no pasa nada. Si las descripciones no encajan, pídele el vídeo original.', 'This video is not the same file the teacher worked with. If it is a compressed copy, that is fine. If the descriptions do not fit, ask for the original video.') : '');
    } catch {
      error.textContent = t(`Ese fichero de descripciones no se puede leer. Tiene que ser un proyecto de ${BRAND.name} (.json) o una pista WebVTT (.vtt).`, `That description file cannot be read. It has to be a ${BRAND.name} project (.json) or a WebVTT track (.vtt).`);
      trackInput.focus();
    }
  };

  const element = h(
    'div',
    { className: 'student' },
    h('h1', { tabindex: '-1' }, t('Escuchar una clase', 'Listen to a lecture')),
    h('p', {}, t('Abre el vídeo y el fichero de descripciones que te haya dado el profesor. Los ficheros no se suben a ningún sitio.', 'Open the video and the description file your teacher gave you. The files are not uploaded anywhere.')),
    h(
      'div',
      { className: 'fields' },
      h('div', { className: 'field' }, h('label', { for: 'st-video' }, t('Vídeo', 'Video')), videoInput),
      h('div', { className: 'field' }, h('label', { for: 'st-track' }, t('Descripciones (.json o .vtt)', 'Descriptions (.json or .vtt)')), trackInput),
    ),
    error,
    h(
      'p',
      { className: 'actions' },
      h('button', { type: 'button', className: 'button primary', onclick: () => void open() }, t('Abrir la clase', 'Open the lecture')),
      h(
        'button',
        {
          type: 'button',
          className: 'button',
          onclick: async () => {
            try {
              const recorded = await loadRecorded(lang);
              show(`demo/lecture-${lang}.mp4`, recorded.track, true);
              announce(t('Clase de ejemplo abierta', 'Example lecture opened'));
            } catch {
              error.textContent = t('La clase de ejemplo no se ha podido cargar.', 'The example lecture could not be loaded.');
            }
          },
        },
        t('Probar con la clase de ejemplo', 'Try the example lecture'),
      ),
    ),
    stage,
  );
  return {
    title: t('Escuchar una clase', 'Listen to a lecture'),
    element,
    destroy: () => {
      panel?.destroy();
      if (url) URL.revokeObjectURL(url);
    },
  };
}
