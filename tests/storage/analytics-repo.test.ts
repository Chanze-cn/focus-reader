import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getDashboardPeriod } from '@/core/analytics/reading-insights';
import { db } from '@/storage/db';
import {
  getDailyAttention,
  getDiagnosticsReport,
  getOverviewReport,
} from '@/storage/repositories/analytics-repo';
import {
  deleteSession,
  getSessionDetail,
  listSessionDomains,
  listSessionPage,
} from '@/storage/repositories/session-repo';
import { getDailyStat, recomputeDailyStat } from '@/storage/repositories/stats-repo';
import {
  attentionSlice,
  dailyStat,
  READING_DATE,
  readingSession,
} from '../fixtures/reading-records';

beforeEach(async () => {
  await db.open();
});
afterEach(async () => {
  await db.delete();
});

describe('dashboard repositories', () => {
  const period = getDashboardPeriod(7, READING_DATE);
  const pageQuery = {
    range: period.current,
    domain: '',
    completion: 'all',
    pacer: 'all',
    after: null,
  } as const;

  it('should paginate by both time and primary key even with shifted history and equal timestamps', async () => {
    const sessions = Array.from({ length: 1_024 }, (_, index) =>
      readingSession(`record-${String(index).padStart(4, '0')}`),
    );
    await db.sessions.bulkAdd(sessions);
    const first = await listSessionPage(pageQuery);
    expect(first.sessions).toHaveLength(20);
    expect(first.sessions[0]?.id).toBe('record-1023');
    expect(first.next?.id).toBe('record-1004');
    await db.sessions.add(readingSession('newer'));
    const second = await listSessionPage({ ...pageQuery, after: first.next });
    expect(second.sessions.map(({ id }) => id)).toEqual(
      sessions
        .slice(984, 1_004)
        .reverse()
        .map(({ id }) => id),
    );
  });

  it('should combine the recorded date, domain, coverage and Pacer filters', async () => {
    const legacy = readingSession('legacy', { progressRatio: 0.4 });
    Reflect.deleteProperty(legacy, 'isPacerUsed');
    await db.sessions.bulkAdd([
      legacy,
      readingSession('trained', { isPacerUsed: true, progressRatio: 0.85 }),
      readingSession('flicker', { elapsedMs: 1_000, readWords: 0 }),
      readingSession('other-domain', { domain: 'other.example', isPacerUsed: true }),
      readingSession('older', { dateKey: '2026-12-02', isPacerUsed: true }),
    ]);
    expect(await listSessionDomains()).toEqual(['example.com', 'other.example']);
    await expect(
      listSessionPage({
        ...pageQuery,
        domain: 'example.com',
        completion: 'finished',
        pacer: 'used',
      }),
    ).resolves.toMatchObject({ sessions: [{ id: 'trained' }], next: null });
    await expect(
      listSessionPage({
        ...pageQuery,
        domain: 'example.com',
        completion: 'unfinished',
        pacer: 'unused',
      }),
    ).resolves.toMatchObject({ sessions: [{ id: 'legacy' }], next: null });
  });

  it('should read daily rows for overview, including eligible prior samples for the moving average', async () => {
    await db.dailyStats.bulkAdd([
      dailyStat('2026-11-20', { medianEffectiveWpm: 500 }),
      dailyStat('2026-12-02', { medianEffectiveWpm: 160 }),
      dailyStat('2026-12-03', { medianEffectiveWpm: 200 }),
      dailyStat('2026-12-10', { medianEffectiveWpm: 400 }),
    ]);
    const report = await getOverviewReport(period);
    expect(report.metrics).toMatchObject({ sessionCount: 1, effectiveWpm: 200 });
    expect(report.previousMetrics).toMatchObject({ sessionCount: 1, effectiveWpm: 160 });
    expect(report.trend).toMatchObject([{ dateKey: '2026-12-03', averageEffectiveWpm: 180 }]);
    const all = await getOverviewReport(getDashboardPeriod('all', READING_DATE));
    expect(all.metrics.sessionCount).toBe(3);
    expect(all.previousMetrics).toBeNull();
  });

  it('should limit diagnostic slices to the selected sessions and support a database with no history', async () => {
    const preferences = { baselineWpm: 220, pacerStepIncrementRatio: 0.08 };
    await expect(getDiagnosticsReport(period.current, preferences)).resolves.toMatchObject({
      sessionCount: 0,
    });
    await db.sessions.bulkAdd([
      readingSession('included', { isPacerUsed: true }),
      readingSession('older', { dateKey: '2026-12-01' }),
    ]);
    await db.attentionSlices.bulkAdd([
      attentionSlice('included', 0, 120_000),
      attentionSlice('older', 0, 180_000, 'DISTRACTED'),
    ]);
    await recomputeDailyStat(READING_DATE);
    expect(await getDailyAttention(period.current)).toMatchObject([
      { focusedMs: 180_000, distractedMs: 60_000 },
    ]);
    expect(await getDiagnosticsReport(period.current, preferences)).toMatchObject({
      sessionCount: 1,
      stamina: {
        buckets: [
          { sessionCount: 1, focusRate: 1, distractedRate: 0 },
          { sessionCount: 0 },
          { sessionCount: 0 },
          { sessionCount: 0 },
        ],
      },
      pacer: { trained: { sessionCount: 1 }, regular: { sessionCount: 0 } },
      trend: [{ dateKey: READING_DATE }],
    });
  });

  it('should return ordered detail and recompute the day without the deleted record', async () => {
    await db.sessions.bulkAdd([readingSession('one'), readingSession('two')]);
    await db.attentionSlices.bulkAdd([
      attentionSlice('one', 100_000, 180_000, 'STALLED'),
      attentionSlice('one', 0, 100_000),
    ]);
    await db.diagnosticEvents.bulkAdd(
      [30_000, 10_000].map((offsetMs) => ({
        sessionId: 'one',
        offsetMs,
        type: 'STALL',
        paragraphIndex: 0,
        paragraphPreview: '样例',
        durationMs: 800,
      })),
    );
    await recomputeDailyStat(READING_DATE);
    const detail = await getSessionDetail('one');
    expect(detail?.slices.map(({ startOffsetMs }) => startOffsetMs)).toEqual([0, 100_000]);
    expect(detail?.events.map(({ offsetMs }) => offsetMs)).toEqual([10_000, 30_000]);
    expect(await deleteSession('one')).toBe(true);
    expect(await getSessionDetail('one')).toBeNull();
    expect(await getDailyStat(READING_DATE)).toMatchObject({
      sessionCount: 1,
      totalReadWords: 225,
    });
    expect(await db.attentionSlices.count()).toBe(0);
    expect(await db.diagnosticEvents.count()).toBe(0);
  });
});
