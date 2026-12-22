import { DETAIL_LEVELS, type DetailLevel, type EduTrack } from '../edu/types';
import { audible, DEFAULT_LECTURE_OPTIONS, LecturePlayer, lineFor, type LectureOptions } from '../player/lecture';
import { speakerFor, SystemSpeaker, wakeAudio, type VoiceChoice } from '../voice/speaker';
import { announce, clock, h, replace } from './dom';
import { kindName, levelName, t } from './i18n';

export interface LecturePanel {
  element: HTMLElement;
  video: HTMLVideoElement;
  player: LecturePlayer;
  /** Redraws the list after the track changed. */
  refresh(): void;
  destroy(): void;
}

let counter = 0;

/**
 * The player a student uses, also the teacher's preview. The video keeps the
 * browser's own controls, which work with every screen reader; description
 * controls come after it, in reading order. `plain` is for the evaluation: no list of scenes, which would
 * give the descriptions in writing, and nothing that turns them on or off.
 */
export function lecturePanel(src: string, track: () => EduTrack | null, start: Partial<LectureOptions> = {}, plain = false): LecturePanel {
  const id = `lecture-${++counter}`;
  const language = () => track()?.language ?? 'es';
  let options: LectureOptions = { ...DEFAULT_LECTURE_OPTIONS, ...start };
  let voice: VoiceChoice = 'included';
  let shortcuts = true;

  const video = h('video', { src, controls: true, preload: 'metadata', playsinline: true, 'aria-label': t('Vídeo de la clase', 'Lecture video') });
  const line = h('p', { className: 'line', id: `${id}-line`, lang: language() });
  const trouble = h('p', { role: 'alert', className: 'error' });
  const player = new LecturePlayer(
    video,
    track,
    speakerFor(voice, language()),
    options,
    (text) => {
      line.textContent = text;
      line.classList.toggle('on', Boolean(text));
      markCurrent();
    },
    () => {
      // Not loaded, or no sound output. Without its voice the player still has the words, so it falls back to text a screen reader can read.
      trouble.textContent = t('La voz incluida no suena en este ordenador. Las descripciones se muestran como texto.', 'The included voice does not sound on this computer. Descriptions are shown as text.');
      voiceSelect.value = 'text';
      changeVoice('text');
    },
  );
  video.addEventListener('play', () => void wakeAudio());

  const set = (changes: Partial<LectureOptions>) => {
    options = { ...options, ...changes };
    player.set(changes);
  };
  const toggle = h(
    'button',
    {
      type: 'button',
      className: 'button toggle',
      'aria-pressed': String(options.on),
      onclick: () => {
        set({ on: !options.on });
        toggle.setAttribute('aria-pressed', String(options.on));
        if (!options.on) replace(line);
        announce(options.on ? t('Audiodescripción activada', 'Audio description on') : t('Audiodescripción desactivada', 'Audio description off'));
      },
    },
    t('Audiodescripción', 'Audio description'),
  );
  const again = (level?: DetailLevel) => {
    wakeAudio();
    if (!player.current && !player.lastBefore(video.currentTime)) return announce(t('Todavía no ha habido ninguna descripción', 'There has been no description yet'));
    void player.again(level);
  };
  const jump = (step: 1 | -1) => {
    const list = scenes();
    const now = video.currentTime;
    const target = step > 0 ? list.find((s) => s.start > now + 0.3) : list.filter((s) => s.start < now - 1.5).pop() ?? list[0];
    if (!target) return announce(t('No hay más escenas', 'There are no more scenes'));
    video.currentTime = target.start + 0.01;
    announce(`${target.name}, ${clock(target.start)}`);
  };
  /** Offered only when a longer version may be said: the student never hears words nobody approved. */
  const hasMore = () => {
    const tr = track();
    return Boolean(tr) && audible(tr!, options.includePending).some((c) => lineFor(c, 'extended') !== c.text);
  };
  const button = (label: string, act: () => void) => h('button', { type: 'button', className: 'button', onclick: act }, label);

  const more = button(t('Más detalle', 'More detail'), () => again('extended'));
  /** Scenes with something to describe; the others only lengthen the list. */
  const scenes = () => {
    const tr = track();
    if (!tr) return [];
    const cues = audible(tr, options.includePending);
    return tr.scenes
      .filter((s) => cues.some((c) => c.sceneId === s.id))
      .map((s) => ({ start: s.start, id: s.id, name: `${kindName(s.kind)}${titleOf(s.facts.find((f) => f.kind === 'title')?.label)}`, text: lineFor(cues.find((c) => c.sceneId === s.id)!, options.level) }));
  };
  const titleOf = (title?: string) => (title ? `: ${title}` : '');
  const list = h('ol', { className: 'scene-list' });
  const drawList = () => {
    more.hidden = levelField.hidden = !hasMore();
    replace(
      list,
      scenes().map((s) =>
        h(
          'li',
          { 'data-scene': s.id },
          h('button', { type: 'button', className: 'link', onclick: () => ((video.currentTime = s.start + 0.01), wakeAudio(), void video.play()) }, `${clock(s.start)} ${s.name}`),
          h('p', { lang: language() }, s.text),
        ),
      ),
    );
  };
  const markCurrent = () => {
    const now = player.current?.sceneId;
    for (const li of list.children) {
      if (li.getAttribute('data-scene') === now) li.setAttribute('aria-current', 'true');
      else li.removeAttribute('aria-current');
    }
  };

  const field = (name: string, control: HTMLElement) => {
    control.id = `${id}-${name.replace(/\W+/gu, '')}`;
    return h('div', { className: 'field' }, h('label', { for: control.id }, name), control);
  };
  const option = (value: string, name: string, selected = false) => h('option', { value, selected }, name);
  const changeVoice = (next: VoiceChoice) => {
    voice = next;
    player.use(speakerFor(voice, language()));
    // Read out by the screen reader only when no other voice is saying the same words.
    if (voice === 'text') line.setAttribute('aria-live', 'assertive');
    else line.removeAttribute('aria-live');
  };
  const voiceSelect = h('select', { onchange: () => changeVoice(voiceSelect.value as VoiceChoice) }, option('included', t('Voz incluida', 'Included voice')));
  const fillVoices = () => {
    replace(
      voiceSelect,
      option('included', t('Voz incluida', 'Included voice'), voice === 'included'),
      SystemSpeaker.available(language()) ? option('system', t('Voz instalada en el ordenador', 'Voice installed on the computer'), voice === 'system') : null,
      option('text', t('Mi lector de pantalla (solo texto)', 'My screen reader (text only)'), voice === 'text'),
    );
  };
  fillVoices();
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.addEventListener?.('voiceschanged', fillVoices);
  const range = (name: string, min: number, max: number, step: number, value: number, say: (v: number) => string, act: (v: number) => void) => {
    const input = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), 'aria-valuetext': say(value) });
    input.value = String(value);
    const out = h('span', { className: 'value', 'aria-hidden': 'true' }, say(value));
    input.addEventListener('input', () => {
      act(Number(input.value));
      out.textContent = say(Number(input.value));
      input.setAttribute('aria-valuetext', say(Number(input.value)));
    });
    const f = field(name, input);
    f.append(out);
    return f;
  };
  const level = h(
    'select',
    {
      onchange: () => {
        set({ level: level.value as LectureOptions['level'] });
        drawList();
      },
    },
    ['auto', ...DETAIL_LEVELS].map((l) => option(l, levelName(l), l === options.level)),
  );
  const levelField = field(t('Nivel de detalle', 'Level of detail'), level);
  const check = (name: string, checked: boolean, act: (on: boolean) => void) => {
    const input = h('input', { type: 'checkbox', checked, onchange: () => act(input.checked) });
    return h('label', { className: 'check' }, input, name);
  };

  const element = h(
    'section',
    {
      className: 'lecture',
      'aria-label': t('Reproductor con audiodescripción', 'Player with audio description'),
      onkeydown: (e: KeyboardEvent) => {
        const target = e.target as HTMLElement;
        if (plain || !shortcuts || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/u.test(target.tagName)) return;
        const act = { k: () => (video.paused ? void video.play() : video.pause()), d: () => toggle.click(), r: () => again(), e: () => again('extended'), j: () => jump(-1), l: () => jump(1) }[e.key.toLowerCase()];
        if (!act) return;
        e.preventDefault();
        act();
      },
    },
    video,
    line,
    trouble,
    h(
      'div',
      { className: 'bar', role: 'group', 'aria-label': t('Controles de la descripción', 'Description controls') },
      plain ? null : toggle,
      options.on || !plain ? button(t('Repetir', 'Repeat'), () => again()) : null,
      plain ? null : more,
      plain ? null : button(t('Escena anterior', 'Previous scene'), () => jump(-1)),
      plain ? null : button(t('Escena siguiente', 'Next scene'), () => jump(1)),
    ),
    plain && !options.on ? null : h(
      'details',
      { className: 'settings' },
      h('summary', {}, plain ? t('Voz y velocidad', 'Voice and speed') : t('Voz, velocidad y nivel de detalle', 'Voice, speed and level of detail')),
      h(
        'div',
        { className: 'fields' },
        plain ? null : levelField,
        field(t('Quién lee las descripciones', 'Who reads the descriptions'), voiceSelect),
        range(t('Velocidad de la voz', 'Voice speed'), 0.7, 2, 0.1, options.rate, (v) => `${v.toFixed(1).replace('.', t(',', '.'))}×`, (rate) => set({ rate })),
        range(t('Volumen de la voz', 'Voice volume'), 0.2, 1.6, 0.1, options.volume, (v) => `${Math.round(v * 100)} %`, (volume) => set({ volume })),
        check(t('Parar el vídeo si la descripción no cabe en una pausa', 'Pause the video when a description does not fit in a gap'), options.pauses, (pauses) => set({ pauses })),
        plain ? null : check(t('Atajos de una tecla dentro del reproductor', 'Single-key shortcuts inside the player'), true, (on) => (shortcuts = on)),
      ),
      plain ? null : h(
        'p',
        {},
        t('Atajos: K reproducir o parar, D audiodescripción, R repetir, E más detalle, J y L escena anterior y siguiente. Con un lector de pantalla, usa los botones o activa antes su modo de foco: en modo de navegación esas letras son suyas.', 'Shortcuts: K play or pause, D audio description, R repeat, E more detail, J and L previous and next scene. With a screen reader, use the buttons or turn on its focus mode first: in browse mode those letters are its own.'),
      ),
    ),
    plain ? null : h('h3', {}, t('Escenas con descripción', 'Scenes with a description')),
    plain ? null : list,
  );
  drawList();
  return {
    element,
    video,
    player,
    refresh: () => {
      player.set({});
      drawList();
    },
    destroy: () => {
      player.destroy();
      video.pause();
      video.removeAttribute('src');
      video.load();
      if (typeof speechSynthesis !== 'undefined') speechSynthesis.removeEventListener?.('voiceschanged', fillVoices);
    },
  };
}

