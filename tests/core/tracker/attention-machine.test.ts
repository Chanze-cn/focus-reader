import { describe, expect, it } from 'vitest';
import {
  evaluateAttentionTick,
  ReadingProgress,
  type TickSignals,
} from '@/core/tracker/attention-machine';
import type { ParagraphMeta } from '@/types/domain';

const signals: TickSignals = {
  isTabVisible: true,
  isWindowFocused: true,
  unfocusedDurationMs: 0,
  idleDurationMs: 0,
  hasMicroActivity: true,
  recent3sScrollPx: 40,
  recent3sEstimatedTransientWpm: 220,
  currentViewportExpectedReadMs: 20_000,
  currentAnchorParagraphDwellMs: 3_000,
};
const context = { baselineWpm: 220, anchorExpectedReadMs: 10_000, recentRegressionCount: 0 };

describe('evaluateAttentionTick', () => {
  it('should stay focused while a reader moves at baseline speed or stays within the focus grace period', () => {
    expect(evaluateAttentionTick(signals, context)).toBe('FOCUSED');
    expect(
      evaluateAttentionTick(
        { ...signals, isWindowFocused: false, unfocusedDurationMs: 2_999 },
        context,
      ),
    ).toBe('FOCUSED');
  });

  it.each([
    { isTabVisible: false },
    { isWindowFocused: false, unfocusedDurationMs: 3_000 },
    { idleDurationMs: 36_001 },
  ])('should prioritize distraction over skimming and stalling with %j', (distraction) => {
    expect(
      evaluateAttentionTick(
        {
          ...signals,
          recent3sEstimatedTransientWpm: 5_000,
          currentAnchorParagraphDwellMs: 60_000,
          ...distraction,
        },
        context,
      ),
    ).toBe('DISTRACTED');
  });

  it.each([
    [1_000, 30_000],
    [20_000, 36_000],
    [100_000, 75_000],
  ])(
    'should clamp the idle threshold for a viewport needing %i ms to read',
    (currentViewportExpectedReadMs, threshold) => {
      const input = { ...signals, currentViewportExpectedReadMs };
      expect(evaluateAttentionTick({ ...input, idleDurationMs: threshold }, context)).toBe(
        'FOCUSED',
      );
      expect(evaluateAttentionTick({ ...input, idleDurationMs: threshold + 1 }, context)).toBe(
        'DISTRACTED',
      );
    },
  );

  it('should require a strict downward speed above the greater of 3.2× baseline and 650 WPM', () => {
    expect(evaluateAttentionTick({ ...signals, recent3sEstimatedTransientWpm: 704 }, context)).toBe(
      'FOCUSED',
    );
    expect(
      evaluateAttentionTick(
        {
          ...signals,
          recent3sEstimatedTransientWpm: 705,
          currentAnchorParagraphDwellMs: 30_000,
        },
        context,
      ),
    ).toBe('SKIMMING');
    expect(
      evaluateAttentionTick(
        {
          ...signals,
          recent3sScrollPx: -300,
          recent3sEstimatedTransientWpm: 705,
        },
        context,
      ),
    ).toBe('FOCUSED');
    expect(
      evaluateAttentionTick(
        { ...signals, recent3sEstimatedTransientWpm: 650 },
        { ...context, baselineWpm: 100 },
      ),
    ).toBe('FOCUSED');
    expect(
      evaluateAttentionTick(
        { ...signals, recent3sEstimatedTransientWpm: 651 },
        { ...context, baselineWpm: 100 },
      ),
    ).toBe('SKIMMING');
  });

  it('should require micro activity and either an overlong dwell or two recent regressions', () => {
    const short = { ...context, anchorExpectedReadMs: 1_000 };
    expect(
      evaluateAttentionTick({ ...signals, currentAnchorParagraphDwellMs: 20_000 }, short),
    ).toBe('FOCUSED');
    expect(
      evaluateAttentionTick({ ...signals, currentAnchorParagraphDwellMs: 20_001 }, short),
    ).toBe('STALLED');
    expect(
      evaluateAttentionTick({ ...signals, currentAnchorParagraphDwellMs: 25_001 }, context),
    ).toBe('STALLED');
    expect(
      evaluateAttentionTick(
        { ...signals, hasMicroActivity: false, currentAnchorParagraphDwellMs: 26_000 },
        context,
      ),
    ).toBe('FOCUSED');
    expect(evaluateAttentionTick(signals, { ...context, recentRegressionCount: 1 })).toBe(
      'FOCUSED',
    );
    expect(evaluateAttentionTick(signals, { ...context, recentRegressionCount: 2 })).toBe(
      'STALLED',
    );
  });

  it('should treat active input editing as DISTRACTED to prevent false stalling or skimming', () => {
    expect(
      evaluateAttentionTick(
        {
          ...signals,
          isEditingInput: true,
          currentAnchorParagraphDwellMs: 60_000,
          recent3sEstimatedTransientWpm: 2_000,
        },
        { ...context, recentRegressionCount: 3 },
      ),
    ).toBe('DISTRACTED');
  });
});

describe('ReadingProgress', () => {
  it('should allocate dwell by word weight and qualify each visible paragraph just once', () => {
    const progress = new ReadingProgress();
    const paragraphs = [1, 3, 0].map((weight, index): ParagraphMeta => ({
      index,
      element: {} as HTMLElement,
      wordCount: weight * 10,
      expectedReadMs: 4_000,
      previewText: '',
      isCodeBlock: false,
    }));
    expect(progress.expectedUnreadMs(paragraphs)).toBe(12_000);
    expect(progress.advance([], 'FOCUSED', 1_000)).toBe(0);
    expect(progress.advance(paragraphs, 'DISTRACTED', 10_000)).toBe(0);
    expect(progress.advance(paragraphs, 'STALLED', 10_000)).toBe(0);
    expect(progress.advance(paragraphs, 'FOCUSED', 0)).toBe(0);
    expect(progress.advance(paragraphs, 'FOCUSED', 1_000)).toBe(0);
    expect(progress.advance(paragraphs, 'SKIMMING', 1_000)).toBe(30);
    expect(progress.expectedUnreadMs(paragraphs)).toBe(8_000);
    expect(progress.advance(paragraphs, 'FOCUSED', 500)).toBe(10);
    expect(progress.advance(paragraphs, 'FOCUSED', 2_000)).toBe(0);
  });

  it('should preserve read identity on minor updates and count only incremental words on streaming growth', () => {
    const progress = new ReadingProgress();
    const elA = {} as HTMLElement;
    const elB = {} as HTMLElement;
    const initialA: ParagraphMeta = {
      index: 0,
      element: elA,
      wordCount: 100,
      expectedReadMs: 4_000,
      previewText: '段A',
      isCodeBlock: false,
    };

    expect(progress.advance([initialA], 'FOCUSED', 1_000)).toBe(100);
    expect(progress.advance([initialA], 'FOCUSED', 1_000)).toBe(0);

    // Minor edit (< 20 words or < 25%): must NOT re-credit
    const minorA: ParagraphMeta = { ...initialA, index: 1, wordCount: 115, expectedReadMs: 4_600 };
    progress.syncParagraphs([minorA]);
    expect(progress.expectedUnreadMs([minorA])).toBe(0);
    expect(progress.advance([minorA], 'FOCUSED', 5_000)).toBe(0);

    // Significant streaming growth (>= 20 words AND >= 25%): credit ONLY the +60 delta
    const grownA: ParagraphMeta = { ...initialA, index: 1, wordCount: 160, expectedReadMs: 8_000 };
    const appendedB: ParagraphMeta = {
      index: 2,
      element: elB,
      wordCount: 80,
      expectedReadMs: 4_000,
      previewText: '段B',
      isCodeBlock: false,
    };
    progress.syncParagraphs([grownA, appendedB]);
    expect(progress.expectedUnreadMs([grownA])).toBe(3_000);
    expect(progress.advance([grownA], 'FOCUSED', 1_000)).toBe(60);
    expect(progress.advance([grownA], 'FOCUSED', 1_000)).toBe(0);
    expect(progress.advance([appendedB], 'FOCUSED', 1_000)).toBe(80);
  });
});
