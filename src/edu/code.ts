import type { DescriptionLanguage } from '../core/types';

/** What is different between two versions of the same code, said the way a person would. */
export interface CodeChange {
  text: string;
  before: string;
  after: string;
}

const COMPARE: Record<string, Record<DescriptionLanguage, string>> = {
  '<': { es: 'menor que', en: 'less than' },
  '>': { es: 'mayor que', en: 'greater than' },
  '<=': { es: 'menor o igual que', en: 'less than or equal to' },
  '>=': { es: 'mayor o igual que', en: 'greater than or equal to' },
  '==': { es: 'igual a', en: 'equal to' },
  '===': { es: 'igual a', en: 'equal to' },
  '!=': { es: 'distinto de', en: 'different from' },
  '!==': { es: 'distinto de', en: 'different from' },
};
const COMPARISON = /([\p{L}_][\p{L}\p{N}_.]*(?:\([^()]*\)|\[[^[\]]*\])?)\s*(<=|>=|===|!==|==|!=|<|>)\s*(-?[\p{L}\p{N}_.]+|"[^"]*"|'[^']*')/gu;
const ASSIGNMENT = /^(?:const|let|var|int|float|double|long|String|auto)?\s*([\p{L}_][\p{L}\p{N}_.]*)\s*=\s*([^=].*?);?$/u;

const tight = (s: string) => s.replace(/\s+/gu, '');
const bag = (s: string) => s.match(/[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) ?? [];

function likeness(a: string, b: string): number {
  const [x, y] = [bag(a), bag(b)];
  const left = [...y];
  let shared = 0;
  for (const t of x) {
    const i = left.indexOf(t);
    if (i >= 0) {
      shared++;
      left.splice(i, 1);
    }
  }
  return (2 * shared) / Math.max(1, x.length + y.length);
}

/** Null when the second text is other code rather than a new version of the first. */
export function codeChanges(before: readonly string[], after: readonly string[], language: DescriptionLanguage): CodeChange[] | null {
  // The longest run of equal lines, in order; what is left on each side is the change.
  const [n, m] = [before.length, after.length];
  const same = (i: number, j: number) => tight(before[i]) === tight(after[j]);
  const table = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) table[i][j] = same(i, j) ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  const kept = table[0][0];
  const out: CodeChange[] = [];
  let gone: string[] = [];
  let come: string[] = [];
  const flush = () => {
    for (const a of gone) {
      const best = come.reduce((k, b, i) => (likeness(a, b) > (k < 0 ? 0.5 : likeness(a, come[k])) ? i : k), -1);
      if (best < 0) out.push({ before: a, after: '', text: language === 'es' ? `Ya no está la línea «${a}»` : `The line «${a}» is gone` });
      else {
        for (const b of come.slice(0, best)) out.push(added(b, language));
        out.push({ before: a, after: come[best], text: difference(a, come[best], language) });
        come = come.slice(best + 1);
      }
    }
    for (const b of come) out.push(added(b, language));
    gone = [];
    come = [];
  };
  let [i, j] = [0, 0];
  while (i < n || j < m) {
    if (i < n && j < m && same(i, j)) {
      flush();
      i++;
      j++;
    } else if (j >= m || (i < n && table[i + 1][j] >= table[i][j + 1])) gone.push(before[i++]);
    else come.push(after[j++]);
  }
  flush();
  const edited = out.filter((c) => c.before && c.after).length;
  if (kept + edited < 0.5 * Math.max(1, n)) return null;
  return out;
}

const added = (b: string, language: DescriptionLanguage): CodeChange => ({ before: '', after: b, text: `${language === 'es' ? 'Nueva línea' : 'New line'}: ${b}` });

function difference(a: string, b: string, language: DescriptionLanguage): string {
  const es = language === 'es';
  const [x, y] = [[...a.matchAll(COMPARISON)], [...b.matchAll(COMPARISON)]];
  if (x.length === y.length && x.length) {
    const moved = x.map((m, i) => [m, y[i]] as const).filter(([p, q]) => tight(p[0]) !== tight(q[0]));
    const rest = (s: string) => tight(s.replace(COMPARISON, '§'));
    if (moved.length === 1 && rest(a) === rest(b)) {
      const say = (m: RegExpMatchArray) => `${m[1]} ${COMPARE[m[2]][language]} ${m[3]}`;
      const loop = /^\W*(?:for|while)\b/u.test(a);
      const where = es ? (loop ? 'En la condición del bucle' : 'En la condición') : loop ? 'In the loop condition' : 'In the condition';
      return `${where}, ${say(moved[0][0])} ${es ? 'pasa a' : 'becomes'} ${say(moved[0][1])}`;
    }
  }
  const [p, q] = [ASSIGNMENT.exec(a), ASSIGNMENT.exec(b)];
  if (p && q && p[1] === q[1]) return es ? `El valor de ${p[1]} pasa de ${p[2]} a ${q[2]}` : `The value of ${p[1]} goes from ${p[2]} to ${q[2]}`;
  return es ? `La línea «${a}» pasa a «${b}»` : `The line «${a}» becomes «${b}»`;
}
