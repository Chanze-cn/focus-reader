import Dexie from 'dexie';
import { MAX_PACER_WPM, MIN_PACER_WPM } from '@/core/pacer/pacer-engine';
import {
  BASELINE_SAMPLE_LIMIT,
  calculateBaselineWpm,
  calculateEffectiveWpm,
  calculateReadingWpm,
  isBaselineSample,
} from '@/core/tracker/wpm-calculator';
import {
  appendDiagnosticEvents,
  appendOrMergeSlices,
  createSession,
  deleteSession,
  getSession,
  listAttentionSlices,
  listDiagnosticEvents,
  listRecentSessions,
  updateSession,
  withSessionWrite,
} from '@/storage/repositories/session-repo';
import { isFlickerSession, recomputeDailyStat } from '@/storage/repositories/stats-repo';
import {
  adaptBaselineWpm,
  DEFAULT_USER_SETTINGS,
  getHistoryResetAt,
  getSettings,
} from '@/storage/settings-store';
import { ATTENTION_STATES, type ComprehensionScore } from '@/types/domain';
import type {
  BgResponse,
  MessageResult,
  SessionEndPayload,
  SessionHeartbeatPayload,
  SessionStartPayload,
} from '@/types/messaging';
import type { AttentionSliceInput, DiagnosticEventInput, ReadingSession } from '@/types/storage';
import { toDateKey } from '@/utils/date';
import { isRecord } from '@/utils/is-record';
import { createLogger } from '@/utils/logger';

type TrackingMessageType =
  'SESSION_START' | 'SESSION_HEARTBEAT' | 'SESSION_SUBMIT_RATING' | 'SESSION_END';
type TrackingResponse = MessageResult<BgResponse<TrackingMessageType>>;
const logger = createLogger('Tracking');
const COUNTER_KEYS = [
  'elapsedMs',
  'tabVisibleMs',
  'focusedMs',
  'skimmingMs',
  'stalledMs',
  'distractedMs',
  'readWords',
  'progressRatio',
  'maxScrollRatio',
  'regressionCount',
  'stallCount',
] as const;

function nonnegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isWebUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !URL.canParse(value)) return false;
  const url = new URL(value);
  return (url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password;
}

function isSessionStart(payload: unknown): payload is SessionStartPayload {
  if (!isRecord(payload)) return false;
  return (
    typeof payload.sessionId === 'string' &&
    payload.sessionId.length > 0 &&
    isWebUrl(payload.url) &&
    typeof payload.title === 'string' &&
    typeof payload.domain === 'string' &&
    [
      payload.totalWords,
      payload.cjkCharCount,
      payload.latinWordCount,
      payload.estimatedDurationMs,
    ].every(nonnegative) &&
    (payload.triggerMode === 'AUTO' ||
      payload.triggerMode === 'MANUAL' ||
      payload.triggerMode === 'WHITELIST') &&
    typeof payload.isPacerUsed === 'boolean' &&
    (payload.startedAt === undefined ||
      (nonnegative(payload.startedAt) && payload.startedAt <= 8.64e15)) &&
    (payload.baselineWpmAtStart === undefined ||
      (nonnegative(payload.baselineWpmAtStart) && payload.baselineWpmAtStart >= 1))
  );
}

function isSlice(value: unknown): value is AttentionSliceInput {
  return (
    isRecord(value) &&
    nonnegative(value.startOffsetMs) &&
    nonnegative(value.endOffsetMs) &&
    value.endOffsetMs > value.startOffsetMs &&
    nonnegative(value.wordsReadDelta) &&
    ATTENTION_STATES.some((state) => state === value.state)
  );
}

function isDiagnostic(value: unknown): value is DiagnosticEventInput {
  return (
    isRecord(value) &&
    nonnegative(value.offsetMs) &&
    (value.type === 'REGRESSION' || value.type === 'STALL' || value.type === 'TAB_SWITCH') &&
    (value.paragraphIndex === null ||
      (nonnegative(value.paragraphIndex) && Number.isInteger(value.paragraphIndex))) &&
    (value.paragraphPreview === null ||
      (typeof value.paragraphPreview === 'string' &&
        Array.from(value.paragraphPreview).length <= 49)) &&
    (value.durationMs === null || nonnegative(value.durationMs))
  );
}

function isHeartbeat(payload: unknown): payload is SessionHeartbeatPayload {
  if (!isRecord(payload) || !isRecord(payload.counters)) return false;
  const counters = payload.counters;
  return (
    typeof payload.sessionId === 'string' &&
    payload.sessionId.length > 0 &&
    COUNTER_KEYS.every((key) => nonnegative(counters[key])) &&
    (counters.focusedReadWords === undefined || nonnegative(counters.focusedReadWords)) &&
    (counters.tabSwitchCount === undefined || nonnegative(counters.tabSwitchCount)) &&
    (payload.pacerTargetWpm === undefined ||
      (typeof payload.pacerTargetWpm === 'number' &&
        Number.isInteger(payload.pacerTargetWpm) &&
        payload.pacerTargetWpm >= MIN_PACER_WPM &&
        payload.pacerTargetWpm <= MAX_PACER_WPM)) &&
    (payload.status === undefined || payload.status === 'ACTIVE' || payload.status === 'PAUSED') &&
    Array.isArray(payload.newSlices) &&
    payload.newSlices.every(isSlice) &&
    Array.isArray(payload.newDiagnostics) &&
    payload.newDiagnostics.every(isDiagnostic) &&
    (payload.sessionStart === undefined ||
      (isSessionStart(payload.sessionStart) &&
        payload.sessionStart.sessionId === payload.sessionId))
  );
}

function isScore(value: unknown): value is ComprehensionScore {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5;
}

function newSession(
  payload: SessionStartPayload,
  defaultBaseline: number,
  startFallback = Date.now(),
): ReadingSession {
  const startedAt = payload.startedAt ?? startFallback;
  return {
    id: payload.sessionId,
    url: payload.url,
    title: payload.title,
    domain: new URL(payload.url).hostname,
    dateKey: toDateKey(startedAt),
    startedAt,
    endedAt: null,
    status: 'ACTIVE',
    triggerMode: payload.triggerMode,
    totalWords: payload.totalWords,
    cjkCharCount: payload.cjkCharCount,
    latinWordCount: payload.latinWordCount,
    baselineWpmAtStart: payload.baselineWpmAtStart ?? defaultBaseline,
    estimatedDurationMs: payload.estimatedDurationMs,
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
    isPacerUsed: payload.isPacerUsed,
    pacerTargetWpm: null,
  };
}

function trackingResetAt(): Promise<number> {
  return Dexie.waitFor(getHistoryResetAt());
}

function predatesHistoryReset(startedAt: number, resetAt: number): boolean {
  return resetAt > 0 && startedAt <= resetAt;
}

async function startSession(
  payload: SessionStartPayload,
): Promise<BgResponse<'SESSION_START'> | null> {
  const settings = payload.baselineWpmAtStart === undefined ? await getSettings() : undefined;
  const session = await withSessionWrite(async () => {
    const existing = await getSession(payload.sessionId);
    const started =
      existing ?? newSession(payload, settings?.baselineWpm ?? DEFAULT_USER_SETTINGS.baselineWpm);
    if (predatesHistoryReset(started.startedAt, await trackingResetAt())) return null;
    if (!existing) await createSession(started);
    return started;
  });
  if (!session) return null;
  return { baselineWpm: session.baselineWpmAtStart, settings: settings ?? (await getSettings()) };
}

// The caller owns the single transaction covering session counters, slices, events, and the daily row.
async function applyHeartbeat(
  payload: SessionHeartbeatPayload,
  resetAt: number,
): Promise<ReadingSession | undefined> {
  const { sessionId, counters, sessionStart } = payload;
  let previous = await getSession(sessionId);
  const startedAt =
    sessionStart?.startedAt ?? previous?.startedAt ?? Date.now() - counters.elapsedMs;
  if (predatesHistoryReset(startedAt, resetAt)) return undefined;
  if (!previous) {
    if (!sessionStart) throw new Error('Session metadata is required to recover a missing session');
    // A late retry of a discarded flicker has no meaningful session to restore.
    if (isFlickerSession(counters)) return undefined;
    previous = newSession(
      sessionStart,
      DEFAULT_USER_SETTINGS.baselineWpm,
      Date.now() - counters.elapsedMs,
    );
    await createSession(previous);
  }
  if (previous.status === 'COMPLETED' || counters.elapsedMs < previous.elapsedMs) return previous;

  await appendOrMergeSlices(
    sessionId,
    payload.newSlices.map(({ startOffsetMs, endOffsetMs, state, wordsReadDelta }) => ({
      startOffsetMs,
      endOffsetMs,
      state,
      wordsReadDelta,
    })),
  );
  await appendDiagnosticEvents(
    sessionId,
    payload.newDiagnostics.map(
      ({ offsetMs, type, paragraphIndex, paragraphPreview, durationMs }) => ({
        offsetMs,
        type,
        paragraphIndex,
        paragraphPreview,
        durationMs,
      }),
    ),
  );
  const readWords = Math.min(previous.totalWords, counters.readWords);
  const focusedReadWords = Math.min(
    readWords,
    counters.focusedReadWords ??
      (await listAttentionSlices(sessionId)).reduce(
        (sum, slice) => sum + (slice.state === 'FOCUSED' ? slice.wordsReadDelta : 0),
        0,
      ),
  );
  const tabSwitchCount =
    counters.tabSwitchCount ??
    (await listDiagnosticEvents(sessionId)).filter(({ type }) => type === 'TAB_SWITCH').length;
  const { rawWpm, focusedWpm } = calculateReadingWpm({ ...counters, readWords, focusedReadWords });
  const update: Partial<ReadingSession> = {
    status: payload.status ?? previous.status,
    endedAt: previous.startedAt + counters.elapsedMs,
    elapsedMs: counters.elapsedMs,
    tabVisibleMs: counters.tabVisibleMs,
    focusedMs: counters.focusedMs,
    skimmingMs: counters.skimmingMs,
    stalledMs: counters.stalledMs,
    distractedMs: counters.distractedMs,
    focusRate:
      Math.round(Math.min(1, counters.focusedMs / Math.max(counters.tabVisibleMs, 1)) * 10_000) /
      10_000,
    readWords,
    focusedReadWords,
    progressRatio: readWords / Math.max(previous.totalWords, 1),
    maxScrollRatio: Math.min(1, counters.maxScrollRatio),
    rawWpm,
    focusedWpm,
    effectiveWpm: calculateEffectiveWpm(focusedWpm, previous.comprehensionScore),
    regressionCount: counters.regressionCount,
    stallCount: counters.stallCount,
    tabSwitchCount,
    ...(payload.pacerTargetWpm !== undefined && {
      isPacerUsed: true,
      pacerTargetWpm: payload.pacerTargetWpm,
    }),
  };
  await updateSession(sessionId, update);
  return { ...previous, ...update };
}

function persistHeartbeat(payload: SessionHeartbeatPayload): Promise<ReadingSession | undefined> {
  return withSessionWrite(async () => {
    const session = await applyHeartbeat(payload, await trackingResetAt());
    if (session && session.status !== 'COMPLETED') await recomputeDailyStat(session.dateKey);
    return session;
  });
}

async function updateBaseline(resetAt: number): Promise<void> {
  try {
    const recent = await listRecentSessions(BASELINE_SAMPLE_LIMIT, isBaselineSample);
    await adaptBaselineWpm((oldWpm) => calculateBaselineWpm(oldWpm, recent), resetAt);
  } catch {
    logger.warn('Could not update the adaptive reading baseline');
  }
}

async function rateSession(
  sessionId: string,
  comprehensionScore: ComprehensionScore,
  heartbeat?: SessionHeartbeatPayload,
): Promise<number | null> {
  const { effectiveWpm, baselineChanged, resetAt } = await withSessionWrite(async () => {
    const resetAt = await trackingResetAt();
    const session = heartbeat
      ? await applyHeartbeat(heartbeat, resetAt)
      : await getSession(sessionId);
    if (!session) throw new Error('Reading session does not exist');
    const effectiveWpm = calculateEffectiveWpm(session.focusedWpm, comprehensionScore);
    const changed = session.comprehensionScore !== comprehensionScore;
    if (changed) await updateSession(sessionId, { comprehensionScore, effectiveWpm });
    if (changed || heartbeat) await recomputeDailyStat(session.dateKey);
    return {
      effectiveWpm,
      resetAt,
      baselineChanged:
        isBaselineSample(session) !== isBaselineSample({ ...session, comprehensionScore }),
    };
  });
  if (baselineChanged) await updateBaseline(resetAt);
  return effectiveWpm;
}

async function endSession(payload: SessionEndPayload): Promise<void> {
  const completed = await withSessionWrite(async () => {
    const previous = await getSession(payload.sessionId);
    if (previous?.status === 'COMPLETED') return undefined;
    const final = payload.finalHeartbeat;
    const resetAt = await trackingResetAt();
    if (!final && previous && predatesHistoryReset(previous.startedAt, resetAt)) return undefined;
    const session =
      final && (previous || final.sessionStart)
        ? await applyHeartbeat({ ...final, sessionId: payload.sessionId }, resetAt)
        : previous;
    if (!session) return undefined;
    if (isFlickerSession(session)) {
      await deleteSession(session.id);
      return undefined;
    }
    const endedAt = session.endedAt ?? session.startedAt + session.elapsedMs;
    await updateSession(session.id, { status: 'COMPLETED', endedAt });
    await recomputeDailyStat(session.dateKey);
    return { session: { ...session, status: 'COMPLETED' as const, endedAt }, resetAt };
  });
  if (completed && isBaselineSample(completed.session)) await updateBaseline(completed.resetAt);
}

function setBadge(sender: chrome.runtime.MessageSender, text: string): void {
  const tabId = sender.tab?.id;
  if (tabId !== undefined && chrome.action) {
    void chrome.action.setBadgeText({ tabId, text }).catch(() => undefined);
  }
}

export async function handleTrackingMessage(
  type: TrackingMessageType,
  payload: Record<string, unknown>,
  sender: chrome.runtime.MessageSender,
): Promise<TrackingResponse> {
  switch (type) {
    case 'SESSION_START': {
      if (!isSessionStart(payload)) break;
      const data = await startSession(payload);
      if (!data) return { ok: false, error: '该会话已随阅读历史重置' };
      setBadge(sender, '0%');
      return { ok: true, data };
    }
    case 'SESSION_HEARTBEAT': {
      if (!isHeartbeat(payload)) break;
      const session = await persistHeartbeat(payload);
      if (!session) return { ok: false, error: '阅读会话尚未落盘，等待下次心跳' };
      if (session.status === 'ACTIVE')
        setBadge(sender, `${Math.round(session.progressRatio * 100)}%`);
      if (session.status === 'PAUSED') setBadge(sender, '');
      return { ok: true, data: null };
    }
    case 'SESSION_SUBMIT_RATING': {
      const { sessionId, comprehensionScore, heartbeat: pending } = payload;
      if (typeof sessionId !== 'string' || !sessionId || !isScore(comprehensionScore)) break;
      let heartbeat: SessionHeartbeatPayload | undefined;
      if (pending !== undefined) {
        if (!isRecord(pending)) break;
        const candidate = { ...pending, sessionId };
        if (!isHeartbeat(candidate)) break;
        heartbeat = candidate;
      }
      return {
        ok: true,
        data: { effectiveWpm: await rateSession(sessionId, comprehensionScore, heartbeat) },
      };
    }
    case 'SESSION_END': {
      const { sessionId, finalHeartbeat } = payload;
      if (typeof sessionId !== 'string' || !sessionId) break;
      if (finalHeartbeat === undefined) {
        await endSession({ sessionId });
      } else if (isRecord(finalHeartbeat)) {
        const final = { ...finalHeartbeat, sessionId };
        if (!isHeartbeat(final)) break;
        await endSession({ sessionId, finalHeartbeat: final });
      } else {
        break;
      }
      setBadge(sender, '');
      return { ok: true, data: null };
    }
  }
  return { ok: false, error: '阅读会话消息负载无效' };
}
