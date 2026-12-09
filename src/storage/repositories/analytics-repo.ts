import {
  buildReadingTrend,
  calculateAttentionStamina,
  comparePacerSessions,
  isInDateRange,
  summarizeDailyAttention,
  summarizeOverview,
  type AttentionStamina,
  type DailyAttention,
  type DashboardPeriod,
  type DateRange,
  type OverviewMetrics,
  type PacerComparison,
  type ReadingTrendDay,
} from '@/core/analytics/reading-insights';
import { db } from '@/storage/db';
import type { ReadingSession, UserSettings } from '@/types/storage';
import { isFlickerSession, listDailyStats } from './stats-repo';

export interface OverviewReport {
  metrics: OverviewMetrics;
  previousMetrics: OverviewMetrics | null;
  trend: ReadingTrendDay[];
}

export async function getOverviewReport({
  current,
  previous,
}: DashboardPeriod): Promise<OverviewReport> {
  const days = await listDailyStats(previous?.startDateKey ?? '', current.endDateKey);
  const currentDays = days.filter(({ dateKey }) => isInDateRange(dateKey, current));
  const previousDays = previous
    ? days.filter(({ dateKey }) => isInDateRange(dateKey, previous))
    : [];
  return {
    metrics: summarizeOverview(currentDays),
    previousMetrics: previousDays.length ? summarizeOverview(previousDays) : null,
    trend: buildReadingTrend(days).filter(({ dateKey }) => isInDateRange(dateKey, current)),
  };
}

function listRecordedSessions(range: DateRange): Promise<ReadingSession[]> {
  return db.sessions
    .where('dateKey')
    .between(range.startDateKey ?? '', range.endDateKey, true, true)
    .filter((session) => !isFlickerSession(session))
    .toArray();
}

export async function getDailyAttention(range: DateRange): Promise<DailyAttention[]> {
  return summarizeDailyAttention(await listRecordedSessions(range));
}

export interface DiagnosticsReport {
  sessionCount: number;
  trend: ReadingTrendDay[];
  stamina: AttentionStamina;
  pacer: PacerComparison;
}

export function getDiagnosticsReport(
  range: DateRange,
  {
    baselineWpm,
    pacerStepIncrementRatio,
  }: Pick<UserSettings, 'baselineWpm' | 'pacerStepIncrementRatio'>,
): Promise<DiagnosticsReport> {
  return db.transaction('r', db.sessions, db.attentionSlices, db.dailyStats, async () => {
    const [sessions, days] = await Promise.all([
      listRecordedSessions(range),
      listDailyStats(range.startDateKey ?? '', range.endDateKey),
    ]);
    const slices = await db.attentionSlices
      .where('sessionId')
      .anyOf(sessions.map(({ id }) => id))
      .toArray();
    return {
      sessionCount: sessions.length,
      trend: buildReadingTrend(days),
      stamina: calculateAttentionStamina(slices),
      pacer: comparePacerSessions(sessions, baselineWpm, pacerStepIncrementRatio),
    };
  });
}
