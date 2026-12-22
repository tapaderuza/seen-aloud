import type { DescriptionLanguage } from '../../core/types';
import { base } from './base';
import type { Box, OcrWord } from '../types';
import type { EngineWords, TextEngine } from './types';

type Tesseract = typeof import('tesseract.js');
type Worker = Awaited<ReturnType<Tesseract['createWorker']>>;

/** The classic recogniser: lighter, weaker on slides, and the one that is always there. */
export class TesseractEngine implements TextEngine {
  readonly id = 'tesseract';
  private worker: Promise<Worker> | null = null;
  private language: DescriptionLanguage | null = null;

  async open(language: DescriptionLanguage): Promise<void> {
    if (!this.worker || this.language !== language) {
      await this.close();
      this.language = language;
      const opening = import('tesseract.js').then(async (m) => {
        const { createWorker } = (m as unknown as { default?: Tesseract }).default ?? m;
        const worker = await createWorker(language === 'es' ? 'spa' : 'eng', 1, {
          workerPath: `${base()}worker.min.js`,
          corePath: base(),
          langPath: base(),
          workerBlobURL: false,
          gzip: true,
          cacheMethod: 'none',
        });
        // Sparse text: slides, chart labels and table cells are islands of words, not paragraphs.
        await worker.setParameters({ tessedit_pageseg_mode: SPARSE, user_defined_dpi: '150' });
        return worker;
      });
      this.worker = opening;
      opening.catch(() => {
        if (this.worker === opening) this.worker = null;
      });
    }
    await this.worker;
  }

  async words(canvas: HTMLCanvasElement): Promise<EngineWords> {
    const words = await this.recognise(canvas);
    return { words, lines: words.map((w) => w.box), vertical: [] };
  }

  async area(canvas: HTMLCanvasElement, box: Box): Promise<OcrWord[]> {
    const crop = document.createElement('canvas');
    crop.width = box.x1 - box.x0;
    crop.height = box.y1 - box.y0;
    crop.getContext('2d')!.drawImage(canvas, box.x0, box.y0, crop.width, crop.height, 0, 0, crop.width, crop.height);
    await this.lines(true);
    try {
      return await this.recognise(crop);
    } finally {
      await this.lines(false);
    }
  }

  /** A close-up is one line; a frame is islands of words. */
  async lines(single: boolean): Promise<void> {
    await (await this.worker!).setParameters({ tessedit_pageseg_mode: single ? LINE : SPARSE });
  }

  async recognise(canvas: HTMLCanvasElement): Promise<OcrWord[]> {
    const { data } = await (await this.worker!).recognize(canvas, {}, { blocks: true, text: false });
    return (data.blocks ?? []).flatMap((b) =>
      b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.map((w) => ({ text: w.text, conf: w.confidence, box: w.bbox })))),
    );
  }

  async close(): Promise<void> {
    const old = this.worker;
    this.worker = null;
    this.language = null;
    await old?.then((w) => w.terminate()).catch(() => undefined);
  }
}

const SPARSE = '11' as never;
const LINE = '7' as never;
