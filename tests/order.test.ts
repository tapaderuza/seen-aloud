import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { editCue } from '../src/edu/build';

for (const lang of ['es', 'en'] as const) {
  const [code, diagram] = JSON.parse(readFileSync(`public/demo/examples-${lang}.json`, 'utf8'));
  const issues = (e: typeof code, text: string) => editCue(e.cue, text, e.scene, lang).issues.map((i) => i.code);
  const pick = <T>(es: T, en: T) => (lang === 'es' ? es : en);

  it(`${lang}: a change of a program told wrong is noticed`, () => {
    expect(code.cue.issues).toEqual([]);
    expect(issues(code, pick('Ahora i menor que 5 se convierte en i menor que 8.', 'Now i less than 5 turns into i less than 8.'))).toEqual([]);
    expect(issues(code, pick('i menor que 5 pasa a i mayor que 8.', 'i less than 5 becomes i greater than 8.'))).toContain('label-mismatch');
    expect(issues(code, pick('i menor que 8 pasa a i menor que 5.', 'i less than 8 becomes i less than 5.'))).toContain('direction-contradiction');
    expect(issues(code, pick('i menor que 5 pasa a i menor que 5.', 'i less than 5 becomes i less than 5.'))).toContain('direction-contradiction');
  });
  it(`${lang}: the steps of a diagram in another order are noticed`, () => {
    const [a, b, c] = pick(['evaporación', 'condensación', 'precipitación'], ['evaporation', 'condensation', 'precipitation']);
    const say = (x: string, y: string, z: string) => pick(`Primero ${x}, luego ${y} y al final ${z}.`, `First ${x}, then ${y} and finally ${z}.`);
    expect(issues(diagram, say(a, b, c))).toEqual([]);
    expect(issues(diagram, say(b, a, c))).toEqual(['direction-contradiction']);
    expect(issues(diagram, say(c, b, a))).toEqual(['direction-contradiction']);
    expect(issues(diagram, pick(`Hay tres nombres: ${c}, ${b} y ${a}.`, `There are three names: ${c}, ${b} and ${a}.`)).filter((i) => i === 'direction-contradiction')).toEqual([]);
  });
}
