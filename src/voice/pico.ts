import type { DescriptionLanguage } from '../core/types';

/**
 * The included voice: SVOX Pico (Apache 2.0) compiled to WebAssembly. It runs
 * inside the page, so the text of a description never leaves it, it works
 * without any voice installed, and, unlike the Web Speech API, it returns the
 * sound itself. That is what makes real audio export possible.
 */
export const VOICE_RATE = 16000;

interface PicoModule {
  FS: { writeFile(path: string, data: Uint8Array): void };
  HEAP16: Int16Array;
  ccall(name: string, returns: 'number', types: string[], args: unknown[]): number;
}

const FILES: Record<DescriptionLanguage, [string, string]> = {
  es: ['es-ES_ta.bin', 'es-ES_zl0_sg.bin'],
  en: ['en-GB_ta.bin', 'en-GB_kh0_sg.bin'],
};

export class PicoVoice {
  private module: PicoModule | null = null;
  private language: DescriptionLanguage | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly cache = new Map<string, Float32Array>();

  constructor(private readonly base = new URL('voice/', document.baseURI).href) {}

  /** Mono samples at 16 kHz. `speed` 1 is the normal pace. */
  synthesize(text: string, language: DescriptionLanguage, speed = 1): Promise<Float32Array> {
    const key = `${language}|${speed}|${text}`;
    const known = this.cache.get(key);
    if (known) return Promise.resolve(known);
    const job = this.queue.then(async () => {
      const module = await this.open(language);
      const count = module.ccall('voice_say', 'number', ['string'], [markup(text, language, speed)]);
      if (count < 0) throw new Error(`The included voice could not read this line (code ${count}).`);
      const at = module.ccall('voice_pcm', 'number', [], []) / 2;
      const samples = trimSilence(Float32Array.from(module.HEAP16.subarray(at, at + count), (v) => v / 32768));
      if (this.cache.size > 200) this.cache.clear();
      this.cache.set(key, samples);
      return samples;
    });
    this.queue = job.catch(() => undefined);
    return job;
  }

  private async open(language: DescriptionLanguage): Promise<PicoModule> {
    this.module ??= (await (await import(/* @vite-ignore */ `${this.base}pico.js`)).default({ locateFile: (f: string) => this.base + f })) as PicoModule;
    const module = this.module;
    if (this.language !== language) {
      const [ta, sg] = await Promise.all(
        FILES[language].map(async (name) => {
          const response = await fetch(this.base + name);
          if (!response.ok) throw new Error('The included voice could not be loaded.');
          return new Uint8Array(await response.arrayBuffer());
        }),
      );
      module.FS.writeFile('/voice_ta.bin', ta);
      module.FS.writeFile('/voice_sg.bin', sg);
      const code = module.ccall('voice_open', 'number', ['string', 'string'], ['/voice_ta.bin', '/voice_sg.bin']);
      if (code !== 0) throw new Error(`The included voice could not start (code ${code}).`);
      this.language = language;
    }
    return module;
  }
}

/** The engine reads a small markup: `<` and `>` cannot stay, and symbols it skips are written as words. */
export function markup(text: string, language: DescriptionLanguage, speed: number): string {
  const es = language === 'es';
  const say = (esWord: string, enWord: string) => (es ? esWord : enWord);
  const words = text
    .replace(/(\d)\s*%/gu, `$1 ${say('por ciento', 'percent')}`)
    .replace(/(\d)\s*€/gu, '$1 euros')
    .replace(/(\d)\s*ms\b/gu, `$1 ${say('milisegundos', 'milliseconds')}`)
    .replace(/(\d)\s*kWh\b/gu, `$1 ${say('kilovatios hora', 'kilowatt hours')}`)
    .replace(/(\d)\s*km\b/gu, `$1 ${say('kilómetros', 'kilometres')}`)
    .replace(/(\d)\s*kg\b/gu, '$1 kilos')
    .replace(/>=/gu, ` ${say('mayor o igual que', 'greater than or equal to')} `)
    .replace(/<=/gu, ` ${say('menor o igual que', 'less than or equal to')} `)
    .replace(/=>/gu, ` ${say('flecha', 'arrow')} `)
    .replace(/</gu, ` ${say('menor que', 'less than')} `)
    .replace(/>/gu, ` ${say('mayor que', 'greater than')} `)
    .replace(/(?<=\s)=(?=\s)/gu, say('igual a', 'equals'))
    .replace(/(?<=\s)\+(?=\s)/gu, say('más', 'plus'))
    .replace(/(?<=\s)\*+(?=\s)/gu, say('por', 'times'))
    .replace(/&/gu, ` ${say('y', 'and')} `);
  const pace = Math.round(Math.min(2.5, Math.max(0.5, speed)) * 100);
  return `<volume level="50"><speed level="${pace}">${words.replace(/\s+/gu, ' ').trim()}</speed></volume>`;
}

function trimSilence(samples: Float32Array): Float32Array {
  const loud = (v: number) => Math.abs(v) > 0.004;
  let a = 0;
  let b = samples.length - 1;
  while (a < b && !loud(samples[a])) a++;
  while (b > a && !loud(samples[b])) b--;
  return samples.slice(Math.max(0, a - 160), Math.min(samples.length, b + 800));
}
