import { addedSeconds } from '../export/timeline';
import { localService } from './localService';
import { changeLevel, editCue, timing, type BuildOptions } from '../edu/build';
import { claimsOf } from '../edu/claims';
import { Effort } from '../edu/effort';
import { union } from '../edu/layout';
import { askSecond, draftFrom, isLocal, taskFor } from '../edu/second';
import { approve, approveLonger, publishable, reject, sameWords, stateOf, withdraw, type ReviewState } from '../edu/review';
import { DETAIL_LEVELS, NOTICES, type Box, type DetailLevel, type EduCue, type EduScene, type EduTrack, type Issue } from '../edu/types';
import { baseName } from '../export/project';
import { speakerFor, wakeAudio } from '../voice/speaker';
import { announce, clock, download, h, replace } from './dom';
import { clashList, frameWithBoxes, provenance, saidAndSeen } from './evidence';
import { issueText, kindName, levelName, silentText, t } from './i18n';

export interface ReviewPanel {
  element: HTMLElement;
  heading: HTMLElement;
  /** Takes in whatever is typed and not yet processed. Every export calls it before reading the track. */
  commit(): void;
  /** Takes the person to one scene, by its position. */
  goTo(scene: number): void;
}

interface Options {
  track: () => EduTrack;
  set: (cues: EduCue[]) => void;
  frames: ReadonlyMap<string, string>;
  build: BuildOptions;
  onListen: () => void;
  onVoiceError: () => void;
  /** Goes to a second of the video, when there is one on the page. */
  seek?: (second: number) => void;
}

const WAITING = new Set<ReviewState>(['draft', 'needs-review', 'edited', 'outdated']);
const PRIORITY: ReviewState[] = ['needs-review', 'outdated', 'edited', 'draft', 'rejected', 'approved'];

/** One line at a time: the picture, the sentence, what is doubtful in it, and a decision only a person can make. */
export function reviewPanel({ track, set, frames, build, onListen, onVoiceError, seek }: Options): ReviewPanel {
  const effort = new Effort();
  const scenes = track().scenes;
  const get = (i: number) => track().cues[i];
  const state = (i: number) => stateOf(get(i), scenes[i]);
  /** A scene with nothing to say is not work, unless the app could not read it. */
  const counts = (i: number) => Boolean(get(i).text.trim()) || state(i) === 'needs-review';
  const waiting = (i: number) => counts(i) && WAITING.has(state(i));

  // ---------------------------------------------------------------- history
  let past: EduCue[][] = [];
  let future: EduCue[][] = [];
  let typingIn = -1;
  const store = (i: number, next: EduCue, typing = false) => {
    const before = track().cues;
    if (next === before[i]) return;
    if (!typing || typingIn !== i) {
      past = [...past.slice(-99), before];
      future = [];
    }
    typingIn = typing ? i : -1;
    set(before.map((c, k) => (k === i ? next : c)));
  };
  const travel = (from: EduCue[][], to: EduCue[][], done: string) => {
    commit();
    const cues = from.pop();
    if (!cues) return;
    to.push(track().cues);
    typingIn = -1;
    set(cues);
    editors.forEach((e) => e.draw());
    refresh();
    announce(done);
  };
  const undo = h('button', { type: 'button', className: 'button', onclick: () => travel(past, future, t('Deshecho', 'Undone')) }, t('Deshacer', 'Undo'));
  const redo = h('button', { type: 'button', className: 'button', onclick: () => travel(future, past, t('Rehecho', 'Redone')) }, t('Rehacer', 'Redo'));

  // ---------------------------------------------------------------- second reading (optional)
  const address = h('input', { id: 'second-address', type: 'url', value: localService.address, autocomplete: 'off', oninput: () => ((localService.address = address.value.trim()), showSecond()) });
  const secret = h('input', { id: 'second-key', type: 'password', value: localService.key, autocomplete: 'off', oninput: () => ((localService.key = secret.value.trim()), showSecond()) });
  const canAsk = () => secret.value.trim().length > 0 && isLocal(address.value.trim());
  const showSecond = () => editors.forEach((e, i) => (e.second.hidden = !canAsk() || !taskFor(scenes[i]) || !frames.has(scenes[i].id)));

  // ---------------------------------------------------------------- one scene
  const editors = scenes.map((scene, i) => {
    const id = `scene-${i + 1}`;
    const title = h('h3', { id: `${id}-title`, tabindex: '-1' }, t(`Escena ${i + 1}: ${kindName(scene.kind)}`, `Scene ${i + 1}: ${kindName(scene.kind)}`), h('span', { className: 'time' }, ` ${clock(scene.start)}–${clock(scene.end)}`));
    const status = h('p', { className: 'state' });
    const issues = h('div', { className: 'issues', id: `${id}-issues` });
    const place = h('p', { className: 'help' });
    const original = h('p', { className: 'help' });
    const text = h('textarea', { id: `${id}-text`, rows: 3, lang: track().language, 'aria-describedby': `${id}-issues` });
    text.value = get(i).text;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let shown = '';

    const update = (next: EduCue) => {
      store(i, next);
      draw();
      refresh();
    };
    /** The words count from the moment they are typed; only the redraw waits, so warnings do not flicker. */
    const take = () => {
      const c = editCue(get(i), text.value, scene, track().language);
      if (c !== get(i)) store(i, c.text.trim() ? { ...c, ...timing(scene, c.text, build) } : c, true);
    };
    const flush = () => {
      if (timer === undefined) return false;
      clearTimeout(timer);
      timer = undefined;
      take();
      const before = shown;
      draw(false);
      refresh();
      return shown !== before && get(i).issues.length > 0;
    };
    text.addEventListener('input', () => {
      take();
      clearTimeout(timer);
      timer = setTimeout(flush, 350);
    });

    const accept = () => {
      if (flush()) return announce(t('Hay avisos nuevos. Léelos antes de aprobar.', 'There are new warnings. Read them before you approve.'));
      const c = get(i);
      if (!c.text.trim()) return;
      if (state(i) === 'approved') {
        update(withdraw(c));
        return announce(t(`Escena ${i + 1} sin aprobar`, `Scene ${i + 1} not approved`));
      }
      effort.approvals++;
      if (c.issues.length) effort.approvalsWithWarnings++;
      update(approve(c, scene));
      next(i, t(`Escena ${i + 1} aprobada.`, `Scene ${i + 1} approved.`));
    };
    const leaveOut = () => {
      flush();
      if (state(i) === 'rejected') {
        update(withdraw(get(i)));
        return announce(t(`Escena ${i + 1} recuperada`, `Scene ${i + 1} brought back`));
      }
      if (!counts(i)) return;
      effort.rejections++;
      update(reject(get(i)));
      next(i, t(`Escena ${i + 1} descartada.`, `Scene ${i + 1} left out.`));
    };
    const approveButton = h('button', { type: 'button', className: 'button primary', onclick: accept });
    const rejectButton = h('button', { type: 'button', className: 'button', onclick: leaveOut });
    const listen = h('button', { type: 'button', className: 'button', onclick: () => {
      wakeAudio();
      onListen();
      if (text.value.trim()) void speakerFor('included', track().language).speak(text.value, { rate: 1, volume: 1 }).catch(onVoiceError);
    } }, t('Escuchar', 'Listen'));
    const levels = h('select', { id: `${id}-level`, onchange: () => {
      flush();
      const c = changeLevel(get(i), levels.value as DetailLevel, scene, build);
      update(c);
      announce(t('Texto cambiado. Hay que aprobarlo.', 'Text changed. It has to be approved.'));
    } }, DETAIL_LEVELS.filter((l) => get(i).levels[l]).map((l) => h('option', { value: l }, levelName(l))));
    const longer = h('input', { type: 'checkbox', onchange: () => update(approveLonger(get(i), longer.checked)) });
    const longerRow = h('div', {}, h('label', { className: 'check' }, longer, t('Aprobar también esta versión larga, para quien pida más detalle:', 'Also approve this longer version, for those who ask for more:')), h('p', { lang: track().language }, get(i).levels.extended));
    const picture = h('div', {});
    const answer = h('p', { className: 'help', role: 'status' });
    const second = h('button', { type: 'button', className: 'button', hidden: true, onclick: async () => {
      const task = taskFor(scene);
      if (!task || second.getAttribute('aria-disabled') === 'true') return;
      flush();
      const asked = get(i).text;
      second.setAttribute('aria-disabled', 'true');
      answer.textContent = t('Leyendo otra vez en este ordenador. Puede tardar un minuto.', 'Reading again on this computer. It can take a minute.');
      try {
        const image = await (await fetch(frames.get(scene.id)!)).blob();
        const draft = draftFrom(await askSecond(image, task, { address: address.value.trim(), key: secret.value.trim() }), task, scene, track().language);
        flush();
        if (!draft.text) answer.textContent = t('La segunda lectura no ha encontrado nada útil.', 'The second reading found nothing useful.');
        else if (get(i).text !== asked) answer.textContent = t('Has cambiado el texto mientras tanto y no se ha tocado. La segunda lectura propone: ', 'You changed the text in the meantime, so it was left alone. The second reading proposes: ') + draft.text;
        else {
          const c = editCue(get(i), draft.text, scene, track().language);
          store(i, { ...c, ...timing(scene, c.text, build) });
          draw();
          refresh();
          answer.textContent = t('Borrador de la segunda lectura. Compáralo con la imagen: un modelo puede inventar.', 'Draft by the second reading. Compare it with the picture: a model can make things up.') + (draft.unseen.length ? t(` La primera lectura no vio: ${draft.unseen.join('; ')}.`, ` The first reading did not see: ${draft.unseen.join('; ')}.`) : '');
        }
      } catch (e) {
        const code = (e as Error).message;
        answer.textContent = code === 'key' ? t('El servicio no acepta esa clave. Copia la que muestra al arrancar.', 'The service does not accept that key. Copy the one it shows when it starts.') : code === 'busy' ? t('El servicio está con otra imagen. Prueba en un momento.', 'The service is busy with another picture. Try again in a moment.') : t('No responde. Comprueba que el servicio está en marcha y que admite la dirección de esta página. Todo lo demás funciona sin él.', 'No answer. Check that the service is running and accepts the address of this page. Everything else works without it.');
      } finally {
        second.removeAttribute('aria-disabled');
      }
    } }, t('Pedir una segunda lectura', 'Ask for a second reading'));

    const draw = (syncText = true) => {
      const c = get(i);
      const s = state(i);
      if (syncText && text.value !== c.text) text.value = c.text;
      levels.value = c.level;
      article.dataset.state = s;
      status.dataset.state = s === 'approved' ? 'ready' : s === 'rejected' ? 'out' : counts(i) ? (c.issues.length || s === 'outdated' ? 'review' : 'waiting') : 'silent';
      status.textContent = !counts(i) && s !== 'rejected' ? silentText(c.silentReason) : stateText(s, c);
      const found = c.issues.map((x) => ({ x, box: regionOf(x, scene) }));
      const key = s === 'rejected' ? '' : JSON.stringify(c.issues);
      if (key !== shown) {
        shown = key;
        replace(issues, key && found.length ? h('ul', {}, found.map(({ x, box }) => h('li', {}, x.code === 'voice-differs' ? clashList(x, track().language, seek) : issueText(x), box ? closeUp(box, scene, frames.get(scene.id)) : null))) : null);
        // As one sentence and once: with Orca, a list that appeared here was read in pieces and twice.
        if (document.activeElement === text) announce(found.map(({ x }) => issueText(x)).join(' ') || t('Sin avisos.', 'No warnings.'));
        replace(picture, frameWithBoxes(scene, frames.get(scene.id), found.flatMap(({ box }) => (box ? [box] : []))));
      }
      const warnings = c.issues.length;
      approveButton.textContent = s === 'approved' ? t('Quitar la aprobación', 'Withdraw approval') : warnings ? t(`Aprobar pese a ${warnings === 1 ? 'un aviso' : `${warnings} avisos`}`, `Approve despite ${warnings === 1 ? 'one warning' : `${warnings} warnings`}`) : t('Aprobar', 'Approve');
      approveButton.classList.toggle('primary', s !== 'approved' && !warnings);
      rejectButton.textContent = s === 'rejected' ? t('Recuperar', 'Bring back') : t('Descartar', 'Leave out');
      approveButton.hidden = s === 'rejected' || !c.text.trim();
      rejectButton.hidden = !counts(i) && s !== 'rejected';
      const own = Boolean(c.levels[c.level]) && !sameWords(c.text, c.levels[c.level]);
      original.hidden = !own;
      if (own) replace(original, t('Texto de la aplicación: ', 'Text by the app: '), h('span', { lang: track().language }, c.levels[c.level]), ' ', h('button', { type: 'button', className: 'link', onclick: () => {
        flush();
        update({ ...editCue(get(i), get(i).levels[get(i).level], scene, track().language), ...timing(scene, get(i).levels[get(i).level], build) });
        text.focus();
      } }, t('Volver a este texto', 'Go back to this text')));
      longerRow.hidden = s !== 'approved' || !c.levels.extended || sameWords(c.levels.extended, c.text) || own;
      longer.checked = Boolean(c.approval?.longer);
      place.textContent = c.text.trim() ? (c.extended ? t(`Se dirá en ${clock(c.start)}, con el vídeo parado.`, `It will be said at ${clock(c.start)}, with the video paused.`) : t(`Se dirá en ${clock(c.start)}, en una pausa de la voz.`, `It will be said at ${clock(c.start)}, in a pause of the voice.`)) : '';
    };
    const article = h(
      'article',
      { className: 'scene', 'aria-labelledby': `${id}-title` },
      title,
      status,
      h(
        'div',
        { className: 'work' },
        picture,
        h(
          'div',
          {},
          h('div', { className: 'field wide' }, h('label', { for: text.id }, t('Descripción', 'Description')), text),
          issues,
          h('div', { className: 'actions' }, approveButton, rejectButton, listen, second),
          answer,
          original,
          longerRow,
          place,
          levels.options.length > 1 ? h('div', { className: 'field' }, h('label', { for: levels.id }, t('Nivel de detalle', 'Level of detail')), levels) : null,
        ),
      ),
      h('details', {}, h('summary', {}, t('Por qué dice esto', 'Why it says this')), saidAndSeen(scene, track().language), provenance(scene, track().language)),
    );
    draw();
    return { article, title, text, second, draw, flush, accept, leaveOut };
  });
  const commit = () => editors.forEach((e) => e.flush());

  // ---------------------------------------------------------------- moving through the list
  let warningsFirst = false;
  const order = () => {
    const all = scenes.map((_, i) => i);
    return warningsFirst ? all.sort((a, b) => PRIORITY.indexOf(state(a)) - PRIORITY.indexOf(state(b)) || a - b) : all;
  };
  let sequence = order();
  /** Goes to the next line that waits, and starts again from the top after the last one. */
  const next = (from: number, before = '') => {
    const at = sequence.indexOf(from);
    const target = [...sequence.slice(at + 1), ...sequence.slice(0, Math.max(0, at))].find(waiting);
    if (target === undefined) {
      heading.focus();
      return announce(`${before} ${from >= 0 && waiting(from) ? t('No hay más pendientes', 'There are no more waiting') : t('Nada pendiente de revisar.', 'Nothing left to review.')}`.trim());
    }
    editors[target].title.focus();
    editors[target].article.scrollIntoView({ block: 'start' });
    if (before) announce(before);
  };
  const current = () => editors.findIndex((e) => e.article.contains(document.activeElement));
  const goNext = h('button', { type: 'button', className: 'button', onclick: () => next(-1) }, t('Ir a la primera pendiente', 'Go to the first one waiting'));
  const first = h('input', { type: 'checkbox', onchange: () => {
    warningsFirst = first.checked;
    sequence = order();
    list.replaceChildren(...sequence.map((i) => editors[i].article));
    announce(warningsFirst ? t('Primero las que tienen avisos', 'Those with warnings first') : t('En el orden del vídeo', 'In the order of the video'));
  } });

  // ---------------------------------------------------------------- several at once
  /** Only lines without a single warning, not even a small one, and never without showing what they say. */
  const plainLines = () => scenes.map((_, i) => i).filter((i) => waiting(i) && get(i).text.trim() && get(i).issues.length === 0);
  const several = h('button', { type: 'button', className: 'button', onclick: () => {
    commit();
    const lines = plainLines();
    const left = scenes.filter((_, i) => waiting(i)).length - lines.length;
    const dialog = h(
      'dialog',
      { 'aria-labelledby': 'several-title', className: 'several' },
      h('h2', { id: 'several-title', tabindex: '-1' }, t('Léelas antes de aprobarlas', 'Read them before you approve them')),
      h('p', {}, t('Sin avisos no quiere decir sin errores: la aplicación puede leer mal una palabra y no darse cuenta.', 'No warnings does not mean no mistakes: the app can misread a word and not notice.')),
      h('ol', {}, lines.map((i) => h('li', {}, h('strong', {}, t(`Escena ${i + 1}. `, `Scene ${i + 1}. `)), h('span', { lang: track().language }, get(i).text)))),
      left ? h('p', {}, t(`${left === 1 ? 'Queda una' : `Quedan ${left}`} con avisos. Aquí no se ${left === 1 ? 'aprueba' : 'aprueban'}: revísalas una a una.`, `${left} with warnings ${left === 1 ? 'is' : 'are'} not approved here: review them one by one.`)) : null,
      h('form', { method: 'dialog', className: 'actions' }, h('button', { value: 'yes', className: 'button primary' }, t(`Las he leído: aprobar ${lines.length}`, `I have read them: approve ${lines.length}`)), h('button', { value: 'no', className: 'button' }, t('Volver', 'Go back'))),
    );
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (dialog.returnValue !== 'yes') return several.focus();
      past = [...past.slice(-99), track().cues];
      future = [];
      typingIn = -1;
      set(track().cues.map((c, i) => (lines.includes(i) ? approve(c, scenes[i]) : c)));
      effort.approvals += lines.length;
      effort.approvedTogether += lines.length;
      editors.forEach((e) => e.draw());
      refresh();
      next(-1, t(`${lines.length} aprobadas.`, `${lines.length} approved.`));
    });
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector('h2')?.focus();
  } });

  // ---------------------------------------------------------------- progress
  const heading = h('h2', { tabindex: '-1' }, t('Revisa las descripciones', 'Review the descriptions'));
  const length = Math.round(track().duration / 60);
  const doubtful = track().cues.filter((c) => c.status === 'review').length;
  const screencast = doubtful >= 15 && doubtful > 2 * length
    ? t(`Hay ${doubtful} escenas con avisos en ${length} minutos. Suele pasar cuando se graba un programa en uso, y para eso esta aplicación todavía no sirve bien. Puede compensar que lo cuentes tú de viva voz o que describas solo los pasos importantes.`, `There are ${doubtful} scenes with warnings in ${length} minutes. It often happens with recordings of a program in use, and this app is not good at those yet. It may be better to tell it in your own voice, or to describe only the steps that matter.`)
    : '';
  const summary = h('p', { role: 'status', className: 'summary' });
  const bar = h('progress', { max: '1', value: '0', 'aria-hidden': 'true' });
  const spent = h('p', { className: 'help' });
  /** A lecture a fifth longer is a lecture some students will not finish: the teacher sees it while deciding. */
  const longer = h('p', { className: 'help' });
  function refresh() {
    const all = scenes.map((_, i) => i).filter((i) => counts(i) && state(i) !== 'rejected');
    const ready = all.filter((i) => publishable(get(i), scenes[i])).length;
    const open = all.filter(waiting);
    const warned = open.filter((i) => get(i).issues.length > 0).length;
    const text = `${t(`${ready} de ${all.length} aprobadas`, `${ready} of ${all.length} approved`)}. ${open.length ? t(`Quedan ${open.length}: ${warned} con avisos y ${open.length - warned} sin avisos. No se publican hasta que las apruebes.`, `${open.length} left: ${warned} with warnings and ${open.length - warned} without. They are not published until you approve them.`) : t('Nada pendiente de revisar.', 'Nothing left to review.')}`;
    if (summary.textContent !== text) summary.textContent = text;
    bar.value = all.length ? ready / all.length : 1;
    undo.disabled = !past.length;
    redo.disabled = !future.length;
    goNext.hidden = !open.length;
    const n = plainLines().length;
    several.hidden = n < 2;
    several.textContent = t(`Leer y aprobar juntas las ${n} sin avisos`, `Read and approve the ${n} without warnings together`);
    const extra = addedSeconds(track().cues.filter((_, i) => counts(i) && state(i) !== 'rejected'), track().duration, track().gaps, build.wordsPerSecond);
    const share = Math.round((100 * extra) / track().duration);
    longer.textContent = extra < 1
      ? t('Las descripciones caben en las pausas: el vídeo no se alarga.', 'The descriptions fit in the pauses: the video does not get longer.')
      : `${t(`Con estas descripciones el vídeo dura unos ${minutes(extra)} más (${share} %).`, `With these descriptions the video is about ${minutes(extra)} longer (${share}%).`)}${share > 25 ? t(' Es mucho: descarta lo que no haga falta o baja el nivel de detalle.', ' That is a lot: leave out what is not needed or lower the level of detail.') : ''}`;
    const r = effort.report(track().duration);
    spent.textContent = t(`Tiempo de revisión hasta ahora: ${minutes(r.reviewSeconds)}, para un vídeo de ${minutes(r.videoSeconds)}.`, `Review time so far: ${minutes(r.reviewSeconds)}, for a video of ${minutes(r.videoSeconds)}.`);
  }

  const list = h('div', { className: 'scenes' }, editors.map((e) => e.article));
  const element = h(
    'div',
    {
      className: 'review',
      onkeydown: (e: KeyboardEvent) => {
        const i = current();
        effort.touch(i >= 0 && e.target === editors[i].text ? String(i) : null);
        if (i >= 0 && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          if (editors[i].text === e.target) take(i);
          if (state(i) !== 'approved') editors[i].accept();
          return;
        }
        if (e.ctrlKey || e.metaKey || e.altKey || !keys.checked || /^(INPUT|SELECT|TEXTAREA)$/u.test((e.target as HTMLElement).tagName)) return;
        const act = { n: () => next(i), a: () => i >= 0 && editors[i].accept(), x: () => i >= 0 && editors[i].leaveOut(), e: () => i >= 0 && editors[i].text.focus(), z: () => undo.click() }[e.key.toLowerCase()];
        if (!act) return;
        e.preventDefault();
        act();
      },
      onpointerdown: () => effort.touch(),
      onwheel: () => effort.touch(),
      onfocusin: () => effort.touch(),
    },
    heading,
    summary,
    // Said once and plainly: here the app costs more work than it saves.
    longer,
    screencast ? h('p', { className: 'help' }, screencast) : null,
    bar,
    h('div', { className: 'actions', role: 'group', 'aria-label': t('Herramientas de revisión', 'Review tools') }, goNext, several, undo, redo),
    h('label', { className: 'check' }, first, t('Ver primero las que tienen avisos', 'Show those with warnings first')),
  );
  const take = (i: number) => editors[i].flush();
  const keys = h('input', { type: 'checkbox', checked: true });
  element.append(
    h(
      'details',
      {},
      h('summary', {}, t('Atajos de teclado', 'Keyboard shortcuts')),
      h('p', {}, t('Dentro de la lista: N siguiente pendiente, A aprobar y seguir, X descartar, E escribir, Z deshacer. Mientras escribes: Control y Entrar aprueba y sigue. Con un lector de pantalla, usa los botones o activa antes su modo de foco.', 'Inside the list: N next one waiting, A approve and go on, X leave out, E write, Z undo. While writing: Control and Enter approves and goes on. With a screen reader, use the buttons or turn on its focus mode first.')),
      h('label', { className: 'check' }, keys, t('Usar los atajos de una tecla', 'Use the single-key shortcuts')),
    ),
    h(
      'details',
      {},
      h('summary', {}, t('Segunda lectura en este ordenador (opcional, en pruebas)', 'Second reading on this computer (optional, experimental)')),
      h('p', {}, t('Para gráficos, tablas y fórmulas que la aplicación no lee bien. Hace falta arrancar aparte el programa de la carpeta «local-service», que usa unos 4,5 GB de memoria. La imagen va solo a ese programa, en este mismo ordenador. Lo que proponga es un borrador que tienes que aprobar.', 'For charts, tables and formulas the app does not read well. You have to start the program in the “local-service” folder, which uses about 4.5 GB of memory. The picture goes only to that program, on this same computer. What it proposes is a draft you have to approve.')),
      h('div', { className: 'field' }, h('label', { for: address.id }, t('Dirección (solo de este ordenador)', 'Address (this computer only)')), address),
      h('div', { className: 'field' }, h('label', { for: secret.id }, t('Clave que muestra el programa', 'Key shown by the program')), secret),
    ),
    list,
    h(
      'div',
      { className: 'effort' },
      spent,
      h('p', { className: 'help' }, t('Se mide en esta página y no se envía. Una pausa de más de medio minuto no cuenta.', 'It is measured in this page and not sent. A pause of more than half a minute does not count.')),
      h('button', { type: 'button', className: 'button', onclick: () => {
        refresh();
        download(new Blob([`${JSON.stringify(effort.report(track().duration), null, 1)}\n`], { type: 'application/json' }), `${baseName(track().fileName)}${t('-tiempos.json', '-times.json')}`);
      } }, t('Descargar los tiempos (JSON)', 'Download the times (JSON)')),
    ),
  );
  effort.touch();
  refresh();
  const goTo = (i: number) => {
    editors[i]?.title.focus();
    editors[i]?.article.scrollIntoView({ block: 'start' });
  };
  return { element, heading, commit, goTo };
}

const minutes = (s: number) => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);

function stateText(s: ReviewState, c: EduCue): string {
  switch (s) {
    case 'approved':
      return c.approval?.warnings.some((w) => !NOTICES.has(w)) ? t('Aprobada por ti, con avisos.', 'Approved by you, with warnings.') : t('Aprobada por ti.', 'Approved by you.');
    case 'rejected':
      return t('Descartada: no se publicará.', 'Left out: it will not be published.');
    case 'outdated':
      return t('Ha cambiado después de aprobarla. Apruébala otra vez.', 'It changed after you approved it. Approve it again.');
    case 'needs-review':
      return t('Tiene avisos. Compárala con la imagen.', 'It has warnings. Compare it with the picture.');
    case 'edited':
      return t('Editada por ti. Falta aprobarla.', 'Edited by you. It still has to be approved.');
    case 'draft':
      return t('Escrita por la aplicación. Compárala con la imagen y apruébala.', 'Written by the app. Compare it with the picture and approve it.');
  }
}

/** The part of the picture a warning is about, when it is about one. */
export function regionOf(issue: Issue, scene: EduScene): Box | null {
  if (issue.code === 'unread-cell' || issue.code === 'unread-area' || issue.code === 'change-unread') return scene.reading.unread.length ? union(scene.reading.unread) : null;
  if (issue.code === 'picture-untold') return scene.reading.pictures?.length ? union(scene.reading.pictures) : null;
  if (issue.code === 'deck-differs') return union(scene.reading.deck?.differs.find((d) => d.written === issue.expected)?.boxes ?? [{ x0: 0, y0: 0, x1: scene.reading.width, y1: scene.reading.height }]);
  if (issue.code === 'voice-differs') {
    const about = new Set(issue.items?.flatMap((x) => x.facts));
    const boxes = scene.facts.filter((f) => about.has(f.id)).flatMap((f) => f.boxes);
    return boxes.length ? union(boxes) : null;
  }
  const x = issue.excerpt.toLowerCase();
  if (!x) return null;
  const doubted = scene.facts.filter((f) => f.boxes.length && f.kind !== 'structure' && (f.doubts as string[]).includes(issue.code));
  const exact = doubted.find((f) => f.label.toLowerCase() === x || f.quantities.some((q) => q.raw === issue.excerpt)) ?? doubted[0];
  if (exact) return union(exact.boxes);
  const claims = claimsOf(scene.facts, 'es').filter((c) => c.box && c.binding === 'cell' && (x.startsWith(c.label.toLowerCase()) || x.startsWith(c.raw.toLowerCase())));
  return claims.length ? union(claims.map((c) => c.box!)) : null;
}

/** That part of the frame, enlarged beside the warning. The warning already says it in words. */
function closeUp(box: Box, scene: EduScene, src: string | undefined): Element | null {
  if (!src) return null;
  const pad = 0.4 * (box.y1 - box.y0) + 6;
  const [x, y] = [Math.max(0, box.x0 - pad), Math.max(0, box.y0 - pad)];
  const [w, ht] = [Math.min(scene.reading.width, box.x1 + pad) - x, Math.min(scene.reading.height, box.y1 + pad) - y];
  if (w * ht > 0.45 * scene.reading.width * scene.reading.height) return null; // the whole picture is already there
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ viewBox: `${x} ${y} ${w} ${ht}`, class: 'closeup', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  svg.style.aspectRatio = `${w} / ${ht}`;
  svg.style.width = `min(100%, ${Math.round(Math.min(30, (5.5 * w) / ht))}rem)`;
  const image = document.createElementNS(ns, 'image');
  for (const [k, v] of Object.entries({ href: src, width: scene.reading.width, height: scene.reading.height })) image.setAttribute(k, String(v));
  svg.append(image);
  return svg;
}
