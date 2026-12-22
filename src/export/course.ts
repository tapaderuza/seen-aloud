import type { EduTrack } from '../edu/types';
import { serializeDescriptionsVtt } from '../track/vtt';
import { zip } from './zip';

const esc = (s: string) => s.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;').replace(/"/gu, '&quot;');

const WORDS = {
  es: { script: 'Descripciones en texto', intro: 'Vídeo con audiodescripción integrada.', at: 'Ir al minuto', none: 'Este vídeo no tiene descripciones publicadas.', live: 'Mostrar cada descripción en texto mientras suena (también para línea braille)' },
  en: { script: 'Descriptions as text', intro: 'Video with integrated audio description.', at: 'Go to', none: 'This video has no published descriptions.', live: 'Show each description as text while it plays (for braille displays too)' },
};

/**
 * A SCORM 1.2 package: one accessible page with the described video, the
 * description track and the full text. Written to the published structure; it
 * has not been certified, and docs/EXPORT.md says where it was tried.
 */
export async function coursePackage(
  track: EduTrack,
  video: { blob: Blob; extension: string },
  /** Lines at their place in the finished video, where held pictures have moved everything later. */
  lines: ReadonlyArray<{ text: string; at: number; seconds: number }>,
): Promise<Blob> {
  const w = WORDS[track.language];
  const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const file = `video.${video.extension}`;
  const text = lines.length
    ? `<ol>${lines.map((l) => `<li><button type="button" data-t="${l.at.toFixed(2)}" aria-label="${w.at} ${clock(l.at)}">${clock(l.at)}</button> ${esc(l.text)}</li>`).join('')}</ol>`
    : `<p>${w.none}</p>`;
  const page = `<!doctype html>
<html lang="${track.language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(track.title)}</title>
<style>body{font:1.1rem/1.6 system-ui,sans-serif;max-width:60rem;margin:auto;padding:1rem;color:#14181f;background:#fff}video{width:100%}button{font:inherit;min-height:2rem;min-width:3.5rem}li{margin:.5rem 0}label{display:flex;gap:.6rem;align-items:center;min-height:2rem}input{width:1.3rem;height:1.3rem}#now{min-height:3.2em;border-left:4px solid #1746a2;padding-left:.8rem}#now[hidden]{display:none}:focus-visible{outline:3px solid #1746a2;outline-offset:2px}</style></head>
<body><main><h1>${esc(track.title)}</h1><p>${w.intro}</p>
<video controls preload="metadata" src="${file}"></video>
${lines.length ? `<label><input type="checkbox" id="live"> ${w.live}</label><p id="now" aria-live="polite" hidden></p>` : ''}
<h2>${w.script}</h2>${text}</main>
<script>
var v=document.querySelector('video');document.querySelectorAll('[data-t]').forEach(function(b){b.onclick=function(){v.currentTime=+b.dataset.t;v.play()}});
var live=document.getElementById('live'),now=document.getElementById('now'),L=${JSON.stringify(lines.map((l) => [l.at, l.at + l.seconds + 1.5, l.text])).replace(/</gu, '\\u003c')};
if(live){live.onchange=function(){now.hidden=!live.checked;now.textContent=''};v.addEventListener('timeupdate',function(){if(!live.checked)return;var t=v.currentTime,x=L.filter(function(l){return t>=l[0]&&t<l[1]})[0],s=x?x[2]:'';if(s!==now.textContent)now.textContent=s})}
(function(){var w=window,n=0,a=null;while(w&&n++<9){try{if(w.API){a=w.API;break}}catch(e){break}if(w.parent===w){break}w=w.parent}
if(!a&&window.opener){try{a=window.opener.API}catch(e){}}if(!a)return;a.LMSInitialize('');a.LMSSetValue('cmi.core.lesson_status','incomplete');a.LMSCommit('');
v.addEventListener('ended',function(){a.LMSSetValue('cmi.core.lesson_status','completed');a.LMSCommit('')});addEventListener('pagehide',function(){a.LMSFinish('')})})();
</script></body></html>`;
  const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="seen-aloud-course" version="1.0" xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
 <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>
 <organizations default="org"><organization identifier="org"><title>${esc(track.title)}</title><item identifier="item1" identifierref="res1"><title>${esc(track.title)}</title></item></organization></organizations>
 <resources><resource identifier="res1" type="webcontent" adlcp:scormtype="sco" href="index.html"><file href="index.html"/><file href="${file}"/><file href="descriptions.vtt"/></resource></resources>
</manifest>
`;
  const bytes = (s: string) => new TextEncoder().encode(s);
  return zip([
    { name: 'imsmanifest.xml', data: bytes(manifest) },
    { name: 'index.html', data: bytes(page) },
    { name: 'descriptions.vtt', data: bytes(serializeDescriptionsVtt(lines.map((l, i) => ({ sceneId: `l${i}`, budgetWords: 0, start: l.at, end: l.at + l.seconds, text: l.text, extended: false, source: 'manual' })), track.title)) },
    { name: file, data: new Uint8Array(await video.blob.arrayBuffer()) },
  ]);
}
