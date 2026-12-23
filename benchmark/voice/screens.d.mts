import type { EduCue, EduScene, FrameReading } from '../../src/edu/types';
export function chart(title: string, unit: string, names: string[], rows: number[][], series: string[] | null, lang: 'es' | 'en'): FrameReading;
export function screen(c: unknown): FrameReading;
export function claimOf(scene: EduScene, cue: EduCue, name: string): 'spoken' | 'conflict' | 'open' | 'not-read';
