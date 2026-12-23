import type { DescriptionLanguage } from '../core/types';
import type { FrameSource } from './frames';
import type { GraySample } from './changes';
import { PaddleEngine } from './engines/paddle';
import { FormulaEngine } from './engines/formula';
import { TesseractEngine } from './engines/tesseract';
import type { TextEngine } from './engines/types';
import { isStatement, parseTex, sameMarks, unseenSigns } from './formula';
import { lookOf } from './continuity';
import { findFractions, formulaAreas } from './fractions';
import { cleanWords, droppedBeside, toPhrases, union } from './layout';
import { coloursAt, withoutPatch, findShapes, scaleShapes, slideArea, unreadInk, findArrows, findPictures } from './pixels';
import type { Box, FrameReading, OcrWord } from './types';

const SAMPLE_WIDTH = 320;
export const READ_WIDTH = 1280;
const SHAPE_WIDTH = 480;

/** Below this, at its least certain step, the formula reader is not believed even when the letters match. */
const SURE = 0.5;

export type EngineChoice = 'auto' | TextEngine['id'];

/**
 * Reads frames in this browser: a text engine for the words and pixel grouping for the shapes. The neural engine
 * goes first; when its files or WebAssembly are missing, Tesseract does the whole job as it always did.
 */
export class FrameReader {
  private engine: TextEngine | null = null;
  private broken = false;
  private formulas: FormulaEngine | null = null;
  private withoutFormulas = false;

  constructor(private readonly choice: EngineChoice = 'auto') {}

  /** The program that read the last frame. */
  get id(): TextEngine['id'] {
    return this.engine?.id ?? 'tesseract';
  }

  private async open(language: DescriptionLanguage): Promise<TextEngine> {
    if (!this.engine) this.engine = this.choice === 'tesseract' || this.broken ? new TesseractEngine() : new PaddleEngine();
    try {
      await this.engine.open(language);
    } catch (error) {
      if (this.engine.id === 'tesseract' || this.choice === 'pp-ocrv6') throw error;
      console.warn('The neural text reader is not available; reading with Tesseract.', error);
      this.broken = true;
      this.engine = new TesseractEngine();
      await this.engine.open(language);
    }
    return this.engine;
  }

  /** `moving`: parts that never stand still (a webcam), as fractions. They are covered before reading. */
  async read(frame: HTMLCanvasElement, language: DescriptionLanguage, moving: readonly Box[] = []): Promise<FrameReading> {
    const reading = await this.readWords(frame, language, moving);
    return { ...reading, look: lookOf(frame) };
  }

  /** A second look at places where something should be written. Only after `read`, on the same picture. */
  async look(frame: HTMLCanvasElement, places: readonly Box[]): Promise<Array<{ box: Box; text: string }>> {
    const out: Array<{ box: Box; text: string }> = [];
    if (!this.engine) return out;
    for (const box of places) {
      const text = (await this.engine.area(frame, box)).filter((w) => w.conf >= 30).map((w) => w.text).join(' ').trim();
      if (text) out.push({ box, text });
    }
    return out;
  }

  private async readWords(frame: HTMLCanvasElement, language: DescriptionLanguage, moving: readonly Box[]): Promise<FrameReading> {
    const engine = await this.open(language);
    let canvas = frame;
    const factor = canvas.width / Math.min(SHAPE_WIDTH, canvas.width);
    const small = document.createElement('canvas');
    small.width = Math.round(canvas.width / factor);
    small.height = Math.round(canvas.height / factor);
    const ctx = small.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(canvas, 0, 0, small.width, small.height);
    let pixels = ctx.getImageData(0, 0, small.width, small.height).data;
    const area = slideArea(pixels, small.width, small.height);
    const page = area ? { x0: area.x0 * factor, y0: area.y0 * factor, x1: area.x1 * factor, y1: area.y1 * factor } : undefined;
    let covered = moving;
    if (area) {
      const [x0, y0, x1, y1] = [area.x0 / small.width, area.y0 / small.height, area.x1 / small.width, area.y1 / small.height];
      covered = [...moving, { x0: 0, y0: 0, x1: 1, y1: y0 }, { x0: 0, y0: y1, x1: 1, y1: 1 }, { x0: 0, y0: 0, x1: x0, y1: 1 }, { x0: x1, y0: 0, x1: 1, y1: 1 }].filter((b) => b.x1 > b.x0 && b.y1 > b.y0);
      pixels = ctx.getImageData(area.x0, area.y0, area.x1 - area.x0, area.y1 - area.y0).data;
    }
    let found = area ? findShapes(pixels, area.x1 - area.x0, area.y1 - area.y0) : findShapes(pixels, small.width, small.height);
    if (covered.length) {
      canvas = document.createElement('canvas');
      canvas.width = frame.width;
      canvas.height = frame.height;
      canvas.getContext('2d')!.drawImage(frame, 0, 0);
      for (const c of [canvas, small]) {
        const g = c.getContext('2d')!;
        g.fillStyle = `rgb(${found.background.join(' ')})`;
        for (const b of covered) g.fillRect(b.x0 * c.width - 4, b.y0 * c.height - 4, (b.x1 - b.x0) * c.width + 8, (b.y1 - b.y0) * c.height + 8);
      }
      pixels = ctx.getImageData(0, 0, small.width, small.height).data;
      found = findShapes(pixels, small.width, small.height);
    }
    const shapes = scaleShapes(found.shapes, factor);

    const frameOf: Frame = { canvas, small: { pixels, width: small.width, height: small.height }, factor, found, shapes, page };
    if (engine instanceof TesseractEngine) return { ...withColours(canvas, await readWithTesseract(engine, frameOf)), engine: 'tesseract' };
    try {
      return await this.withFormulas(canvas, { ...withColours(canvas, await readDirectly(engine, frameOf)), engine: engine.id });
    } catch (error) {
      if (this.choice !== 'auto') throw error;
      console.warn('The neural text reader stopped; going on with Tesseract.', error);
      await engine.close();
      this.engine = null;
      this.broken = true;
      return this.readWords(frame, language, moving);
    }
  }

  /** Formulas are read a second time, by a program made for them. Without it a person confirms every one, as before. */
  private async withFormulas(canvas: HTMLCanvasElement, reading: FrameReading): Promise<FrameReading> {
    if (this.withoutFormulas) return reading;
    const { data } = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height);
    const formulas: NonNullable<FrameReading['formulas']> = [];
    // "a / b = c / d" in small letters may not be read at all: ink with nothing read in it is tried as well.
    const heights = reading.phrases.map((p) => p.box.y1 - p.box.y0).sort((a, b) => a - b);
    const usual = heights[heights.length >> 1] ?? 0;
    const blank = reading.unread.length <= 6 && !reading.camera ? reading.unread.filter((b) => b.y1 - b.y0 > 0.4 * usual && b.y1 - b.y0 < 5 * usual && b.x1 - b.x0 < 0.6 * canvas.width) : [];
    const lines = [...reading.phrases, ...blank.map((box) => ({ text: '=', conf: 0, box }))];
    for (const { box, dark } of formulaAreas(data, canvas.width, canvas.height, lines, usual)) {
      try {
        this.formulas ??= new FormulaEngine();
        const { tex, low } = await this.formulas.read(canvas, box, dark);
        const tree = parseTex(tex);
        const read = reading.phrases.filter((p) => within(p.box, box)).map((p) => p.text).join(' ');
        // With no text at all there, a drawing can be taken for a formula: only a clear equation counts, and as a draft.
        if (!read && !(tree && low >= 0.8 && isStatement(tree))) continue;
        if (!tree) formulas.push({ box, tex: '', sure: false });
        else formulas.push({ box, tex, sure: low >= (unseenSigns(tree, read).length ? 0.9 : SURE) && sameMarks(tree, read) });
      } catch (error) {
        console.warn('The formula reader is not available; a person will confirm the formulas.', error);
        this.formulas?.close();
        this.formulas = null;
        this.withoutFormulas = true;
        break;
      }
    }
    return formulas.length ? { ...reading, formulas } : reading;
  }

  async close(): Promise<void> {
    this.formulas?.close();
    this.formulas = null;
    const old = this.engine;
    this.engine = null;
    await old?.close();
  }
}

function withColours(canvas: HTMLCanvasElement, reading: FrameReading): FrameReading {
  const { data } = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height);
  const phrases = reading.phrases.map((p) => {
    const colours = coloursAt(data, canvas.width, canvas.height, p.box);
    return { ...withoutPatch(data, canvas.width, canvas.height, p, colours.key), ...colours };
  });
  // The patch of colour of a legend entry is understood, so it is not something left to read.
  const patch = (b: Box) => {
    const beside = phrases.filter(({ key, box }) => key && b.x1 <= box.x0 + 4 && b.x0 > box.x0 - 3 * (box.y1 - box.y0) && b.y0 < box.y1 && b.y1 > box.y0);
    // Two patches one above the other can look like one mark; each line of it needs its own name.
    return beside.length > 0 && b.y1 - b.y0 < 2.2 * beside.reduce((s, p) => s + p.box.y1 - p.box.y0, 0);
  };
  const pictures = findPictures(data, canvas.width, canvas.height, phrases.map((p) => p.box));
  const named = reading.shapes.map((s) => s.box).filter((b) => (b.x1 - b.x0) * (b.y1 - b.y0) < 0.25 * canvas.width * canvas.height && phrases.some(({ box }) => box.x0 >= b.x0 - 4 && box.x1 <= b.x1 + 4 && box.y0 >= b.y0 - 4 && box.y1 <= b.y1 + 4));
  const arrows = named.length > 1 && named.length <= 24 ? findArrows(data, canvas.width, canvas.height, named) : [];
  return { ...reading, phrases, ...(arrows.length && { arrows }), ...(pictures.length && { pictures }), unread: reading.unread.filter((b) => !patch(b)) };
}

interface Frame {
  canvas: HTMLCanvasElement;
  small: { pixels: Uint8ClampedArray; width: number; height: number };
  factor: number;
  found: ReturnType<typeof findShapes>;
  shapes: FrameReading['shapes'];
  page: Box | undefined;
}

/** An engine that finds text on any background needs no preparation, only a second look at the ink it left out. */
async function readDirectly(engine: TextEngine, { canvas, small, factor, found, shapes, page }: Frame): Promise<FrameReading> {
  const { words, lines, vertical } = await engine.words(canvas);
  const kept = cleanWords(words);
  // A stretch that was seen but not understood stays on the list, for the second look and for the teacher.
  await readFractions(engine, canvas, kept);
  const read = lines.filter((l) => kept.concat(vertical).some((w) => overlaps(l, w.box)));
  const missing = inkLeft(read.concat(kept.map((w) => w.box)), { small, factor, found });
  const unread: Box[] = [];
  for (const b of missing.slice(0, 12)) {
    const again = (await engine.area(canvas, b)).filter((w) => w.conf >= 60 && /[\p{L}\p{N}]/u.test(w.text) && !kept.some((k) => overlaps(k.box, w.box)));
    if (again.length) kept.push(...again);
    else unread.push(b);
  }
  unread.push(...missing.slice(12));
  return { width: canvas.width, height: canvas.height, phrases: toPhrases(kept), shapes, flatness: found.flatness, unread, ...(vertical.length && { vertical: toPhrases(vertical) }), ...(page && { page }) };
}

/** Two stories of a formula read as one line lose their meaning: "F A" for "F / A". Each part is read on its own. */
async function readFractions(engine: TextEngine, canvas: HTMLCanvasElement, words: OcrWord[]): Promise<void> {
  const equals = words.filter((w) => /[=≈≤≥]/u.test(w.text));
  if (!equals.length || equals.length > 6) return;
  const { data } = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height);
  for (const sign of equals) {
    const mates = words.filter((w) => w.line === sign.line && w.line !== undefined);
    const box = union((mates.length ? mates : [sign]).map((w) => w.box));
    const text = Math.min(90, box.y1 - box.y0);
    const area = { x0: box.x0 - 6 * text, x1: box.x1 + 6 * text, y0: box.y0 - 1.6 * text, y1: box.y1 + 1.6 * text };
    for (const f of findFractions(data, canvas.width, canvas.height, area, text)) {
      const whole = union([f.above, f.below]);
      const part = async (b: Box) => {
        const found = await engine.area(canvas, b);
        return { text: found.map((w) => w.text).join(' '), conf: Math.min(...found.map((w) => w.conf)) };
      };
      const [up, down] = [await part(f.above), await part(f.below)];
      if (!up.text || !down.text) continue;
      const wrap = (s: string) => (/[+\-−=]\s*\S/u.test(s.slice(1)) ? `(${s})` : s);
      // Whatever was read across the two stories is replaced; the word that holds the equals sign keeps its start.
      const rest: OcrWord[] = [];
      for (const w of words.splice(0)) {
        if (!overlaps(w.box, whole)) rest.push(w);
        else if (/^[^=]*=/u.test(w.text) && w.box.x0 < whole.x0 - 0.3 * text) rest.push({ ...w, text: /^[^=]*=/u.exec(w.text)![0], box: { ...w.box, x1: whole.x0 - 4 } });
      }
      const middle = (f.bar.y0 + f.bar.y1) / 2;
      const line = sign.line ?? -1;
      words.push(...rest, { text: `${wrap(up.text)} / ${wrap(down.text)}`, line, conf: Math.min(up.conf, down.conf), box: { x0: whole.x0, x1: whole.x1, y0: middle - text / 2, y1: middle + text / 2 } });
    }
  }
}

function inkLeft(known: readonly Box[], { small, factor, found }: Pick<Frame, 'small' | 'factor' | 'found'>): Box[] {
  const down = (b: Box): Box => ({ x0: b.x0 / factor, y0: b.y0 / factor, x1: b.x1 / factor, y1: b.y1 / factor });
  return unreadInk(small.pixels, small.width, small.height, found.background, [...known.map(down), ...found.shapes.filter((s) => s.fill > 0.3).map((s) => s.box)]).map((b) => ({
    x0: b.x0 * factor, y0: b.y0 * factor, x1: b.x1 * factor, y1: b.y1 * factor,
  }));
}

async function readWithTesseract(engine: TesseractEngine, { canvas, small, factor, found, shapes, page }: Frame): Promise<FrameReading> {
  // The recogniser takes solid bars for pictures and skips the words beside them. So the page is
  // read with solid shapes painted out, and the words inside a shape are read on their own.
  const solid = shapes.filter(
    (s) => s.fill > 0.6 && (s.box.x1 - s.box.x0) * (s.box.y1 - s.box.y0) < 0.5 * canvas.width * canvas.height,
  );
  let clear = canvas;
  if (solid.length) {
    clear = document.createElement('canvas');
    clear.width = canvas.width;
    clear.height = canvas.height;
    const p = clear.getContext('2d')!;
    p.drawImage(canvas, 0, 0);
    p.fillStyle = `rgb(${found.background.join(' ')})`;
    for (const { box: b } of solid) p.fillRect(b.x0 - factor, b.y0 - factor, b.x1 - b.x0 + 2 * factor, b.y1 - b.y0 + 2 * factor);
  }
  const words = await engine.recognise(clear);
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
    for (const word of await engine.recognise(crop)) {
      const b = word.box;
      words.push({ ...word, box: { x0: b.x0 + ox - margin, x1: b.x1 + ox - margin, y0: b.y0 + oy - margin, y1: b.y1 + oy - margin } });
    }
  }
  // Second look: whatever is written and was not read is enlarged and read on its own.
  let unread: Box[] = [];
  const down = (b: Box): Box => ({ x0: b.x0 / factor, y0: b.y0 / factor, x1: b.x1 / factor, y1: b.y1 / factor });
  const kept = cleanWords(words);
  const missing = unreadInk(small.pixels, small.width, small.height, found.background, [
    ...kept.map((w) => down(w.box)),
    ...found.shapes.filter((s) => s.fill > 0.3).map((s) => s.box),
  ]).map((b) => ({ x0: b.x0 * factor, y0: b.y0 * factor, x1: b.x1 * factor, y1: b.y1 * factor }));
  if (missing.length && missing.length <= 16) {
    await engine.lines(true);
    for (const b of missing) {
      const read = await closeUp(engine, canvas, b, found.background);
      // The close-up can catch a neighbour that was already read (an accent, an underline).
      const fresh = read.filter((w) => !kept.some((k) => overlaps(k.box, w.box) || (k.text === w.text && !/[\p{L}\p{N}]/u.test(w.text) && beside(k.box, w.box))));
      kept.push(...fresh);
      if (!read.length) unread.push(b);
    }
    await engine.lines(false);
  } else unread = missing;
  // A word or figure read with doubt is read again, larger. Only the same answer twice removes the doubt.
  const doubtful = kept.filter((w) => w.conf < 85 && /[\p{L}\p{N}]/u.test(w.text)).slice(0, 16);
  if (doubtful.length) {
    await engine.lines(true);
    for (const w of doubtful) {
      const closer = await closeUp(engine, canvas, w.box, found.background);
      const again = closer.every((r) => r.conf >= 75) ? closer.map((r) => r.text).join('') : '';
      if (again === w.text) w.conf = 90;
      else if (again) w.conf = Math.min(w.conf, 50); // two looks, two answers: a person decides
    }
    await engine.lines(false);
  }
  // Right beside a phrase, a word dropped for its score or ink nobody read: read again, and if it stays unclear the phrase is not whole.
  let phrases = toPhrases(kept);
  const dropped = droppedBeside(phrases, words, kept).slice(0, 16);
  const broken = [...unread];
  if (dropped.length) {
    await engine.lines(true);
    for (const { word } of dropped) {
      const again = await closeUp(engine, canvas, word.box, found.background);
      if (again.length && again.every((w) => w.conf >= 75 && !kept.some((k) => overlaps(k.box, w.box)))) kept.push(...again);
      else broken.push(word.box);
    }
    await engine.lines(false);
    phrases = toPhrases(kept);
  }
  for (const { phrase } of droppedBeside(phrases, broken.map((box) => ({ text: box.x1 - box.x0 > 1.5 * (box.y1 - box.y0) ? 'word' : '1', conf: 0, box })), [])) phrase.conf = Math.min(phrase.conf, 50);
  return { width: canvas.width, height: canvas.height, phrases, shapes, flatness: found.flatness, unread, ...(page && { page }) };
}

async function closeUp(engine: TesseractEngine, canvas: HTMLCanvasElement, b: Box, background: readonly number[]): Promise<OcrWord[]> {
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
  return (await engine.recognise(crop))
    .filter((w) => w.conf >= 45 && /[\p{L}\p{N}]/u.test(w.text))
    .map((w) => ({
      ...w,
      // A weak close-up is still shown to the teacher, with a score that sends the line to review.
      conf: w.conf >= 75 ? w.conf : 50,
      box: {
        x0: b.x0 + (w.box.x0 - margin) / zoom,
        x1: b.x0 + (w.box.x1 - margin) / zoom,
        y0: b.y0 + (w.box.y0 - margin) / zoom,
        y1: b.y0 + (w.box.y1 - margin) / zoom,
      },
    }));
}

/** Its middle is inside. */
export const within = (a: Box, b: Box) => (a.x0 + a.x1) / 2 > b.x0 && (a.x0 + a.x1) / 2 < b.x1 && (a.y0 + a.y1) / 2 > b.y0 && (a.y0 + a.y1) / 2 < b.y1;

function beside(a: Box, b: Box): boolean {
  return Math.abs(a.y0 + a.y1 - b.y0 - b.y1) < a.y1 - a.y0 + 20 && Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1) < 24;
}

function overlaps(a: Box, b: Box): boolean {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return w > 0 && h > 0 && w * h > 0.3 * Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0));
}

export interface GraySamples {
  samples: GraySample[];
  width: number;
  height: number;
}

/** Small grey copies of the picture at a fixed interval, to find when the screen changes. */
export async function sampleGray(
  frames: FrameSource,
  intervalSec: number,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<GraySamples> {
  const times = Array.from({ length: Math.max(1, Math.ceil(frames.duration / intervalSec)) }, (_, i) => i * intervalSec);
  const samples: GraySample[] = [];
  let [width, height] = [0, 0];
  for await (const canvas of frames.at(times, SAMPLE_WIDTH)) {
    signal?.throwIfAborted();
    ({ width, height } = canvas);
    const { data } = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height);
    const luma = new Uint8Array(width * height);
    for (let p = 0; p < luma.length; p++) luma[p] = (data[p * 4] * 299 + data[p * 4 + 1] * 587 + data[p * 4 + 2] * 114) / 1000;
    samples.push({ time: times[samples.length], luma });
    onProgress?.(samples.length / times.length);
  }
  return { samples, width, height };
}
