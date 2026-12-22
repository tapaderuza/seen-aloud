import type { DetailLevel, EduCue, EduTrack } from '../edu/types';
import { approvedText, publishable, sceneOf } from '../edu/review';
import type { Speaker } from '../voice/speaker';

export interface LectureOptions {
  /** Whether descriptions play at all. */
  on: boolean;
  /** `auto` follows the level the teacher published for each scene. */
  level: DetailLevel | 'auto';
  rate: number;
  volume: number;
  /** Stop the video when a line does not fit in the teacher's pause. */
  pauses: boolean;
  /** The teacher's preview also plays lines that are still waiting for review. */
  includePending: boolean;
}

export const DEFAULT_LECTURE_OPTIONS: LectureOptions = { on: true, level: 'auto', rate: 1, volume: 1, pauses: true, includePending: false };

const DUCKED = 0.25;

/**
 * The words to say for a cue at the level a listener asked for. Once a person has touched a line, only
 * their words are said, and more detail only when they approved the longer version as well.
 */
export function lineFor(cue: EduCue, level: DetailLevel | 'auto'): string {
  if (cue.review !== 'pending') return approvedText(cue, level);
  if (level === 'auto') return cue.text;
  return cue.levels[level] || cue.text;
}

export function audible(track: EduTrack, includePending: boolean): EduCue[] {
  return track.cues.filter((c) => c.text.trim() && c.review !== 'rejected' && (includePending || publishable(c, sceneOf(track, c)))).sort((a, b) => a.start - b.start);
}

/** The cue to say between two playback positions, or null after a jump. */
export function crossed(cues: readonly EduCue[], from: number, to: number): EduCue | null {
  if (to <= from || to - from > 1.5) return null;
  return cues.find((c) => c.start > from && c.start <= to) ?? null;
}

/** Plays a described lecture: says each line, lowers or stops the video under it, and answers "again" and "more". */
export class LecturePlayer {
  private last = -1;
  private frame = 0;
  private holding = false;
  private token = 0;
  private savedVolume: number | null = null;
  current: EduCue | null = null;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly track: () => EduTrack | null,
    private speaker: Speaker,
    private options: LectureOptions,
    private readonly show: (text: string, cue: EduCue | null) => void,
    private readonly onError: (error: unknown) => void = () => undefined,
  ) {
    video.addEventListener('play', this.onPlay);
    video.addEventListener('pause', this.onPause);
    video.addEventListener('seeking', this.onSeek);
  }

  get speaking(): boolean {
    return this.savedVolume !== null || this.holding;
  }

  set(options: Partial<LectureOptions>): void {
    this.options = { ...this.options, ...options };
    if (!this.options.on) this.silence();
    this.prepareNext(this.video.currentTime);
  }

  use(speaker: Speaker): void {
    this.silence();
    this.speaker = speaker;
    this.prepareNext(this.video.currentTime);
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.silence();
    this.video.removeEventListener('play', this.onPlay);
    this.video.removeEventListener('pause', this.onPause);
    this.video.removeEventListener('seeking', this.onSeek);
  }

  /** Says the current scene's line again, at a level if one is given. The video waits. */
  async again(level?: DetailLevel): Promise<void> {
    const cue = this.current ?? this.lastBefore(this.video.currentTime);
    if (!cue) return;
    const resume = !this.video.paused || this.holding;
    await this.say(cue, lineFor(cue, level ?? this.options.level), true, resume);
  }

  lastBefore(time: number): EduCue | null {
    const track = this.track();
    if (!track) return null;
    return audible(track, this.options.includePending).filter((c) => c.start <= time + 0.05).pop() ?? null;
  }

  /** Stops the line being said, and lets a held video go on. */
  skip(): void {
    const go = this.holding;
    this.silence();
    if (go) void this.video.play();
  }

  private silence(): void {
    this.token++;
    this.speaker.stop();
    this.holding = false;
    if (this.savedVolume !== null) this.video.volume = this.savedVolume;
    this.savedVolume = null;
  }

  private readonly onPlay = () => {
    if (this.holding) this.silence(); // the person chose to go on
    this.last = this.video.currentTime - 0.05;
    this.prepareNext(this.last);
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.tick);
  };

  private readonly onPause = () => {
    cancelAnimationFrame(this.frame);
    if (!this.holding && !this.video.ended) this.silence();
  };

  private readonly onSeek = () => {
    this.last = this.video.currentTime - 0.05;
    this.current = null;
    this.silence();
    this.show('', null);
  };

  private readonly tick = () => {
    const now = this.video.currentTime;
    const track = this.track();
    if (track && this.options.on) {
      const cue = crossed(audible(track, this.options.includePending), this.last, now);
      // Going on after a line starts a little before the point where it stopped, so the same line is crossed again:
      // Firefox stops closer to it than Chrome and said it for ever. Only going back in the video says it twice.
      if (cue && cue.sceneId !== this.current?.sceneId) void this.say(cue, lineFor(cue, this.options.level), cue.extended && this.options.pauses, true);
    }
    this.last = now;
    if (!this.video.paused) this.frame = requestAnimationFrame(this.tick);
  };

  private prepareNext(time: number): void {
    const track = this.track();
    if (!track || !this.options.on) return;
    const next = audible(track, this.options.includePending).find((c) => c.start > time);
    if (next) this.speaker.prepare(lineFor(next, this.options.level), this.options.rate);
  }

  private async say(cue: EduCue, text: string, hold: boolean, resume: boolean): Promise<void> {
    if (!text.trim()) return;
    this.silence();
    const token = ++this.token;
    this.current = cue;
    this.show(text, cue);
    if (hold) {
      this.holding = true;
      this.video.pause();
    } else {
      this.savedVolume = this.video.volume;
      this.video.volume = this.savedVolume * DUCKED;
    }
    try {
      await this.speaker.speak(text, { rate: this.options.rate, volume: this.options.volume });
    } catch (error) {
      if (token !== this.token) return;
      const failed = this.speaker;
      this.onError(error);
      // Another voice was put in its place: it says the line, and the lecture goes on after it.
      if (this.speaker !== failed) return this.say(cue, text, hold, resume);
    }
    if (token !== this.token) return;
    const go = this.holding && resume;
    this.silence();
    this.prepareNext(cue.start);
    if (go) void this.video.play().catch(() => undefined);
  }
}
