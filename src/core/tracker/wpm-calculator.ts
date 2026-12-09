import { estimateReadingDurationMs } from '@/core/detector/word-counter';
import type { ComprehensionScore } from '@/types/domain';
import type { ReadingSession } from '@/types/storage';

const COMPREHENSION_FACTORS: Record<ComprehensionScore, number> = {
  1: 0.4,
  2: 0.6,
  3: 0.8,
  4: 0.95,
  5: 1,
};
const MIN_ACTIVE_READING_MS = 20_000;
const MIN_READ_WORDS = 60;
const MIN_FOCUSED_MS = 15_000;
const MIN_FOCUSED_READ_WORDS = 40;
export const BASELINE_SAMPLE_LIMIT = 10;

type ReadingCounters = Pick<
  ReadingSession,
  'focusedMs' | 'skimmingMs' | 'readWords' | 'focusedReadWords'
>;

function hasFocusedSample({ focusedMs, focusedReadWords }: ReadingCounters): boolean {
  return focusedMs >= MIN_FOCUSED_MS && focusedReadWords >= MIN_FOCUSED_READ_WORDS;
}

function hasValidSample(counters: ReadingCounters): boolean {
  return (
    counters.focusedMs + counters.skimmingMs >= MIN_ACTIVE_READING_MS &&
    counters.readWords >= MIN_READ_WORDS
  );
}

export function calculateReadingWpm(
  counters: ReadingCounters,
): Pick<ReadingSession, 'rawWpm' | 'focusedWpm'> {
  if (!hasValidSample(counters)) return { rawWpm: null, focusedWpm: null };
  const activeReadingMs = counters.focusedMs + counters.skimmingMs;
  const focusedWpm = hasFocusedSample(counters)
    ? Math.min(
        1_200,
        Math.max(40, Math.round((counters.focusedReadWords * 60_000) / counters.focusedMs)),
      )
    : null;
  return {
    rawWpm: Math.round((counters.readWords * 60_000) / activeReadingMs),
    focusedWpm,
  };
}

export function calculateEffectiveWpm(
  focusedWpm: number | null,
  score: ComprehensionScore | null,
): number | null {
  return focusedWpm === null
    ? null
    : Math.round(focusedWpm * (score === null ? 1 : COMPREHENSION_FACTORS[score]));
}

export function calculateWpmChangePercent(wpm: number, baselineWpm: number): number {
  return Math.round(((wpm - baselineWpm) / baselineWpm) * 100);
}

export function calculateRemainingEstimatedMs(
  totalWords: number,
  readWords: number,
  baselineWpm: number,
  currentWpm: number | null,
): number {
  return estimateReadingDurationMs(totalWords - readWords, currentWpm ?? baselineWpm);
}

type BaselineSample = ReadingCounters &
  Pick<ReadingSession, 'status' | 'startedAt' | 'focusedWpm' | 'comprehensionScore'>;

export function isBaselineSample(
  session: BaselineSample,
): session is BaselineSample & { focusedWpm: number } {
  return (
    session.status === 'COMPLETED' &&
    session.focusedWpm !== null &&
    hasValidSample(session) &&
    hasFocusedSample(session) &&
    (session.comprehensionScore === null || session.comprehensionScore >= 3)
  );
}

export function calculateBaselineWpm(oldWpm: number, sessions: readonly BaselineSample[]): number {
  const values = sessions
    .filter(isBaselineSample)
    .sort((first, second) => second.startedAt - first.startedAt)
    .slice(0, BASELINE_SAMPLE_LIMIT)
    .map(({ focusedWpm }) => focusedWpm)
    .sort((first, second) => first - second);
  const middle = Math.floor(values.length / 2);
  const upper = values[middle];
  if (upper === undefined) return oldWpm;
  const median = values.length % 2 ? upper : ((values[middle - 1] ?? upper) + upper) / 2;
  return Math.round(0.7 * oldWpm + 0.3 * median);
}
