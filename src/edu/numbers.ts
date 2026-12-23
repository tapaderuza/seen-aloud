import type { DescriptionLanguage } from '../core/types';
import type { Quantity } from './types';

/**
 * Numbers as written on screen and as said aloud. "91 %", "91%" and
 * "noventa y uno por ciento" must compare equal, or the app would describe
 * what the teacher has just said.
 */

const WRITTEN = /[-−]?(?<![\p{L}\d])\d+(?:[.,]\d+)*(?!\d)/gu;
const UNIT = /^\s?(%|€|\$|°C|ºC|°F|K|km\/h|m\/s²?|(?:mg|µg|μg|g|mmol|mol)\/(?:dL|L|l|mL|ml|m³|kg)|mmHg|kWh|MWh|GWh|kcal|kJ|MJ|kPa|hPa|Pa|bar|dB|rpm|ppm|kW|MW|mV|kV|mA|GiB|MiB|GB|MB|kB|TB|MHz|GHz|Hz|ms|min|kg|km²|km|cm³|cm²|cm|mm|m³|m²|mg|µg|μg|nm|µm|μm|ml|mL|millones|million|puntos|points|[smhgKMWVA])(?![\p{L}\d])/u;

/** Reads "1.250,5" (es) or "1,250.5" (en). A separator that cannot be grouping is a decimal mark. */
export function parseWritten(raw: string, language: DescriptionLanguage): number {
  const negative = /^[-−]/u.test(raw);
  let s = raw.replace(/^[-−]/u, '');
  const group = language === 'es' ? '.' : ',';
  const decimal = language === 'es' ? ',' : '.';
  const grouped = new RegExp(`^[1-9]\\d{0,2}([${group}]\\d{3})+([${decimal}]\\d+)?$`, 'u');
  if (grouped.test(s)) s = s.split(group).join('').replace(decimal, '.');
  else {
    const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
    if (last >= 0) s = `${s.slice(0, last).replace(/[.,]/gu, '')}.${s.slice(last + 1)}`;
  }
  const value = Number(s);
  return negative ? -value : value;
}

export function quantitiesIn(text: string, language: DescriptionLanguage): Quantity[] {
  return quantitiesAt(text, language).map(({ value, unit, raw }) => ({ value, unit, raw }));
}

/** "1,250" in a Spanish lecture is 1.25 or, copied from an English source, 1250. Nothing in the number says which. */
export function isAmbiguous(raw: string, language: DescriptionLanguage): boolean {
  return new RegExp(`^[-−]?[1-9]\\d{0,2}[${language === 'es' ? ',' : '.'}]\\d{3}$`, 'u').test(raw);
}

/** The same, with the place of each number in the text. */
export function quantitiesAt(text: string, language: DescriptionLanguage): Array<Quantity & { at: number }> {
  const out: Array<Quantity & { at: number }> = [];
  for (const match of text.matchAll(WRITTEN)) {
    const value = parseWritten(match[0], language);
    if (!Number.isFinite(value)) continue;
    const rest = text.slice(match.index + match[0].length);
    const before = text.slice(0, match.index);
    const unit = UNIT.exec(rest)?.[1] ?? (/[€$]\s?$/u.exec(before)?.[0].trim() ?? spelledUnit(rest));
    out.push({ value, unit: unit === 'ºC' ? '°C' : unit, raw: match[0], at: match.index });
  }
  return out;
}

function spelledUnit(rest: string): string {
  if (/^\s*(por ciento|percent|per cent)\b/iu.test(rest)) return '%';
  if (/^\s*(euros?)\b/iu.test(rest)) return '€';
  return '';
}

const ES: Record<string, number> = {
  cero: 0, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiuno: 21, veintiun: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
  veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400,
  cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600, setecientos: 700,
  setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900,
};
const EN: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

/** "Five", "doscientas": alone, whatever number they are part of. */
export const isNumberWord = (w: string) => w in ES || w in EN || /^(?:mil|thousand|hundred|millon|millones|million)$/u.test(w);

export function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Number words said aloud. "un", "una" and "a" are articles far more often than numbers, so they are not counted. */
const saidInWords = (text: string, language: DescriptionLanguage): number[] => spelledAt(text, language).map((n) => n.value);

/** The same, with the place of each in the text. */
export function spelledAt(text: string, language: DescriptionLanguage): Array<{ value: number; at: number; end: number }> {
  const found = [...text.normalize('NFC').matchAll(/\p{L}+|[.,;:!?]/gu)];
  const tokens = found.map((m) => plain(m[0]));
  const table = language === 'es' ? ES : EN;
  const and = language === 'es' ? 'y' : 'and';
  const out: Array<{ value: number; at: number; end: number }> = [];
  let from = 0;
  let to = 0;
  let total = 0;
  let current = 0;
  let open = false;
  let last = 0;
  const flush = () => {
    if (open) out.push({ value: total + current, at: found[from].index, end: found[to].index + found[to][0].length });
    total = 0;
    current = 0;
    open = false;
    last = 0;
  };
  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i];
    const start = () => { if (!open) from = i; to = i; };
    const next = tokens[i + 1] ?? '';
    // "Fifteen per cent" is not "fifteen, a hundred".
    if (w in table && !(w === 'ciento' && tokens[i - 1] === 'por')) {
      const v = table[w];
      // "sesenta dos" is two numbers; "sesenta y dos" and "sixty two" are one.
      const joins =
        !open || (last >= 100 && v < 100) || last === 1000 || (last >= 20 && last < 100 && v < 10 && (language === 'en' || tokens[i - 1] === and));
      if (!joins) flush();
      start();
      current += v;
      last = v;
      open = true;
    } else if (w === 'mil' || w === 'thousand') {
      start();
      total += (open && current ? current : 1) * 1000;
      current = 0;
      last = 1000;
      open = true;
    } else if (w === 'hundred') {
      start();
      current = (current || 1) * 100;
      last = 100;
      open = true;
    } else if (/^(millon|millones|million)$/u.test(w)) {
      start();
      total = (total + (current || 1)) * 1_000_000;
      current = 0;
      last = 1000;
      open = true;
    } else if (open && w === and && next in table) {
      continue;
    } else if (open && /^(coma|punto|point)$/u.test(w) && next in table) {
      // "noventa y uno coma cinco": the digits after the mark are read one by one or as one number.
      let digits = '';
      let j = i + 1;
      while ((tokens[j] ?? '') in table) digits += String(table[tokens[j++]]);
      current += Number(`0.${digits}`);
      i = j - 1;
      to = i;
      flush();
    } else flush();
  }
  flush();
  return out;
}

/** Every number a listener hears in `text`, whether the transcript wrote it in digits or in words. */
export function numbersSaid(text: string, language: DescriptionLanguage): number[] {
  return [...quantitiesIn(text, language).map((q) => q.value), ...saidInWords(text, language)];
}

export function sameNumber(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
}

/** Writes a number the way the language does, without floating-point noise. */
export function formatNumber(value: number, language: DescriptionLanguage): string {
  const rounded = Math.round(value * 1000) / 1000;
  const [int, frac] = String(Math.abs(rounded)).split('.');
  const group = language === 'es' ? '.' : ',';
  // Spanish does not group four-digit numbers; that also keeps years readable.
  const grouped = int.length > 4 || (language === 'en' && int.length > 4) ? int.replace(/\B(?=(\d{3})+$)/gu, group) : int;
  return `${rounded < 0 ? '−' : ''}${grouped}${frac ? (language === 'es' ? ',' : '.') + frac : ''}`;
}

export function formatQuantity(q: Pick<Quantity, 'value' | 'unit'>, language: DescriptionLanguage): string {
  const n = formatNumber(q.value, language);
  if (!q.unit) return n;
  if (language === 'en' && q.unit === '%') return `${n}%`;
  if (language === 'en' && (q.unit === '€' || q.unit === '$')) return `${q.unit}${n}`;
  return `${n} ${q.unit}`;
}
