// Optional help from open models, on this same computer: it writes down what is said in a lecture that has no
// captions, and gives a second reading of one slide.
// It listens only on 127.0.0.1, asks for the key it prints when it starts, answers only to the addresses of the
// app, and neither stores nor logs sound, pictures or answers. The app works the same without it.
// Usage: npm install && npm start -- [--port 8765] [--origin http://localhost:5173] [--models <folder already downloaded>] [--only speech|pictures]
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export const MODEL = 'onnx-community/Qwen3.5-0.8B-ONNX';
export const SPEECH = 'onnx-community/whisper-small';
const LANGUAGES = { es: 'spanish', en: 'english' };
const MOST = 4 * 1024 * 1024;
export const PROMPTS = {
  chart: 'Lee el gráfico. Escribe una línea por cada dato con el formato: categoría | serie | valor con unidad. Si no hay serie, deja ese hueco vacío. Copia solo lo que está escrito en la imagen. No expliques nada.',
  table: 'Copia la tabla de la imagen. Una línea por fila, celdas separadas por |. No expliques nada.',
  formula: 'Escribe en LaTeX la fórmula de la imagen. Solo la fórmula.',
};

export function createService({ read, hear, key = randomBytes(24).toString('base64url'), origins = ['http://localhost:5173', 'http://127.0.0.1:5173'] }) {
  const same = (a) => {
    const [x, y] = [Buffer.from(a ?? ''), Buffer.from(`Bearer ${key}`)];
    return x.length === y.length && timingSafeEqual(x, y);
  };
  let busy = false;
  const server = createServer(async (req, res) => {
    const origin = req.headers.origin;
    const known = origin !== undefined && origins.includes(origin);
    const answer = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', vary: 'origin', ...(known && { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST', 'access-control-allow-private-network': 'true' }) });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };
    // A web page can point its own name at 127.0.0.1; then the Host header gives it away.
    if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/u.test(req.headers.host ?? '')) return answer(403, { error: 'host' });
    if (!known) return answer(403, { error: 'origin' });
    if (req.method === 'OPTIONS') return answer(204);
    if (!same(req.headers.authorization)) return answer(401, { error: 'key' });
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'GET' && url.pathname === '/v1/status') return answer(200, { pictures: Boolean(read), speech: Boolean(hear) });
    const [task, language, type] = [url.searchParams.get('task') ?? '', url.searchParams.get('language') ?? '', req.headers['content-type'] ?? ''];
    const picture = Boolean(read) && url.pathname === '/v1/read' && Object.hasOwn(PROMPTS, task);
    const speech = Boolean(hear) && url.pathname === '/v1/transcribe' && Object.hasOwn(LANGUAGES, language);
    if (req.method !== 'POST' || !(picture || speech)) return answer(404, { error: 'request' });
    if (!(picture ? /^image\/(?:png|jpeg|webp)$/u : /^audio\/l16$/u).test(type)) return answer(415, { error: 'type' });
    const parts = [];
    let size = 0;
    for await (const part of req) {
      size += part.length;
      if (size > MOST) return answer(413, { error: 'size' });
      parts.push(part);
    }
    if (busy) return answer(429, { error: 'busy' });
    busy = true;
    const started = performance.now();
    try {
      const body = Buffer.concat(parts);
      if (picture) answer(200, { model: MODEL, task, text: await read(body, task, type), milliseconds: Math.round(performance.now() - started) });
      else answer(200, { model: SPEECH, lines: await hear(body, LANGUAGES[language]), milliseconds: Math.round(performance.now() - started) });
    } catch {
      answer(500, { error: 'model' });
    } finally {
      busy = false;
    }
  });
  return { server, key };
}

async function library(folder) {
  const transformers = await import('@huggingface/transformers');
  if (folder) [transformers.env.allowRemoteModels, transformers.env.localModelPath] = [false, folder];
  return transformers;
}

/** Sixteen-bit sound, one channel, 16 000 samples a second. */
async function loadSpeech(folder) {
  const { pipeline } = await library(folder);
  const listen = await pipeline('automatic-speech-recognition', SPEECH, { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, device: 'cpu' });
  return async (bytes, language) => {
    const samples = Float32Array.from({ length: bytes.length >> 1 }, (_, i) => bytes.readInt16LE(i * 2) / 32768);
    const { chunks = [] } = await listen(samples, { language, task: 'transcribe', return_timestamps: true });
    return chunks.map(({ text, timestamp: [start, end] }) => ({ start, end: end ?? samples.length / 16000, text: text.trim() }));
  };
}

async function loadPictures(folder) {
  const { AutoModelForImageTextToText, AutoProcessor, RawImage } = await library(folder);
  const processor = await AutoProcessor.from_pretrained(MODEL);
  const model = await AutoModelForImageTextToText.from_pretrained(MODEL, { dtype: 'q4' });
  return async (bytes, task, type) => {
    const image = await RawImage.fromBlob(new Blob([bytes], { type }));
    const prompt = processor.apply_chat_template([{ role: 'user', content: [{ type: 'image' }, { type: 'text', text: PROMPTS[task] }] }], { add_generation_prompt: true, enable_thinking: false });
    const inputs = await processor(prompt, image, { add_special_tokens: false });
    const out = await model.generate({ ...inputs, max_new_tokens: 400, do_sample: false });
    return processor.batch_decode(out.slice(null, [inputs.input_ids.dims.at(-1), null]), { skip_special_tokens: true })[0].trim();
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { port: { type: 'string', default: '8765' }, origin: { type: 'string', multiple: true }, models: { type: 'string' }, only: { type: 'string' } } });
  const wants = (what) => (values.only ?? what) === what;
  if (!wants('speech') && !wants('pictures')) throw new Error('--only takes "speech" or "pictures"');
  console.log('Loading the models. The first time they are downloaded: speech, 250 MB (1.5 GB of memory); pictures, 720 MB (4.5 GB of memory)…');
  const hear = wants('speech') ? await loadSpeech(values.models) : undefined;
  const read = wants('pictures') ? await loadPictures(values.models) : undefined;
  const { server, key } = createService({ read, hear, ...(values.origin && { origins: values.origin }) });
  server.listen(Number(values.port), '127.0.0.1', () => console.log(`Ready. In the app, "Help from this computer":\n  address  http://127.0.0.1:${server.address().port}\n  key      ${key}`));
}
