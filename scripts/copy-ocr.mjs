// Puts the text recognisers next to the app (public/ocr/), so that reading a frame never contacts another host.
// Runs before `dev` and `build`. Tesseract comes with npm. The networks (PP-OCRv6 for text, Pix2Text-MFR for formulas) are downloaded the first time and
// checked against their hash; without them the app still works, with Tesseract and a person for the formulas.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const out = new URL('../public/ocr/', import.meta.url);
const cache = new URL('../node_modules/.cache/models/', import.meta.url);
const from = (p) => new URL(`../node_modules/${p}`, import.meta.url);
mkdirSync(out, { recursive: true });
mkdirSync(cache, { recursive: true });
const files = [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ...['', '-simd', '-relaxedsimd'].map((v) => [`tesseract.js-core/tesseract-core${v}-lstm.wasm.js`, `tesseract-core${v}-lstm.wasm.js`]),
  ['@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz', 'spa.traineddata.gz'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.wasm'],
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.mjs'],
];
for (const [src, name] of files) copyFileSync(from(src), new URL(name, out));

const sha = (b) => createHash('sha256').update(b).digest('hex');
/** The alphabet is a list inside a YAML file; only the three ways it quotes a character are needed. */
function characters(yml) {
  return yml.split('character_dict:')[1].split('\n').filter((l) => l.startsWith('  - ')).map((l) => {
    const x = l.slice(4);
    if (x.length > 1 && x.startsWith("'") && x.endsWith("'")) return x.slice(1, -1).replaceAll("''", "'");
    return x.length > 1 && x.startsWith('"') ? JSON.parse(x) : x;
  });
}
const { source, files: networks } = JSON.parse(readFileSync(new URL('models.json', import.meta.url), 'utf8'));
let ready = 0;
for (const n of networks) {
  const kept = new URL(`${n.sha256.slice(0, 16)}-${n.file}`, cache);
  try {
    if (!existsSync(kept) || sha(readFileSync(kept)) !== n.sha256) {
      const response = await fetch(n.url ?? source.replace('{model}', n.model).replace('{file}', n.file));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (sha(bytes) !== n.sha256) throw new Error('the file is not the one that was tested');
      writeFileSync(kept, bytes);
    }
    if (n.characters) {
      const list = characters(readFileSync(kept, 'utf8'));
      if (list.length !== n.characters) throw new Error(`${list.length} characters`);
      writeFileSync(new URL(n.as, out), JSON.stringify(list));
    } else if (n.vocabulary) {
      const { vocab } = JSON.parse(readFileSync(kept, 'utf8')).model;
      const list = Object.keys(vocab).sort((a, b) => vocab[a] - vocab[b]);
      if (list.length !== n.vocabulary) throw new Error(`${list.length} pieces`);
      writeFileSync(new URL(n.as, out), JSON.stringify(list));
    } else copyFileSync(kept, new URL(n.as, out));
    ready++;
  } catch (e) {
    console.warn(`${n.as} is not available (${e.message}). ${n.as.startsWith('formula') ? 'A person will confirm every formula.' : 'The app will read with Tesseract.'}`);
  }
}
console.log(`OCR files ready in public/ocr (${files.length} + ${ready} of ${networks.length})`);
