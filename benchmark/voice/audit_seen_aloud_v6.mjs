// Seen Aloud · reproducción independiente sobre 27fe561 (V5).
// Desde la raíz del repo, con Node 24: node --experimental-transform-types audit_seen_aloud_v6.mjs
// Ejecutar solo sobre una copia de confianza. No modifica el proyecto.
import { registerHooks } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { strict as assert } from 'node:assert'

registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('.') && ctx.parentURL?.startsWith('file:') &&
        existsSync(new URL(spec + '.ts', ctx.parentURL))) return next(spec + '.ts', ctx)
    return next(spec, ctx)
  }
})
const source = path => import(pathToFileURL(resolve(path)).href)
const { buildScenes, buildCues } = await source('src/edu/build.ts')
const { quality, caught } = await source('src/study/session.ts')
const read = path => JSON.parse(readFileSync(path, 'utf8'))
const permutations = xs => xs.length ? xs.flatMap((x,i) =>
  permutations(xs.filter((_,k)=>k!==i)).map(p=>[x,...p])) : [[]]
let fails = 0
for (const [clip, labels, vals, unit, other, step, reversed] of [
  ['a',['Ducha','Inodoro','Cocina','Lavadora'],[30,45,20,15],'litros','euros','Filtro; después, Cloro','Cloro; después, Filtro'],
  ['b',['Coche','Autobús','Metro','Bicicleta'],[35,27,48,22],'minutos','litros','Escanear; después, Pedalear','Pedalear; después, Escanear']
]) {
  const {track} = read('public/study/'+clip+'-track.json')
  const material = read('public/study/'+clip+'.json')
  const first = track.scenes[0]
  const phrase = (xs,u=unit) => labels.map((l,i)=>l+' '+xs[i]+' '+u).join(', ')+'.'
  const run = text => {
    const options={language:'es',level:'academic',captions:[{start:0,end:6,text}],gaps:[{start:6,end:16}],wordsPerSecond:2.6}
    const scenes=buildScenes([{range:{start:0,end:16,keyframeTime:8},reading:structuredClone(first.reading)}],options)
    const [cue]=buildCues(scenes,options)
    assert.ok(cue, 'Se perdió la escena')
    const facts = scenes[0].facts.filter(f=>f.kind==='value')
    assert.equal(facts.length,4)
    for (const [i,l] of labels.entries()) assert.ok(facts.some(f=>f.label===l&&f.quantities[0].value===vals[i]), 'Ha cambiado la referencia de '+l)
    return {silent:cue.silentReason==='already-spoken'&&!cue.issues.length,
      status:cue.status, issues:cue.issues.map(x=>x.code), text:cue.text,
      spoken:facts.filter(f=>scenes[0].gap.status[f.id]==='spoken').map(f=>f.label)}
  }
  const control=run(phrase(vals))
  let cases=0, hidden=0, missed=0, badNoWarning=0
  for (const p of permutations(vals)) {
    if(p.every((v,i)=>v===vals[i])) continue
    const result=run(phrase(p))
    cases++
    if(result.silent) hidden++
    if(result.issues.length===0) badNoWarning++
    if(p.some((v,i)=>v!==vals[i]&&result.spoken.includes(labels[i]))) missed++
  }
  assert.equal(cases,23)
  // Las 46 entradas anteriores forman parte de esta matriz.
  const matrix={valid:0,correctlySilent:0,invalid:0,hidden:0,noWarning:0,wrongSpoken:0,wrongSubset:0}
  const orders=permutations([0,1,2,3])
  for(const p of permutations(vals)) for(const order of orders) {
    const expected=labels.filter((l,i)=>p[i]===vals[i])
    const r=run(order.map(i=>labels[i]+' '+p[i]+' '+unit).join(', ')+'.')
    if(expected.length===4) {
      matrix.valid++
      if(r.silent && r.spoken.length===4) matrix.correctlySilent++
    } else {
      matrix.invalid++
      if(r.silent) matrix.hidden++
      if(!r.issues.length) matrix.noWarning++
      if(r.spoken.some(l=>!expected.includes(l))) matrix.wrongSpoken++
      if(expected.some(l=>!r.spoken.includes(l))) matrix.wrongSubset++
    }
  }
  assert.equal(matrix.valid,24)
  assert.equal(matrix.invalid,552)
  const wrongUnit=run(phrase(vals,other))
  const unrelated=run('La reunión duró '+vals[0]+' segundos y costó '+vals[1]+' euros.')
  const controlsReordered=run(labels.map((l,i)=>l+' '+vals[i]+' '+unit).reverse().join(', ')+'.')
  const allEmpty=caught(track.cues.map(()=>null),clip)
  const lines=track.cues.map(({start,text})=>({start,text}))
  const corrected=caught(lines.map(l=>l.text),clip)
  const anotherError=lines.map(l=>l.text)
  anotherError[0]=clip==='a'?anotherError[0].replace('Inodoro, 45 L','Inodoro, 99 L'):anotherError[0].replace('Metro, 48 min','Metro, 99 min')
  assert.ok(anotherError[0].includes('99'))
  const stillWrong=caught(anotherError,clip)
  const good=quality(lines,material,track)
  assert.ok(lines[3].text.includes(step))
  lines[3].text=lines[3].text.replace(step,reversed)
  const wrongOrder=quality(lines,material,track)
  console.log(JSON.stringify({clip,cases,hidden,missed,badNoWarning,matrix,control,controlsReordered,wrongUnit,unrelated,allEmpty,corrected,stillWrong,good,wrongOrder},null,2))
  if(matrix.correctlySilent!==24 || matrix.hidden || matrix.noWarning || matrix.wrongSpoken ||
     matrix.wrongSubset || good.momentsComplete!==5 || good.moments!==5 || hidden || missed || badNoWarning || wrongUnit.spoken.length || unrelated.spoken.length ||
     control.issues.length || controlsReordered.issues.length || control.spoken.length!==4 ||
     controlsReordered.spoken.length!==4 || allEmpty!==0 || corrected!==2 || stillWrong!==1 || wrongOrder.momentsComplete>=good.momentsComplete) fails++
}
if(fails) {
  console.error('Fallan controles en '+fails+' ejemplos. Revisar resultados antes de usar el piloto.')
  process.exitCode=1
}
