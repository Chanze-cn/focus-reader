import { db } from '@/storage/db';
import type { DailyStat, ReadingSession, TodaySummary } from '@/types/storage';
import { toDateKey } from '@/utils/date';

type CurrentDailyStat = DailyStat & Pick<TodaySummary, 'avgEffectiveWpm'>;

function median(values: number[]): number | null {
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  const upper = values[middle];
  if (upper === undefined) return null;
  return values.length % 2 === 0 ? ((values[middle - 1] ?? upper) + upper) / 2 : upper;
}

function summarizeSessions(dateKey: string, sessions: ReadingSession[]): CurrentDailyStat {
  const dailyStat: CurrentDailyStat = {
    dateKey,
    sessionCount: 0,
    completedCount: 0,
    totalReadWords: 0,
    totalTabVisibleMs: 0,
    totalFocusedMs: 0,
    avgFocusRate: 0,
    medianFocusedWpm: null,
    medianEffectiveWpm: null,
    avgEffectiveWpm: null,
    totalRegressions: 0,
    regressionsPer1kWords: 0,
    pacerSessionCount: 0,
  };
  const focusedSpeeds: number[] = [];
  const effectiveSpeeds: number[] = [];

  for (const session of sessions) {
    if (isFlickerSession(session)) continue;
    dailyStat.sessionCount += 1;
    dailyStat.completedCount += Number(session.progressRatio >= 0.85);
    dailyStat.totalReadWords += session.readWords;
    dailyStat.totalTabVisibleMs += session.tabVisibleMs;
    dailyStat.totalFocusedMs += session.focusedMs;
    dailyStat.totalRegressions += session.regressionCount;
    dailyStat.pacerSessionCount += Number(session.isPacerUsed === true);
    if (session.focusedWpm !== null) focusedSpeeds.push(session.focusedWpm);
    if (session.effectiveWpm !== null) effectiveSpeeds.push(session.effectiveWpm);
  }

  const focusRate = dailyStat.totalFocusedMs / Math.max(dailyStat.totalTabVisibleMs, 1);
  dailyStat.avgFocusRate = Math.round(Math.min(focusRate, 1) * 10_000) / 10_000;
  if (dailyStat.totalReadWords > 0) {
    dailyStat.regressionsPer1kWords =
      (dailyStat.totalRegressions * 1_000) / dailyStat.totalReadWords;
  }
  dailyStat.medianFocusedWpm = median(focusedSpeeds);
  dailyStat.medianEffectiveWpm = median(effectiveSpeeds);

  const speedTotal = effectiveSpeeds.reduce((sum, speed) => sum + speed, 0);
  dailyStat.avgEffectiveWpm = effectiveSpeeds.length
    ? Math.round(speedTotal / effectiveSpeeds.length)
    : null;
  return dailyStat;
}

async function summarizeDay(dateKey: string): Promise<CurrentDailyStat> {
  return summarizeSessions(dateKey, await db.sessions.where('dateKey').equals(dateKey).toArray());
}

export async function rebuildAllDailyStats(): Promise<void> {
  await db.transaction('rw', db.sessions, db.dailyStats, async () => {
    const byDay = new Map<string, ReadingSession[]>();
    await db.sessions.each((session) => {
      const sessions = byDay.get(session.dateKey);
      if (sessions) sessions.push(session);
      else byDay.set(session.dateKey, [session]);
    });
    const dailyStats = Array.from(byDay, ([dateKey, sessions]) =>
      summarizeSessions(dateKey, sessions),
    ).filter(({ sessionCount }) => sessionCount > 0);
    await db.dailyStats.clear();
    await db.dailyStats.bulkAdd(dailyStats);
  });
}

export function isFlickerSession(
  session: Pick<ReadingSession, 'elapsedMs' | 'readWords'>,
): boolean {
  return session.elapsedMs < 5_000 && session.readWords < 20;
}

export async function recomputeDailyStat(dateKey: string): Promise<DailyStat> {
  return db.transaction('rw', db.sessions, db.dailyStats, async () => {
    const dailyStat = await summarizeDay(dateKey);
    if (dailyStat.sessionCount) {
      await db.dailyStats.put(dailyStat);
    } else {
      await db.dailyStats.delete(dateKey);
    }
    return dailyStat;
  });
}

export function getDailyStat(dateKey: string): Promise<DailyStat | undefined> {
  return db.dailyStats.get(dateKey);
}

export function listDailyStats(startDateKey: string, endDateKey: string): Promise<DailyStat[]> {
  return db.dailyStats.where('dateKey').between(startDateKey, endDateKey, true, true).toArray();
}

export async function getTodaySummary(dateKey: string = toDateKey()): Promise<TodaySummary> {
  return db.transaction('r', db.dailyStats, db.sessions, async () => {
    const stored = await getDailyStat(dateKey);
    const current = stored?.avgEffectiveWpm !== undefined ? stored : await summarizeDay(dateKey);
    const { totalFocusedMs, totalReadWords, avgFocusRate } = stored ?? current;
    return {
      dateKey,
      totalFocusedMs,
      totalReadWords,
      avgFocusRate,
      avgEffectiveWpm: current.avgEffectiveWpm ?? null,
    };
  });
}
