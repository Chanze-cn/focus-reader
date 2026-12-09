import { describe, expect, it } from 'vitest';
import {
  buildReadingTrend,
  calculateAttentionStamina,
  comparePacerSessions,
  getDashboardPeriod,
  isInDateRange,
  percentChange,
  summarizeDailyAttention,
  summarizeOverview,
} from '@/core/analytics/reading-insights';
import { attentionSlice, dailyStat, readingSession } from '../../fixtures/reading-records';

describe('reading insights', () => {
  it('should use adjacent calendar periods and inclusive bounds for a finite range', () => {
    const { current, previous } = getDashboardPeriod(7, '2024-03-11');
    expect(current).toEqual({ startDateKey: '2024-03-05', endDateKey: '2024-03-11' });
    expect(previous).toEqual({ startDateKey: '2024-02-27', endDateKey: '2024-03-04' });
    expect(isInDateRange('2024-03-05', current)).toBe(true);
    expect(isInDateRange('2024-03-11', current)).toBe(true);
    expect(isInDateRange('2024-03-04', current)).toBe(false);
    expect(isInDateRange('2024-03-12', current)).toBe(false);

    const all = getDashboardPeriod('all', '2024-03-11');
    expect(all.previous).toBeNull();
    expect(isInDateRange('1995-01-01', all.current)).toBe(true);
  });

  it('should combine daily totals and use the median of valid daily effective speeds', () => {
    const metrics = summarizeOverview([
      dailyStat('2026-12-09', {
        medianEffectiveWpm: null,
        completedCount: 0,
        totalFocusedMs: 30_000,
        totalTabVisibleMs: 100_000,
        totalReadWords: 600,
        totalRegressions: 6,
      }),
      dailyStat('2026-12-07', { medianEffectiveWpm: 212 }),
      dailyStat('2026-12-06', { medianEffectiveWpm: 199 }),
    ]);
    expect(metrics).toEqual({
      focusedMs: 190_000,
      tabVisibleMs: 300_000,
      focusRate: 190 / 300,
      effectiveWpm: 205.5,
      regressionsPer1kWords: 10,
      readWords: 1_000,
      completedCount: 2,
      sessionCount: 3,
    });
    expect(summarizeOverview([])).toMatchObject({
      focusRate: null,
      effectiveWpm: null,
      regressionsPer1kWords: null,
      sessionCount: 0,
    });
    expect(percentChange(160, 200)).toBe(-20);
    expect(percentChange(220, 200)).toBe(10);
    expect(percentChange(200, 0)).toBeNull();
    expect(percentChange(null, 10)).toBeNull();
    expect(percentChange(10, null)).toBeNull();
  });

  it('should skip missing speeds and resist a single outlier in the period median', () => {
    const single = dailyStat('2026-12-05', { medianEffectiveWpm: 210 });
    const unsampled = dailyStat('2026-12-06', { medianEffectiveWpm: null });
    expect(summarizeOverview([unsampled]).effectiveWpm).toBeNull();
    expect(summarizeOverview([single, unsampled]).effectiveWpm).toBe(210);
    expect(
      summarizeOverview([
        dailyStat('2026-12-09', { medianEffectiveWpm: 1_000 }),
        single,
        unsampled,
        dailyStat('2026-12-07', { medianEffectiveWpm: 200 }),
      ]).effectiveWpm,
    ).toBe(210);
  });

  it('should average seven calendar days without inserting zero speed for unsampled days', () => {
    expect(buildReadingTrend([])).toEqual([]);
    const rows = buildReadingTrend([
      dailyStat('2026-12-08', { medianEffectiveWpm: 260 }),
      dailyStat('2026-12-01', { medianEffectiveWpm: 140 }),
      dailyStat('2026-12-07', {
        medianFocusedWpm: null,
        medianEffectiveWpm: null,
        totalReadWords: 0,
      }),
      dailyStat('2026-12-02', { medianEffectiveWpm: 200 }),
      dailyStat('2026-12-25', { medianEffectiveWpm: null, totalReadWords: 0 }),
    ]);
    expect(rows.map(({ averageEffectiveWpm }) => averageEffectiveWpm)).toEqual([
      140,
      170,
      170,
      230,
      null,
    ]);
    expect(rows.at(2)).toMatchObject({ focusedWpm: null, regressionsPer1kWords: null });
    expect(rows.at(3)).toMatchObject({
      focusedWpm: 210,
      effectiveWpm: 260,
      regressionsPer1kWords: 10,
    });
  });

  it('should sum actual states by local day and keep unsampled days absent', () => {
    expect(summarizeDailyAttention([])).toEqual([]);
    expect(
      summarizeDailyAttention([
        readingSession('one'),
        readingSession('two', { focusedMs: 20_000, stalledMs: 5_000 }),
        readingSession('older', { dateKey: '2026-12-08' }),
      ]),
    ).toEqual([
      {
        dateKey: '2026-12-09',
        focusedMs: 200_000,
        skimmingMs: 40_000,
        stalledMs: 45_000,
        distractedMs: 120_000,
      },
      {
        dateKey: '2026-12-08',
        focusedMs: 180_000,
        skimmingMs: 20_000,
        stalledMs: 40_000,
        distractedMs: 60_000,
      },
    ]);
  });

  it('should weight each bucket by session and measure only observed time', () => {
    const { buckets, fatigueMinute } = calculateAttentionStamina([
      attentionSlice('short', 0, 60_000),
      attentionSlice('long', 0, 120_000, 'SKIMMING'),
      attentionSlice('long', 120_000, 240_000),
      attentionSlice('long', 360_000, 600_000, 'DISTRACTED'),
      attentionSlice('long', 900_000, 960_000),
    ]);
    expect(buckets.map(({ focusRate }) => focusRate)).toEqual([2 / 3, 1 / 3, 0, 1]);
    expect(buckets.map(({ distractedRate }) => distractedRate)).toEqual([0, 1, 1, 0]);
    expect(buckets.map(({ sessionCount }) => sessionCount)).toEqual([2, 1, 1, 1]);
    expect(fatigueMinute).toBeNull();

    const empty = calculateAttentionStamina([]);
    expect(empty.fatigueMinute).toBeNull();
    expect(
      empty.buckets.every(
        ({ focusRate, distractedRate }) => focusRate === null && distractedRate === null,
      ),
    ).toBe(true);
  });

  it('should report the first rise in distraction from sufficiently sampled adjacent buckets', () => {
    const sessions = ['first', 'second', 'third'].flatMap((id) => [
      attentionSlice(id, 0, 180_000),
      attentionSlice(id, 180_000, 240_000, 'DISTRACTED'),
      attentionSlice(id, 240_000, 901_000),
    ]);
    const report = calculateAttentionStamina(sessions);
    expect(report.fatigueMinute).toBe(3);
    expect(report.buckets[1]).toMatchObject({
      startMinute: 3,
      endMinute: 8,
      sessionCount: 3,
      distractedRate: 1,
    });
    expect(
      calculateAttentionStamina([
        attentionSlice('first', 0, 480_000),
        ...['second', 'third'].map((id) => attentionSlice(id, 180_000, 480_000, 'DISTRACTED')),
      ]).fatigueMinute,
    ).toBeNull();
  });

  it('should normalize Pacer comparisons and recommend a pace within training limits', () => {
    const result = comparePacerSessions(
      [
        readingSession('trained', {
          isPacerUsed: true,
          readWords: 400,
          regressionCount: 0,
          effectiveWpm: 250,
        }),
        readingSession('ordinary', { readWords: 100, regressionCount: 1, effectiveWpm: 200 }),
        readingSession('no-speed', {
          readWords: 300,
          regressionCount: 3,
          focusedMs: 100_000,
          effectiveWpm: null,
        }),
      ],
      220,
      0.08,
    );
    expect(result).toMatchObject({
      trained: { sessionCount: 1, focusRate: 0.75, regressionsPer1kWords: 0, effectiveWpm: 250 },
      regular: {
        sessionCount: 2,
        focusRate: 280 / 480,
        regressionsPer1kWords: 10,
        effectiveWpm: 200,
      },
      difference: { regressionsPer1kWords: -10, effectiveWpm: 50 },
      recommendedTargetWpm: 238,
    });
    expect(result.difference.focusRate).toBeCloseTo(1 / 6);
    expect(comparePacerSessions([], 45, 0)).toMatchObject({
      recommendedTargetWpm: 80,
      trained: { sessionCount: 0, effectiveWpm: null },
      difference: { focusRate: null, regressionsPer1kWords: null, effectiveWpm: null },
    });
    expect(comparePacerSessions([readingSession('ordinary')], 900, 0.3).recommendedTargetWpm).toBe(
      800,
    );
  });
});
