import type { ParagraphMeta } from '@/types/domain';

const DEFAULT_INCREMENT_RATIO = 0.08;
const MAX_WORDS_PER_WHOLE_PARAGRAPH = 45;
const PARAGRAPH_PAUSE_MS = 250;
const TERMINAL_PUNCTUATION_PAUSE_MS = 400;
const TERMINAL_PUNCTUATION = /[。！？.!?…]['"’”）)\]】》」』]*\s*$/u;

export const MIN_PACER_WPM = 80;
export const MAX_PACER_WPM = 800;
export const PACER_TRAINING_THRESHOLD_MS = 15_000;

export interface PacerSegment {
  paragraphIndex: number;
  subLineIndex: number;
  totalSubLines: number;
  wordCount: number;
  hasTerminalPunctuation: boolean;
  durationMs: number;
}

export function clampPacerWpm(targetWpm: number): number {
  return Number.isFinite(targetWpm)
    ? Math.min(MAX_PACER_WPM, Math.max(MIN_PACER_WPM, Math.round(targetWpm)))
    : MIN_PACER_WPM;
}

export function calculateRecommendedPacerWpm(
  baselineWpm: number,
  incrementRatio = DEFAULT_INCREMENT_RATIO,
): number {
  return clampPacerWpm(baselineWpm * (1 + incrementRatio));
}

export function buildPacerSchedule(
  paragraphs: readonly ParagraphMeta[],
  targetWpm: number,
  getLineCount?: (element: HTMLElement) => number,
): PacerSegment[] {
  const msPerWord = 60_000 / clampPacerWpm(targetWpm);
  return paragraphs.flatMap(({ index, element, wordCount }) => {
    if (!Number.isFinite(wordCount) || wordCount < 1) return [];

    const lineCount =
      wordCount > MAX_WORDS_PER_WHOLE_PARAGRAPH ? (getLineCount?.(element) ?? 1) : 1;
    const totalSubLines = Number.isFinite(lineCount)
      ? Math.min(Math.floor(wordCount), Math.max(1, Math.floor(lineCount)))
      : 1;
    const endsWithPunctuation = TERMINAL_PUNCTUATION.test(element.textContent ?? '');
    return Array.from({ length: totalSubLines }, (_, subLineIndex) => {
      const start = Math.floor((wordCount * subLineIndex) / totalSubLines);
      const end = (wordCount * (subLineIndex + 1)) / totalSubLines;
      const isLast = subLineIndex === totalSubLines - 1;
      const segmentWords = (isLast ? wordCount : Math.floor(end)) - start;
      const hasTerminalPunctuation = isLast && endsWithPunctuation;
      const pauseMs = hasTerminalPunctuation
        ? TERMINAL_PUNCTUATION_PAUSE_MS
        : isLast
          ? PARAGRAPH_PAUSE_MS
          : 0;
      return {
        paragraphIndex: index,
        subLineIndex,
        totalSubLines,
        wordCount: segmentWords,
        hasTerminalPunctuation,
        durationMs: segmentWords * msPerWord + pauseMs,
      };
    });
  });
}

export class PacerProgress {
  private segments: readonly PacerSegment[] = [];
  private index = 0;
  private elapsedFraction = 0;

  get step(): PacerSegment | undefined {
    return this.segments[this.index];
  }

  get remainingMs(): number {
    return (this.step?.durationMs ?? 0) * (1 - this.elapsedFraction);
  }

  start(segments: readonly PacerSegment[], paragraphFraction = 0): void {
    this.segments = segments;
    this.index = this.indexAt(paragraphFraction * segments.length);
    this.elapsedFraction = 0;
  }

  spend(elapsedMs: number): void {
    if (this.step) {
      this.elapsedFraction = Math.min(1, this.elapsedFraction + elapsedMs / this.step.durationMs);
    }
  }

  reflow(segments: readonly PacerSegment[]): void {
    const progress = this.segments.length
      ? (this.index + this.elapsedFraction) / this.segments.length
      : 0;
    const offset = progress * segments.length;
    this.segments = segments;
    this.index = this.indexAt(offset);
    this.elapsedFraction = Math.min(1, offset - this.index);
  }

  next(): boolean {
    if (this.index + 1 >= this.segments.length) return false;
    this.index += 1;
    this.elapsedFraction = 0;
    return true;
  }

  private indexAt(offset: number): number {
    return Math.max(0, Math.min(this.segments.length - 1, Math.floor(offset)));
  }
}
