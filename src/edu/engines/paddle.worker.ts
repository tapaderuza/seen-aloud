import * as ort from 'onnxruntime-web/wasm';
import { decode, detectorInput, REC_HEIGHT, regions, usable, type Piece, type Region } from './ctc';
import { lumaOf, Remembered } from './remember';

/** PP-OCRv6 small (Apache-2.0, PaddlePaddle), run by ONNX Runtime (MIT) in WebAssembly, off the page's own thread. */
type Ask =
  | { id: number; type: 'open'; base: string }
  | { id: number; type: 'read'; image: ImageBitmap; side: number; most: number }
  | { id: number; type: 'lines'; image: ImageBitmap; boxes: Region[] };
export interface ReadLine {
  box: Region;
  vertical: boolean;
  pieces: Piece[];
}

let detector: ort.InferenceSession;
let recogniser: ort.InferenceSession;
let dictionary: string[] = [];
let allowed: Uint8Array;
const remembered = new Remembered<ReadLine>();

async function open(base: string): Promise<void> {
  ort.env.wasm.wasmPaths = base;
  ort.env.wasm.numThreads = globalThis.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  const file = async (name: string) => {
    const r = await fetch(base + name);
    if (!r.ok || /html/u.test(r.headers.get('content-type') ?? '')) throw new Error(`missing ${name}`);
    return r;
  };
  const [det, rec, chars] = await Promise.all([file('pp-det.onnx').then((r) => r.arrayBuffer()), file('pp-rec.onnx').then((r) => r.arrayBuffer()), file('pp-dict.json').then((r) => r.json() as Promise<string[]>)]);
  const options: ort.InferenceSession.SessionOptions = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  detector = await ort.InferenceSession.create(new Uint8Array(det), options);
  recogniser = await ort.InferenceSession.create(new Uint8Array(rec), options);
  dictionary = ['', ...chars, ' '];
  allowed = Uint8Array.from(dictionary, (c) => Number(usable(c)));
}

const surface = (w: number, h: number) => new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;

async function detect(image: ImageBitmap, side: number): Promise<Region[]> {
  const k = Math.min(1, side / Math.max(image.width, image.height));
  const [w, h] = [image.width, image.height].map((v) => Math.max(32, Math.round((v * k) / 32) * 32));
  const g = surface(w, h);
  g.imageSmoothingQuality = 'high';
  g.drawImage(image, 0, 0, w, h);
  const input = new ort.Tensor('float32', detectorInput(g.getImageData(0, 0, w, h).data, w, h), [1, 3, h, w]);
  const out = await detector.run({ [detector.inputNames[0]]: input });
  const map = out[detector.outputNames[0]].data as Float32Array;
  const [sx, sy] = [image.width / w, image.height / h];
  return regions(map, w, h).map((r) => ({ x0: r.x0 * sx, y0: r.y0 * sy, x1: r.x1 * sx, y1: r.y1 * sy }));
}

async function recognise(image: ImageBitmap, boxes: readonly Region[]): Promise<ReadLine[]> {
  const jobs = boxes.map((box, at) => {
    const [bw, bh] = [box.x1 - box.x0, box.y1 - box.y0];
    const vertical = bh >= 1.5 * bw && bh > 40;
    const width = Math.max(16, Math.round(((vertical ? bh / bw : bw / bh) * REC_HEIGHT) / 8) * 8);
    return { box, at, vertical, width: Math.min(width, 3200) };
  });
  const lines: ReadLine[] = new Array(boxes.length);
  const page = surface(image.width, image.height);
  page.drawImage(image, 0, 0);
  const luma = lumaOf(page.getImageData(0, 0, image.width, image.height).data, image.width, image.height);
  const order = jobs.filter((job) => {
    const known = remembered.find(luma, job.box);
    if (known) lines[job.at] = known;
    return !known;
  }).sort((a, b) => a.width - b.width);
  for (let i = 0; i < order.length; ) {
    // Lines of a similar length go together; padding costs time.
    const batch = [order[i++]];
    while (i < order.length && batch.length < 8 && order[i].width <= 1.35 * batch[0].width) batch.push(order[i++]);
    const w = Math.max(160, batch[batch.length - 1].width);
    const n = w * REC_HEIGHT;
    const data = new Float32Array(batch.length * 3 * n);
    batch.forEach((job, b) => {
      const g = surface(job.width, REC_HEIGHT);
      g.imageSmoothingQuality = 'high';
      const { x0, y0, x1, y1 } = job.box;
      if (job.vertical) {
        g.translate(0, REC_HEIGHT / 2);
        g.translate(job.width / 2, 0);
        g.rotate(Math.PI / 2);
        g.drawImage(image, x0, y0, x1 - x0, y1 - y0, -REC_HEIGHT / 2, -job.width / 2, REC_HEIGHT, job.width);
      } else g.drawImage(image, x0, y0, x1 - x0, y1 - y0, 0, 0, job.width, REC_HEIGHT);
      const rgba = g.getImageData(0, 0, job.width, REC_HEIGHT).data;
      for (let y = 0; y < REC_HEIGHT; y++) {
        for (let x = 0; x < job.width; x++) {
          const p = (y * job.width + x) * 4;
          for (let c = 0; c < 3; c++) data[b * 3 * n + c * n + y * w + x] = rgba[p + 2 - c] / 127.5 - 1;
        }
      }
    });
    const out = (await recogniser.run({ [recogniser.inputNames[0]]: new ort.Tensor('float32', data, [batch.length, 3, REC_HEIGHT, w]) }))[recogniser.outputNames[0]];
    const [, steps, classes] = out.dims as [number, number, number];
    const scores = out.data as Float32Array;
    batch.forEach((job, b) => {
      lines[job.at] = { box: job.box, vertical: job.vertical, pieces: decode(scores.subarray(b * steps * classes, (b + 1) * steps * classes), steps, classes, dictionary, job.width / w, allowed) };
      remembered.keep(luma, job.box, lines[job.at]);
    });
  }
  return lines;
}

let queue: Promise<unknown> = Promise.resolve();
self.addEventListener('message', ({ data }: MessageEvent<Ask>) => {
  // The networks take one picture at a time.
  queue = queue.then(async () => {
    try {
      if (data.type === 'open') {
        await open(data.base);
        postMessage({ id: data.id, ok: true });
      } else {
        const boxes = data.type === 'read' ? await detect(data.image, data.side) : data.boxes;
        // More lines than one reader should take: whoever asked shares them out.
        const many = data.type === 'read' && boxes.length > data.most;
        const lines = many ? boxes.map((box) => ({ box, vertical: false, pieces: [] })) : await recognise(data.image, boxes);
        data.image.close();
        postMessage({ id: data.id, ok: true, lines, many });
      }
    } catch (error) {
      postMessage({ id: data.id, ok: false, error: String(error) });
    }
  });
});
