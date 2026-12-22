import type { DescriptionLanguage } from '../core/types';
import { seekTo } from '../media/video';
import type { GraySample } from './changes';
import { cleanWords, toPhrases } from './layout';
import { findShapes, scaleShapes, unreadInk } from './pixels';
import type { Box, FrameReading, OcrWord } from './types';

/**
 * Reads frames in this browser: Tesseract (WebAssembly) for text and pixel
 * grouping for shapes. The program and its language data are served with the
 * app, so opening a video in Private mode contacts no other company.
 */

const SAMPLE_WIDTH = 320;
const READ_WIDTH = 1280;
const SHAPE_WIDTH = 480;

type Tesseract = typeof import('tesseract.js');
type Worker = Awaited<ReturnType<Tesseract['createWorker']>>;

const base = () => new URL(import.meta.env.BASE_URL, location.href).href;

export class FrameReader {
  private worker: Promise<Worker> | null = null;
  private language: DescriptionLanguage | null = null;

  private open(language: DescriptionLanguage): Promise<Worker> {
    if (this.worker && this.language === language) return this.worker;
    void this.close();
    this.language = language;
    const opening = import('tesseract.js').then(async (m) => {
      const { createWorker } = (m as unknown as { default?: Tesseract }).default ?? m;
      const worker = await createWorker(language === 'es' ? 'spa' : 'eng', 1, {
        workerPath: `${base()}ocr/worker.min.js`,
        corePath: `${base()}ocr/`,
        langPath: `${base()}ocr/`,
        workerBlobURL: false,
        gzip: true,
        cacheMethod: 'none',
      });
      // Sparse text: slides, chart labels and table cells are islands of words, not paragraphs.
      await worker.setParameters({ tessedit_pageseg_mode: '11' as never, user_defined_dpi: '150' });
      return worker;
    });
    this.worker = opening;
    opening.catch(() => {
      if (this.worker === opening) this.worker = null;
    });
    return opening;
  }

  /** `moving`: parts that never stand still (a webcam), as fractions. They are covered before reading. */
  async read(frame: HTMLCanvasElement, language: DescriptionLanguage, moving: readonly Box[] = []): Promise<FrameReading> {
    const worker = await this.open(language);
    let canvas = frame;
    const factor = canvas.width / Math.min(SHAPE_WIDTH, canvas.width);
    const small = document.createElement('canvas');
    small.width = Math.round(canvas.width / factor);
    small.height = Math.round(canvas.height / factor);
    const ctx = small.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(canvas, 0, 0, small.width, small.height);
    let pixels = ctx.getImageData(0, 0, small.width, small.height).data;
    let found = findShapes(pixels, small.width, small.height);
    if (moving.length) {
      canvas = document.createElement('canvas');
      canvas.width = frame.width;
      canvas.height = frame.height;
      canvas.getContext('2d')!.drawImage(frame, 0, 0);
      for (const c of [canvas, small]) {
        const g = c.getContext('2d')!;
        g.fillStyle = `rgb(${found.background.join(' ')})`;
        for (const b of moving) g.fillRect(b.x0 * c.width - 4, b.y0 * c.height - 4, (b.x1 - b.x0) * c.width + 8, (b.y1 - b.y0) * c.height + 8);
      }
      pixels = ctx.getImageData(0, 0, small.width, small.height).data;
      found = findShapes(pixels, small.width, small.height);
    }
    const shapes = scaleShapes(found.shapes, factor);

    // The recogniser takes solid bars for pictures and skips the words beside them. So the page is
    // read with solid shapes painted out, and the words inside a shape are read on their own.
    const solid = shapes.filter(
      (s) => s.fill > 0.6 && (s.box.x1 - s.box.x0) * (s.box.y1 - s.box.y0) < 0.5 * canvas.width * canvas.height,
    );
    let page = canvas;
    if (solid.length) {
      page = document.createElement('canvas');
      page.width = canvas.width;
      page.height = canvas.height;
      const p = page.getContext('2d')!;
      p.drawImage(canvas, 0, 0);
      p.fillStyle = `rgb(${found.background.join(' ')})`;
      for (const { box: b } of solid) p.fillRect(b.x0 - factor, b.y0 - factor, b.x1 - b.x0 + 2 * factor, b.y1 - b.y0 + 2 * factor);
    }
    const words = await this.words(worker, page);
    for (const s of solid) {
      const w = s.box.x1 - s.box.x0;
      const h = s.box.y1 - s.box.y0;
      if (s.fill > 0.99 || w < 40 || h < 24) continue; // nothing written inside
      const inset = factor;
      const crop = document.createElement('canvas');
      const margin = 16;
      crop.width = Math.round(w - 2 * inset) + 2 * margin;
      crop.height = Math.round(h - 2 * inset) + 2 * margin;
      const c = crop.getContext('2d')!;
      c.fillStyle = `rgb(${s.color.join(' ')})`;
      c.fillRect(0, 0, crop.width, crop.height);
      const [ox, oy] = [s.box.x0 + inset, s.box.y0 + inset];
      c.drawImage(canvas, ox, oy, w - 2 * inset, h - 2 * inset, margin, margin, w - 2 * inset, h - 2 * inset);
      for (const word of await this.words(worker, crop)) {
        const b = word.box;
        words.push({ ...word, box: { x0: b.x0 + ox - margin, x1: b.x1 + ox - margin, y0: b.y0 + oy - margin, y1: b.y1 + oy - margin } });
      }
    }
    // Second look: whatever is written and was not read is enlarged and read on its own.
    let unread: Box[] = [];
    if (found.flatness > 0.3) {
      const down = (b: Box): Box => ({ x0: b.x0 / factor, y0: b.y0 / factor, x1: b.x1 / factor, y1: b.y1 / factor });
      const kept = cleanWords(words);
      const missing = unreadInk(pixels, small.width, small.height, found.background, [
        ...kept.map((w) => down(w.box)),
        ...found.shapes.filter((s) => s.fill > 0.3).map((s) => s.box),
      ]).map((b) => ({ x0: b.x0 * factor, y0: b.y0 * factor, x1: b.x1 * factor, y1: b.y1 * factor }));
      if (missing.length && missing.length <= 16) {
        await worker.setParameters({ tessedit_pageseg_mode: '7' as never });
        for (const b of missing) {
          const read = await this.closeUp(worker, canvas, b, found.background);
          // The close-up can catch a neighbour that was already read (an accent, an underline).
          const fresh = read.filter((w) => !kept.some((k) => overlaps(k.box, w.box)));
          kept.push(...fresh);
          if (!read.length) unread.push(b);
        }
        await worker.setParameters({ tessedit_pageseg_mode: '11' as never });
      } else unread = missing;
      // A figure read with doubt is read again, larger. Only the same answer twice removes the doubt.
      const doubtful = kept.filter((w) => w.conf < 80 && /\d/u.test(w.text)).slice(0, 12);
      if (doubtful.length) {
        await worker.setParameters({ tessedit_pageseg_mode: '7' as never });
        for (const w of doubtful) {
          const again = (await this.closeUp(worker, canvas, w.box, found.background)).map((r) => r.text).join('');
          if (again === w.text) w.conf = 90;
        }
        await worker.setParameters({ tessedit_pageseg_mode: '11' as never });
      }
      return { width: canvas.width, height: canvas.height, phrases: toPhrases(kept), shapes, flatness: found.flatness, unread };
    }
    return { width: canvas.width, height: canvas.height, phrases: toPhrases(words), shapes, flatness: found.flatness, unread };
  }

  private async closeUp(worker: Worker, canvas: HTMLCanvasElement, b: Box, background: readonly number[]): Promise<OcrWord[]> {
    const zoom = Math.max(1, Math.min(4, 48 / (b.y1 - b.y0)));
    const margin = 24;
    const crop = document.createElement('canvas');
    crop.width = Math.round((b.x1 - b.x0) * zoom) + 2 * margin;
    crop.height = Math.round((b.y1 - b.y0) * zoom) + 2 * margin;
    const c = crop.getContext('2d')!;
    c.fillStyle = `rgb(${background.join(' ')})`;
    c.fillRect(0, 0, crop.width, crop.height);
    const pad = 4;
    c.drawImage(canvas, b.x0 - pad, b.y0 - pad, b.x1 - b.x0 + 2 * pad, b.y1 - b.y0 + 2 * pad, margin - pad * zoom, margin - pad * zoom, crop.width - 2 * margin + 2 * pad * zoom, crop.height - 2 * margin + 2 * pad * zoom);
    return (await this.words(worker, crop))
      .filter((w) => w.conf >= 75 && /[\p{L}\p{N}]/u.test(w.text))
      .map((w) => ({
        ...w,
        box: {
          x0: b.x0 + (w.box.x0 - margin) / zoom,
          x1: b.x0 + (w.box.x1 - margin) / zoom,
          y0: b.y0 + (w.box.y0 - margin) / zoom,
          y1: b.y0 + (w.box.y1 - margin) / zoom,
        },
      }));
  }

  private async words(worker: Worker, canvas: HTMLCanvasElement): Promise<OcrWord[]> {
    const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false });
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

function overlaps(a: Box, b: Box): boolean {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return w > 0 && h > 0 && w * h > 0.3 * Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0));
}

/** The frame at `time`, at the size text recognition works best with. */
export async function grabFrame(video: HTMLVideoElement, time: number, width = READ_WIDTH): Promise<HTMLCanvasElement> {
  await seekTo(video, time);
  const canvas = document.createElement('canvas');
  const scale = width / Math.max(1, video.videoWidth);
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export interface GraySamples {
  samples: GraySample[];
  width: number;
  height: number;
}

export async function sampleGray(
  video: HTMLVideoElement,
  intervalSec: number,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<GraySamples> {
  const width = SAMPLE_WIDTH;
  const height = Math.max(8, Math.round((width * video.videoHeight) / Math.max(1, video.videoWidth)));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const samples: GraySample[] = [];
  const steps = Math.max(1, Math.ceil(video.duration / intervalSec));
  for (let i = 0; i < steps; i++) {
    signal?.throwIfAborted();
    await seekTo(video, i * intervalSec);
    ctx.drawImage(video, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    const luma = new Uint8Array(width * height);
    for (let p = 0; p < luma.length; p++) luma[p] = (data[p * 4] * 299 + data[p * 4 + 1] * 587 + data[p * 4 + 2] * 114) / 1000;
    samples.push({ time: i * intervalSec, luma });
    onProgress?.((i + 1) / steps);
  }
  return { samples, width, height };
}
