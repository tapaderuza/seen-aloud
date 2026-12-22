/**
 * The neural reader often takes a plain "i" for "í" in Spanish: "clíente", "necesídades", "residencía". Heard
 * aloud, the stress falls on the wrong syllable. Only endings that never carry the mark in Spanish are put
 * right; the list was checked against a dictionary of 57 000 words (see docs/spinuoc/TECHNICAL_V2.md).
 * Anything else stays as it was read: guessing words would hide what the reader did not see.
 */
const NEVER = /í(?=(?:dad(?:es)?|ent[eo]s?|entos?|v[oa]s?|ones|[oa]s?)$)/iu;

export function plainAccents(text: string): string {
  // Letters with a comma below belong to Romanian; the reader sees them in ligatures ("einștellung").
  const latin = text.replace(/[șş]/gu, 's').replace(/[țţ]/gu, 't');
  return latin.replace(/\p{L}*í\p{L}+/giu, (word) => {
    const at = word.search(NEVER);
    if (at < 0) return word;
    const [before, rest] = [word.slice(0, at).toLowerCase(), word.slice(at + 1).toLowerCase()];
    const fits =
      /^(?:dad(?:es)?|ent[eo]s?)$/u.test(rest) ? before.length > 0
      : /^v/u.test(rest) ? /[tsc]$/u.test(before) && before.length > 2
      : rest === 'ones' ? /[csx]$/u.test(before)
      : /^as?$/u.test(rest) ? /[ae]nc$/u.test(before) && before.length > 3 && !/(?:alc|merc)anc$/u.test(before)
      : /(?:[^v]ar|[cst]or)$/u.test(before) && before.length > 3 && /^os?$/u.test(rest);
    return fits ? `${word.slice(0, at)}${word[at] === 'Í' ? 'I' : 'i'}${word.slice(at + 1)}` : word;
  });
}

/** Old-style figures have a zero that looks like an "o": "5.ooo", "7o %". "2o" stays: it can be "2º". */
export function zeroes(text: string): string {
  return text.replace(/(?<![\p{L}\d])\d[\d.,]*[oO][\doO.,]*(?!\p{L})/gu, (figure, at: number) =>
    /[.,][\doO]{2,}$|[oO].*[oO]|[oO]\d/u.test(figure) || /^\s?%/u.test(text.slice(at + figure.length)) ? figure.replace(/[oO]/gu, '0') : figure);
}
