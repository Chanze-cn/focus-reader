import type { AttentionSlice, DailyStat, ReadingSession } from '@/types/storage';
import { toDateKey } from '@/utils/date';

const DAY_MS = 86_400_000;
const FATIGUE_MIN_SESSIONS = 3;
const FATIGUE_INCREASE = 0.15;

export type DashboardRange = 7 | 30 | 90 | 'all';

export interface DateRange {
  startDateKey?: string;
  endDateKey: string;
}

export interface DashboardPeriod {
  current: DateRange;
  previous: DateRange | null;
}

export function getDashboardPeriod(
  range: DashboardRange,
  today: string = toDateKey(),
): DashboardPeriod {
  if (range === 'all') return { current: { endDateKey: today }, previous: null };
  return {
    current: { startDateKey: shiftDateKey(today, 1 - range), endDateKey: today },
    previous: {
      startDateKey: shiftDateKey(today, 1 - 2 * range),
      endDateKey: shiftDateKey(today, -range),
    },
  };
}

// ISO date keys represent calendar days independently of daylight saving offsets.
export function calendarDay(dateKey: string): number {
  return Date.parse(dateKey) / DAY_MS;
}

export function shiftDateKey(dateKey: string, days: number): string {
  return new Date((calendarDay(dateKey) + days) * DAY_MS).toISOString().slice(0, 10);
}

export function isInDateRange(dateKey: string, { startDateKey, endDateKey }: DateRange): boolean {
  return dateKey <= endDateKey && (startDateKey === undefined || dateKey >= startDateKey);
}

export interface OverviewMetrics {
  focusedMs: number;
  tabVisibleMs: number;
  focusRate: number | null;
  effectiveWpm: number | null;
  regressionsPer1kWords: number | null;
  readWords: number;
  completedCount: number;
  sessionCount: number;
}

function readingRatios(
  focusedMs: number,
  tabVisibleMs: number,
  regressions: number,
  readWords: number,
): Pick<OverviewMetrics, 'focusRate' | 'regressionsPer1kWords'> {
  return {
    focusRate: tabVisibleMs > 0 ? Math.min(1, focusedMs / tabVisibleMs) : null,
    regressionsPer1kWords: readWords > 0 ? (1_000 * regressions) / readWords : null,
  };
}

export function summarizeOverview(days: readonly DailyStat[]): OverviewMetrics {
  let focusedMs = 0;
  let tabVisibleMs = 0;
  let readWords = 0;
  let completedCount = 0;
  let sessionCount = 0;
  let regressions = 0;
  let effectiveWpm: number | null = null;
  let latestSpeedDay = '';
  for (const day of days) {
    focusedMs += day.totalFocusedMs;
    tabVisibleMs += day.totalTabVisibleMs;
    readWords += day.totalReadWords;
    completedCount += day.completedCount;
    sessionCount += day.sessionCount;
    regressions += day.totalRegressions;
    if (day.dateKey > latestSpeedDay && day.medianEffectiveWpm !== null) {
      effectiveWpm = day.medianEffectiveWpm;
      latestSpeedDay = day.dateKey;
    }
  }
  return {
    focusedMs,
    tabVisibleMs,
    ...readingRatios(focusedMs, tabVisibleMs, regressions, readWords),
    effectiveWpm,
    readWords,
    completedCount,
    sessionCount,
  };
}

export function percentChange(current: number | null, previous: number | null): number | null {
  return current === null || previous === null || previous <= 0
    ? null
    : Math.round((100 * (current - previous)) / previous);
}

export interface ReadingTrendDay {
  dateKey: string;
  focusedWpm: number | null;
  effectiveWpm: number | null;
  averageEffectiveWpm: number | null;
  regressionsPer1kWords: number | null;
}

export function buildReadingTrend(days: readonly DailyStat[]): ReadingTrendDay[] {
  const ordered = [...days].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const window: { day: number; speed: number }[] = [];
  let total = 0;
  return ordered.map((row) => {
    const day = calendarDay(row.dateKey);
    while (window[0] && window[0].day < day - 6) {
      total -= window.shift()!.speed;
    }
    if (row.medianEffectiveWpm !== null) {
      window.push({ day, speed: row.medianEffectiveWpm });
      total += row.medianEffectiveWpm;
    }
    return {
      dateKey: row.dateKey,
      focusedWpm: row.medianFocusedWpm,
      effectiveWpm: row.medianEffectiveWpm,
      averageEffectiveWpm: window.length ? total / window.length : null,
      regressionsPer1kWords: row.totalReadWords > 0 ? row.regressionsPer1kWords : null,
    };
  });
}

export interface DailyAttention {
  dateKey: string;
  focusedMs: number;
  skimmingMs: number;
  stalledMs: number;
  distractedMs: number;
}

export function summarizeDailyAttention(sessions: readonly ReadingSession[]): DailyAttention[] {
  const days = new Map<string, DailyAttention>();
  for (const { dateKey, focusedMs, skimmingMs, stalledMs, distractedMs } of sessions) {
    const day = days.get(dateKey) ?? {
      dateKey,
      focusedMs: 0,
      skimmingMs: 0,
      stalledMs: 0,
      distractedMs: 0,
    };
    day.focusedMs += focusedMs;
    day.skimmingMs += skimmingMs;
    day.stalledMs += stalledMs;
    day.distractedMs += distractedMs;
    days.set(dateKey, day);
  }
  return [...days.values()];
}

const STAMINA_BOUNDS = [0, 3, 8, 15, Infinity];

export interface StaminaBucket {
  startMinute: number;
  endMinute: number;
  sessionCount: number;
  focusRate: number | null;
  distractedRate: number | null;
}

export interface AttentionStamina {
  buckets: StaminaBucket[];
  fatigueMinute: number | null;
}

export function calculateAttentionStamina(slices: readonly AttentionSlice[]): AttentionStamina {
  const bounds = STAMINA_BOUNDS.slice(0, -1).map((startMinute, index) => ({
    startMinute,
    endMinute: STAMINA_BOUNDS[index + 1]!,
    sessions: new Map<string, { observedMs: number; focusedMs: number; distracted: boolean }>(),
  }));

  for (const { sessionId, state, startOffsetMs, endOffsetMs } of slices) {
    for (const { startMinute, endMinute, sessions } of bounds) {
      const overlap =
        Math.min(endOffsetMs, endMinute * 60_000) - Math.max(startOffsetMs, startMinute * 60_000);
      if (overlap <= 0) continue;
      const observed = sessions.get(sessionId) ?? {
        observedMs: 0,
        focusedMs: 0,
        distracted: false,
      };
      observed.observedMs += overlap;
      if (state === 'FOCUSED') observed.focusedMs += overlap;
      if (state === 'DISTRACTED') observed.distracted = true;
      sessions.set(sessionId, observed);
    }
  }

  const buckets = bounds.map(({ startMinute, endMinute, sessions }) => {
    let focusRateSum = 0;
    let distractedCount = 0;
    for (const { focusedMs, observedMs, distracted } of sessions.values()) {
      focusRateSum += focusedMs / observedMs;
      distractedCount += Number(distracted);
    }
    return {
      startMinute,
      endMinute,
      sessionCount: sessions.size,
      focusRate: sessions.size ? focusRateSum / sessions.size : null,
      distractedRate: sessions.size ? distractedCount / sessions.size : null,
    };
  });

  const fatigue = buckets.find((bucket, index) => {
    const previous = buckets[index - 1];
    return (
      bucket.sessionCount >= FATIGUE_MIN_SESSIONS &&
      (previous?.sessionCount ?? 0) >= FATIGUE_MIN_SESSIONS &&
      (bucket.distractedRate ?? 0) - (previous?.distractedRate ?? 0) >= FATIGUE_INCREASE
    );
  });
  return { buckets, fatigueMinute: fatigue?.startMinute ?? null };
}

export interface ReadingGroup {
  sessionCount: number;
  focusRate: number | null;
  regressionsPer1kWords: number | null;
  effectiveWpm: number | null;
}

function summarizeGroup(sessions: readonly ReadingSession[]): ReadingGroup {
  let focusedMs = 0;
  let tabVisibleMs = 0;
  let regressions = 0;
  let readWords = 0;
  let speedSum = 0;
  let speedCount = 0;
  for (const session of sessions) {
    focusedMs += session.focusedMs;
    tabVisibleMs += session.tabVisibleMs;
    regressions += session.regressionCount;
    readWords += session.readWords;
    if (session.effectiveWpm !== null) {
      speedSum += session.effectiveWpm;
      speedCount += 1;
    }
  }
  return {
    sessionCount: sessions.length,
    ...readingRatios(focusedMs, tabVisibleMs, regressions, readWords),
    effectiveWpm: speedCount ? Math.round(speedSum / speedCount) : null,
  };
}

export interface PacerComparison {
  trained: ReadingGroup;
  regular: ReadingGroup;
  difference: Omit<ReadingGroup, 'sessionCount'>;
  recommendedTargetWpm: number;
}

export function comparePacerSessions(
  sessions: readonly ReadingSession[],
  baselineWpm: number,
  incrementRatio: number,
): PacerComparison {
  const trained: ReadingSession[] = [];
  const regular: ReadingSession[] = [];
  for (const session of sessions) {
    (session.isPacerUsed === true ? trained : regular).push(session);
  }
  const pacer = summarizeGroup(trained);
  const unpaced = summarizeGroup(regular);
  const difference = (value: number | null, comparison: number | null): number | null =>
    value === null || comparison === null ? null : value - comparison;
  return {
    trained: pacer,
    regular: unpaced,
    difference: {
      focusRate: difference(pacer.focusRate, unpaced.focusRate),
      regressionsPer1kWords: difference(pacer.regressionsPer1kWords, unpaced.regressionsPer1kWords),
      effectiveWpm: difference(pacer.effectiveWpm, unpaced.effectiveWpm),
    },
    recommendedTargetWpm: Math.min(
      800,
      Math.max(80, Math.round(baselineWpm * (1 + incrementRatio))),
    ),
  };
}
