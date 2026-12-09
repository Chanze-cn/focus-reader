import { describe, expect, it } from 'vitest';
import {
  calculateBaselineWpm,
  calculateEffectiveWpm,
  calculateReadingWpm,
  calculateRemainingEstimatedMs,
} from '@/core/tracker/wpm-calculator';
import type { ComprehensionScore } from '@/types/domain';

describe('reading speed', () => {
  const counters = { focusedMs: 15_000, skimmingMs: 5_000, readWords: 80, focusedReadWords: 50 };

  it('should require 20 seconds of reading and at least 60 read words', () => {
    expect(calculateReadingWpm({ ...counters, skimmingMs: 4_999 })).toEqual({
      rawWpm: null,
      focusedWpm: null,
    });
    expect(calculateReadingWpm({ ...counters, readWords: 59 })).toEqual({
      rawWpm: null,
      focusedWpm: null,
    });
    expect(calculateReadingWpm(counters)).toEqual({ rawWpm: 240, focusedWpm: 200 });
  });

  it('requires 15 focused seconds and 40 focused words before clamping focused WPM', () => {
    expect(
      calculateReadingWpm({ ...counters, focusedMs: 14_999, skimmingMs: 5_001 }).focusedWpm,
    ).toBeNull();
    expect(calculateReadingWpm({ ...counters, focusedReadWords: 39 }).focusedWpm).toBeNull();
    expect(calculateReadingWpm({ ...counters, focusedReadWords: 40 }).focusedWpm).toBe(160);
    expect(
      calculateReadingWpm({
        ...counters,
        focusedMs: 0,
        skimmingMs: 25_000,
        readWords: 200,
        focusedReadWords: 0,
      }),
    ).toEqual({ rawWpm: 480, focusedWpm: null });
    expect(
      calculateReadingWpm({ ...counters, readWords: 1_200, focusedReadWords: 1_200 }).focusedWpm,
    ).toBe(1_200);
    expect(
      calculateReadingWpm({ ...counters, focusedMs: 90_000, focusedReadWords: 40 }).focusedWpm,
    ).toBe(40);
  });

  it.each<[ComprehensionScore | null, number]>([
    [1, 80],
    [2, 120],
    [3, 160],
    [4, 190],
    [5, 200],
    [null, 200],
  ])('should calculate the effective WPM for score %s', (score, expected) => {
    expect(calculateEffectiveWpm(200, score)).toBe(expected);
    expect(calculateEffectiveWpm(null, score)).toBeNull();
  });

  it('should estimate remaining time from current WPM or the starting baseline', () => {
    expect(calculateRemainingEstimatedMs(400, 200, 200, null)).toBe(60_000);
    expect(calculateRemainingEstimatedMs(400, 200, 200, 300)).toBeCloseTo(40_000);
    expect(calculateRemainingEstimatedMs(400, 400, 200, 300)).toBe(0);
  });
});

describe('adaptive baseline', () => {
  const completed = {
    status: 'COMPLETED' as const,
    comprehensionScore: null,
    focusedMs: 60_000,
    skimmingMs: 0,
    readWords: 200,
    focusedReadWords: 200,
    focusedWpm: 200,
    startedAt: 1,
  };

  it('should select the ten most recent valid completed sessions and smooth the median', () => {
    const records = Array.from({ length: 10 }, (_, index) => ({
      ...completed,
      focusedWpm: 190 - index * 10,
      startedAt: 20 - index,
    }));
    const ineligible = [
      { ...completed, startedAt: 50, comprehensionScore: 2 as const, focusedWpm: 900 },
      { ...completed, startedAt: 49, status: 'ACTIVE' as const, focusedWpm: 900 },
      { ...completed, startedAt: 48, focusedWpm: null },
      { ...completed, startedAt: 47, readWords: 59, focusedWpm: 900 },
      {
        ...completed,
        startedAt: 46,
        skimmingMs: 25_000,
        focusedMs: 0,
        focusedReadWords: 0,
        focusedWpm: 40,
      },
    ];
    expect(
      calculateBaselineWpm(220, [
        { ...completed, focusedWpm: 1_000, startedAt: 1 },
        ...records.reverse(),
        ...ineligible,
      ]),
    ).toBe(198);
    expect(calculateBaselineWpm(220, ineligible)).toBe(220);
    expect(calculateBaselineWpm(220, [{ ...completed, comprehensionScore: 3 }])).toBe(214);
  });
});
