// The same facts and words with the rule of another version. Usage: rules.mjs <facts.json> <facts_blind.json> <root of each version>...
import { readFileSync } from 'node:fs';
import { runnerImport } from 'vite';
const [facts, judge] = process.argv.slice(2, 4).map((f) => JSON.parse(readFileSync(f, 'utf8')));
const frozen = JSON.parse(readFileSync(process.argv[2], 'utf8'));
for (const root of process.argv.slice(4)) {
  const { compareWithSpeech } = (await runnerImport(`${root}/src/edu/gap.ts`)).module;
  const count = { hole: 0, unsaid: 0, known: 0, said: 0 };
  frozen.forEach((x) => {
    const verdict = judge[x.n];
    if (verdict === 'scrap') return;
    const fact = { id: 'x', kind: x.kind, label: x.label, quantities: x.quantities ?? [], boxes: [], doubts: [] };
    const spoken = compareWithSpeech([fact], x.said, true, 'es').status.x === 'spoken';
    if (verdict === 'said') (count.said++, (count.known += spoken));
    else (count.unsaid++, spoken && (count.hole++, console.log('  hole', x.n, x.moment)));
  });
  console.log(root.split('/').at(-1), `unsaid taken for said ${count.hole}/${count.unsaid}; said and recognised ${count.known}/${count.said}`);
}
