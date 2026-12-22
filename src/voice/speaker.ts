import type { DescriptionLanguage } from '../core/types';
import { pickVoice } from '../player/describer';
import { PicoVoice, VOICE_RATE } from './pico';

/** `included`: the voice inside the page. `system`: one installed on this computer. `text`: no voice; a screen reader reads the line. */
export type VoiceChoice = 'included' | 'system' | 'text';

export interface Speaker {
  /** Resolves when the line has been said, was stopped, or there is nothing to say it with. */
  speak(text: string, options: { rate: number; volume: number }): Promise<void>;
  /** Gets a line ready, so it starts without a wait. */
  prepare(text: string, rate: number): void;
  stop(): void;
}

let context: AudioContext | null = null;

/** Must run inside a click or key press the first time: browsers keep sound off until then. */
export function wakeAudio(): AudioContext {
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  return context;
}

/** A sound output takes far less than this to start. */
const SILENT_MS = 3000;

export class IncludedSpeaker implements Speaker {
  private node: AudioBufferSourceNode | null = null;
  private finish: (() => void) | null = null;
  private token = 0;

  constructor(
    private readonly voice: PicoVoice,
    private readonly language: DescriptionLanguage,
  ) {}

  prepare(text: string, rate: number): void {
    void this.voice.synthesize(text, this.language, rate).catch(() => undefined);
  }

  async speak(text: string, { rate, volume }: { rate: number; volume: number }): Promise<void> {
    this.stop();
    const token = ++this.token;
    const samples = await this.voice.synthesize(text, this.language, rate);
    if (token !== this.token) return;
    const audio = wakeAudio();
    const buffer = audio.createBuffer(1, samples.length, VOICE_RATE);
    buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
    const node = audio.createBufferSource();
    node.buffer = buffer;
    const gain = audio.createGain();
    gain.gain.value = volume;
    node.connect(gain).connect(audio.destination);
    this.node = node;
    const from = audio.currentTime;
    let silent: ReturnType<typeof setTimeout> | undefined;
    let late: ReturnType<typeof setTimeout> | undefined;
    try {
      await new Promise<void>((resolve, reject) => {
        this.finish = resolve;
        node.onended = () => resolve();
        // On a computer without a sound output the clock of the audio never moves and the end never comes:
        // the lecture stayed stopped for good. The player then shows the line as text.
        silent = setTimeout(() => audio.currentTime === from && reject(new Error('no-sound')), SILENT_MS);
        late = setTimeout(resolve, (samples.length / VOICE_RATE) * 1000 + 5000);
        node.start();
      });
    } finally {
      clearTimeout(silent);
      clearTimeout(late);
    }
  }

  stop(): void {
    this.token++;
    this.node?.stop();
    this.node = null;
    this.finish?.();
    this.finish = null;
  }
}

/** Only voices the browser marks as installed on the computer: network voices would send the text out. */
export class SystemSpeaker implements Speaker {
  private finish: (() => void) | null = null;

  constructor(private readonly language: DescriptionLanguage) {}

  static available(language: DescriptionLanguage): boolean {
    return typeof speechSynthesis !== 'undefined' && pickVoice(speechSynthesis.getVoices(), language, 'local-only') !== null;
  }

  prepare(): void {}

  speak(text: string, { rate, volume }: { rate: number; volume: number }): Promise<void> {
    this.stop();
    const voice = typeof speechSynthesis === 'undefined' ? null : pickVoice(speechSynthesis.getVoices(), this.language, 'local-only');
    if (!voice) return Promise.resolve();
    const line = new SpeechSynthesisUtterance(text);
    line.voice = voice;
    line.lang = voice.lang;
    line.rate = rate;
    line.volume = Math.min(1, volume);
    return new Promise((resolve) => {
      // Chrome sometimes never reports the end; past this the player goes on.
      const timer = setTimeout(resolve, (text.length / 9 / rate) * 1000 + 4000);
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      this.finish = done;
      line.onend = done;
      line.onerror = done;
      speechSynthesis.speak(line);
    });
  }

  stop(): void {
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    this.finish?.();
    this.finish = null;
  }
}

/** Nothing is spoken. The player shows the line in a live region and leaves time to hear it. */
export class TextSpeaker implements Speaker {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private finish: (() => void) | null = null;

  prepare(): void {}

  speak(text: string, { rate }: { rate: number }): Promise<void> {
    this.stop();
    return new Promise((resolve) => {
      this.finish = resolve;
      this.timer = setTimeout(resolve, (text.split(/\s+/u).length / (2.4 * rate)) * 1000 + 600);
    });
  }

  stop(): void {
    clearTimeout(this.timer);
    this.finish?.();
    this.finish = null;
  }
}

let shared: PicoVoice | null = null;
export const sharedVoice = (): PicoVoice => (shared ??= new PicoVoice());

export function speakerFor(choice: VoiceChoice, language: DescriptionLanguage): Speaker {
  if (choice === 'included') return new IncludedSpeaker(sharedVoice(), language);
  if (choice === 'system') return new SystemSpeaker(language);
  return new TextSpeaker();
}
