// Warnings of words and wholes on the lines the app itself wrote from real videos: they copy the screen, so there should be almost none.
// Usage: node benchmark/audit/lines.mjs <folder of runs> [how many to print]
import { readFileSync, readdirSync } from 'node:fs';
import { runnerImport } from 'vite';
const { issuesFor, statusOf } = (await runnerImport(new URL('../../src/edu/build.ts', import.meta.url).pathname)).module;
const NEW = new Set(['not-on-screen','negation-mismatch','wording-mismatch','mixed-lines','roles-swapped','direction-contradiction','extreme-mismatch','number-unsupported','label-mismatch','derived-unsupported']);
let lines=0,hit=0,turned=0; const codes={};
for (const f of readdirSync(process.argv[2]).filter((f)=>/^[0-9a-f]{8}\.json$/.test(f))) {
  const d=JSON.parse(readFileSync(`${process.argv[2]}/${f}`,'utf8'));
  for (const [k,run] of Object.entries(d)) if (run?.cues) run.cues.forEach((c,i)=>{ for (const text of new Set(Object.values(c.levels))) { if(!text) continue; lines++;
    const now=issuesFor(text,run.scenes[i],'es'); const old=text===c.text?c.issues:null;
    const fresh=now.filter((x)=>NEW.has(x.code)&&!(old??[]).some((o)=>o.code===x.code&&o.excerpt===x.excerpt));
    if(fresh.length){hit++; if(old&&statusOf(old)==='supported')turned++; for(const x of fresh)codes[x.code]=(codes[x.code]??0)+1; if(process.argv[3]&&hit<=Number(process.argv[3])) console.log(f.slice(0,8),k,i,fresh.map((x)=>`${x.code}[${x.excerpt}|${x.expected??''}]`).join(' ').slice(0,260));}
  }});
}
console.log({lines,hit,turned,codes});
