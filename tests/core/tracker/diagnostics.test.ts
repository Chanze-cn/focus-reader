import { describe, expect, it } from 'vitest';
import { ReadingDiagnostics } from '@/core/tracker/diagnostics';

const first = { index: 1, expectedReadMs: 3_000, previewText: '一段简短的正文' };
const later = { index: 4, expectedReadMs: 9_000, previewText: '下面的段落' };

describe('ReadingDiagnostics', () => {
  it('should require a 140px retreat across a paragraph and 1500ms of dwell', () => {
    const tracker = new ReadingDiagnostics();
    expect(tracker.observeScroll(0, 800, later)).toBeNull();
    expect(tracker.observeScroll(1_000, 660, first)).toBeNull();
    expect(tracker.observeScroll(2_499, 660, first)).toBeNull();
    expect(tracker.observeScroll(2_500, 660, first)).toEqual({
      offsetMs: 2_500,
      type: 'REGRESSION',
      paragraphIndex: 1,
      paragraphPreview: null,
      durationMs: null,
    });
    expect(tracker.observeScroll(3_500, 660, first)).toBeNull();
    expect(tracker.regressionCount).toBe(1);
  });

  it.each([
    [661, first],
    [660, later],
  ])(
    'should ignore a retreat without enough distance or paragraph change at %i px',
    (position, paragraph) => {
      const tracker = new ReadingDiagnostics();
      tracker.observeScroll(0, 800, later);
      tracker.observeScroll(1_000, position, paragraph);
      expect(tracker.observeScroll(4_000, position, paragraph)).toBeNull();
      expect(tracker.regressionCount).toBe(0);
    },
  );

  it('should discard a rapid return to the page top instead of reporting a regression', () => {
    const tracker = new ReadingDiagnostics();
    tracker.observeScroll(0, 800, later);
    tracker.observeScroll(1_000, 660, first);
    tracker.observeScroll(2_000, 99, first);
    expect(tracker.observeScroll(4_000, 99, first)).toBeNull();
    expect(tracker.regressionCount).toBe(0);
  });

  it('should honor the cooldown and retain only regressions inside the 15s window', () => {
    const tracker = new ReadingDiagnostics();
    tracker.observeScroll(0, 800, later);
    tracker.observeScroll(1_000, 640, first);
    tracker.observeScroll(2_500, 640, first);
    tracker.observeScroll(3_000, 800, later);
    tracker.observeScroll(3_500, 650, first);
    expect(tracker.observeScroll(5_000, 650, first)).toBeNull();
    expect(tracker.observeScroll(5_500, 650, first)).toMatchObject({ type: 'REGRESSION' });
    expect(tracker.recentRegressionCount(5_500)).toBe(2);
    expect(tracker.recentRegressionCount(18_000)).toBe(1);
    expect(tracker.recentRegressionCount(21_000)).toBe(0);
  });

  it('should discard the pending retreat across a hidden or paused gap', () => {
    const tracker = new ReadingDiagnostics();
    tracker.observeScroll(0, 800, later);
    tracker.observeScroll(1_000, 600, first);
    tracker.resetMotion();
    expect(tracker.observeScroll(3_000, 600, first)).toBeNull();
    expect(tracker.observeScroll(4_000, 500, null)).toBeNull();
    expect(tracker.observeScroll(6_000, 500, first)).toBeNull();
  });

  it('should accumulate duration under one stall event for each qualifying paragraph', () => {
    const tracker = new ReadingDiagnostics();
    expect(tracker.observeDwell(15_000, 15_000, first, 'DISTRACTED')).toBeNull();
    expect(tracker.observeDwell(34_000, 19_000, first, 'FOCUSED')).toBeNull();
    expect(tracker.observeDwell(35_000, 1_000, first, 'STALLED')).toBeNull();
    expect(tracker.observeDwell(36_000, 1_000, first, 'STALLED')).toEqual({
      offsetMs: 36_000,
      type: 'STALL',
      paragraphIndex: first.index,
      paragraphPreview: first.previewText,
      durationMs: 1_000,
    });
    expect(tracker.observeDwell(38_000, 2_000, first, 'STALLED')).toMatchObject({
      offsetMs: 36_000,
      durationMs: 3_000,
    });
    expect(tracker.observeDwell(39_000, 1_000, null, 'STALLED')).toBeNull();
    expect(tracker.stallCount).toBe(1);
  });
});
