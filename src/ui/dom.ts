type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

/** Builds an element. Text always goes in as text, so nothing read from a video can become markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Array<Child | Child[]>): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value as EventListener);
    else if (key in el && typeof value !== 'string') (el as unknown as Props)[key] = value;
    else el.setAttribute(key === 'className' ? 'class' : key, value === true ? '' : String(value));
  }
  for (const c of children.flat()) if (c) el.append(c);
  return el;
}

export function replace(target: Element, ...children: Array<Child | Child[]>): void {
  target.replaceChildren(...(children.flat().filter(Boolean) as Array<Node | string>));
}

export const clock = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

let region: HTMLElement | null = null;
/** One polite live region for the whole app: short results of an action, never running commentary. */
export function announce(text: string): void {
  region ??= document.getElementById('announcer');
  if (!region) return;
  region.textContent = '';
  // Emptied first, so the same message twice is still read twice.
  setTimeout(() => region && (region.textContent = text), 60);
}

/** The words of a block as one sentence after another, for `announce`. */
export const spoken = (el: HTMLElement): string => [...el.querySelectorAll('p, li')].map((x) => x.textContent).join(' ');

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
