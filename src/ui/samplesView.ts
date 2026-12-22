import { NOTICES } from '../edu/types';
import type { View } from './app';
import { announce, h, replace } from './dom';
import { frameWithBoxes, provenance, saidAndSeen } from './evidence';
import { issueText, kindName, lang, t } from './i18n';
import { lecturePanel, type LecturePanel } from './lecturePanel';
import { loadSample, sampleName, samplePicture, SAMPLES, sampleVideo, type Sample } from './samples';

/** Three short lectures to listen to with and without description, and where each sentence comes from. */
export function samplesView(): View {
  let panel: LecturePanel | null = null;
  let turn = 0;
  const stage = h('div', { className: 'stage' });

  const start = (on: boolean) => {
    if (!panel) return;
    const toggle = panel.element.querySelector<HTMLButtonElement>('.toggle');
    if (toggle && toggle.getAttribute('aria-pressed') !== String(on)) toggle.click();
    panel.video.currentTime = 0;
    void panel.video.play();
    panel.element.scrollIntoView({ block: 'nearest' });
  };

  const open = async (s: Sample, move: boolean) => {
    const mine = ++turn;
    buttons.forEach((b, i) => (SAMPLES[i] === s ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    let recorded;
    try {
      recorded = await loadSample(s, lang);
    } catch {
      if (mine === turn) replace(stage, h('p', { role: 'alert', className: 'error' }, t('Este ejemplo no se ha podido cargar. Comprueba la conexión.', 'This example could not be loaded. Check the connection.')));
      return;
    }
    if (mine !== turn) return;
    panel?.destroy();
    const { track } = recorded;
    panel = lecturePanel(sampleVideo(s, lang), () => track, { includePending: true });
    const heading = h('h2', { id: 'sample', tabindex: '-1' }, sampleName(s));
    replace(
      stage,
      h(
        'section',
        { 'aria-labelledby': 'sample' },
        heading,
        h(
          'p',
          { className: 'actions' },
          h('button', { type: 'button', className: 'button primary', onclick: () => start(true) }, t('Escuchar con audiodescripción', 'Listen with audio description')),
          h('button', { type: 'button', className: 'button', onclick: () => start(false) }, t('Escuchar la original', 'Listen to the original')),
        ),
        panel.element,
      ),
      h(
        'section',
        { 'aria-labelledby': 'sample-why' },
        h('h2', { id: 'sample-why' }, t('De dónde sale cada frase', 'Where each sentence comes from')),
        track.scenes.map((scene, i) => {
          const cue = track.cues[i];
          const doubts = cue.issues.filter((x) => !NOTICES.has(x.code));
          return h(
            'details',
            {},
            h('summary', {}, `${i + 1}. ${kindName(scene.kind)}${doubts.length ? t(' (espera a una persona)', ' (waits for a person)') : ''}`),
            h('p', { className: 'told', lang }, cue.text),
            doubts.length ? h('div', { className: 'issues' }, h('ul', {}, doubts.map((x) => h('li', {}, issueText(x))))) : null,
            saidAndSeen(scene, track.language, 'h3'),
            frameWithBoxes(scene, samplePicture(s, lang, scene.id)),
            provenance(scene, track.language),
          );
        }),
        h('p', { className: 'actions' }, h('a', { className: 'button', href: `#/profesor?ejemplo=${s}` }, t('Corregirla y aprobarla como docente', 'Correct it and approve it as a teacher'))),
      ),
    );
    if (move) {
      heading.focus();
      announce(t('Ejemplo abierto', 'Example opened'));
    }
  };
  const buttons = SAMPLES.map((s) => h('button', { type: 'button', className: 'button', onclick: () => void open(s, true) }, sampleName(s)));
  void open('lecture', false);

  return {
    title: t('Clases de ejemplo', 'Example lectures'),
    element: h(
      'div',
      { className: 'samples' },
      h('h1', { tabindex: '-1' }, t('Clases de ejemplo', 'Example lectures')),
      h('p', { className: 'lead' }, t('Escucha la misma clase con y sin audiodescripción. Prueba a no mirar la pantalla.', 'Listen to the same lecture with and without audio description. Try not to look at the screen.')),
      h('p', { className: 'actions', role: 'group', 'aria-label': t('Elegir ejemplo', 'Choose an example') }, buttons),
      stage,
      h('p', { className: 'note' }, t('Las diapositivas, las cifras y la voz del profesor son inventadas. Las descripciones son las de la aplicación, sin corregir.', 'The slides, the figures and the teacher’s voice are made up. The descriptions are those of the app, uncorrected.'), ' ', h('a', { href: '#/demo' }, t('Hacer la demostración guiada', 'Take the guided demonstration'))),
    ),
    destroy: () => {
      turn++;
      panel?.destroy();
    },
  };
}
