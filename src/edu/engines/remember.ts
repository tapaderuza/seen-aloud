import type { Region } from './ctc';

const BLOCK = 4;
/** Mean difference allowed in each little square, out of 255. Video compression leaves 1 to 3; another letter leaves far more. */
const SAME = 6;

export interface Luma {
  data: Uint8Array;
  width: number;
  height: number;
}

export function lumaOf(rgba: Uint8ClampedArray, width: number, height: number): Luma {
  const data = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < data.length; i++, p += 4) data[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
  return { data, width, height };
}

interface Entry<T> {
  box: Region;
  width: number;
  pixels: Uint8Array;
  line: T;
}

/**
 * A recorded program shows two hundred lines and changes one of them. What was read once and has the same
 * pixels in the same place is not read again.
 */
export class Remembered<T> {
  private entries: Entry<T>[] = [];

  constructor(private readonly most = 1500) {}

  find(image: Luma, box: Region): T | undefined {
    const near = Math.max(2, 0.1 * (box.y1 - box.y0));
    const at = this.entries.findIndex((e) => (['x0', 'y0', 'x1', 'y1'] as const).every((k) => Math.abs(e.box[k] - box[k]) <= near) && same(e, image));
    if (at < 0) return undefined;
    const [entry] = this.entries.splice(at, 1);
    this.entries.push(entry);
    return entry.line;
  }

  keep(image: Luma, box: Region, line: T): void {
    const { x0, y0, x1, y1 } = whole(box, image);
    if (x1 <= x0 || y1 <= y0) return;
    const width = x1 - x0;
    const pixels = new Uint8Array(width * (y1 - y0));
    for (let y = y0; y < y1; y++) pixels.set(image.data.subarray(y * image.width + x0, y * image.width + x1), (y - y0) * width);
    this.entries.push({ box, width, pixels, line });
    if (this.entries.length > this.most) this.entries.splice(0, this.entries.length - this.most);
  }
}

const whole = (b: Region, i: Luma) => ({ x0: Math.max(0, Math.floor(b.x0)), y0: Math.max(0, Math.floor(b.y0)), x1: Math.min(i.width, Math.ceil(b.x1)), y1: Math.min(i.height, Math.ceil(b.y1)) });

function same<T>({ box, width, pixels }: Entry<T>, image: Luma): boolean {
  const { x0, y0, x1, y1 } = whole(box, image);
  if (x1 - x0 !== width || pixels.length !== width * (y1 - y0)) return false;
  for (let y = y0; y < y1; y += BLOCK) {
    for (let x = x0; x < x1; x += BLOCK) {
      const [bottom, right] = [Math.min(y1, y + BLOCK), Math.min(x1, x + BLOCK)];
      let sum = 0;
      for (let j = y; j < bottom; j++) for (let i = x; i < right; i++) sum += Math.abs(image.data[j * image.width + i] - pixels[(j - y0) * width + i - x0]);
      if (sum > SAME * (bottom - y) * (right - x)) return false;
    }
  }
  return true;
}
