import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import './ui.css';
import { BRAND } from '../brand';
import { h, replace } from './dom';
import { homeView } from './home';
import { lang, setLang, t, type Lang } from './i18n';

export interface View {
  title: string;
  element: HTMLElement;
  /** Asked before leaving; false keeps the person where they are. */
  canLeave?: () => boolean;
  destroy?: () => void;
}

const ROUTES: Record<string, () => View | Promise<View>> = {
  '': homeView,
  ejemplos: () => import('./samplesView').then((m) => m.samplesView()),
  limites: () => import('./limits').then((m) => m.limitsView()),
  evaluar: () => import('./study').then((m) => m.studyView()),
  demo: () => import('./demo').then((m) => m.demoView()),
  voz: () => import('./voiceDemo').then((m) => m.voiceDemoView()),
  profesor: () => import('./teacher').then((m) => m.teacherView()),
  estudiante: () => import('./student').then((m) => m.studentView()),
};

const header = document.getElementById('header')!;
const main = document.getElementById('main')!;
const footer = document.getElementById('footer')!;
let view: View | null = null;
let route = '';
let turn = 0;

const current = () => location.hash.replace(/^#\/?/u, '').split('?')[0];

function frame(): void {
  const link = (to: string, name: string) => h('a', { href: `#/${to}`, 'aria-current': current() === to ? 'page' : undefined }, name);
  const other: Lang = lang === 'es' ? 'en' : 'es';
  replace(
    header,
    h('a', { className: 'brand', href: '#/' }, BRAND.name),
    h('nav', { 'aria-label': t('Principal', 'Main') }, link('ejemplos', t('Ejemplos', 'Examples')), link('profesor', t('Docentes', 'Teachers')), link('estudiante', t('Estudiantes', 'Students')), link('evaluar', t('Evaluación', 'Evaluation'))),
    h(
      'button',
      {
        type: 'button',
        id: 'language',
        className: 'button quiet',
        lang: other,
        onclick: () => {
          if (view?.canLeave && !view.canLeave()) return;
          setLang(other);
          void open(true);
        },
      },
      other === 'en' ? 'English' : 'Español',
    ),
  );
  document.getElementById('skip')!.textContent = t('Saltar al contenido', 'Skip to content');
  replace(
    footer,
    h('p', {}, t('Prototipo en desarrollo. No está certificado ni validado con usuarios.', 'A prototype under development. It is not certified or validated with users.')),
    h(
      'p',
      {},
      h('a', { href: '#/limites' }, t('Qué falla y qué se ha medido', 'What fails and what was measured')),
      ' · ',
      h('a', { href: BRAND.repository }, t('Código, pruebas y resultados', 'Code, tests and results')),
      ' · ',
      h('a', { href: 'classic.html' }, t('Versión presentada en Firebase BuildHybridAI 2026', 'Version presented at Firebase BuildHybridAI 2026')),
    ),
  );
}

async function open(keepFocus = false): Promise<void> {
  const mine = ++turn;
  route = current();
  frame();
  view?.destroy?.();
  view = null;
  let next: View;
  try {
    next = await (ROUTES[route] ?? homeView)();
  } catch {
    next = {
      title: t('No se ha podido abrir', 'It could not be opened'),
      element: h('div', {}, h('h1', { tabindex: '-1' }, t('Esta parte no se ha podido abrir', 'This part could not be opened')), h('p', {}, t('Comprueba la conexión y vuelve a cargar la página.', 'Check the connection and reload the page.'))),
    };
  }
  if (mine !== turn) return next.destroy?.();
  view = next;
  document.title = route ? `${next.title}. ${BRAND.name}` : `${BRAND.name}. ${next.title}`;
  replace(main, next.element);
  if (keepFocus) document.getElementById('language')?.focus();
  else if (started) {
    // A new view reads from its heading, as a new page would.
    scrollTo(0, 0);
    // Not in the same instant in which the page is changed: Orca was still on the link and never said the heading.
    setTimeout(() => mine === turn && next.element.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true }), 120);
  }
  started = true;
}

let started = false;
setLang(lang);
document.getElementById('skip')!.addEventListener('click', (e) => {
  // "#main" is not a view of this app, so the link must not change the address.
  e.preventDefault();
  main.querySelector<HTMLElement>('h1')?.focus();
});
addEventListener('hashchange', () => {
  if (current() === route) return;
  if (view?.canLeave && !view.canLeave()) {
    history.replaceState(null, '', `#/${route}`);
    return;
  }
  void open();
});
addEventListener('beforeunload', (e) => {
  if (view?.canLeave && document.body.dataset.unsaved === 'yes') e.preventDefault();
});
void open();
