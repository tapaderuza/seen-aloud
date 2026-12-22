import type { Box } from '../types';
import { base } from './base';

export interface FormulaRead {
  /** Empty when the network could not finish. */
  tex: string;
  /** The least certain step, between 0 and 1. Only used to refuse; it is never shown as a confidence. */
  low: number;
}

/** Reads the picture of a formula. 41 MB, asked for only when a lecture has formulas; without it a person confirms them all, as before. */
export class FormulaEngine {
  private worker: Worker | null = null;
  private opening: Promise<void> | null = null;
  private next = 0;
  private readonly waiting = new Map<number, { done: (r: FormulaRead) => void; fail: (e: Error) => void }>();

  open(): Promise<void> {
    this.opening ??= (async () => {
      const worker = new Worker(new URL('./formula.worker.ts', import.meta.url), { type: 'module' });
      this.worker = worker;
      worker.addEventListener('message', ({ data }: MessageEvent<{ id: number; ok: boolean; found?: FormulaRead; error?: string }>) => {
        const w = this.waiting.get(data.id);
        this.waiting.delete(data.id);
        if (data.ok) w?.done(data.found ?? { tex: '', low: 0 });
        else w?.fail(new Error(data.error));
      });
      const broken = (e: Event) => {
        for (const w of this.waiting.values()) w.fail(new Error((e as ErrorEvent).message || 'the formula reader stopped'));
        this.waiting.clear();
      };
      worker.addEventListener('error', broken);
      worker.addEventListener('messageerror', broken);
      await this.ask({ type: 'open', base: base() });
    })();
    return this.opening;
  }

  async read(canvas: HTMLCanvasElement, b: Box, dark: boolean): Promise<FormulaRead> {
    await this.open();
    const image = await createImageBitmap(canvas, Math.round(b.x0), Math.round(b.y0), Math.max(1, Math.round(b.x1 - b.x0)), Math.max(1, Math.round(b.y1 - b.y0)));
    return this.ask({ type: 'read', image, dark }, [image]);
  }

  close(): void {
    this.worker?.terminate();
    this.worker = null;
    this.opening = null;
    for (const w of this.waiting.values()) w.fail(new Error('closed'));
    this.waiting.clear();
  }

  private ask(message: Record<string, unknown>, transfer: Transferable[] = []): Promise<FormulaRead> {
    const id = ++this.next;
    return new Promise((done, fail) => {
      if (!this.worker) return fail(new Error('closed'));
      this.waiting.set(id, { done, fail });
      this.worker.postMessage({ id, ...message }, transfer);
    });
  }
}
