import type { AttentionState, ParagraphMeta } from '@/types/domain';

export const TICK_INTERVAL_MS = 1_000;

export interface TickSignals {
  isTabVisible: boolean;
  isWindowFocused: boolean;
  unfocusedDurationMs: number;
  idleDurationMs: number;
  hasMicroActivity: boolean;
  recent3sScrollPx: number;
  recent3sEstimatedTransientWpm: number;
  currentViewportExpectedReadMs: number;
  currentAnchorParagraphDwellMs: number;
}

export function stallThresholdMs(expectedReadMs: number): number {
  return Math.max(expectedReadMs * 2.5, 20_000);
}

export function evaluateAttentionTick(
  signals: TickSignals,
  context: { baselineWpm: number; anchorExpectedReadMs: number; recentRegressionCount: number },
): AttentionState {
  const idleThreshold = Math.min(
    75_000,
    Math.max(30_000, signals.currentViewportExpectedReadMs * 1.8),
  );
  if (
    !signals.isTabVisible ||
    (!signals.isWindowFocused && signals.unfocusedDurationMs >= 3_000) ||
    signals.idleDurationMs > idleThreshold
  ) {
    return 'DISTRACTED';
  }
  if (
    signals.recent3sScrollPx > 0 &&
    signals.recent3sEstimatedTransientWpm > Math.max(context.baselineWpm * 3.2, 650)
  ) {
    return 'SKIMMING';
  }
  if (
    signals.hasMicroActivity &&
    (signals.currentAnchorParagraphDwellMs > stallThresholdMs(context.anchorExpectedReadMs) ||
      context.recentRegressionCount >= 2)
  ) {
    return 'STALLED';
  }
  return 'FOCUSED';
}

export class ReadingProgress {
  private readonly dwellMs = new Map<number, number>();
  private readonly readParagraphs = new Set<number>();

  expectedUnreadMs(paragraphs: readonly ParagraphMeta[]): number {
    return paragraphs.reduce(
      (sum, paragraph) =>
        sum + (this.readParagraphs.has(paragraph.index) ? 0 : paragraph.expectedReadMs),
      0,
    );
  }

  advance(paragraphs: readonly ParagraphMeta[], state: AttentionState, durationMs: number): number {
    if ((state !== 'FOCUSED' && state !== 'SKIMMING') || durationMs <= 0) return 0;
    const unread = paragraphs.filter(
      ({ index, wordCount }) => wordCount > 0 && !this.readParagraphs.has(index),
    );
    const visibleWords = unread.reduce((sum, paragraph) => sum + paragraph.wordCount, 0);
    if (visibleWords <= 0) return 0;

    let wordsRead = 0;
    for (const paragraph of unread) {
      const dwell =
        (this.dwellMs.get(paragraph.index) ?? 0) +
        (paragraph.wordCount / visibleWords) * durationMs;
      if (dwell >= 0.25 * paragraph.expectedReadMs) {
        this.readParagraphs.add(paragraph.index);
        this.dwellMs.delete(paragraph.index);
        wordsRead += paragraph.wordCount;
      } else {
        this.dwellMs.set(paragraph.index, dwell);
      }
    }
    return wordsRead;
  }
}
