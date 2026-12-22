import type { DescriptionLanguage } from '../../core/types';
import type { Box, OcrWord } from '../types';

/**
 * A program that turns a picture into words with their place and a score. The rest of the app only knows this
 * much of it, so one can be replaced, compared with another or left out without touching anything else.
 */
export interface TextEngine {
  readonly id: 'pp-ocrv6' | 'tesseract';
  /** Loads the program. Rejects when it cannot run here; the caller then uses another one. */
  open(language: DescriptionLanguage): Promise<void>;
  /** Everything written in the picture. */
  words(canvas: HTMLCanvasElement): Promise<EngineWords>;
  /** One area on its own, for a second look. */
  area(canvas: HTMLCanvasElement, box: Box): Promise<OcrWord[]>;
  close(): Promise<void>;
}

export interface EngineWords {
  words: OcrWord[];
  /** Every stretch of writing it saw, read or not. */
  lines: Box[];
  /** Text written upwards, such as the name of a vertical axis. */
  vertical: OcrWord[];
}
