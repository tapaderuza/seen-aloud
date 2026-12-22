import type { DescriptionLanguage } from '../../core/types';
import { plainAccents, zeroes } from '../spelling';
import type { Box, OcrWord } from '../types';
import { base } from './base';
import type { ReadLine } from './paddle.worker';
import type { EngineWords, TextEngine } from './types';

/** The neural reader. It needs about 46 MB the first time (networks and runtime), served with the app like everything else. */
export class PaddleEngine implements TextEngine {
  readonly id = 'pp-ocrv6';
  private worker: Worker | null = null;
  private opening: Promise<void> | null = null;
  private next = 0;
  private spanish = true;
  private readonly waiting = new Map<number, { done: (lines: ReadLine[]) => void; fail: (e: Error) => void }>();

  constructor(private readonly side = 960) {}

  open(language: DescriptionLanguage = 'es'): Promise<void> {
    this.spanish = language === 'es';
    this.opening ??= (async () => {
      const worker = new Worker(new URL('./paddle.worker.ts', import.meta.url), { type: 'module' });
      this.worker = worker;
      worker.addEventListener('message', ({ data }: MessageEvent<{ id: number; ok: boolean; lines?: ReadLine[]; error?: string }>) => {
        const w = this.waiting.get(data.id);
        this.waiting.delete(data.id);
        if (data.ok) w?.done(data.lines ?? []);
        else w?.fail(new Error(data.error));
      });
      const broken = (e: Event) => {
        for (const w of this.waiting.values()) w.fail(new Error((e as ErrorEvent).message || 'the text reader stopped'));
        this.waiting.clear();
      };
      worker.addEventListener('error', broken);
      worker.addEventListener('messageerror', broken);
      await this.ask({ type: 'open', base: base() });
    })();
    this.opening.catch(() => void this.close());
    return this.opening;
  }

  async words(canvas: HTMLCanvasElement): Promise<EngineWords> {
    const image = await createImageBitmap(canvas);
    const lines = await this.ask({ type: 'read', image, side: this.side }, [image]);
    return { lines: lines.map((l) => l.box), words: lines.filter((l) => !l.vertical).flatMap(toWords).map(this.spell), vertical: lines.filter((l) => l.vertical).flatMap(asOne) };
  }

  async area(canvas: HTMLCanvasElement, box: Box): Promise<OcrWord[]> {
    const pad = 0.15 * (box.y1 - box.y0) + 2;
    const image = await createImageBitmap(canvas);
    const b = { x0: Math.max(0, box.x0 - pad), y0: Math.max(0, box.y0 - pad), x1: Math.min(canvas.width, box.x1 + pad), y1: Math.min(canvas.height, box.y1 + pad) };
    return (await this.ask({ type: 'lines', image, boxes: [b] }, [image])).filter((l) => !l.vertical).flatMap(toWords).map(({ line: _, ...w }) => this.spell(w));
  }

  private readonly spell = (w: OcrWord): OcrWord => {
    const text = zeroes(this.spanish ? plainAccents(w.text) : w.text);
    // A figure that had to be mended is a figure to be checked.
    return { ...w, text, ...(/\d/u.test(w.text) && text.replace(/\D/gu, '') !== w.text.replace(/\D/gu, '') && { conf: Math.min(w.conf, 50) }) };
  };

  async close(): Promise<void> {
    this.worker?.terminate();
    this.worker = null;
    this.opening = null;
    for (const w of this.waiting.values()) w.fail(new Error('closed'));
    this.waiting.clear();
  }

  private ask(message: Record<string, unknown>, transfer: Transferable[] = []): Promise<ReadLine[]> {
    const id = ++this.next;
    return new Promise((done, fail) => {
      if (!this.worker) return fail(new Error('closed'));
      this.waiting.set(id, { done, fail });
      this.worker.postMessage({ id, ...message }, transfer);
    });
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
