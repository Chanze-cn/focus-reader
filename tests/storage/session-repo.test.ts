import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/storage/db';
import {
  appendDiagnosticEvents,
  appendOrMergeSlices,
  createSession,
  deleteSession,
  getSession,
  listAttentionSlices,
  listDiagnosticEvents,
  listSessionsByDate,
  updateSession,
} from '@/storage/repositories/session-repo';
import {
  getDailyStat,
  getTodaySummary,
  listDailyStats,
  recomputeDailyStat,
} from '@/storage/repositories/stats-repo';
import type { AttentionSliceInput, DiagnosticEventInput, ReadingSession } from '@/types/storage';

const DATE_KEY = '2026-12-09';

function makeSession(id: string, overrides: Partial<ReadingSession> = {}): ReadingSession {
  return {
    id,
    dateKey: DATE_KEY,
    url: 'https://example.com/article?utm_source=example&section=intro#reading',
    title: '阅读样例',
    domain: 'example.com',
    startedAt: new Date(2026, 11, 9, 12).getTime(),
    endedAt: null,
    status: 'ACTIVE',
    triggerMode: 'AUTO',
    totalWords: 200,
    cjkCharCount: 100,
    latinWordCount: 100,
    baselineWpmAtStart: 220,
    estimatedDurationMs: 54_545,
    elapsedMs: 0,
    tabVisibleMs: 0,
    focusedMs: 0,
    skimmingMs: 0,
    stalledMs: 0,
    distractedMs: 0,
    focusRate: 0,
    readWords: 0,
    focusedReadWords: 0,
    progressRatio: 0,
    maxScrollRatio: 0,
    rawWpm: null,
    focusedWpm: null,
    comprehensionScore: null,
    effectiveWpm: null,
    regressionCount: 0,
    stallCount: 0,
    tabSwitchCount: 0,
    isPacerUsed: false,
    pacerTargetWpm: null,
    ...overrides,
  };
}

function slice(
  start: number,
  end: number,
  state: AttentionSliceInput['state'] = 'FOCUSED',
): AttentionSliceInput {
  return { startOffsetMs: start, endOffsetMs: end, state, wordsReadDelta: 8 };
}

beforeEach(async () => {
  await db.open();
});
afterEach(async () => {
  await db.delete();
});

describe('FocusReaderDB v1', () => {
  it('should declare the four table and index contracts', () => {
    expect(db.name).toBe('FocusReaderDB');
    expect(db.verno).toBe(1);
    expect(
      Object.fromEntries(
        db.tables.map(({ name, schema }) => [
          name,
          [schema.primKey.src, ...schema.indexes.map((index) => index.src)].join(', '),
        ]),
      ),
    ).toEqual({
      sessions: 'id, url, domain, status, startedAt, dateKey, isPacerUsed',
      attentionSlices: '++id, sessionId, [sessionId+startOffsetMs], state',
      diagnosticEvents: '++id, sessionId, type, [sessionId+type]',
      dailyStats: 'dateKey',
    });
  });
});

describe('session repository', () => {
  it('should create and update a session with a normalized URL', async () => {
    await expect(createSession(makeSession('session'))).resolves.toBe('session');
    await expect(getSession('session')).resolves.toMatchObject({
      id: 'session',
      url: 'https://example.com/article?section=intro',
    });
    await expect(updateSession('session', { status: 'PAUSED', url: undefined })).resolves.toBe(
      true,
    );
    await expect(updateSession('missing', { status: 'PAUSED' })).resolves.toBe(false);
    await expect(listSessionsByDate(DATE_KEY)).resolves.toMatchObject([
      { status: 'PAUSED', url: 'https://example.com/article?section=intro' },
    ]);
    await updateSession('session', { url: 'https://example.com/next?fbclid=1' });
    await expect(getSession('session')).resolves.toMatchObject({ url: 'https://example.com/next' });
  });

  it('should merge adjacent states across batches and ignore replayed intervals', async () => {
    await createSession(makeSession('session'));
    await createSession(makeSession('other'));
    await appendOrMergeSlices('other', [slice(0, 10_000)]);
    await appendOrMergeSlices('session', [slice(0, 1_000)]);
    const next = [
      slice(1_000, 2_000),
      slice(2_000, 3_000, 'STALLED'),
      slice(4_000, 5_000, 'STALLED'),
    ];
    await appendOrMergeSlices('session', next);
    await appendOrMergeSlices('session', next);

    const merged = await listAttentionSlices('session');
    expect(merged).toHaveLength(3);
    expect(merged).toMatchObject([
      { startOffsetMs: 0, endOffsetMs: 2_000, state: 'FOCUSED', wordsReadDelta: 16 },
      { startOffsetMs: 2_000, endOffsetMs: 3_000, state: 'STALLED', wordsReadDelta: 8 },
      { startOffsetMs: 4_000, endOffsetMs: 5_000, state: 'STALLED', wordsReadDelta: 8 },
    ]);
    await expect(listAttentionSlices('other')).resolves.toMatchObject([{ endOffsetMs: 10_000 }]);
  });

  it('should roll back the full batch on conflicting or invalid slices', async () => {
    await createSession(makeSession('session'));
    await appendOrMergeSlices('session', [slice(0, 1_000)]);
    await expect(appendOrMergeSlices('session', [slice(500, 1_500)])).rejects.toThrow(
      'timeline order',
    );
    await expect(
      appendOrMergeSlices('session', [slice(1_000, 2_000), slice(2_000, 2_000)]),
    ).rejects.toThrow('Invalid attention slice');
    await expect(appendOrMergeSlices('missing', [slice(0, 1_000)])).rejects.toThrow(
      'does not exist',
    );
    await expect(listAttentionSlices('session')).resolves.toMatchObject([
      { endOffsetMs: 1_000, wordsReadDelta: 8 },
    ]);
  });

  it('should deduplicate diagnostics and remove all dependent data when a session is deleted', async () => {
    await createSession(makeSession('session', { elapsedMs: 6_000, readWords: 30 }));
    const event: DiagnosticEventInput = {
      offsetMs: 2_000,
      type: 'REGRESSION',
      paragraphIndex: 1,
      paragraphPreview: null,
      durationMs: null,
    };
    await appendDiagnosticEvents('session', [event, event]);
    await appendDiagnosticEvents('session', [event]);
    await expect(listDiagnosticEvents('session')).resolves.toMatchObject([
      { ...event, sessionId: 'session' },
    ]);
    await appendOrMergeSlices('session', [slice(0, 1_000)]);
    await recomputeDailyStat(DATE_KEY);
    await expect(getDailyStat(DATE_KEY)).resolves.toMatchObject({ sessionCount: 1 });

    await expect(deleteSession('session')).resolves.toBe(true);
    await expect(deleteSession('session')).resolves.toBe(false);
    await expect(getSession('session')).resolves.toBeUndefined();
    await expect(listAttentionSlices('session')).resolves.toEqual([]);
    await expect(listDiagnosticEvents('session')).resolves.toEqual([]);
    await expect(getDailyStat(DATE_KEY)).resolves.toBeUndefined();
  });
});

describe('daily stats repository', () => {
  it('should recompute weighted focus and keep mean and median reading speeds distinct', async () => {
    await createSession(
      makeSession('one', {
        elapsedMs: 35_000,
        focusedMs: 30_000,
        tabVisibleMs: 35_000,
        readWords: 180,
        progressRatio: 0.9,
        focusedWpm: 150,
        effectiveWpm: 120,
        regressionCount: 2,
        isPacerUsed: true,
      }),
    );
    await createSession(
      makeSession('two', {
        elapsedMs: 25_000,
        focusedMs: 20_000,
        tabVisibleMs: 25_000,
        readWords: 100,
        progressRatio: 0.5,
        focusedWpm: 175,
        effectiveWpm: 140,
      }),
    );
    await createSession(
      makeSession('three', {
        elapsedMs: 40_000,
        focusedMs: 24_000,
        tabVisibleMs: 40_000,
        readWords: 160,
        progressRatio: 0.8,
        focusedWpm: 400,
        effectiveWpm: 400,
        regressionCount: 1,
      }),
    );
    await createSession(
      makeSession('short', { elapsedMs: 4_999, readWords: 19, regressionCount: 5 }),
    );
    await createSession(
      makeSession('other-day', { dateKey: '2026-12-10', elapsedMs: 5_000, readWords: 20 }),
    );

    const stat = await recomputeDailyStat(DATE_KEY);
    expect(stat).toEqual({
      dateKey: DATE_KEY,
      sessionCount: 3,
      completedCount: 1,
      totalReadWords: 440,
      totalTabVisibleMs: 100_000,
      totalFocusedMs: 74_000,
      avgFocusRate: 0.74,
      medianFocusedWpm: 175,
      medianEffectiveWpm: 140,
      avgEffectiveWpm: 220,
      totalRegressions: 3,
      regressionsPer1kWords: 3_000 / 440,
      pacerSessionCount: 1,
    });
    await expect(recomputeDailyStat(DATE_KEY)).resolves.toEqual(stat);
    await expect(listDailyStats(DATE_KEY, DATE_KEY)).resolves.toEqual([stat]);
    await expect(getTodaySummary(DATE_KEY)).resolves.toEqual({
      dateKey: DATE_KEY,
      totalFocusedMs: 74_000,
      totalReadWords: 440,
      avgFocusRate: 0.74,
      avgEffectiveWpm: 220,
    });

    const { avgEffectiveWpm, ...legacyStat } = stat;
    await db.dailyStats.put(legacyStat);
    await expect(getTodaySummary(DATE_KEY)).resolves.toMatchObject({
      totalFocusedMs: legacyStat.totalFocusedMs,
      totalReadWords: legacyStat.totalReadWords,
      avgEffectiveWpm,
    });
    await expect(recomputeDailyStat('2026-12-10')).resolves.toMatchObject({
      sessionCount: 1,
      medianFocusedWpm: null,
      medianEffectiveWpm: null,
    });
  });
});
