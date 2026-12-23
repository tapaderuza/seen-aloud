import type { DescriptionLanguage } from '../../core/types';
import { plainAccents, zeroes } from '../spelling';
import type { Box, OcrWord } from '../types';
import { base } from './base';
import type { ReadLine } from './paddle.worker';
import type { EngineWords, TextEngine } from './types';

/** A slide has fewer lines than this. The window of a program has more, and then it pays to have help. */
const MANY = 40;
const HELPERS = 2;

interface Answer {
  lines: ReadLine[];
  many: boolean;
}

/** One copy of the networks, in a thread of its own. */
class Reader {
  private readonly worker = new Worker(new URL('./paddle.worker.ts', import.meta.url), { type: 'module' });
  private next = 0;
  private readonly waiting = new Map<number, { done: (a: Answer) => void; fail: (e: Error) => void }>();
  readonly ready: Promise<unknown>;

  constructor() {
    this.worker.addEventListener('message', ({ data }: MessageEvent<{ id: number; ok: boolean; lines?: ReadLine[]; many?: boolean; error?: string }>) => {
      const w = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if (data.ok) w?.done({ lines: data.lines ?? [], many: data.many ?? false });
      else w?.fail(new Error(data.error));
    });
    const broken = (e: Event) => this.fail((e as ErrorEvent).message || 'the text reader stopped');
    this.worker.addEventListener('error', broken);
    this.worker.addEventListener('messageerror', broken);
    this.ready = this.ask({ type: 'open', base: base() });
    this.ready.catch(() => undefined);
  }

  ask(message: Record<string, unknown>, transfer: Transferable[] = []): Promise<Answer> {
    const id = ++this.next;
    return new Promise((done, fail) => {
      this.waiting.set(id, { done, fail });
      this.worker.postMessage({ id, ...message }, transfer);
    });
  }

  async lines(canvas: HTMLCanvasElement, boxes: Box[]): Promise<ReadLine[]> {
    const image = await createImageBitmap(canvas);
    return (await this.ask({ type: 'lines', image, boxes }, [image])).lines;
  }

  close(): void {
    this.worker.terminate();
    this.fail('closed');
  }

  private fail(why: string): void {
    for (const w of this.waiting.values()) w.fail(new Error(why));
    this.waiting.clear();
  }
}

/** The neural reader. It needs about 46 MB the first time (networks and runtime), served with the app like everything else. */
export class PaddleEngine implements TextEngine {
  readonly id = 'pp-ocrv6';
  private reader: Reader | null = null;
  private helpers: Reader[] | null = null;
  private spanish = true;

  constructor(private readonly side = 960) {}

  async open(language: DescriptionLanguage = 'es'): Promise<void> {
    this.spanish = language === 'es';
    const reader = (this.reader ??= new Reader());
    await reader.ready.catch((e: unknown) => {
      void this.close();
      throw e;
    });
  }

  async words(canvas: HTMLCanvasElement): Promise<EngineWords> {
    const reader = this.main();
    const image = await createImageBitmap(canvas);
    const alone = (navigator.hardwareConcurrency || 1) < 4 || this.helpers?.length === 0;
    const { lines: found, many } = await reader.ask({ type: 'read', image, side: this.side, most: alone ? Infinity : MANY }, [image]);
    const lines = many ? await this.shared(canvas, found.map((l) => l.box)) : found;
    return { lines: lines.map((l) => l.box), words: lines.filter((l) => !l.vertical).flatMap(toWords).map(this.spell), vertical: lines.filter((l) => l.vertical).flatMap(asOne) };
  }

  async area(canvas: HTMLCanvasElement, box: Box): Promise<OcrWord[]> {
    const pad = 0.15 * (box.y1 - box.y0) + 2;
    const b = { x0: Math.max(0, box.x0 - pad), y0: Math.max(0, box.y0 - pad), x1: Math.min(canvas.width, box.x1 + pad), y1: Math.min(canvas.height, box.y1 + pad) };
    return (await this.main().lines(canvas, [b])).filter((l) => !l.vertical).flatMap(toWords).map(({ line: _, ...w }) => this.spell(w));
  }

  private main(): Reader {
    if (!this.reader) throw new Error('closed');
    return this.reader;
  }

  /** Each strip of the screen always goes to the same reader, which remembers what it read there. */
  private async shared(canvas: HTMLCanvasElement, boxes: Box[]): Promise<ReadLine[]> {
    const main = this.main();
    const helpers = (this.helpers ??= Array.from({ length: HELPERS }, () => new Reader()));
    const readers = [main, ...helpers];
    const parts: Array<Array<{ box: Box; at: number }>> = readers.map(() => []);
    boxes.forEach((box, at) => parts[Math.max(0, Math.floor((8 * (box.y0 + box.y1)) / canvas.height)) % readers.length].push({ box, at }));
    const out: ReadLine[] = new Array(boxes.length);
    await Promise.all(readers.map(async (r, n) => {
      if (!parts[n].length) return;
      const wanted = parts[n].map((p) => p.box);
      const read = await (r === main ? r.lines(canvas, wanted) : r.ready.then(() => r.lines(canvas, wanted)).catch((e: unknown) => {
        if (!this.reader) throw e;
        // No memory for a second copy, perhaps. One reader does it all, only later.
        this.helpers?.forEach((h) => h.close());
        this.helpers = [];
        return main.lines(canvas, wanted);
      }));
      read.forEach((line, i) => (out[parts[n][i].at] = line));
    }));
    return out;
  }

  private readonly spell = (w: OcrWord): OcrWord => {
    const text = zeroes(this.spanish ? plainAccents(w.text) : w.text);
    // A figure that had to be mended is a figure to be checked.
    return { ...w, text, ...(/\d/u.test(w.text) && text.replace(/\D/gu, '') !== w.text.replace(/\D/gu, '') && { conf: Math.min(w.conf, 50) }) };
  };

  async close(): Promise<void> {
    const all = [this.reader, ...(this.helpers ?? [])];
    this.reader = null;
    this.helpers = null;
    all.forEach((r) => r?.close());
  }
}

/** The box of a line is wider than its letters by the margin the detector adds. */
function toWords({ box, pieces }: ReadLine, line: number): OcrWord[] {
  const h = box.y1 - box.y0;
  const w = box.x1 - box.x0;
  const trim = 0.14 * h;
  return pieces.map((p) => ({ text: p.text, line, conf: score(p), box: { x0: box.x0 + p.from * w, x1: box.x0 + p.to * w, y0: box.y0 + trim, y1: box.y1 - trim } }));
}

const asOne = ({ box, pieces }: ReadLine): OcrWord[] =>
  pieces.length ? [{ text: pieces.map((p) => p.text).join(' '), conf: Math.min(...pieces.map(score)), box }] : [];

const score = (p: { low: number }) => Math.round(100 * p.low);
