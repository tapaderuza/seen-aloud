import type { DescriptionLanguage } from '../core/types';
import { sayFormula } from './compose';
import { numbersSaid, quantitiesIn, sameNumber } from './numbers';
import type { ContentKind, EduScene, Fact } from './types';

/**
 * A second reading by a multimodal model that runs on this computer, when the person has started it. What it
 * says is a draft for the teacher: it goes to the text box, is checked like anything a person writes, and is
 * never approved on its own. Figures that the text reader did not see are named.
 */
export interface SecondReader {
  address: string;
  key: string;
}
export type SecondTask = 'chart' | 'table' | 'formula';
export interface Draft {
  text: string;
  /** Figures in the draft that the text reader did not find on the slide. */
  unseen: string[];
}

/** On a chart without written figures the model made them up every time it was tried (5 of 5), so it is not asked. */
export const taskFor = ({ kind, facts }: { kind: ContentKind; facts: ReadonlyArray<Pick<Fact, 'doubts'>> }): SecondTask | null =>
  (kind === 'chart' && !facts.some((f) => f.doubts.includes('no-values'))) || kind === 'table' || kind === 'formula' ? kind : null;

/** Only this same computer: a slide must not leave it because somebody typed another address. */
export function isLocal(address: string): boolean {
  try {
    const u = new URL(address);
    return u.protocol === 'http:' && /^(?:127\.0\.0\.1|localhost)$/u.test(u.hostname) && !u.username;
  } catch {
    return false;
  }
}

export async function askSecond(image: Blob, task: SecondTask, { address, key }: SecondReader, signal?: AbortSignal): Promise<string> {
  if (!isLocal(address)) throw new Error('not-local');
  const response = await fetch(new URL(`/v1/read?task=${task}`, address), { method: 'POST', body: image, headers: { authorization: `Bearer ${key}`, 'content-type': image.type }, redirect: 'error', credentials: 'omit', signal });
  if (!response.ok) throw new Error(response.status === 401 ? 'key' : response.status === 429 ? 'busy' : 'service');
  return String(((await response.json()) as { text?: unknown }).text ?? '');
}

export function draftFrom(answer: string, task: SecondTask, scene: Pick<EduScene, 'reading' | 'facts'>, language: DescriptionLanguage): Draft {
  const plainAnswer = answer.replace(/^```\w*\s*|```\s*$/gmu, '').trim();
  const title = scene.facts.find((f) => f.kind === 'title')?.label;
  let body: string;
  if (task === 'formula') body = `${language === 'es' ? 'Fórmula en pantalla' : 'Formula on screen'}: ${sayFormula(fromLatex(plainAnswer), language)}`;
  else {
    const rows = plainAnswer.split('\n').map((l) => l.replace(/^\||\|$/gu, '').split('|').map((c) => c.trim())).filter((r) => r.length > 1 && !r.every((c) => /^:?-*:?$/u.test(c)));
    // The same "series" on every line is the title or the first name repeated, and says nothing.
    if (task === 'chart' && rows.length > 1 && rows.every((r) => r.length > 2 && r[1] === rows[0][1])) for (const r of rows) r.splice(1, 1);
    if (task === 'chart') {
      const groups = new Map<string, string[]>();
      for (const r of rows) {
        const [name, value] = [r[0], r[r.length - 1]];
        const series = r.length > 2 && r[1] && r[1] !== name ? `${r[1]} ` : '';
        if (name !== value && /\d/u.test(value)) groups.set(name, [...(groups.get(name) ?? []), `${series}${value}`]);
      }
      body = [...groups].map(([name, values]) => `${name}: ${values.join(', ')}`).join('. ');
    } else {
      const head = rows[0] ?? [];
      const named = head.length > 1 && !head.slice(1).some((c) => quantitiesIn(c, language).length && !/^(?:19|20)\d\d$/u.test(c));
      body = (named ? rows.slice(1) : rows).map((r) => `${r[0]}: ${r.slice(1).map((c, i) => (named && head[i + 1] ? `${head[i + 1].toLowerCase()} ${c}` : c)).join(', ')}`).join('. ');
    }
  }
  const text = body.replace(/[\s:]+$/u, '') ? `${title ? `${title.replace(/[.:]$/u, '')}. ` : ''}${body}.` : '';
  const seen = scene.reading.phrases.flatMap((p) => numbersSaid(p.text, language));
  return { text, unseen: [...new Set(quantitiesIn(text, language).filter((q) => !seen.some((n) => sameNumber(n, q.value))).map((q) => q.raw))] };
}

/** The part of LaTeX that a short formula uses, as the plain text the app already knows how to say. */
export function fromLatex(tex: string): string {
  let s = tex.replace(/(?<=\{) +| +(?=\})/gu, '').replace(/\s*\^\s*/gu, '^').replace(/\\begin\{[^}]*\}|\\end\{[^}]*\}|\$+|\\[()[\]]|\\(?:left|right|displaystyle|quad)(?![A-Za-z])|\\[,;!]|&/gu, ' ');
  const group = String.raw`\{((?:[^{}]|\{[^{}]*\})*)\}`;
  const wrap = (x: string) => (/[+\-−=]\s*\S/u.test(x.trim().slice(1)) ? `(${x.trim()})` : x.trim());
  for (let i = 0; i < 4; i++) {
    s = s.replace(new RegExp(String.raw`\\[dt]?frac\s*${group}\s*${group}`, 'gu'), (_, a: string, b: string) => `${wrap(a)} / ${wrap(b)}`).replace(new RegExp(String.raw`\\sqrt\s*${group}`, 'gu'), (_, a: string) => `√ ${wrap(a)}`);
  }
  const names: Record<string, string> = { pi: 'π', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', lambda: 'λ', mu: 'μ', sigma: 'σ', theta: 'θ', omega: 'ω', cdot: '·', times: '×', leq: '≤', le: '≤', geq: '≥', ge: '≥', approx: '≈', pm: '±', sum: '∑', int: '∫', infty: '∞' };
  s = s.replace(/\\(?:mathrm|text|mathbf|mathit)\s*\{([^{}]*)\}/gu, '$1').replace(/\\([A-Za-z]+)/gu, (m, n: string) => names[n] ?? m);
  return s.replace(/\^\s*\{?2\}?(?!\d)/gu, '²').replace(/\^\s*\{?3\}?(?!\d)/gu, '³').replace(/\\\\/gu, ' ').replace(/\s+/gu, ' ').trim();
}
