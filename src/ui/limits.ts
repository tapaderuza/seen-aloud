import type { View } from './app';
import { h } from './dom';
import { t } from './i18n';

export function limitsView(): View {
  return { title: t('Qué falla y qué se ha medido', 'What fails and what was measured'), element: h('div', {}, h('h1', { tabindex: '-1' }, t('Qué falla y qué se ha medido', 'What fails and what was measured'))) };
}
