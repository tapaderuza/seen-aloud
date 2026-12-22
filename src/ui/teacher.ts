import type { AppMode } from '../ai/engine';
import type { AnalyzeResult } from '../edu/analyze';
import { changeLevel, editCue, publishable, timing, type BuildOptions } from '../edu/build';
import type { PrivacyLedger } from '../edu/ledger';
import { DETAIL_LEVELS, type DetailLevel, type EduCue, type EduTrack } from '../edu/types';
import { parseProject, pendingCount } from '../export/project';
import { readFirebaseEnv } from '../firebase/env';
import { parseCaptions } from '../track/vtt';
import { speakerFor, wakeAudio } from '../voice/speaker';
import type { View } from './app';
import { announce, clock, h, replace } from './dom';
import { frameWithBoxes, provenance, saidAndSeen } from './evidence';
import { exportSection } from './exports';
import { issueText, kindName, lang, levelName, silentText, t } from './i18n';
import { lecturePanel, type LecturePanel } from './lecturePanel';
import { modeHelp, modeName, privacyReport } from './privacy';

const unsaved = (on: boolean) => (document.body.dataset.unsaved = on ? 'yes' : 'no');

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

  const cloudReady = readFirebaseEnv() !== null;
  const error = h('p', { role: 'alert', className: 'error' });
  const results = h('div', {});
  const videoInput = h('input', { type: 'file', id: 'te-video', accept: 'video/*' });
  const captionsInput = h('input', { type: 'file', id: 'te-captions', accept: '.vtt,.srt,text/vtt' , 'aria-describedby': 'te-captions-help' });
  const projectInput = h('input', { type: 'file', id: 'te-project', accept: '.json,application/json' });
  const language = h('select', { id: 'te-language' }, h('option', { value: 'es', selected: lang === 'es' }, 'Español'), h('option', { value: 'en', selected: lang === 'en' }, 'English'));
  const level = h('select', { id: 'te-level' }, DETAIL_LEVELS.map((l) => h('option', { value: l, selected: l === 'academic' }, levelName(l))));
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
  const working = h('div', { className: 'working', hidden: true }, stageText, bar, cancel);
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
    clear();
    abort = new AbortController();
    go.disabled = true;
    working.hidden = false;
    bar.value = 0;
    const consents: PrivacyLedger['consents'] = [];
    const stages = { changes: [0, 0.35, t('Buscando cambios en la pantalla', 'Looking for changes on screen')], speech: [0.35, 0.02, t('Buscando pausas en la voz', 'Looking for pauses in the voice')], read: [0.37, 0.6, t('Leyendo la pantalla', 'Reading the screen')], write: [0.97, 0.03, t('Redactando y comprobando', 'Writing and checking')], done: [1, 0, ''] } as const;
    try {
      const [{ analyzeLecture }, engine] = await Promise.all([import('../edu/analyze'), engineFor((granted) => consents.push({ what: 'cloud-frames', granted, at: new Date().toISOString() }))]);
      let last = '';
      const result: AnalyzeResult = await analyzeLecture(file, {
        title: file.name.replace(/\.[^.]+$/u, ''),
        fileName: file.name,
        language: language.value as 'es' | 'en',
        level: level.value as DetailLevel,
        captions,
        engine,
        signal: abort.signal,
        onStage: (s, f) => {
          const [from, share, text] = stages[s];
          bar.value = from + share * f;
          // Said once per stage, not at every step, so a screen reader is not flooded.
          if (text && text !== last) stageText.textContent = `${(last = text)}…`;
        },
      });
      result.ledger.consents.push(...consents);
      ({ track, build, frames, ledger } = result);
      video = file;
      unsaved(true);
      show();
    } catch (e) {
      if (abort.signal.aborted) announce(t('Análisis cancelado', 'Analysis cancelled'));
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
      const opened = parseProject(await file.text());
      clear();
      track = opened;
      language.value = opened.language;
      video = videoInput.files?.[0] ?? null;
      build = { language: opened.language, level: 'academic', captions: [], gaps: opened.gaps ?? [], wordsPerSecond: 2.6 };
      ledger = null;
      frames = new Map();
      unsaved(false);
      show();
    } catch {
      fail(t('Ese fichero no es un proyecto de Seen Aloud.', 'That file is not a Seen Aloud project.'), projectInput);
    }
  }
  projectInput.addEventListener('change', () => void openProject());

  function clear() {
    panel?.destroy();
    panel = null;
    if (url) URL.revokeObjectURL(url);
    url = null;
    track = null;
    replace(results);
  }

  const summary = h('p', { role: 'status', className: 'summary' });
  const exportsBox = h('div', {});
  const redraw: Array<() => void> = [];
  const clearLine = (c: EduCue) => c.status === 'supported' && c.review === 'pending' && Boolean(c.text.trim());
  const approveAll = h('button', { type: 'button', className: 'button', onclick: () => {
    if (!track) return;
    const count = track.cues.filter(clearLine).length;
    track.cues = track.cues.map((c) => (clearLine(c) ? { ...c, review: 'approved' } : c));
    unsaved(true);
    redraw.forEach((draw) => draw());
    refresh();
    announce(t(`${count} aprobadas`, `${count} approved`));
    results.querySelector('h2')?.focus(); // the button is gone
  } });
  const bulk = h('div', {}, h('p', {}, t('Sin avisos no quiere decir sin errores: léelas y compáralas con la imagen antes de aprobarlas.', 'No warnings does not mean no mistakes: read them and compare them with the picture before you approve them.')), h('p', {}, approveAll));
  function refresh() {
    if (!track) return;
    const pending = pendingCount(track);
    const ready = track.cues.filter(publishable).length;
    summary.textContent = `${t(`${ready} ${ready === 1 ? 'descripción lista' : 'descripciones listas'}`, `${ready} ${ready === 1 ? 'description' : 'descriptions'} ready`)}. ${pending ? t(`${pending} por revisar: no se publicarán hasta que las apruebes.`, `${pending} to review: they will not be published until you approve them.`) : t('Nada pendiente de revisar.', 'Nothing left to review.')}`;
    const clean = track.cues.filter(clearLine).length;
    bulk.hidden = !clean;
    approveAll.textContent = t(`He leído las ${clean} sin avisos: aprobar`, `I have read the ${clean} without warnings: approve`);
    panel?.refresh();
  }

  function show() {
    if (!track) return;
    const heading = h('h2', { tabindex: '-1' }, t('Revisa las descripciones', 'Review the descriptions'));
    if (video) {
      url = URL.createObjectURL(video);
      panel = lecturePanel(url, () => track, { includePending: true });
    }
    redraw.length = 0;
    const list = h('div', { className: 'scenes' }, track.cues.map((_, i) => sceneEditor(i)));
    replace(
      exportsBox,
      exportSection({
        track: () => track!,
        video: () => video ?? videoInput.files?.[0] ?? null,
        saved: () => unsaved(false),
      }),
    );
    replace(
      results,
      heading,
      summary,
      bulk,
      track.speechFrom === 'unknown' ? h('p', { className: 'note' }, t('No se ha podido medir dónde habla el profesor. Las descripciones pararán el vídeo.', 'It was not possible to measure when the teacher speaks. Descriptions will pause the video.')) : null,
      list,
      panel ? h('section', {}, h('h2', {}, t('Escúchala como un estudiante', 'Listen to it as a student')), h('p', { className: 'help' }, t('Aquí suenan también las descripciones pendientes, para que puedas juzgarlas.', 'Descriptions still to review are also played here, so you can judge them.')), panel.element) : null,
      h('section', {}, h('h2', {}, t('Descárgala', 'Download it')), exportsBox),
      ledger ? h('section', {}, h('h2', {}, t('Qué ha salido de este ordenador', 'What left this computer')), privacyReport(ledger, mode, true)) : null,
    );
    refresh();
    heading.focus();
  }

  function sceneEditor(i: number): HTMLElement {
    const scene = track!.scenes[i];
    const id = `scene-${i + 1}`;
    const get = () => track!.cues[i];
    const status = h('p', { className: 'state' });
    const issues = h('div', { className: 'issues', id: `${id}-issues`, role: 'status' });
    const text = h('textarea', { id: `${id}-text`, rows: 3, lang: track!.language, 'aria-describedby': `${id}-issues` });
    text.value = get().text;
    const update = (next: EduCue, quiet = false) => {
      track!.cues[i] = next;
      unsaved(true);
      draw();
      if (!quiet) refresh();
    };
    const retimed = (c: EduCue): EduCue => (build && c.text.trim() ? { ...c, ...timing(scene, c.text, build) } : c);
    const approve = h('button', { type: 'button', className: 'button', onclick: () => {
      const c = get();
      update({ ...c, review: c.review === 'approved' ? 'pending' : 'approved' });
      announce(get().review === 'approved' ? t(`Escena ${i + 1} aprobada`, `Scene ${i + 1} approved`) : t(`Escena ${i + 1} sin aprobar`, `Scene ${i + 1} not approved`));
    } });
    const reject = h('button', { type: 'button', className: 'button', onclick: () => {
      const c = get();
      update({ ...c, review: c.review === 'rejected' ? 'pending' : 'rejected' });
      announce(get().review === 'rejected' ? t(`Escena ${i + 1} descartada`, `Scene ${i + 1} left out`) : t(`Escena ${i + 1} recuperada`, `Scene ${i + 1} brought back`));
    } });
    const levels = h('select', { id: `${id}-level`, onchange: () => {
      const c = changeLevel({ ...get(), review: 'pending' }, levels.value as DetailLevel, scene, build!);
      text.value = c.text;
      update(c);
    } }, DETAIL_LEVELS.filter((l) => get().levels[l]).map((l) => h('option', { value: l, selected: l === get().level }, levelName(l))));
    const draw = () => {
      const c = get();
      const approved = c.review === 'approved';
      const out = c.review === 'rejected';
      status.dataset.state = out ? 'out' : publishable(c) ? 'ready' : c.text.trim() || c.status === 'review' ? 'review' : 'silent';
      status.textContent = out
        ? t('Descartada: no se publicará.', 'Left out: it will not be published.')
        : approved
          ? t('Aprobada por ti.', 'Approved by you.')
          : c.status === 'silent' || (!c.text.trim() && c.status !== 'review')
            ? silentText(c.silentReason)
            : c.status === 'review'
              ? t('Necesita tu revisión.', 'It needs your review.')
              : c.review === 'edited'
                ? t('Editada por ti y comprobada.', 'Edited by you and checked.')
                : t('Sin avisos. Compárala con la imagen y apruébala.', 'No warnings. Compare it with the picture and approve it.');
      replace(issues, c.issues.length && !out ? h('ul', {}, c.issues.map((x) => h('li', {}, issueText(x)))) : null);
      approve.textContent = approved ? t('Quitar la aprobación', 'Withdraw approval') : t('Aprobar', 'Approve');
      reject.textContent = out ? t('Recuperar', 'Bring back') : t('Descartar', 'Leave out');
      // A line the person wrote and no check complains about needs no approval, and an empty one has nothing to approve.
      approve.hidden = out || !c.text.trim() || (c.review === 'edited' && c.status === 'supported');
      reject.hidden = !c.text.trim();
      place.textContent = c.text.trim() ? (c.extended ? t(`Se dirá en ${clock(c.start)}, con el vídeo parado.`, `It will be said at ${clock(c.start)}, with the video paused.`) : t(`Se dirá en ${clock(c.start)}, en una pausa de la voz.`, `It will be said at ${clock(c.start)}, in a pause of the voice.`)) : '';
    };
    const place = h('p', { className: 'help' });
    let timer: ReturnType<typeof setTimeout>;
    text.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => update(retimed(editCue(get(), text.value, scene, track!.language))), 350);
    });
    const speaker = speakerFor('included', track!.language);
    draw();
    redraw.push(draw);
    return h(
      'article',
      { className: 'scene', 'aria-labelledby': `${id}-title` },
      h('h3', { id: `${id}-title` }, t(`Escena ${i + 1}: ${kindName(scene.kind)}`, `Scene ${i + 1}: ${kindName(scene.kind)}`), h('span', { className: 'time' }, ` ${clock(scene.start)}–${clock(scene.end)}`)),
      status,
      h(
        'div',
        { className: 'work' },
        frameWithBoxes(scene, frames.get(scene.id)),
        h(
          'div',
          {},
          h('div', { className: 'field wide' }, h('label', { for: text.id }, t('Descripción', 'Description')), text),
          issues,
          place,
          h(
            'div',
            { className: 'actions' },
            approve,
            reject,
            h('button', { type: 'button', className: 'button', onclick: () => {
              wakeAudio();
              panel?.video.pause();
              if (text.value.trim()) void speaker.speak(text.value, { rate: 1, volume: 1 }).catch(() => fail(t('La voz incluida no ha podido cargarse.', 'The included voice could not be loaded.')));
            } }, t('Escuchar', 'Listen')),
          ),
          levels.options.length > 1 ? h('div', { className: 'field' }, h('label', { for: levels.id }, t('Nivel de detalle', 'Level of detail')), levels) : null,
        ),
      ),
      h('details', {}, h('summary', {}, t('Por qué dice esto', 'Why it says this')), saidAndSeen(scene, track!.language), provenance(scene, track!.language)),
    );
  }

  const element = h(
    'div',
    { className: 'teacher' },
    h('h1', { tabindex: '-1' }, t('Describir una clase', 'Describe a lecture')),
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
