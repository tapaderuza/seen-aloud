import { BRAND } from '../brand';
import type { Deck } from '../edu/deck';
import type { AppMode } from '../ai/engine';
import type { AnalyzeResult, EduStage } from '../edu/analyze';
import type { BuildOptions } from '../edu/build';
import { fingerprint, sameVideo, withVideo } from '../edu/fingerprint';
import type { PrivacyLedger } from '../edu/ledger';
import { DETAIL_LEVELS, type DetailLevel, type EduCue, type EduTrack } from '../edu/types';
import { recheckOld } from '../edu/recheck';
import { baseName, parseProject } from '../export/project';
import { captionsVtt, speechReady, transcribe } from '../edu/speech';
import { readFirebaseEnv } from '../firebase/env';
import { parseCaptions } from '../track/vtt';
import type { View } from './app';
import { announce, clock, download, h, replace } from './dom';
import { exportSection } from './exports';
import { lang, levelName, t } from './i18n';
import { lecturePanel, type LecturePanel } from './lecturePanel';
import { localService } from './localService';
import { modeHelp, modeName, privacyReport } from './privacy';
import { forget, keep, kept } from './recovery';
import { reviewPanel, type ReviewPanel } from './review';
import { isSample, sampleForReview, sampleName } from './samples';
import { longWait } from './wait';

const unsaved = (on: boolean) => (document.body.dataset.unsaved = on ? 'yes' : 'no');

class SpeechError extends Error {}

function speechFailure(e: unknown): string {
  switch (e instanceof Error ? e.message : '') {
    case 'key':
      return t('El programa no acepta esa clave. Copia la que muestra al arrancar.', 'The program does not accept that key. Copy the one it shows when it starts.');
    case 'not-local':
      return t('Esa dirección no es de este ordenador. Usa la que muestra el programa.', 'That address is not on this computer. Use the one the program shows.');
    case 'no-speech':
      return t('El programa ha arrancado sin la parte de voz. Arráncalo con «--only speech».', 'The program was started without the speech part. Start it with “--only speech”.');
    case 'busy':
      return t('El programa está ocupado con otra petición. Prueba dentro de un momento.', 'The program is busy with another request. Try again in a moment.');
    default:
      return t('El programa de este ordenador no responde. Comprueba que está arrancado, o quita la opción y analiza sin subtítulos.', 'The program on this computer does not answer. Check that it is running, or turn the option off and analyse without captions.');
  }
}

export function teacherView(): View {
  let track: EduTrack | null = null;
  let build: BuildOptions | null = null;
  let frames = new Map<string, string>();
  let ledger: PrivacyLedger | null = null;
  let mode: AppMode = 'private';
  let video: File | null = null;
  let url: string | null = null;
  let panel: LecturePanel | null = null;
  let abort: AbortController | null = null;
  /** The words come from the program on this computer, not from captions made by a person. */
  let heard = false;
  /** Moments in which a page of the teacher's PDF was recognised. */
  let paged: { of: number; found: number } | null = null;

  const cloudReady = readFirebaseEnv() !== null;
  const error = h('p', { role: 'alert', className: 'error' });
  const results = h('div', {});
  const videoInput = h('input', { type: 'file', id: 'te-video', accept: 'video/*' });
  const captionsInput = h('input', { type: 'file', id: 'te-captions', accept: '.vtt,.srt,text/vtt' , 'aria-describedby': 'te-captions-help' });
  const deckInput = h('input', { type: 'file', id: 'te-deck', accept: '.pdf,application/pdf', 'aria-describedby': 'te-deck-help' });
  const projectInput = h('input', { type: 'file', id: 'te-project', accept: '.json,application/json' });
  const language = h('select', { id: 'te-language' }, h('option', { value: 'es', selected: lang === 'es' }, 'Español'), h('option', { value: 'en', selected: lang === 'en' }, 'English'));
  const level = h('select', { id: 'te-level' }, DETAIL_LEVELS.map((l) => h('option', { value: l, selected: l === 'academic' }, levelName(l))));
  const speechAddress = h('input', { id: 'te-speech-address', type: 'url', value: localService.address, autocomplete: 'off', oninput: () => (localService.address = speechAddress.value.trim()) });
  const speechKey = h('input', { id: 'te-speech-key', type: 'password', value: localService.key, autocomplete: 'off', oninput: () => (localService.key = speechKey.value.trim()) });
  const speechFields = h(
    'div',
    { hidden: true },
    h('div', { className: 'field' }, h('label', { for: 'te-speech-address' }, t('Dirección (solo de este ordenador)', 'Address (this computer only)')), speechAddress),
    h('div', { className: 'field' }, h('label', { for: 'te-speech-key' }, t('Clave que muestra el programa', 'Key shown by the program')), speechKey),
  );
  const listen = h('input', { type: 'checkbox', id: 'te-speech', 'aria-describedby': 'te-speech-help', onchange: () => (speechFields.hidden = !listen.checked) });
  const nano = h('input', { type: 'checkbox', id: 'te-nano', 'aria-describedby': 'te-nano-help' });
  const nanoRow = h(
    'div',
    { hidden: true },
    h('label', { className: 'check' }, nano, t('Añadir también frases de Gemini Nano, en este ordenador', 'Also add sentences by Gemini Nano, on this computer')),
    h('p', { className: 'help', id: 'te-nano-help' }, t('Sirve para lo que no es texto ni datos. Esas frases no se pueden comprobar, así que quedan pendientes de tu revisión.', 'Useful for what is not text or data. Those sentences cannot be checked, so they wait for your review.')),
  );
  const modes = h(
    'fieldset',
    { className: 'modes' },
    h('legend', {}, t('Privacidad', 'Privacy')),
    (['private', 'hybrid', 'cloud'] as const).map((m) => {
      const off = m !== 'private' && !cloudReady;
      return h(
        'div',
        {},
        h(
          'label',
          { className: 'check' },
          h('input', { type: 'radio', name: 'te-mode', value: m, checked: m === 'private', disabled: off, 'aria-describedby': `te-${m}`, onchange: () => ((mode = m), void showNano()) }),
          modeName(m),
        ),
        h('p', { className: 'help', id: `te-${m}` }, off ? t('No disponible: esta copia no está conectada a Firebase.', 'Not available: this copy is not connected to Firebase.') : modeHelp(m)),
      );
    }),
  );
  const showNano = async () => {
    const { readDeviceAvailability } = await import('../ai/availability');
    const ready = (await readDeviceAvailability(language.value as 'es' | 'en').catch(() => 'unsupported')) === 'available';
    nanoRow.hidden = !(mode === 'private' && ready);
  };
  void showNano();

  const bar = h('progress', { max: '1', value: '0', 'aria-label': t('Progreso del análisis', 'Analysis progress') });
  const stageText = h('p', { role: 'status' });
  const cancel = h('button', { type: 'button', className: 'button', onclick: () => abort?.abort() }, t('Cancelar', 'Cancel'));
  const waitText = h('p', { role: 'status' });
  const working = h('div', { className: 'working', hidden: true }, stageText, bar, waitText, cancel);
  const go = h('button', { type: 'button', className: 'button primary', onclick: () => void run() }, t('Buscar lo que la voz no cuenta', 'Find what the voice leaves out'));

  const fail = (text: string, focus?: HTMLElement) => {
    error.textContent = text;
    focus?.focus();
  };
  const leaveWork = () => document.body.dataset.unsaved !== 'yes' || confirm(t('Hay cambios sin descargar. Si sigues, se pierden.', 'There are changes you have not downloaded. If you go on, they are lost.'));

  /** Only the modes that may use the cloud load Firebase, and only after the button was pressed. */
  async function engineFor(ledgerNote: (granted: boolean) => void) {
    const { DescriptionEngine } = await import('../ai/engine');
    const base = { mode, language: language.value as 'es' | 'en', frameMaxWords: 25 };
    if (mode === 'private') {
      if (!nano.checked || nanoRow.hidden) return null;
      const { ChromeNanoProvider } = await import('../edu/nano');
      return new DescriptionEngine(new ChromeNanoProvider(), base);
    }
    const [{ connectFirebase }, { FirebaseModelProvider }] = await Promise.all([import('../firebase/client'), import('../ai/firebaseProvider')]);
    const services = await connectFirebase(readFirebaseEnv()!);
    return new DescriptionEngine(new FirebaseModelProvider(services.ai, () => services.settings), {
      ...base,
      confirmCloudFrames: async () => {
        const granted = await askCloud();
        ledgerNote(granted);
        return granted;
      },
    });
  }

  async function run() {
    error.textContent = '';
    const file = videoInput.files?.[0];
    if (!file) return fail(t('Elige primero un vídeo.', 'Choose a video first.'), videoInput);
    if (!leaveWork()) return;
    let captions: ReturnType<typeof parseCaptions> = [];
    const captionsFile = captionsInput.files?.[0];
    if (captionsFile) {
      captions = parseCaptions(await captionsFile.text());
      if (!captions.length) return fail(t('El fichero de subtítulos no contiene ninguna frase con tiempos. Usa WebVTT o SRT.', 'The caption file has no timed lines. Use WebVTT or SRT.'), captionsInput);
    }
    let deck: Deck | undefined;
    const deckFile = deckInput.files?.[0];
    if (deckFile) {
      try {
        deck = await (await import('../edu/deckfile')).readDeck(deckFile);
      } catch (e) {
        const code = (e as { code?: string }).code;
        console.warn(e);
        return fail(
          code === 'locked' ? t('Ese PDF tiene contraseña. Guarda una copia sin ella o quítalo.', 'That PDF has a password. Save a copy without it or remove it.')
          : code === 'no-text' ? t('Ese PDF son solo imágenes, sin texto que copiar. Quítalo: la clase se lee igual desde el vídeo.', 'That PDF is only pictures, with no text to copy. Remove it: the lecture is read from the video all the same.')
          : t('No se ha podido abrir ese PDF. Expórtalo otra vez desde tu programa de presentaciones o quítalo.', 'That PDF could not be opened. Export it again from your slides program or remove it.'),
          deckInput,
        );
      }
    }
    const hear = listen.checked && !captions.length;
    if (hear) {
      try {
        await speechReady(localService);
      } catch (e) {
        return fail(speechFailure(e), speechKey);
      }
    }
    clear();
    heard = false;
    paged = null;
    abort = new AbortController();
    go.disabled = true;
    working.hidden = false;
    bar.value = 0;
    const consents: PrivacyLedger['consents'] = [];
    const stages: Record<EduStage, [from: number, share: number, text: string]> = { changes: [0, 0.35, t('Buscando cambios en la pantalla', 'Looking for changes on screen')], speech: hear ? [0.35, 0.3, t('Escribiendo lo que se dice', 'Writing down what is said')] : [0.35, 0.02, t('Buscando pausas en la voz', 'Looking for pauses in the voice')], read: [hear ? 0.65 : 0.37, hear ? 0.32 : 0.6, t('Leyendo la pantalla', 'Reading the screen')], write: [0.97, 0.03, t('Redactando y comprobando', 'Writing and checking')], done: [1, 0, ''] };
    try {
      const [{ analyzeLecture }, engine] = await Promise.all([import('../edu/analyze'), engineFor((granted) => consents.push({ what: 'cloud-frames', granted, at: new Date().toISOString() }))]);
      let last = '';
      waitText.textContent = '';
      const wait = longWait();
      let first: { at: number; share: number } | undefined;
      const result: AnalyzeResult = await analyzeLecture(file, {
        title: file.name.replace(/\.[^.]+$/u, ''),
        fileName: file.name,
        language: language.value as 'es' | 'en',
        level: level.value as DetailLevel,
        captions,
        ...(deck && { deck }),
        ...(hear && { transcribe: (sound: Float32Array, onProgress: (f: number) => void) => transcribe(sound, language.value as 'es' | 'en', localService, abort?.signal, onProgress).catch((e: Error) => Promise.reject(new SpeechError(e.message))) }),
        engine,
        signal: abort.signal,
        onStage: (s, f) => {
          const [from, share, text] = stages[s];
          bar.value = from + share * f;
          // Said once per stage, not at every step, so a screen reader is not flooded.
          if (text && text !== last) stageText.textContent = `${(last = text)}…`;
          if (s !== 'read' || f === 0) return;
          // Counted from the first screen read: before it, the reader itself was being downloaded.
          first ??= { at: performance.now(), share: f };
          const minutes = wait((performance.now() - first.at) / 1000, (f - first.share) / (1 - first.share));
          if (minutes) waitText.textContent = t(`Quedan unos ${minutes} minutos. Este vídeo cambia mucho de pantalla o tiene mucho texto. Si graba un programa en uso, el resultado será flojo; puedes cancelar.`, `About ${minutes} minutes left. This video changes screen often or has a lot of text. If it records a program in use, the result will be poor; you can cancel.`);
        },
      });
      result.ledger.consents.push(...consents);
      ({ track, build, frames, ledger } = result);
      paged = deck ? { of: track.scenes.length, found: track.scenes.filter((x) => x.reading.deck).length } : null;
      heard = hear && result.build.captions.length > 0;
      video = file;
      unsaved(true);
      replace(recovery);
      show();
      keep(result.track);
    } catch (e) {
      if (abort.signal.aborted) announce(t('Análisis cancelado', 'Analysis cancelled'));
      else if (e instanceof SpeechError) fail(speechFailure(e), speechKey);
      else {
        console.error(e);
        fail(t('No se ha podido analizar este vídeo. Suele deberse al formato: prueba con un MP4 (H.264) o un WebM.', 'This video could not be analysed. The format is the usual cause: try an MP4 (H.264) or a WebM.'), go);
      }
    } finally {
      working.hidden = true;
      go.disabled = false;
      abort = null;
    }
  }

  async function openProject() {
    error.textContent = '';
    const file = projectInput.files?.[0];
    if (!file) return;
    if (!leaveWork()) return;
    try {
      await openTrack(parseProject(await file.text()));
    } catch {
      fail(t(`Ese fichero no es un proyecto de ${BRAND.name}.`, `That file is not a ${BRAND.name} project.`), projectInput);
    }
  }
  /** What was approved for one recording says nothing about another, even with the same name. */
  let otherVideo = '';
  async function matched(opened: EduTrack, file: File | null): Promise<EduTrack> {
    otherVideo = '';
    if (!file) return opened;
    const print = await fingerprint(file);
    const same = sameVideo(opened, print);
    if (same === false) otherVideo = t('Este vídeo no es el mismo con el que se hizo el proyecto. Las descripciones que estaban aprobadas hay que aprobarlas otra vez.', 'This is not the video the project was made with. The descriptions that were approved have to be approved again.');
    if (same === null) otherVideo = t('Este proyecto no guarda con qué vídeo se hizo. Comprueba que es este.', 'This project does not say which video it was made with. Check that it is this one.');
    return withVideo(opened, print);
  }
  /** The video can also be chosen after the project was opened. */
  async function adopt() {
    const file = videoInput.files?.[0];
    if (!file || !track || video) return;
    review?.commit();
    const next = await matched(track, file);
    clear();
    track = next;
    video = file;
    show();
  }
  videoInput.addEventListener('change', () => void adopt());
  async function openTrack(opened: EduTrack) {
    const file = videoInput.files?.[0] ?? null;
    const next = await matched(opened, file);
    clear();
    heard = false;
    paged = null;
    language.value = opened.language;
    video = file;
    build = { language: opened.language, level: 'academic', captions: [], gaps: opened.gaps ?? [], wordsPerSecond: 2.6 };
    track = recheckOld(next, build);
    ledger = null;
    frames = new Map();
    unsaved(false);
    show();
  }
  projectInput.addEventListener('change', () => void openProject());

  function clear() {
    panel?.destroy();
    panel = null;
    if (url) URL.revokeObjectURL(url);
    url = null;
    track = null;
    review = null;
    clearTimeout(safety);
    replace(results);
  }

  const exportsBox = h('div', {});
  let review: ReviewPanel | null = null;
  let safety: ReturnType<typeof setTimeout>;
  const set = (cues: EduCue[]) => {
    if (!track) return;
    track = { ...track, cues };
    unsaved(true);
    panel?.refresh();
    clearTimeout(safety);
    safety = setTimeout(() => track && keep(track), 800);
  };

  function show() {
    if (!track || !build) return;
    if (video) {
      url = URL.createObjectURL(video);
      panel = lecturePanel(url, () => track, { includePending: true });
    }
    review = reviewPanel({
      track: () => track!,
      set,
      frames,
      build,
      onListen: () => panel?.video.pause(),
      onVoiceError: () => fail(t('La voz incluida no ha podido cargarse.', 'The included voice could not be loaded.')),
      ...(panel && { seek: (second: number) => {
        // A little before, to hear the sentence from its beginning.
        panel!.video.currentTime = Math.max(0, second - 0.5);
        panel!.video.focus();
        panel!.element.scrollIntoView({ block: 'nearest' });
        announce(t(`Vídeo en ${clock(second)}. Pulsa reproducir para oírlo.`, `Video at ${clock(second)}. Press play to hear it.`));
      } }),
    });
    replace(
      exportsBox,
      exportSection({
        // What was typed a moment ago is taken in first, so the file never holds something else than the page.
        track: () => (review?.commit(), track!),
        video: () => video,
        goTo: (i) => review?.goTo(i),
        saved: () => {
          unsaved(false);
          forget();
        },
      }),
    );
    replace(
      results,
      otherVideo ? h('p', { role: 'alert', className: 'error' }, otherVideo) : null,
      track.speechFrom === 'unknown' ? h('p', { className: 'note' }, t('No se ha podido medir dónde habla el profesor. Las descripciones pararán el vídeo.', 'It was not possible to measure when the teacher speaks. Descriptions will pause the video.')) : null,
      heard ? h('div', { className: 'note' },
        h('p', {}, t('Lo que se dice lo ha escrito un programa y puede tener errores, sobre todo en nombres y cifras. Puedes descargarlo como borrador de subtítulos y corregirlo.', 'What is said was written down by a program and may have mistakes, above all in names and figures. You can download it as a draft of captions and correct it.')),
        h('button', { type: 'button', className: 'button', onclick: () => download(new Blob([captionsVtt(build!.captions)], { type: 'text/vtt' }), `${baseName(track!.fileName)}${t('-subtitulos-sin-revisar.vtt', '-captions-unchecked.vtt')}`) }, t('Descargar el borrador de subtítulos (.vtt)', 'Download the draft captions (.vtt)')),
      ) : null,
      paged ? h('p', { className: 'note' }, paged.found
        ? t(`Tu PDF se ha reconocido en ${paged.found} de ${paged.of} momentos. Solo se usa para corregir lo que también se ve en el vídeo.`, `Your PDF was recognised in ${paged.found} of ${paged.of} moments. It is used only to correct what is also seen in the video.`)
        : t('Ninguna página de tu PDF coincide con lo que se ve en el vídeo, así que no se ha usado.', 'No page of your PDF matches what is seen in the video, so it was not used.')) : null,
      review.element,
      panel ? h('section', {}, h('h2', {}, t('Escúchala como un estudiante', 'Listen to it as a student')), h('p', { className: 'help' }, t('Aquí suenan también las descripciones pendientes, para que puedas juzgarlas.', 'Descriptions still to review are also played here, so you can judge them.')), panel.element) : null,
      h('section', {}, h('h2', {}, t('Descárgala', 'Download it')), exportsBox),
      ledger ? h('section', {}, h('h2', {}, t('Qué ha salido de este ordenador', 'What left this computer')), privacyReport(ledger, mode, true)) : null,
    );
    review.heading.focus();
  }

  async function openSample(name: string | null) {
    if (!isSample(name)) return;
    try {
      const s = await sampleForReview(name, lang);
      if (abort || track) return;
      ({ ledger } = s.recorded);
      track = { ...s.recorded.track, title: sampleName(name), source: await fingerprint(s.file) };
      language.value = track.language;
      build = { language: track.language, level: 'academic', captions: s.captions, gaps: track.gaps ?? [], wordsPerSecond: 2.6 };
      frames = s.frames;
      video = s.file;
      otherVideo = '';
      show();
    } catch {
      fail(t('El ejemplo no se ha podido cargar. Comprueba la conexión.', 'The example could not be loaded. Check the connection.'));
    }
  }
  const sampleRow = h('p', { className: 'actions' }, h('button', { type: 'button', className: 'button', onclick: () => {
    if (!leaveWork()) return;
    clear();
    void openSample('lecture');
  } }, t('No tengo un vídeo a mano: probar con un ejemplo', 'I have no video at hand: try an example')));

  const recovery = h('div', {});
  const offerKept = () => {
    const last = kept();
    if (!last) return replace(recovery);
    const when = new Date(last.at).toLocaleString(lang === 'es' ? 'es' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
    replace(
      recovery,
      h(
        'section',
        { className: 'kept', 'aria-labelledby': 'kept-title' },
        h('h2', { id: 'kept-title' }, t('Tienes una revisión sin terminar', 'You have an unfinished review')),
        h('p', {}, t(`«${last.track.title}», del ${when}. Está guardada solo en este navegador, sin imágenes.`, `“${last.track.title}”, from ${when}. It is kept only in this browser, without pictures.`)),
        h(
          'p',
          { className: 'actions' },
          h('button', { type: 'button', className: 'button', onclick: () => {
            replace(recovery);
            void openTrack(last.track).then(() => unsaved(true));
          } }, t('Seguir con ella', 'Go on with it')),
          h('button', { type: 'button', className: 'button', onclick: () => {
            forget();
            replace(recovery);
            announce(t('Borrada', 'Deleted'));
            videoInput.focus();
          } }, t('Borrarla', 'Delete it')),
        ),
      ),
    );
  };
  offerKept();
  void openSample(new URLSearchParams(location.hash.split('?')[1] ?? '').get('ejemplo'));

  const element = h(
    'div',
    { className: 'teacher' },
    h('h1', { tabindex: '-1' }, t('Describir una clase', 'Describe a lecture')),
    recovery,
    sampleRow,
    h(
      'form',
      { className: 'setup', onsubmit: (e: Event) => e.preventDefault() },
      h(
        'div',
        { className: 'fields' },
        h('div', { className: 'field' }, h('label', { for: 'te-video' }, t('Vídeo de la clase', 'Lecture video')), videoInput),
        h('div', { className: 'field' }, h('label', { for: 'te-captions' }, t('Subtítulos (.vtt o .srt), recomendados', 'Captions (.vtt or .srt), recommended')), captionsInput, h('p', { className: 'help', id: 'te-captions-help' }, t('Con ellos la aplicación sabe qué dice el profesor y evita repetirlo.', 'They tell the app what the teacher says, so it is not repeated.'))),
        h('div', { className: 'field' }, h('label', { for: 'te-language' }, t('Idioma de la clase', 'Language of the lecture')), language),
        h('div', { className: 'field' }, h('label', { for: 'te-level' }, t('Nivel de detalle', 'Level of detail')), level),
      ),
      h('details', {},
        h('summary', {}, t('¿Tienes las diapositivas en PDF? (opcional, en pruebas)', 'Do you have the slides as a PDF? (optional, experimental)')),
        h('div', { className: 'field' }, h('label', { for: 'te-deck' }, t('Diapositivas (.pdf)', 'Slides (.pdf)')), deckInput),
        h('p', { className: 'help', id: 'te-deck-help' }, t('Sirve para corregir letras mal leídas. Si el PDF y el vídeo no dicen lo mismo, te lo pregunta. Las notas y lo que no salga en el vídeo no se usan. El fichero no sale de este ordenador.', 'It is used to correct letters that were read badly. If the PDF and the video do not say the same, it asks you. Notes and anything not shown in the video are not used. The file does not leave this computer.')),
      ),
      h('details', {},
        h('summary', {}, t('¿No tienes subtítulos? (opcional, en pruebas)', 'No captions? (optional, experimental)')),
        h('label', { className: 'check' }, listen, t('Escribir lo que se dice, en este ordenador', 'Write down what is said, on this computer')),
        h('p', { className: 'help', id: 'te-speech-help' }, t('Hace falta arrancar aparte el programa de la carpeta «local-service» con «npm start -- --only speech». Usa 1,5 GB de memoria y tarda alrededor de un tercio de lo que dura la clase. El sonido va solo a ese programa, en este mismo ordenador.', 'You need to start the program in the “local-service” folder with “npm start -- --only speech”. It uses 1.5 GB of memory and takes about a third of the length of the lecture. The sound goes only to that program, on this same computer.')),
        speechFields,
      ),
      modes,
      nanoRow,
      h('p', { className: 'actions' }, go),
      working,
      error,
      h('details', {}, h('summary', {}, t('Seguir con un proyecto guardado', 'Go on with a saved project')), h('div', { className: 'field' }, h('label', { for: 'te-project' }, t('Proyecto (.json)', 'Project (.json)')), projectInput), h('p', { className: 'help' }, t('Elige antes el vídeo si quieres verlo y exportarlo.', 'Choose the video first if you want to see it and export it.'))),
    ),
    results,
  );
  unsaved(false);
  return {
    title: t('Describir una clase', 'Describe a lecture'),
    element,
    canLeave: leaveWork,
    destroy: () => {
      abort?.abort();
      clear();
      unsaved(false);
    },
  };
}

/** Asked at most once per video, and only when Gemini Nano could not do the work. */
function askCloud(): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = h(
      'dialog',
      { 'aria-labelledby': 'ask-title', 'aria-describedby': 'ask-text' },
      h('h2', { id: 'ask-title' }, t('¿Enviar imágenes de este vídeo a la nube?', 'Send pictures of this video to the cloud?')),
      h('p', { id: 'ask-text' }, t('Gemini Nano no puede describirlas en este ordenador. Si aceptas, se envía a Google una imagen por escena, con todo lo que se vea en ella: nombres, notas o correos incluidos. Si no, el análisis sigue solo con lo que se puede leer aquí.', 'Gemini Nano cannot describe them on this computer. If you accept, one picture per scene is sent to Google with everything visible in it, including names, marks or e-mails. Otherwise the analysis goes on with what can be read here.')),
      h(
        'form',
        { method: 'dialog', className: 'actions' },
        h('button', { value: 'no', className: 'button primary' }, t('No, seguir en local', 'No, stay local')),
        h('button', { value: 'yes', className: 'button' }, t('Sí, enviar las imágenes', 'Yes, send the pictures')),
      ),
    );
    dialog.addEventListener('close', () => {
      const yes = dialog.returnValue === 'yes';
      dialog.remove();
      resolve(yes);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
