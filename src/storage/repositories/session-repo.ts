import { db } from '@/storage/db';
import type {
  AttentionSlice,
  AttentionSliceInput,
  DiagnosticEvent,
  DiagnosticEventInput,
  ReadingSession,
} from '@/types/storage';
import { normalizeArticleUrl } from '@/utils/url';
import { recomputeDailyStat } from './stats-repo';

export function createSession(session: ReadingSession): Promise<string> {
  return db.sessions.add({ ...session, url: normalizeArticleUrl(session.url) });
}

export function getSession(id: string): Promise<ReadingSession | undefined> {
  return db.sessions.get(id);
}

export function listSessionsByDate(dateKey: string): Promise<ReadingSession[]> {
  return db.sessions.where('dateKey').equals(dateKey).sortBy('startedAt');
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

export async function deleteSession(id: string): Promise<boolean> {
  return withSessionWrite(async () => {
    const session = await db.sessions.get(id);
    if (!session) return false;

    await db.attentionSlices.where('sessionId').equals(id).delete();
    await db.diagnosticEvents.where('sessionId').equals(id).delete();
    await db.sessions.delete(id);
    await recomputeDailyStat(session.dateKey);
    return true;
  });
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
