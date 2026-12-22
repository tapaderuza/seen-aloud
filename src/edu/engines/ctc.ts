/** The arithmetic around the PP-OCR networks, apart from the worker so it can be tested without them. */
export interface Region {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export const DET = { mean: [0.485, 0.456, 0.406], std: [0.229, 0.224, 0.225], threshold: 0.2, box: 0.45, unclip: 1.4 };
export const REC_HEIGHT = 48;

/** Pictures arrive as RGBA; the networks were trained on BGR planes. */
export function detectorInput(rgba: Uint8ClampedArray, width: number, height: number): Float32Array {
  const n = width * height;
  const out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) out[c * n + i] = (rgba[i * 4 + 2 - c] / 255 - DET.mean[c]) / DET.std[c];
  }
  return out;
}

/** Connected parts of the text map, grown by the margin the network was trained to shrink. */
export function regions(map: Float32Array, width: number, height: number): Region[] {
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  const found: Region[] = [];
  for (let start = 0; start < map.length; start++) {
    if (seen[start] || map[start] <= DET.threshold) continue;
    let [x0, y0, x1, y1, sum, count] = [width, height, 0, 0, 0, 0];
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % width;
      const y = (p - x) / width;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x + 1);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y + 1);
      sum += map[p];
      count++;
      for (const q of [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, y > 0 ? p - width : -1, y < height - 1 ? p + width : -1]) {
        if (q >= 0 && !seen[q] && map[q] > DET.threshold) {
          seen[q] = 1;
          stack.push(q);
        }
      }
    }
    if (count < 6 || sum / count < DET.box) continue;
    const pad = ((x1 - x0) * (y1 - y0) * DET.unclip) / (2 * (x1 - x0 + y1 - y0));
    found.push({ x0: Math.max(0, x0 - pad), y0: Math.max(0, y0 - pad), x1: Math.min(width, x1 + pad), y1: Math.min(height, y1 + pad) });
  }
  return found;
}

export interface Piece {
  text: string;
  /** The least sure character: one wrong digit is enough to make a figure false. */
  low: number;
  mean: number;
  /** Where the piece starts and ends, as fractions of the line that was read. */
  from: number;
  to: number;
}

/** Best path through the character scores, cut into words at the spaces. `used`: share of the width that is picture and not padding. */
/** Characters that a slide in a European language can hold. The networks know eighteen thousand more. */
export const usable = (char: string) => !char || char === ' ' || /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Common}]+$/u.test(char) && !/[\u3000-\u33ff\ufe00-\uffef]/u.test(char);

/** Ticks, dots and arrows that open a point of a list, often stuck to its first word. */
const BULLET = /^[√✓✔•·●▪■□◦○►▶➢➤→»Λ◆❖]$/u;

export function decode(scores: Float32Array, steps: number, classes: number, dictionary: readonly string[], used = 1, allowed?: Uint8Array): Piece[] {
  const pieces: Piece[] = [];
  let word: { text: string; scores: number[]; from: number; to: number } | null = null;
  const flush = () => {
    if (word && !pieces.length && [...word.text].length > 3 && BULLET.test([...word.text][0]) && /^.\p{Lu}\p{Ll}/u.test(word.text)) {
      word.text = [...word.text].slice(1).join('');
      word.scores.shift();
    }
    if (word) pieces.push({ text: word.text, low: Math.min(...word.scores), mean: word.scores.reduce((a, b) => a + b, 0) / word.scores.length, from: Math.min(1, word.from / steps / used), to: Math.min(1, word.to / steps / used) });
    word = null;
  };
  let last = 0;
  for (let t = 0; t < steps; t++) {
    let best = 0;
    const at = t * classes;
    for (let c = 1; c < classes; c++) if (scores[at + c] > scores[at + best] && (!allowed || allowed[c])) best = c;
    if (best === last) {
      if (best && word) word.to = t + 1;
      continue;
    }
    last = best;
    if (!best) continue;
    const char = dictionary[best] ?? '';
    if (!char.trim()) {
      flush();
      continue;
    }
    word ??= { text: '', scores: [], from: t, to: t + 1 };
    word.text += char;
    word.scores.push(scores[at + best]);
    word.to = t + 1;
  }
  flush();
  return pieces;
}
