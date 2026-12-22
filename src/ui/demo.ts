import { editCue } from '../edu/build';
import type { PrivacyLedger } from '../edu/ledger';
import type { EduTrack } from '../edu/types';
import { parseCaptions } from '../track/vtt';
import type { View } from './app';
import { announce, h, replace } from './dom';
import { frameWithBoxes, provenance, saidAndSeen } from './evidence';
import { issueText, lang, t } from './i18n';
import { lecturePanel, type LecturePanel } from './lecturePanel';
import { privacyReport } from './privacy';

export interface Recorded {
  browser: string;
  milliseconds: number;
  ledger: PrivacyLedger;
  track: EduTrack;
}

export async function loadRecorded(language: 'es' | 'en'): Promise<Recorded> {
  const response = await fetch(`demo/lecture-${language}.json`);
  if (!response.ok) throw new Error('demo-missing');
  return (await response.json()) as Recorded;
}

export async function demoView(): Promise<View> {
  const recorded = await loadRecorded(lang);
  const track = recorded.track;
  const scene = track.scenes[0];
  const cue = track.cues[0];
  const src = `demo/lecture-${lang}.mp4`;
  let panel: LecturePanel | null = null;

  // 1. Sound only, as someone who cannot see the screen gets it.
  const audio = h('audio', { src: `${src}#t=0,${scene.end}`, preload: 'metadata' });
  const answer = h('div', { className: 'answer', hidden: true });
  const listen = h(
    'button',
    {
      type: 'button',
      className: 'button primary',
      onclick: () => {
        if (!audio.paused) return audio.pause();
        panel?.video.pause();
        audio.currentTime = 0;
        void audio.play();
      },
    },
    t('Escuchar solo el sonido', 'Listen to the sound only'),
  );
  const label = () => (listen.textContent = audio.paused ? t('Escuchar solo el sonido', 'Listen to the sound only') : t('Parar', 'Stop'));
  audio.addEventListener('play', label);
  audio.addEventListener('pause', label);
  audio.addEventListener('timeupdate', () => audio.currentTime >= scene.end - 0.15 && audio.pause());

  const withDescription = h('div', {});
  const start = h(
    'button',
    {
      type: 'button',
      className: 'button primary',
      onclick: () => {
        audio.pause();
        if (!panel) return;
        panel.video.currentTime = 0;
        void panel.video.play();
        panel.element.scrollIntoView({ block: 'nearest' });
      },
    },
    t('Escuchar con audiodescripción', 'Listen with audio description'),
  );
  // The chart answers the question, so nothing of it is on the page until the person has answered.
  const rest = h('div', { hidden: true });
  const skip = h('button', { type: 'button', className: 'button', onclick: () => showRest(true) }, t('Saltar la pregunta', 'Skip the question'));
  const showRest = (moveFocus: boolean) => {
    rest.hidden = false;
    skip.hidden = true;
    if (moveFocus) start.focus();
  };
  const reveal = (text: string) => {
    replace(answer, h('p', {}, text));
    answer.hidden = false;
    showRest(false);
    announce(text);
  };
  const unsure = t('Exacto: con el sonido no se puede saber. El dato solo estaba en la pantalla. Escúchalo ahora con audiodescripción.', 'Right: the sound does not tell. The figure was only on the screen. Now listen with audio description.');
  const guess = t('Puede ser, pero el sonido no lo dice: el dato solo estaba en la pantalla. Compruébalo ahora con audiodescripción.', 'Maybe, but the sound does not say it: the figure was only on the screen. Check it now with audio description.');

  panel = lecturePanel(src, () => track, { includePending: true });
  replace(withDescription, panel.element);

  // 3. Try to break it.
  const issues = h('div', { className: 'issues', role: 'status' });
  const edit = h('textarea', { id: 'demo-edit', rows: 3, lang });
  edit.value = cue.text;
  const verify = () => {
    const checked = editCue(cue, edit.value, scene, track.language);
    replace(
      issues,
      checked.issues.length
        ? [h('p', { className: 'stop' }, t('No se publicaría sin revisión:', 'It would not be published without review:')), h('ul', {}, checked.issues.map((i) => h('li', {}, issueText(i))))]
        : h('p', { className: 'ok' }, t('Todas las cifras de la frase están respaldadas por la pantalla.', 'Every figure in the sentence is backed by the screen.')),
    );
  };
  let timer: ReturnType<typeof setTimeout>;
  edit.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(verify, 350);
  });
  verify();
  const put = (text: string) => {
    edit.value = text;
    verify();
  };

  // 4. Privacy, recorded and live.
  const report = h('div', {}, privacyReport(recorded.ledger, 'private', false));
  const progress = h('p', { role: 'status' });
  const seconds = (ms: number) => (ms / 1000).toFixed(1).replace('.', t(',', '.'));
  const again = h(
    'button',
    {
      type: 'button',
      className: 'button',
      onclick: async () => {
        again.disabled = true;
        progress.textContent = t('Analizando el vídeo en este ordenador…', 'Analysing the video on this computer…');
        try {
          const [{ analyzeLecture }, video, captions] = await Promise.all([import('../edu/analyze'), fetch(src).then((r) => r.blob()), fetch(`demo/lecture-${lang}.vtt`).then((r) => r.text())]);
          const result = await analyzeLecture(video, { title: track.title, fileName: track.fileName, language: track.language, level: 'academic', captions: parseCaptions(captions) });
          const same = result.track.cues.every((c, i) => c.text === track.cues[i]?.text);
          progress.textContent = `${t(`Hecho en ${seconds(result.milliseconds)} segundos, para un vídeo de ${Math.round(track.duration)}.`, `Done in ${seconds(result.milliseconds)} seconds, for a video of ${Math.round(track.duration)}.`)} ${same ? t('Las descripciones son las mismas que las guardadas.', 'The descriptions are the same as the recorded ones.') : t('Alguna descripción es distinta de la guardada.', 'Some description differs from the recorded one.')}`;
          replace(report, h('h3', {}, t('Análisis hecho ahora', 'Analysis made just now')), privacyReport(result.ledger, 'private', true), h('ul', { lang }, result.track.cues.map((c) => h('li', {}, c.text))));
        } catch {
          progress.textContent = t('Este navegador no ha podido repetir el análisis. Los resultados guardados siguen siendo válidos.', 'This browser could not repeat the analysis. The recorded results still stand.');
        } finally {
          again.disabled = false;
        }
      },
    },
    t('Repetir el análisis ahora, en este navegador', 'Repeat the analysis now, in this browser'),
  );

  const held = track.cues.map((c, i) => ({ c, s: track.scenes[i] })).filter(({ c }) => c.status === 'review');
  rest.append(
    h('section', { 'aria-labelledby': 'd2' }, h('h2', { id: 'd2' }, t('2. La misma clase, con audiodescripción', '2. The same lecture, with audio description')), h('p', {}, start), withDescription),
    h(
      'section',
      { 'aria-labelledby': 'd3' },
      h('h2', { id: 'd3' }, t('3. De dónde sale cada dato', '3. Where each figure comes from')),
      saidAndSeen(scene, track.language, 'h3'),
      frameWithBoxes(scene, `demo/${lang}-${scene.id}.jpg`),
      h('p', {}, t('Las cifras se leen en la imagen y se comparan con la altura medida de las barras. La diferencia es una resta.', 'The figures are read in the picture and compared with the measured height of the bars. The difference is a subtraction.')),
      h('details', {}, h('summary', {}, t('Ver el origen de cada dato', 'See the origin of each figure')), provenance(scene, track.language)),
      held.length ? h('p', {}, t('En esta clase hay una escena que la aplicación no ha podido leer bien. No la publica: espera a que la revise el profesor.', 'In this lecture there is one scene the app could not read well. It does not publish it: it waits for the teacher to review it.')) : null,
    ),
    h(
      'section',
      { 'aria-labelledby': 'd4' },
      h('h2', { id: 'd4' }, t('4. Intenta colarle un error', '4. Try to slip a mistake past it')),
      h('div', { className: 'field wide' }, h('label', { for: 'demo-edit' }, t('Descripción que revisa el profesor', 'Description the teacher reviews')), edit),
      h(
        'p',
        { className: 'actions' },
        h('button', { type: 'button', className: 'button', onclick: () => put(cue.text.replace('91', '95')) }, t('Cambiar 91 por 95', 'Change 91 to 95')),
        h('button', { type: 'button', className: 'button', onclick: () => put(cue.text.replace(/\bsube\b/u, 'baja').replace(/\brises\b/u, 'falls')) }, t('Decir que baja', 'Say it falls')),
        h('button', { type: 'button', className: 'button', onclick: () => put(cue.text) }, t('Volver al original', 'Back to the original')),
      ),
      issues,
    ),
    h('section', { 'aria-labelledby': 'd5' }, h('h2', { id: 'd5' }, t('5. Qué ha salido de tu ordenador', '5. What left your computer')), report, h('p', {}, again), progress),
  );
  const element = h(
    'div',
    { className: 'demo' },
    h('h1', { tabindex: '-1' }, t('Escucha esta clase sin mirarla', 'Listen to this lecture without looking')),
    h(
      'section',
      { 'aria-labelledby': 'd1' },
      h('h2', { id: 'd1' }, t('1. ¿Qué diferencia hay entre los dos resultados?', '1. What is the difference between the two results?')),
      h('p', {}, listen),
      audio,
      h(
        'p',
        { className: 'actions', role: 'group', 'aria-label': t('Tu respuesta', 'Your answer') },
        h('button', { type: 'button', className: 'button', onclick: () => reveal(guess) }, t('Unos 10 puntos', 'About 10 points')),
        h('button', { type: 'button', className: 'button', onclick: () => reveal(guess) }, t('Unos 30 puntos', 'About 30 points')),
        h('button', { type: 'button', className: 'button', onclick: () => reveal(unsure) }, t('No se puede saber', 'There is no way to know')),
      ),
      answer,
      h('p', {}, skip),
    ),
    rest,
    h(
      'p',
      { className: 'note' },
      t(
        `Clase sintética: las diapositivas, las cifras y la voz del profesor están generadas. Las descripciones son el resultado real de la aplicación, sin correcciones, guardado el ${new Date(track.createdAt).toLocaleDateString('es')} (${recorded.browser}; ${seconds(recorded.milliseconds)} s de análisis en una máquina de servidor).`,
        `Synthetic lecture: the slides, the figures and the teacher's voice are generated. The descriptions are the app's real output, uncorrected, recorded on ${new Date(track.createdAt).toLocaleDateString('en-GB')} (${recorded.browser}; ${seconds(recorded.milliseconds)} s of analysis on a server machine).`,
      ),
    ),
  );
  return {
    title: t('Demostración', 'Demonstration'),
    element,
    destroy: () => {
      audio.pause();
      panel?.destroy();
    },
  };
}
