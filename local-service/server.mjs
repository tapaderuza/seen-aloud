// A second reading of one slide by an open multimodal model, on this same computer.
// It listens only on 127.0.0.1, asks for the key it prints when it starts, answers only to the addresses of the
// app, and neither stores nor logs pictures or answers. The app works the same without it.
// Usage: npm install && npm start -- [--port 8765] [--origin http://localhost:5173] [--models <folder already downloaded>]
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export const MODEL = 'onnx-community/Qwen3.5-0.8B-ONNX';
const MOST = 4 * 1024 * 1024;
export const PROMPTS = {
  chart: 'Lee el gráfico. Escribe una línea por cada dato con el formato: categoría | serie | valor con unidad. Si no hay serie, deja ese hueco vacío. Copia solo lo que está escrito en la imagen. No expliques nada.',
  table: 'Copia la tabla de la imagen. Una línea por fila, celdas separadas por |. No expliques nada.',
  formula: 'Escribe en LaTeX la fórmula de la imagen. Solo la fórmula.',
};

export function createService({ read, key = randomBytes(24).toString('base64url'), origins = ['http://localhost:5173', 'http://127.0.0.1:5173'] }) {
  const same = (a) => {
    const [x, y] = [Buffer.from(a ?? ''), Buffer.from(`Bearer ${key}`)];
    return x.length === y.length && timingSafeEqual(x, y);
  };
  let busy = false;
  const server = createServer(async (req, res) => {
    const origin = req.headers.origin;
    const known = origin !== undefined && origins.includes(origin);
    const answer = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', vary: 'origin', ...(known && { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'POST', 'access-control-allow-private-network': 'true' }) });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };
    // A web page can point its own name at 127.0.0.1; then the Host header gives it away.
    if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/u.test(req.headers.host ?? '')) return answer(403, { error: 'host' });
    if (!known) return answer(403, { error: 'origin' });
    if (req.method === 'OPTIONS') return answer(204);
    if (!same(req.headers.authorization)) return answer(401, { error: 'key' });
    const url = new URL(req.url, 'http://127.0.0.1');
    const task = url.searchParams.get('task');
    if (req.method !== 'POST' || url.pathname !== '/v1/read' || !Object.hasOwn(PROMPTS, task ?? '')) return answer(404, { error: 'request' });
    if (!/^image\/(?:png|jpeg|webp)$/u.test(req.headers['content-type'] ?? '')) return answer(415, { error: 'type' });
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
      const text = await read(Buffer.concat(parts), task, req.headers['content-type']);
      answer(200, { model: MODEL, task, text, milliseconds: Math.round(performance.now() - started) });
    } catch {
      answer(500, { error: 'model' });
    } finally {
      busy = false;
    }
  });
  return { server, key };
}

async function loadModel(folder) {
  const { AutoModelForImageTextToText, AutoProcessor, RawImage, env } = await import('@huggingface/transformers');
  if (folder) [env.allowRemoteModels, env.localModelPath] = [false, folder];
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
  const { values } = parseArgs({ options: { port: { type: 'string', default: '8765' }, origin: { type: 'string', multiple: true }, models: { type: 'string' } } });
  console.log(`Loading ${MODEL} (about 720 MB the first time, 4.5 GB of memory)…`);
  const { server, key } = createService({ read: await loadModel(values.models), ...(values.origin && { origins: values.origin }) });
  server.listen(Number(values.port), '127.0.0.1', () => console.log(`Ready. In the app, "Second reading on this computer":\n  address  http://127.0.0.1:${server.address().port}\n  key      ${key}`));
}
