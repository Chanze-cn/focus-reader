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
  isEditingInput?: boolean;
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
    signals.isEditingInput ||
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

const STREAMING_GROWTH_MIN_WORDS = 20;
const STREAMING_GROWTH_MIN_RATIO = 0.25;

interface ParagraphTrackState {
  dwellMs: number;
  creditedWords: number;
  completed: boolean;
}

export class ReadingProgress {
  private readonly states = new WeakMap<HTMLElement, ParagraphTrackState>();

  syncParagraphs(paragraphs: readonly ParagraphMeta[]): void {
    for (const paragraph of paragraphs) {
      const state = this.states.get(paragraph.element);
      if (!state || !state.completed) continue;
      const addedWords = paragraph.wordCount - state.creditedWords;
      const growthRatio = state.creditedWords > 0 ? addedWords / state.creditedWords : 1;
      if (addedWords >= STREAMING_GROWTH_MIN_WORDS && growthRatio >= STREAMING_GROWTH_MIN_RATIO) {
        state.completed = false;
        state.dwellMs = 0;
      }
    }
  }

  expectedUnreadMs(paragraphs: readonly ParagraphMeta[]): number {
    return paragraphs.reduce((sum, paragraph) => {
      const state = this.states.get(paragraph.element);
      if (state?.completed) return sum;
      if (!state || state.creditedWords <= 0) return sum + paragraph.expectedReadMs;
      const remaining = Math.max(0, paragraph.wordCount - state.creditedWords);
      if (remaining <= 0) return sum;
      return sum + (paragraph.expectedReadMs * remaining) / Math.max(paragraph.wordCount, 1);
    }, 0);
  }

  advance(paragraphs: readonly ParagraphMeta[], state: AttentionState, durationMs: number): number {
    if ((state !== 'FOCUSED' && state !== 'SKIMMING') || durationMs <= 0) return 0;
    const unread = paragraphs
      .map((paragraph) => {
        const track = this.states.get(paragraph.element);
        if (track?.completed) return null;
        const creditedWords = track?.creditedWords ?? 0;
        const remainingWords = Math.max(0, paragraph.wordCount - creditedWords);
        if (remainingWords <= 0) return null;
        const remainingExpectedMs =
          creditedWords > 0
            ? (paragraph.expectedReadMs * remainingWords) / Math.max(paragraph.wordCount, 1)
            : paragraph.expectedReadMs;
        return { paragraph, remainingWords, remainingExpectedMs };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    const visibleWords = unread.reduce((sum, entry) => sum + entry.remainingWords, 0);
    if (visibleWords <= 0) return 0;

    let wordsRead = 0;
    for (const { paragraph, remainingWords, remainingExpectedMs } of unread) {
      let track = this.states.get(paragraph.element);
      if (!track) {
        track = { dwellMs: 0, creditedWords: 0, completed: false };
        this.states.set(paragraph.element, track);
      }
      track.dwellMs += (remainingWords / visibleWords) * durationMs;
      if (track.dwellMs >= 0.25 * remainingExpectedMs) {
        track.completed = true;
        track.dwellMs = 0;
        track.creditedWords += remainingWords;
        wordsRead += remainingWords;
      }
    }
    return wordsRead;
  }
}
