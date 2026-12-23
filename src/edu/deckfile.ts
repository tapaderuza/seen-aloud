import type { Deck, DeckPage, Piece } from './deck';
import { toLines } from './deck';
import { fingerprint } from './fingerprint';

export class DeckError extends Error {
  constructor(readonly code: 'not-pdf' | 'locked' | 'no-text') {
    super(code);
  }
}

const MOST_PAGES = 500;

/**
 * Reads the PDF of the slides on this computer. Only its writing and where it stands: nothing in it is run,
 * no link is followed and no font is asked for outside.
 */
export async function readDeck(file: Blob, signal?: AbortSignal): Promise<Deck> {
  const pdf = await import('pdfjs-dist');
  pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  return openDeck(pdf, await file.arrayBuffer(), await fingerprint(file), signal);
}

export async function openDeck(pdf: Pick<typeof import('pdfjs-dist'), 'getDocument' | 'Util'>, data: ArrayBuffer, source: string, signal?: AbortSignal): Promise<Deck> {
  const task = pdf.getDocument({ data: new Uint8Array(data), disableFontFace: true, stopAtErrors: false, verbosity: 0 });
  try {
    const doc = await task.promise.catch((e: Error) => {
      throw new DeckError(e.name === 'PasswordException' ? 'locked' : 'not-pdf');
    });
    const pages: DeckPage[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, MOST_PAGES); n++) {
      signal?.throwIfAborted();
      const page = await doc.getPage(n);
      const view = page.getViewport({ scale: 1 });
      const pieces: Piece[] = [];
      for (const item of (await page.getTextContent({ disableNormalization: true })).items) {
        if (!('str' in item) || !item.str) continue;
        const [a, b, , , x, y] = pdf.Util.transform(view.transform, item.transform) as number[];
        const tall = Math.hypot(item.transform[2], item.transform[3]);
        pieces.push({ text: item.str, upright: a > 0 && Math.abs(b) < 0.02 * a, box: { x0: x / view.width, x1: (x + item.width) / view.width, y0: (y - 0.8 * tall) / view.height, y1: (y + 0.2 * tall) / view.height } });
      }
      pages.push({ number: n, ratio: view.width / view.height, lines: toLines(pieces, view.width / view.height) });
      page.cleanup();
    }
    if (!pages.some((p) => p.lines.length)) throw new DeckError('no-text');
    return { source, pages };
  } finally {
    await task.destroy();
  }
}
