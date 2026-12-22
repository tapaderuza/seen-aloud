import type { DescriptionLanguage } from '../core/types';
import type { RelationIssue } from './claims';
import type { Fact } from './types';

const plain = (s: string) => s.normalize('NFD').replace(/(?!\u0303)\p{M}/gu, '').normalize('NFC').toLowerCase();

/** "less than or equal to" back to "<=", so that a sentence and a program can be compared. */
const OPERATORS: Array<[RegExp, string]> = [
  [/\b(?:es )?(?:menor o igual (?:que|a)|less than or equal to)\b/gu, ' <= '],
  [/\b(?:es )?(?:mayor o igual (?:que|a)|greater than or equal to)\b/gu, ' >= '],
  [/\b(?:es )?(?:menor (?:que|a)|less than)\b/gu, ' < '],
  [/\b(?:es )?(?:mayor (?:que|a)|greater than|more than)\b/gu, ' > '],
  [/\b(?:es )?(?:distinto de|not equal to)\b/gu, ' != '],
];
const symbols = (s: string) => OPERATORS.reduce((t, [from, to]) => t.replace(from, to), plain(s)).replace(/\s+/gu, ' ');
const COMPARISON = /([\p{L}_][\w.\p{L}]*|\d+(?:\.\d+)?) ?(<=|>=|!=|==|<|>) ?([\p{L}_][\w.\p{L}]*|\d+(?:\.\d+)?)/gu;
const comparisons = (s: string) => [...symbols(s).matchAll(COMPARISON)].map((m) => ({ all: `${m[1]} ${m[2]} ${m[3].replace(/\.$/u, '')}`, name: m[1] }));
const tokens = (s: string): string[] => symbols(s).match(/[\p{L}_][\w\p{L}]*|\d+(?:\.\d+)?|<=|>=|!=|==|[<>+\-*/%]/gu) ?? [];

/** What a sentence says that changed in a program: the conditions must exist, and before and after in that order. */
export function checkEdits(text: string, facts: readonly Fact[], add: (i: RelationIssue) => void): void {
  const code = facts.filter((f) => f.kind === 'code').map((f) => f.label);
  const edits = facts.filter((f) => f.id.startsWith('edit-') && f.from).map((f) => f.from!.operation.split(' → ')).filter((x) => x.length === 2);
  if (!code.length) return;
  const known = new Set([...code, ...edits.flat()].flatMap(comparisons).map((c) => c.all));
  for (const c of comparisons(text)) {
    if (known.has(c.all)) continue;
    const expected = [...known].filter((k) => k.startsWith(`${c.name} `));
    if (expected.length) add({ code: 'label-mismatch', excerpt: c.all, expected: expected.find((k) => k.endsWith(` ${c.all.split(' ')[2]}`)) ?? expected[0] });
  }
  if (!edits.length) return;
  for (const clause of text.split(/(?<=[.;])\s+/u)) {
    const m = /(?:pasa(?:ba)? de|cambia de|changes from|goes from|from)\s+(.+?)\s+(?:a|to)\s+(.+)$/iu.exec(clause) ?? /^(.+?)\s+(?:pasa a(?: ser)?|se convierte en|becomes|turns into)\s+(.+)$/iu.exec(clause);
    if (!m) continue;
    const [left, right] = [new Set(tokens(m[1])), new Set(tokens(m[2]))];
    const fits = (order: 'told' | 'turned') => edits.some(([a, b]) => {
      const [x, y]: [string[], string[]] = [[...tokens(a)], [...tokens(b)]];
      const [gone, come]: [string[], string[]] = [x.filter((t) => !y.includes(t)), y.filter((t) => !x.includes(t))];
      const [l, r] = order === 'told' ? [gone, come] : [come, gone];
      return (l.length > 0 || r.length > 0) && (!l.length || l.some((t) => left.has(t))) && (!r.length || r.some((t) => right.has(t)));
    });
    // "greater than becomes greater than": after the change it still says what there was before.
    const stays = edits.some(([a, b]) => {
      const [x, y] = [tokens(a), tokens(b)];
      const [gone, come] = [x.filter((t) => !y.includes(t)), y.filter((t) => !x.includes(t))];
      return come.length > 0 && gone.some((t) => left.has(t) && right.has(t)) && !come.some((t) => right.has(t));
    });
    if (stays || (!fits('told') && fits('turned'))) add({ code: 'direction-contradiction', excerpt: clause.slice(0, 60) });
  }
}

const SEQUENCE = /\b(?:despues|luego|primero|al final|finalmente|por ultimo|lleva a|pasa a|va a|hacia|da lugar a|then|next|first|finally|lastly|leads to|goes to)\b|→|->/u;
const BACKWARDS = /\b(?:antes de|antes hay|viene de|procede de|precedid[oa]|before|comes from|preceded|after)\b/u;

/** The steps of a diagram whose arrows were read, in the order the sentence tells them. */
export function checkSteps(text: string, facts: readonly Fact[], _language: DescriptionLanguage, add: (i: RelationIssue) => void): void {
  const way = facts.find((f) => f.id === 'diagram')?.label;
  if (way !== 'path' && way !== 'cycle') return;
  const steps = facts.filter((f) => f.id.startsWith('box-')).sort((a, b) => Number(a.id.slice(4)) - Number(b.id.slice(4))).map((f) => plain(f.label));
  for (const clause of plain(text).split(/(?<=[.!?])\s+/u)) {
    const told = steps.map((name, i) => ({ i, at: clause.indexOf(name) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).map((x) => x.i);
    if (told.length < 2 || !SEQUENCE.test(clause)) continue;
    const falls = told.filter((n, k) => k > 0 && n < told[k - 1]).length;
    // Going round a cycle may start anywhere, but it passes the end only once.
    if (falls === 0 || (way === 'cycle' && falls === 1 && told[told.length - 1] < told[0])) continue;
    add({ code: BACKWARDS.test(clause) ? 'relation-unverified' : 'direction-contradiction', excerpt: clause.slice(0, 60) });
  }
}
