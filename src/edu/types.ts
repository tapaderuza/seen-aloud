import type { DescriptionLanguage, TimeRange } from '../core/types';

/** What a scene shows, which decides how it is described. */
export type ContentKind =
  | 'speaker'
  | 'slide'
  | 'chart'
  | 'table'
  | 'formula'
  | 'code'
  | 'diagram'
  | 'interface'
  | 'general';

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** One word read from the frame. `conf` is the text recogniser's own score (0..100), never a language model's. */
export interface OcrWord {
  /** Words an engine found in one stretch of writing carry the same number. */
  line?: number;
  text: string;
  conf: number;
  box: Box;
}

/** Words that sit together on one line: the unit every extractor works with. */
export interface Phrase {
  /** Colour it is written on, and the patch of colour in front of it, when there is one. */
  ground?: [number, number, number];
  key?: [number, number, number];
  text: string;
  /** A whole formula, in LaTeX, put in the place of the scraps that the text reader saw of it. */
  tex?: string;
  /** Its turn in the teacher's PDF, when it was found there. Two that follow each other belong together. */
  turn?: number;
  /** Lowest word score in the phrase. */
  conf: number;
  box: Box;
}

/** A solid shape measured in the pixels (a chart bar, a diagram box). */
export interface Shape {
  box: Box;
  /** Filled area over bounding-box area; bars are close to 1, outlines close to 0. */
  fill: number;
  color: [number, number, number];
}

/** What the PDF of the slides added to a reading. See deck.ts. */
export interface DeckNote {
  /** Which file, as with the video. */
  source: string;
  page: number;
  /** Lines the page spells better than the reader, and lines both have alike. */
  corrected: number;
  confirmed: number;
  /** Lines the reader had missed, found by looking again where the page has them. */
  recovered: number;
  /** The page and the picture do not say the same there. Empty `seen`: there is something and it could not be read. */
  differs: Array<{ seen: string; written: string; boxes: Box[] }>;
}

/** Everything read from one key frame, on this computer, with no language model. */
export interface FrameReading {
  /** The page of the teacher's slides this frame shows, when there is a PDF and it was recognised. */
  deck?: DeckNote;
  /** Arrows between two boxes, with their direction. */
  arrows?: Array<{ from: Box; to: Box }>;
  /** A camera shot of a person or a room, and not a screen. */
  camera?: boolean;
  /** Photographs and detailed drawings nobody has described. */
  pictures?: Box[];
  /**
   * Formulas read again from their picture, as LaTeX. `sure`: the text reader, a different program, saw there the
   * same letters and figures. With no LaTeX, something there looks like a formula and could not be read.
   */
  formulas?: Array<{ box: Box; tex: string; sure: boolean }>;
  /** The program that read the text. Projects saved before there were two do not have it. */
  engine?: 'pp-ocrv6' | 'tesseract';
  /** A coarse print of the whole picture, so that another picture with the same words is noticed. */
  look?: string;
  width: number;
  height: number;
  phrases: Phrase[];
  shapes: Shape[];
  /** Marks the size of text that could not be read, even on a second, closer look. */
  unread: Box[];
  /** Text written upwards, such as the name of a vertical axis. */
  vertical?: Phrase[];
  /** Share of pixels with the most common colour. Slides are flat; camera footage is not. */
  flatness: number;
  /** Where the slide is, when the recording also shows a camera or black bands around it. */
  page?: Box;
}

export type FactKind = 'title' | 'text' | 'value' | 'derived' | 'row' | 'formula' | 'code' | 'structure';

/** A number with the unit written next to it on screen. */
export interface Quantity {
  value: number;
  unit: string;
  raw: string;
}

/** One piece of information seen on screen, with where it was seen. */
export interface Fact {
  id: string;
  kind: FactKind;
  /** The label as written on screen (a category, a bullet, a row name). */
  label: string;
  /** In a chart with several series, the one this value belongs to. */
  series?: string;
  quantities: Quantity[];
  /** A formula, in LaTeX; it is said from here and not from the label. */
  tex?: string;
  /** Where on the frame. Empty for derived facts, which list `from` instead. */
  boxes: Box[];
  /** For derived facts: the facts and the arithmetic they come from. */
  from?: { facts: string[]; operation: string };
  /** For a derived fact between two values: how many times the smaller one fits in the larger. */
  times?: { factor: number; larger: string; smaller: string };
  /** Why a person must check this fact before it is spoken. */
  doubts: DoubtCode[];
}

export type DoubtCode =
  | 'low-ocr'
  | 'geometry-mismatch'
  | 'formula'
  | 'no-values'
  | 'model-only'
  | 'model-disagrees'
  | 'arrows-unread'
  | 'picture-untold'
  | 'unread-area'
  | 'unread-cell'
  | 'ambiguous-number'
  | 'loose-figures'
  | 'deck-differs';

/** Things the teacher should know that do not make the line wrong. Every other issue waits for a person. */
export const NOTICES: ReadonlySet<string> = new Set(['arrows-unread', 'unread-area', 'picture-untold']);

/**
 * - `spoken`: the voice says it, of the same thing and in the same unit.
 * - `unspoken`: the voice does not say it.
 * - `contradicted`: the voice says something else of the same thing.
 * - `unclear`: the voice may be speaking of it, and there is no telling what it says.
 * - `unknown`: there is no transcript.
 * Only the first one lets the app keep quiet about it.
 */
export type SpokenStatus = 'spoken' | 'unspoken' | 'contradicted' | 'unclear' | 'unknown';

/** What the voice says of one datum, and the words it says it with: the reason for its status. */
export interface Heard {
  /** The facts it is about. */
  facts: string[];
  /** The exact figure, when a fact has several (a row), or the pair a comparison is about. */
  cell?: string;
  verdict: 'same' | 'differs' | 'unclear';
  label: string;
  seen: string;
  heard: string;
  quote: string;
  /** Second of the video of the caption that says it. */
  at?: number;
  /** About how far apart two figures are, and not about either of them. */
  relation?: true;
}

/** What the lecture says and what it leaves on the screen, for one scene. */
export interface GapReport {
  /** False when there is no transcript: the app then cannot know what was said. */
  hasTranscript: boolean;
  said: string;
  /** Phrases such as "as you can see" that point at the screen instead of explaining it. */
  pointers: string[];
  status: Record<string, SpokenStatus>;
  /** Absent in projects saved before each figure was tied to its name. */
  heard?: Heard[];
}

export type DetailLevel = 'essential' | 'detailed' | 'academic' | 'extended';
export const DETAIL_LEVELS: readonly DetailLevel[] = ['essential', 'detailed', 'academic', 'extended'];

export type IssueCode =
  | 'number-unsupported'
  | 'unit-mismatch'
  | 'direction-contradiction'
  | 'quote-unsupported'
  | 'change-unread'
  | 'label-mismatch'
  | 'relation-unverified'
  | 'derived-unsupported'
  | 'extreme-mismatch'
  | 'sign-mismatch'
  | 'not-on-screen'
  | 'negation-mismatch'
  | 'wording-mismatch'
  | 'mixed-lines'
  | 'roles-swapped'
  | 'voice-differs'
  | DoubtCode;

export interface Issue {
  code: IssueCode;
  /** The words of the description the issue is about. */
  excerpt: string;
  /** What the screen has instead, when that is known. */
  expected?: string;
  /** For 'voice-differs': every datum the voice tells otherwise. One warning for the scene, and nothing left out of it. */
  items?: Heard[];
}

/**
 * - `supported`: every checkable claim is backed by the frame.
 * - `review`: something needs a person before it can be exported.
 * - `silent`: nothing to say (already explained, already described, or nothing legible).
 */
export type SupportStatus = 'supported' | 'review' | 'silent';
export type HumanReview = 'pending' | 'edited' | 'approved' | 'rejected' | 'outdated';

/** One exact text, approved by a person against one exact reading of the picture. See review.ts. */
export interface Approval {
  text: string;
  level: DetailLevel;
  evidence: string;
  /** When the line is said, in seconds: at another moment it may be about something else. */
  start: number;
  at: string;
  /** Warnings that were on the page when it was approved. */
  warnings: IssueCode[];
  /** The longer version for listeners who ask for more, when it was approved too. */
  longer?: string;
}

export type SilentReason = 'already-spoken' | 'already-described' | 'nothing-legible' | 'farewell';

export interface EduScene extends TimeRange {
  id: string;
  index: number;
  keyframeTime: number;
  kind: ContentKind;
  /** Plain observations behind the classification, as codes the interface translates. */
  kindReasons: string[];
  reading: FrameReading;
  facts: Fact[];
  gap: GapReport;
  /** Which programs produced the content: 'tesseract', 'pixels', 'rules', 'gemini-nano', 'gemini-cloud'. */
  producers: string[];
  /** Something new appeared that nobody could read. Absent in projects saved before this was noted. */
  changeUnread?: boolean;
  /** The optional sentence of a generative model, kept apart from the evidence. */
  modelVisual?: string;
}

export interface EduCue extends TimeRange {
  sceneId: string;
  /** The video pauses while this line is spoken. */
  extended: boolean;
  level: DetailLevel;
  levels: Record<DetailLevel, string>;
  text: string;
  status: SupportStatus;
  silentReason?: SilentReason;
  issues: Issue[];
  review: HumanReview;
  approval?: Approval;
}

export interface EduTrack {
  format: 'seen-aloud-edu';
  version: 2;
  title: string;
  fileName: string;
  /** Which video file this was made from; see fingerprint.ts. */
  source?: string;
  duration: number;
  language: DescriptionLanguage;
  createdAt: string;
  /** Stretches without speech, so a project opened again can still place edited lines and export a video. */
  gaps?: TimeRange[];
  /** Whether the times of speech came from captions, the soundtrack, or could not be measured. */
  speechFrom: 'captions' | 'audio' | 'silent' | 'unknown';
  scenes: EduScene[];
  cues: EduCue[];
}
