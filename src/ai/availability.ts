import type { LanguageModelExpected } from 'firebase/ai';
import type { DescriptionLanguage } from '../core/types';
import type { DeviceAvailability, Task } from './engine';

/** Prompts are written in English; frame notes also carry one image. */
export function expectedInputs(task: Task): LanguageModelExpected[] {
  const text: LanguageModelExpected = { type: 'text', languages: ['en'] };
  return task === 'frameNote' ? [text, { type: 'image' }] : [text];
}

export function expectedOutputs(language: DescriptionLanguage): LanguageModelExpected[] {
  return [{ type: 'text', languages: [language] }];
}

const AVAILABILITY_VALUES: readonly DeviceAvailability[] = ['unavailable', 'downloadable', 'downloading', 'available'];

interface PromptApi {
  availability(options: unknown): Promise<string>;
}

/** Chrome's own capability check for the options the frame model uses; not inference. */
export async function readDeviceAvailability(language: DescriptionLanguage): Promise<DeviceAvailability> {
  const api = (globalThis as { LanguageModel?: PromptApi }).LanguageModel;
  if (!api || typeof api.availability !== 'function') return 'unsupported';
  try {
    const value = await api.availability({
      expectedInputs: expectedInputs('frameNote'),
      expectedOutputs: expectedOutputs(language),
    });
    return (AVAILABILITY_VALUES as readonly string[]).includes(value) ? (value as DeviceAvailability) : 'unavailable';
  } catch {
    return 'unavailable';
  }
}
