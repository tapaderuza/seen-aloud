import type { DescriptionLanguage } from '../core/types';
import type { DeviceAvailability, GenerateResult, ModelProvider, PromptPart, Task, TaskModel } from '../ai/engine';
import { expectedInputs, expectedOutputs, readDeviceAvailability } from '../ai/firebaseProvider';
import { FIT_SCHEMA, FRAME_NOTE_SCHEMA, SCRIPT_SCHEMA } from '../ai/schemas';

interface Session {
  prompt(input: unknown, options?: unknown): Promise<string>;
  destroy(): void;
}
interface LanguageModelApi {
  create(options: unknown): Promise<Session>;
}

const SCHEMAS: Record<Task, unknown> = { frameNote: FRAME_NOTE_SCHEMA, script: SCRIPT_SCHEMA, fit: FIT_SCHEMA };

/**
 * Gemini Nano through Chrome's own Prompt API, without Firebase. Private mode
 * uses it so that no Firebase service starts at all. It cannot reach the cloud:
 * any other inference mode is refused.
 */
export class ChromeNanoProvider implements ModelProvider {
  constructor(private readonly api = () => (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel) {}

  model(task: Task, mode: Parameters<ModelProvider['model']>[1], language: DescriptionLanguage): TaskModel {
    return {
      generate: async (parts: PromptPart[]): Promise<GenerateResult> => {
        if (mode !== 'only_on_device') throw new Error('This provider only runs on the device.');
        const api = this.api();
        if (!api) throw new Error('Gemini Nano is not in this browser.');
        const session = await api.create({ expectedInputs: expectedInputs(task), expectedOutputs: expectedOutputs(language) });
        try {
          const content = await Promise.all(
            parts.map(async (p) =>
              p.type === 'text'
                ? { type: 'text', value: p.text }
                : { type: 'image', value: await (await fetch(`data:${p.inlineData.mimeType};base64,${p.inlineData.data}`)).blob() },
            ),
          );
          const text = await session.prompt([{ role: 'user', content }], { responseConstraint: SCHEMAS[task] });
          return { text, source: 'on_device' };
        } finally {
          session.destroy();
        }
      },
    };
  }

  deviceAvailability(language: DescriptionLanguage): Promise<DeviceAvailability> {
    return readDeviceAvailability(language);
  }

  async prepareDevice(language: DescriptionLanguage, onProgress: (fraction: number) => void): Promise<void> {
    const api = this.api();
    if (!api) throw new Error('Gemini Nano is not in this browser.');
    const session = await api.create({
      expectedInputs: expectedInputs('frameNote'),
      expectedOutputs: expectedOutputs(language),
      monitor: (m: EventTarget) => m.addEventListener('downloadprogress', (e) => onProgress((e as ProgressEvent).loaded)),
    });
    session.destroy();
  }
}
