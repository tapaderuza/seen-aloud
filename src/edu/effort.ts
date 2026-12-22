/**
 * How long a review takes, measured in this page and never sent. Time counts while the person is doing
 * something: a pause longer than IDLE is a break, not work.
 */
export const IDLE_SECONDS = 30;

export interface EffortReport {
  reviewSeconds: number;
  editSeconds: number;
  approvals: number;
  approvalsWithWarnings: number;
  approvedTogether: number;
  editedLines: number;
  rejections: number;
  videoSeconds: number;
  reviewSecondsPerVideoMinute: number | null;
}

export class Effort {
  private last: number | null = null;
  private review = 0;
  private edit = 0;
  private readonly edited = new Set<string>();
  approvals = 0;
  approvalsWithWarnings = 0;
  approvedTogether = 0;
  rejections = 0;

  constructor(private readonly now: () => number = () => performance.now()) {}

  /** Called on every key press, click, scroll or play inside the review. */
  touch(editing: string | null = null): void {
    const at = this.now();
    if (this.last !== null) {
      const seconds = (at - this.last) / 1000;
      if (seconds <= IDLE_SECONDS) {
        this.review += seconds;
        if (editing) this.edit += seconds;
      }
    }
    this.last = at;
    if (editing) this.edited.add(editing);
  }

  report(videoSeconds: number): EffortReport {
    const round = (n: number) => Math.round(n * 10) / 10;
    return {
      reviewSeconds: round(this.review),
      editSeconds: round(this.edit),
      approvals: this.approvals,
      approvalsWithWarnings: this.approvalsWithWarnings,
      approvedTogether: this.approvedTogether,
      editedLines: this.edited.size,
      rejections: this.rejections,
      videoSeconds: round(videoSeconds),
      reviewSecondsPerVideoMinute: videoSeconds > 0 ? round((60 * this.review) / videoSeconds) : null,
    };
  }
}
