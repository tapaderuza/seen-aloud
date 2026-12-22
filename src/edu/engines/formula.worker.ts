import * as ort from 'onnxruntime-web/wasm';

/** Pix2Text-MFR (MIT, Breezedeus), int8 with a decoder cache: the picture of one formula in, LaTeX out. */
type Ask = { id: number; type: 'open'; base: string } | { id: number; type: 'read'; image: ImageBitmap; dark: boolean };

const SIDE = 384;
const [START, STOP] = [2, 2];
const LONGEST = 160;
let encoder: ort.InferenceSession;
let first: ort.InferenceSession;
let next: ort.InferenceSession;
let words: string[] = [];

async function open(base: string): Promise<void> {
  ort.env.wasm.wasmPaths = base;
  ort.env.wasm.numThreads = globalThis.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  const file = async (name: string) => {
    const r = await fetch(base + name);
    if (!r.ok || /html/u.test(r.headers.get('content-type') ?? '')) throw new Error(`missing ${name}`);
    return r;
  };
  const network = async (name: string) => ort.InferenceSession.create(new Uint8Array(await (await file(name)).arrayBuffer()), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  words = (await (await file('formula-dict.json')).json()) as string[];
  encoder = await network('formula-encoder.onnx');
  first = await network('formula-first.onnx');
  next = await network('formula-next.onnx');
}

async function read(image: ImageBitmap, dark: boolean): Promise<{ tex: string; low: number }> {
  const g = new OffscreenCanvas(SIDE, SIDE).getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(image, 0, 0, SIDE, SIDE);
  const rgba = g.getImageData(0, 0, SIDE, SIDE).data;
  const n = SIDE * SIDE;
  const data = new Float32Array(3 * n);
  // It learnt from ink on paper, so chalk on a board is turned round.
  for (let p = 0; p < n; p++) for (let c = 0; c < 3; c++) data[c * n + p] = (dark ? -1 : 1) * (rgba[p * 4 + c] / 127.5 - 1);
  const states = (await encoder.run({ [encoder.inputNames[0]]: new ort.Tensor('float32', data, [1, 3, SIDE, SIDE]) }))[encoder.outputNames[0]];
  let token = START;
  let low = 1;
  let tex = '';
  let cache: Record<string, ort.Tensor> = {};
  for (let i = 0; ; i++) {
    if (i === LONGEST) return { tex: '', low: 0 }; // it lost the thread
    const net = i ? next : first;
    const feeds: Record<string, ort.Tensor> = { input_ids: new ort.Tensor('int64', BigInt64Array.of(BigInt(token)), [1, 1]) };
    for (const name of net.inputNames) {
      if (name === 'encoder_hidden_states') feeds[name] = states;
      else if (name.startsWith('past_key_values')) feeds[name] = cache[name.replace('past_key_values', 'present')];
    }
    const out = await net.run(feeds);
    cache = { ...cache, ...out };
    const scores = out.logits.data as Float32Array;
    let best = 0;
    for (let k = 1; k < scores.length; k++) if (scores[k] > scores[best]) best = k;
    let all = 0;
    for (const s of scores) all += Math.exp(s - scores[best]);
    low = Math.min(low, 1 / all);
    if (best === STOP) break;
    tex += words[best].replace('Ġ', ' ');
    token = best;
  }
  return { tex: tex.trim(), low };
}

let queue: Promise<unknown> = Promise.resolve();
self.addEventListener('message', ({ data }: MessageEvent<Ask>) => {
  queue = queue.then(async () => {
    try {
      if (data.type === 'open') {
        await open(data.base);
        postMessage({ id: data.id, ok: true });
      } else {
        const found = await read(data.image, data.dark);
        data.image.close();
        postMessage({ id: data.id, ok: true, found });
      }
    } catch (error) {
      postMessage({ id: data.id, ok: false, error: String(error) });
    }
  });
});
