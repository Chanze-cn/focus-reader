import Dexie from 'dexie';
import { isInDateRange, type DateRange } from '@/core/analytics/reading-insights';
import {
  BASELINE_SAMPLE_LIMIT,
  calculateBaselineWpm,
  calculateEffectiveWpm,
  calculateReadingWpm,
  isBaselineSample,
} from '@/core/tracker/wpm-calculator';
import { db } from '@/storage/db';
import { adaptBaselineWpm, getHistoryResetAt } from '@/storage/settings-store';
import type {
  AttentionSlice,
  AttentionSliceInput,
  DiagnosticEvent,
  DiagnosticEventInput,
  ReadingSession,
} from '@/types/storage';
import { createLogger } from '@/utils/logger';
import { normalizeArticleUrl } from '@/utils/url';
import { isFlickerSession, recomputeDailyStat } from './stats-repo';

export function createSession(session: ReadingSession): Promise<string> {
  return db.sessions.add({ ...session, url: normalizeArticleUrl(session.url) });
}

export function getSession(id: string): Promise<ReadingSession | undefined> {
  return db.sessions.get(id);
}

export function listSessionsByDate(dateKey: string): Promise<ReadingSession[]> {
  return db.sessions.where('dateKey').equals(dateKey).sortBy('startedAt');
}

export interface SessionPageQuery {
  range: DateRange;
  domain: string;
  completion: 'all' | 'finished' | 'unfinished';
  pacer: 'all' | 'used' | 'unused';
  after: SessionCursor | null;
}

export type SessionCursor = Pick<ReadingSession, 'id' | 'startedAt'>;

export interface SessionPage {
  sessions: ReadingSession[];
  next: SessionCursor | null;
}

const SESSION_PAGE_SIZE = 20;

export async function listSessionPage(query: SessionPageQuery): Promise<SessionPage> {
  const { after, range, domain, completion, pacer } = query;
  const ordered = after
    ? db.sessions.where('startedAt').belowOrEqual(after.startedAt)
    : db.sessions.orderBy('startedAt');
  const rows = await ordered
    .reverse()
    .filter((session) => {
      if (after && session.startedAt === after.startedAt && session.id >= after.id) return false;
      if (isFlickerSession(session) || !isInDateRange(session.dateKey, range)) return false;
      if (domain && session.domain !== domain) return false;
      const finished = session.progressRatio >= 0.85;
      const trained = session.isPacerUsed === true;
      return (
        (completion === 'all' || finished === (completion === 'finished')) &&
        (pacer === 'all' || trained === (pacer === 'used'))
      );
    })
    .limit(SESSION_PAGE_SIZE + 1)
    .toArray();

  const sessions = rows.slice(0, SESSION_PAGE_SIZE);
  const tail = sessions.at(-1);
  return {
    sessions,
    next:
      rows.length > SESSION_PAGE_SIZE && tail ? { id: tail.id, startedAt: tail.startedAt } : null,
  };
}

export async function listSessionDomains(): Promise<string[]> {
  return (await db.sessions.orderBy('domain').uniqueKeys()).filter(
    (domain): domain is string => typeof domain === 'string' && domain.length > 0,
  );
}

export interface SessionDetail {
  session: ReadingSession;
  slices: AttentionSlice[];
  events: DiagnosticEvent[];
}

export function getSessionDetail(id: string): Promise<SessionDetail | null> {
  return db.transaction('r', db.sessions, db.attentionSlices, db.diagnosticEvents, async () => {
    const session = await getSession(id);
    if (!session) return null;
    const [slices, events] = await Promise.all([listAttentionSlices(id), listDiagnosticEvents(id)]);
    return { session, slices, events };
  });
}

export function withSessionWrite<T>(write: () => Promise<T>): Promise<T> {
  return db.transaction(
    'rw',
    db.sessions,
    db.attentionSlices,
    db.diagnosticEvents,
    db.dailyStats,
    write,
  );
}

export function listRecentSessions(
  limit: number,
  eligible: (session: ReadingSession) => boolean,
): Promise<ReadingSession[]> {
  return db.sessions.orderBy('startedAt').reverse().filter(eligible).limit(limit).toArray();
}

export async function updateSession(
  id: string,
  patch: Partial<Omit<ReadingSession, 'id'>>,
): Promise<boolean> {
  const changes = { ...patch };
  for (const key of Object.keys(changes) as (keyof typeof changes)[]) {
    if (changes[key] === undefined) delete changes[key];
  }
  if (changes.url !== undefined) changes.url = normalizeArticleUrl(changes.url);
  return (await db.sessions.update(id, changes)) === 1;
}

export async function deleteSession(
  id: string,
  { completedOnly = false }: { completedOnly?: boolean } = {},
): Promise<boolean> {
  return withSessionWrite(async () => {
    const session = await db.sessions.get(id);
    if (!session || (completedOnly && session.status !== 'COMPLETED')) return false;

    await removeSessionData(id);
    await recomputeDailyStat(session.dateKey);
    return true;
  });
}

async function removeSessionData(id: string): Promise<void> {
  await db.attentionSlices.where('sessionId').equals(id).delete();
  await db.diagnosticEvents.where('sessionId').equals(id).delete();
  await db.sessions.delete(id);
}

export async function updateAdaptiveBaseline(resetAt: number): Promise<void> {
  try {
    const recent = await listRecentSessions(BASELINE_SAMPLE_LIMIT, isBaselineSample);
    await adaptBaselineWpm((oldWpm) => calculateBaselineWpm(oldWpm, recent), resetAt);
  } catch {
    createLogger('Tracking').warn('Could not update the adaptive reading baseline');
  }
}

// The caller owns the session write transaction and recomputes affected daily rows.
export async function settleOpenSession(session: ReadingSession): Promise<ReadingSession | null> {
  if (isFlickerSession(session)) {
    await removeSessionData(session.id);
    return null;
  }

  const { rawWpm, focusedWpm } = calculateReadingWpm(session);
  const patch = {
    status: 'COMPLETED' as const,
    endedAt: session.endedAt ?? session.startedAt + session.elapsedMs,
    rawWpm,
    focusedWpm,
    effectiveWpm: calculateEffectiveWpm(focusedWpm, session.comprehensionScore),
  };
  await updateSession(session.id, patch);
  return { ...session, ...patch };
}

export const STALE_SESSION_THRESHOLD_MS = 30 * 60_000;

export function isStaleSession(
  session: Pick<ReadingSession, 'startedAt' | 'endedAt'>,
  nowMs = Date.now(),
  staleThresholdMs = STALE_SESSION_THRESHOLD_MS,
): boolean {
  return nowMs - (session.endedAt ?? session.startedAt) >= staleThresholdMs;
}

export interface StaleReconcileResult {
  completedIds: string[];
  deletedIds: string[];
  affectedDateKeys: string[];
}

export async function reconcileStaleActiveSessions(
  nowMs = Date.now(),
  staleThresholdMs = STALE_SESSION_THRESHOLD_MS,
  activeSessionIds: ReadonlySet<string> = new Set(),
): Promise<StaleReconcileResult> {
  const { result, hasBaselineSample, resetAt } = await withSessionWrite(async () => {
    const resetAt = await Dexie.waitFor(getHistoryResetAt());
    const stale = await db.sessions
      .where('status')
      .anyOf('ACTIVE', 'PAUSED')
      .filter(
        (session) =>
          !activeSessionIds.has(session.id) && isStaleSession(session, nowMs, staleThresholdMs),
      )
      .toArray();
    const completedIds: string[] = [];
    const deletedIds: string[] = [];
    const dates = new Set<string>();
    let hasBaselineSample = false;
    for (const session of stale) {
      const completed = await settleOpenSession(session);
      if (completed) {
        completedIds.push(session.id);
        hasBaselineSample ||= isBaselineSample(completed);
      } else {
        deletedIds.push(session.id);
      }
      dates.add(session.dateKey);
    }
    const affectedDateKeys = [...dates];
    await Promise.all(affectedDateKeys.map(recomputeDailyStat));
    return { result: { completedIds, deletedIds, affectedDateKeys }, hasBaselineSample, resetAt };
  });
  if (hasBaselineSample) await updateAdaptiveBaseline(resetAt);
  return result;
}

export function listAttentionSlices(sessionId: string): Promise<AttentionSlice[]> {
  return db.attentionSlices.where('sessionId').equals(sessionId).sortBy('startOffsetMs');
}

export async function appendOrMergeSlices(
  sessionId: string,
  slices: readonly AttentionSliceInput[],
): Promise<void> {
  if (!slices.length) return;
  const ordered = [...slices].sort((a, b) => a.startOffsetMs - b.startOffsetMs);

  await db.transaction('rw', db.sessions, db.attentionSlices, async () => {
    await assertSessionExists(sessionId);
    const slicesThrough = (offset: number) =>
      db.attentionSlices
        .where('[sessionId+startOffsetMs]')
        .between([sessionId, 0], [sessionId, offset], true, true);
    let tail = await slicesThrough(Infinity).last();

    for (const slice of ordered) {
      if (
        ![slice.startOffsetMs, slice.endOffsetMs, slice.wordsReadDelta].every(Number.isFinite) ||
        slice.startOffsetMs < 0 ||
        slice.endOffsetMs <= slice.startOffsetMs ||
        slice.wordsReadDelta < 0
      ) {
        throw new RangeError('Invalid attention slice');
      }
      if (tail && slice.startOffsetMs < tail.endOffsetMs) {
        const stored = await slicesThrough(slice.startOffsetMs).last();
        if (stored?.state === slice.state && stored.endOffsetMs >= slice.endOffsetMs) continue;
        throw new RangeError('Attention slices must be appended in timeline order');
      }

      if (tail?.state === slice.state && tail.endOffsetMs === slice.startOffsetMs) {
        tail = {
          ...tail,
          endOffsetMs: slice.endOffsetMs,
          wordsReadDelta: tail.wordsReadDelta + slice.wordsReadDelta,
        };
        await db.attentionSlices.put(tail);
      } else {
        const record = { ...slice, sessionId };
        tail = { ...record, id: await db.attentionSlices.add(record) };
      }
    }
  });
}

export function listDiagnosticEvents(sessionId: string): Promise<DiagnosticEvent[]> {
  return db.diagnosticEvents.where('sessionId').equals(sessionId).sortBy('offsetMs');
}

export async function appendDiagnosticEvents(
  sessionId: string,
  events: readonly DiagnosticEventInput[],
): Promise<void> {
  if (!events.length) return;
  await db.transaction('rw', db.sessions, db.diagnosticEvents, async () => {
    await assertSessionExists(sessionId);
    const identity = (event: DiagnosticEventInput): string =>
      `${event.type}:${event.offsetMs}:${event.paragraphIndex}`;
    const stored = new Map(
      (await listDiagnosticEvents(sessionId)).map((event) => [identity(event), event]),
    );
    const changed = new Map<string, DiagnosticEvent>();
    for (const event of events) {
      const key = identity(event);
      const previous = changed.get(key) ?? stored.get(key);
      if (!previous) {
        changed.set(key, { ...event, sessionId });
      } else if (event.durationMs !== null && event.durationMs > (previous.durationMs ?? -1)) {
        changed.set(key, { ...previous, durationMs: event.durationMs });
      }
    }
    await db.diagnosticEvents.bulkPut([...changed.values()]);
  });
}

async function assertSessionExists(sessionId: string): Promise<void> {
  if (!(await db.sessions.get(sessionId))) throw new Error('Reading session does not exist');
}
