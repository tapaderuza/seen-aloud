import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildScenes, issuesFor, statusOf } from '../src/edu/build';
import { compareWithSpeech } from '../src/edu/gap';
import { isOwnWord } from '../src/edu/wording';
import { numbersSaid, plain, spelledAt } from '../src/edu/numbers';
import type { Fact, FrameReading } from '../src/edu/types';
// @ts-expect-error plain JavaScript, shared with the benchmark
import { READ } from '../benchmark/audit/screens.mjs';

/** Sentences without figures that say something else than the screen. The sets and their first results are in benchmark/audit. */
interface Case { lang?: 'es' | 'en'; t: string[]; f: Array<[string, string]>; slide?: string[]; [k: string]: unknown }
const read = (name: string) => JSON.parse(readFileSync(`benchmark/audit/${name}.json`, 'utf8')) as Case[];
const sceneOf = (c: Case) => {
  const kind = Object.keys(READ).find((k) => c[k])!;
  return buildScenes([{ range: { start: 0, end: 20, keyframeTime: 10 }, reading: READ[kind](c[kind]) as FrameReading }], { language: c.lang ?? 'es', level: 'academic', captions: [], gaps: [], wordsPerSecond: 2.6 })[0];
};
const issues = (c: Case, text: string) => issuesFor(text, sceneOf(c), c.lang ?? 'es');
const slide = (...lines: string[]): Case => ({ slide: lines, t: [], f: [] });

describe.each(['dev', 'sealed', 'second'])('the audit, %s set', (name) => {
  it('no false sentence goes through', () => {
    const missed = read(name).flatMap((c) => c.f.filter(([, text]) => statusOf(issues(c, text)) !== 'review').map(([, text]) => text));
    expect(missed).toEqual([]);
  });
  it('no true sentence is doubted, but for words that are not on the screen', () => {
    const doubted = read(name).flatMap((c) => c.t.filter((text) => issues(c, text).some((i) => i.code !== 'not-on-screen')));
    expect(doubted).toEqual([]);
  });
});

describe('a true sentence in other words', () => {
  it('may be handed to a person, but is never said to change the meaning', () => {
    const blame = new Set(['negation-mismatch', 'wording-mismatch', 'roles-swapped', 'direction-contradiction', 'label-mismatch', 'extreme-mismatch']);
    const blamed = read('reworded').flatMap((c) => c.t.filter((text) => issues(c, text).some((i) => blame.has(i.code))));
    expect(blamed).toEqual([]);
  });
  it('accepts everyday synonyms and a denied contrary', () => {
    expect(issues(slide('Ajustes', 'Las claves se guardan en el servidor'), 'Las claves se almacenan en el servidor.')).toEqual([]);
    expect(issues(slide('Hipótesis', 'La hipótesis nula se rechaza'), 'La hipótesis nula no se acepta.')).toEqual([]);
  });
});

describe('what the warning says', () => {
  const md5 = slide('Seguridad', 'El cifrado MD5 no es seguro para contraseñas');
  it('shows what the screen has', () => {
    expect(issues(md5, 'El cifrado MD5 es seguro para contraseñas.')).toMatchObject([{ code: 'negation-mismatch', expected: 'El cifrado MD5 no es seguro para contraseñas' }]);
  });
  it('names the word nobody has read', () => {
    expect(issues(md5, 'El cifrado SHA no es seguro para contraseñas.')).toMatchObject([{ code: 'not-on-screen', excerpt: 'SHA' }]);
  });
  it('proves nothing with a word the sentence both says and denies', () => {
    expect(issues(slide('Requisitos', 'Hay requisitos funcionales y no funcionales'), 'Hay requisitos funcionales.')).toEqual([]);
  });
});

describe('formulas in words', () => {
  const fact: Fact = { id: 'formula-1', kind: 'formula', label: 'E = mc²', tex: 'E=mc^{2}', quantities: [], boxes: [], doubts: [] };
  const scene = { ...sceneOf(slide('Energía', 'E = mc²')), facts: [fact] };
  it('notices another power', () => {
    expect(issuesFor('E es igual a m c al cuadrado.', scene, 'es')).toEqual([]);
    expect(issuesFor('E es igual a m c al cubo.', scene, 'es').map((i) => i.code)).toContain('wording-mismatch');
  });
});

describe('numbers said in words', () => {
  it('fifteen per cent is not a hundred', () => {
    expect(numbersSaid('sube un quince por ciento', 'es')).toEqual([15]);
    expect(numbersSaid('ciento veinte personas', 'es')).toEqual([120]);
    const fact: Fact = { id: 'text-1', kind: 'text', label: 'Muestra: 100 personas', quantities: [{ value: 100, unit: '', raw: '100' }], boxes: [], doubts: [] };
    expect(compareWithSpeech([fact], 'en la muestra de personas sube un quince por ciento', true, 'es').status['text-1']).toBe('unspoken');
  });
  it('knows where each one is', () => {
    const text = 'Son doscientas cuarenta personas y doce semanas.';
    expect(spelledAt(text, 'es').map((n) => [n.value, text.slice(n.at, n.end)])).toEqual([[240, 'doscientas cuarenta'], [12, 'doce']]);
  });
});

describe('the words the app writes by itself', () => {
  it('are known to the check, or its own lines would be doubted', () => {
    const own = ['compose', 'changes', 'code'].flatMap((file) => {
      const source = readFileSync(`src/edu/${file}.ts`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*|^import .*$/gmu, '');
      return [...source.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/gu)]
        .map((m) => (m[1] ?? m[2]).replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/gu, ' '))
        .filter((t) => !/[\\^$|]/u.test(t))
        .flatMap((t) => plain(t).match(/\p{L}{2,}/gu) ?? []);
    });
    expect(own.length).toBeGreaterThan(100);
    expect([...new Set(own)].filter((w) => !isOwnWord(w))).toEqual([]);
  });
});
