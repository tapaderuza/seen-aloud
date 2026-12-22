import type { Box, OcrWord, Phrase } from './types';

export const boxHeight = (b: Box) => b.y1 - b.y0;
export const boxWidth = (b: Box) => b.x1 - b.x0;
export const centerX = (b: Box) => (b.x0 + b.x1) / 2;
export const centerY = (b: Box) => (b.y0 + b.y1) / 2;

export function union(boxes: readonly Box[]): Box {
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  };
}

export function contains(outer: Box, inner: Box, slack = 0): boolean {
  return (
    centerX(inner) >= outer.x0 - slack &&
    centerX(inner) <= outer.x1 + slack &&
    centerY(inner) >= outer.y0 - slack &&
    centerY(inner) <= outer.y1 + slack
  );
}

/** Marks that text recognition invents on lines, arrows and borders. */
const NOISE = /^[^\p{L}\p{N}%€$=+−\-*/^{}()[\]<>∑∫√πλσμΔ×÷±≈≤≥→←]+$/u;

export function cleanWords(words: readonly OcrWord[]): OcrWord[] {
  const inLine = new Map<number, number>();
  for (const w of words) if (w.line !== undefined) inLine.set(w.line, (inLine.get(w.line) ?? 0) + 1);
  return words
    .map((w) => ({ ...w, text: w.text.trim() }))
    .filter((w) => {
      if (!w.text || NOISE.test(w.text)) return false;
      // Part of a longer stretch of writing: dropping it would leave a sentence that sounds finished and is not.
      if (w.line !== undefined && inLine.get(w.line)! > 1) return true;
      if (w.conf < 30) return false;
      // One stray letter with a poor score is almost always a piece of a line or an icon.
      return !(w.text.length <= 2 && w.conf < 60);
    });
}

/**
 * Words the recogniser saw next to a phrase and that were dropped for their poor score. Without them the
 * phrase would sound finished and not be: "Ideal occlusion is Class" for "Class I", "Let X" for "Let f: X → Y".
 */
export function droppedBeside(phrases: readonly Phrase[], words: readonly OcrWord[], kept: readonly OcrWord[]): Array<{ word: OcrWord; phrase: Phrase }> {
  const same = (a: Box, b: Box) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.3 * Math.min(boxWidth(a), boxWidth(b)) && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.3 * Math.min(boxHeight(a), boxHeight(b));
  return words
    .filter((w) => /[\p{L}\p{N}=→<>≤≥±]/u.test(w.text) && !kept.some((k) => same(k.box, w.box)))
    .flatMap((word) => {
      const phrase = phrases.find((p) => {
        const h = boxHeight(p.box);
        if (Math.abs(centerY(word.box) - centerY(p.box)) > 0.45 * h || boxHeight(word.box) > 2 * h || boxHeight(word.box) < 0.3 * h) return false;
        const right = word.box.x0 - p.box.x1;
        const left = p.box.x0 - word.box.x1;
        // On the left a short mark is a bullet; two letters or more are part of the sentence.
        return right >= -0.3 * h ? right < 1.1 * h : left >= -0.3 * h && left < 1.1 * h && /[\p{L}\p{N}]{2}/u.test(word.text);
      });
      return phrase ? [{ word, phrase }] : [];
    });
}

/**
 * Groups words into phrases by position. The recogniser's own lines run across
 * chart columns ("2019 2020 2021"), so grouping uses the gap between words
 * compared with their height instead.
 */
export function toPhrases(words: readonly OcrWord[]): Phrase[] {
  const sorted = cleanWords(words).sort((a, b) => centerY(a.box) - centerY(b.box) || a.box.x0 - b.box.x0);
  const rows: OcrWord[][] = [];
  for (const word of sorted) {
    const row = rows.find((r) => {
      // Compared with a typical word, not with all of them: one tall mark must not join two lines into one.
      const ref = [...r].sort((a, b) => boxHeight(a.box) - boxHeight(b.box))[Math.floor((r.length - 1) / 2)].box;
      const overlap = Math.min(ref.y1, word.box.y1) - Math.max(ref.y0, word.box.y0);
      return overlap > 0.5 * Math.min(boxHeight(ref), boxHeight(word.box));
    });
    if (row) row.push(word);
    else rows.push([word]);
  }
  const phrases: Phrase[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.box.x0 - b.box.x0);
    let run: OcrWord[] = [];
    const flush = () => {
      if (run.length) {
        phrases.push({
          text: run.map((w) => w.text).join(' '),
          // How sure the reader is of a bullet mark says nothing about the words after it.
          conf: Math.min(...(run.length > 1 && /^(?:[^\p{L}\p{N}($€\-−+=]|[oev])$/u.test(run[0].text) ? run.slice(1) : run).map((w) => w.conf)),
          box: union(run.map((w) => w.box)),
        });
      }
      run = [];
    };
    for (const word of row) {
      const prev = run[run.length - 1];
      const height = prev ? Math.max(boxHeight(prev.box), boxHeight(word.box)) : 0;
      const reach = prev && prev.line !== undefined && prev.line === word.line ? 2 : 1.1;
      if (prev && word.box.x0 - prev.box.x1 > reach * height) flush();
      run.push(word);
    }
    flush();
  }
  return readingOrder(phrases);
}

/** Top to bottom, then left to right, with phrases on the same line kept together. */
export function readingOrder<T extends { box: Box }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const overlap = Math.min(a.box.y1, b.box.y1) - Math.max(a.box.y0, b.box.y0);
    const sameLine = overlap > 0.5 * Math.min(boxHeight(a.box), boxHeight(b.box));
    return sameLine ? a.box.x0 - b.box.x0 : a.box.y0 - b.box.y0;
  });
}
