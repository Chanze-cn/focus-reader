import type { AttentionSlice, DailyStat, ReadingSession } from '@/types/storage';

export const READING_DATE = '2026-12-09';

export function readingSession(id: string, patch: Partial<ReadingSession> = {}): ReadingSession {
  const startedAt = new Date(2026, 11, 9, 12).getTime();
  return {
    id,
    url: 'https://example.com/article',
    domain: 'example.com',
    title: '本地阅读样例',
    dateKey: READING_DATE,
    startedAt,
    endedAt: startedAt + 300_000,
    status: 'COMPLETED',
    triggerMode: 'AUTO',
    totalWords: 250,
    cjkCharCount: 250,
    latinWordCount: 0,
    baselineWpmAtStart: 220,
    estimatedDurationMs: 68_182,
    elapsedMs: 300_000,
    tabVisibleMs: 240_000,
    focusedMs: 180_000,
    skimmingMs: 20_000,
    stalledMs: 40_000,
    distractedMs: 60_000,
    focusRate: 0.75,
    readWords: 225,
    focusedReadWords: 200,
    progressRatio: 0.9,
    maxScrollRatio: 1,
    rawWpm: 170,
    focusedWpm: 200,
    comprehensionScore: null,
    effectiveWpm: 200,
    regressionCount: 2,
    stallCount: 1,
    tabSwitchCount: 1,
    isPacerUsed: false,
    pacerTargetWpm: null,
    ...patch,
  };
}

export function dailyStat(dateKey: string, patch: Partial<DailyStat> = {}): DailyStat {
  return {
    dateKey,
    sessionCount: 1,
    completedCount: 1,
    totalReadWords: 200,
    totalTabVisibleMs: 100_000,
    totalFocusedMs: 80_000,
    avgFocusRate: 0.8,
    medianFocusedWpm: 210,
    medianEffectiveWpm: 200,
    totalRegressions: 2,
    regressionsPer1kWords: 10,
    pacerSessionCount: 0,
    ...patch,
  };
}

export function attentionSlice(
  sessionId: string,
  startOffsetMs: number,
  endOffsetMs: number,
  state: AttentionSlice['state'] = 'FOCUSED',
): AttentionSlice {
  return { sessionId, startOffsetMs, endOffsetMs, state, wordsReadDelta: 50 };
}
