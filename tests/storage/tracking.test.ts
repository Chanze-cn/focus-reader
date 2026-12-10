import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendToBackground } from '@/messaging/bus';
import { registerBackgroundHandlers } from '@/messaging/handlers';
import { registerTrackingLifecycle, trackTabMessage } from '@/messaging/tracking-lifecycle';
import { clearReadingHistory } from '@/storage/backup-service';
import { db } from '@/storage/db';
import {
  getSession,
  listAttentionSlices,
  listDiagnosticEvents,
  reconcileStaleActiveSessions,
} from '@/storage/repositories/session-repo';
import { getDailyStat } from '@/storage/repositories/stats-repo';
import { getSettings } from '@/storage/settings-store';
import type { SessionHeartbeatPayload, SessionStartPayload } from '@/types/messaging';
import { toDateKey } from '@/utils/date';

const start: SessionStartPayload = {
  sessionId: 'tracked',
  startedAt: new Date('2026-12-09T12:00:00').getTime(),
  baselineWpmAtStart: 220,
  url: 'https://reading.test/post?utm_campaign=local#section',
  title: 'Article',
  domain: 'reading.test',
  totalWords: 200,
  cjkCharCount: 0,
  latinWordCount: 200,
  estimatedDurationMs: 54_545,
  triggerMode: 'AUTO',
  isPacerUsed: false,
};
const day = toDateKey(start.startedAt);
const heartbeat: SessionHeartbeatPayload = {
  sessionId: start.sessionId,
  sessionStart: start,
  status: 'ACTIVE',
  counters: {
    elapsedMs: 24_000,
    tabVisibleMs: 24_000,
    focusedMs: 24_000,
    distractedMs: 0,
    skimmingMs: 0,
    stalledMs: 0,
    readWords: 80,
    focusedReadWords: 80,
    progressRatio: 0.4,
    maxScrollRatio: 0.7,
    regressionCount: 0,
    stallCount: 0,
    tabSwitchCount: 0,
  },
  newSlices: [{ startOffsetMs: 0, endOffsetMs: 24_000, state: 'FOCUSED', wordsReadDelta: 80 }],
  newDiagnostics: [],
};
let unregister: () => void;

beforeEach(async () => {
  await db.open();
  unregister = registerBackgroundHandlers();
});

afterEach(async () => {
  unregister();
  await db.delete();
  vi.restoreAllMocks();
});

async function pulse(payload: SessionHeartbeatPayload) {
  return sendToBackground({ type: 'SESSION_HEARTBEAT', payload });
}

describe('background reading sessions', () => {
  it('settles the persisted tab session on close and ignores a competing final message', async () => {
    const tab = await chrome.tabs.create({ url: start.url });
    const values = new Map<string, string>();
    const onRemoved = vi.fn<(listener: (tabId: number) => void) => void>();
    const onStartup = vi.fn<(listener: () => void) => void>();
    const onInstalled = vi.fn<(listener: () => void) => void>();
    vi.stubGlobal('chrome', {
      ...chrome,
      runtime: {
        ...chrome.runtime,
        onStartup: { addListener: onStartup },
        onInstalled: { addListener: onInstalled },
      },
      tabs: { ...chrome.tabs, onRemoved: { addListener: onRemoved } },
      storage: {
        ...chrome.storage,
        session: {
          get: async (key: string) => ({ [key]: values.get(key) }),
          set: async (patch: Record<string, string>) => {
            for (const [key, value] of Object.entries(patch)) values.set(key, value);
          },
          remove: async (key: string) => {
            values.delete(key);
          },
        },
      },
    });
    registerTrackingLifecycle();
    expect(onStartup).toHaveBeenCalledOnce();
    expect(onInstalled).toHaveBeenCalledOnce();
    const sender = { id: chrome.runtime.id, tab };
    const persist = trackTabMessage('SESSION_HEARTBEAT', { ...heartbeat }, sender);
    // Queue the browser event while the heartbeat transaction is still pending.
    onRemoved.mock.calls[0]![0](tab.id!);
    expect((await persist).ok).toBe(true);
    expect(
      await trackTabMessage('SESSION_END', { sessionId: start.sessionId }, sender),
    ).toMatchObject({ ok: true });
    expect(await getSession(start.sessionId)).toMatchObject({
      status: 'COMPLETED',
      endedAt: start.startedAt! + heartbeat.counters.elapsedMs,
      focusedWpm: 200,
    });
    expect(await getDailyStat(day)).toMatchObject({ sessionCount: 1, medianFocusedWpm: 200 });
    expect((await getSettings()).baselineWpm).toBe(214);
    expect(values.size).toBe(0);

    const flicker = { ...start, sessionId: 'closed-flicker' };
    expect((await trackTabMessage('SESSION_START', { ...flicker }, sender)).ok).toBe(true);
    onRemoved.mock.calls[0]![0](tab.id!);
    await sendToBackground({ type: 'RECONCILE_STALE_SESSIONS', payload: {} });
    expect(await getSession(flicker.sessionId)).toBeUndefined();
  });

  it('settles stale active and paused sessions on dashboard entry while protecting open tabs', async () => {
    const expired = Date.now() - 30 * 60_000;
    const stale = { ...start, startedAt: expired - heartbeat.counters.elapsedMs };
    const live = { ...stale, sessionId: 'open-tab' };
    const fresh = { ...start, sessionId: 'recent-heartbeat', startedAt: Date.now() - 12_000 };
    const flicker = { ...stale, sessionId: 'stale-flicker' };
    const tab = await chrome.tabs.create({ url: live.url });

    const payloadFor = (metadata: SessionStartPayload) => ({
      ...heartbeat,
      sessionId: metadata.sessionId,
      sessionStart: metadata,
      status: 'PAUSED' as const,
    });
    expect((await pulse(payloadFor(stale))).ok).toBe(true);
    expect((await pulse(payloadFor(fresh))).ok).toBe(true);
    expect((await sendToBackground({ type: 'SESSION_START', payload: flicker })).ok).toBe(true);
    expect((await trackTabMessage('SESSION_HEARTBEAT', payloadFor(live), { tab })).ok).toBe(true);

    const request = { type: 'RECONCILE_STALE_SESSIONS', payload: {} } as const;
    expect(await sendToBackground(request)).toMatchObject({ ok: true });
    expect(await sendToBackground(request)).toMatchObject({ ok: true });
    expect(await getSession(stale.sessionId)).toMatchObject({
      status: 'COMPLETED',
      endedAt: expired,
    });
    expect(await getSession(live.sessionId)).toMatchObject({ status: 'PAUSED' });
    expect(await getSession(fresh.sessionId)).toMatchObject({ status: 'PAUSED' });
    expect(await getSession(flicker.sessionId)).toBeUndefined();
    expect((await getSettings()).baselineWpm).toBe(214);
    expect(await getDailyStat(toDateKey(stale.startedAt))).toMatchObject({ medianFocusedWpm: 200 });

    expect(await reconcileStaleActiveSessions(expired + 30 * 60_000)).toEqual({
      completedIds: [live.sessionId],
      deletedIds: [],
      affectedDateKeys: [toDateKey(live.startedAt)],
    });
  });

  it('keeps pure skimming out of the stored focused WPM and baseline', async () => {
    const skim = {
      ...heartbeat,
      counters: {
        ...heartbeat.counters,
        elapsedMs: 25_000,
        tabVisibleMs: 25_000,
        focusedMs: 0,
        skimmingMs: 25_000,
        readWords: 200,
        focusedReadWords: 0,
      },
      newSlices: [
        { startOffsetMs: 0, endOffsetMs: 25_000, state: 'SKIMMING' as const, wordsReadDelta: 200 },
      ],
    };
    expect((await pulse(skim)).ok).toBe(true);
    await sendToBackground({ type: 'SESSION_END', payload: { sessionId: start.sessionId } });
    expect(await getSession(start.sessionId)).toMatchObject({
      status: 'COMPLETED',
      rawWpm: 480,
      focusedWpm: null,
      effectiveWpm: null,
    });
    expect((await getSettings()).baselineWpm).toBe(220);
  });

  it('should keep late starts and recovery heartbeats out of cleared history', async () => {
    const old = { ...start, startedAt: Date.now() - 60_000 };
    const pulseBeforeClear = { ...heartbeat, sessionStart: old };
    expect((await pulse(pulseBeforeClear)).ok).toBe(true);
    await clearReadingHistory();
    expect((await pulse(pulseBeforeClear)).ok).toBe(false);
    expect((await sendToBackground({ type: 'SESSION_START', payload: old })).ok).toBe(false);
    await expect(db.sessions.count()).resolves.toBe(0);

    const fresh = { ...old, sessionId: 'fresh', startedAt: Date.now() + 1 };
    expect((await sendToBackground({ type: 'SESSION_START', payload: fresh })).ok).toBe(true);
    await expect(getSession(fresh.sessionId)).resolves.toMatchObject({
      id: 'fresh',
      status: 'ACTIVE',
    });
  });

  it('should recover a missing session from the heartbeat and persist once across worker recreation', async () => {
    const switched = {
      offsetMs: 20_000,
      type: 'TAB_SWITCH' as const,
      paragraphIndex: 1,
      paragraphPreview: null,
      durationMs: 4_000,
    };
    const recovered = {
      ...heartbeat,
      counters: { ...heartbeat.counters, tabSwitchCount: 1 },
      newDiagnostics: [switched],
    };
    expect(await pulse(recovered)).toEqual({ ok: true, data: null });
    unregister();
    db.close();
    await db.open();
    unregister = registerBackgroundHandlers();

    const retries = await Promise.all([pulse(recovered), pulse(recovered)]);
    expect(retries.every((reply) => reply.ok)).toBe(true);
    expect(await getSession(start.sessionId)).toMatchObject({
      startedAt: start.startedAt,
      dateKey: day,
      url: 'https://reading.test/post',
      rawWpm: 200,
      focusedWpm: 200,
      effectiveWpm: 200,
      tabSwitchCount: 1,
    });
    expect(await getDailyStat(day)).toMatchObject({
      sessionCount: 1,
      totalReadWords: 80,
      totalFocusedMs: 24_000,
    });
    expect(await listAttentionSlices(start.sessionId)).toHaveLength(1);
    expect(await listDiagnosticEvents(start.sessionId)).toEqual([
      expect.objectContaining(switched),
    ]);
  });

  it('should ignore older cumulative heartbeats and roll back a conflicting slice transaction', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect((await pulse(heartbeat)).ok).toBe(true);
    const older = {
      ...heartbeat,
      counters: { ...heartbeat.counters, elapsedMs: 12_000, readWords: 40 },
    };
    expect((await pulse(older)).ok).toBe(true);

    const conflicting: SessionHeartbeatPayload = {
      ...heartbeat,
      counters: { ...heartbeat.counters, elapsedMs: 30_000, readWords: 120 },
      newSlices: [
        { startOffsetMs: 24_000, endOffsetMs: 28_000, state: 'FOCUSED', wordsReadDelta: 40 },
        { startOffsetMs: 26_000, endOffsetMs: 30_000, state: 'DISTRACTED', wordsReadDelta: 0 },
      ],
    };
    expect((await pulse(conflicting)).ok).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
    expect(await listAttentionSlices(start.sessionId)).toEqual([
      expect.objectContaining({ startOffsetMs: 0, endOffsetMs: 24_000, wordsReadDelta: 80 }),
    ]);
    expect(await getSession(start.sessionId)).toMatchObject({ elapsedMs: 24_000, readWords: 80 });
    expect(await getDailyStat(day)).toMatchObject({ totalReadWords: 80 });
  });

  it('should preserve Pacer training across legacy and stale pulses, including missing-session recovery', async () => {
    expect((await pulse({ ...heartbeat, pacerTargetWpm: 238 })).ok).toBe(true);
    const newer = {
      ...heartbeat,
      counters: { ...heartbeat.counters, elapsedMs: 25_000 },
      newSlices: [],
    };
    expect((await pulse(newer)).ok).toBe(true);
    expect((await pulse({ ...heartbeat, pacerTargetWpm: 300 })).ok).toBe(true);
    expect(await getSession(start.sessionId)).toMatchObject({
      isPacerUsed: true,
      pacerTargetWpm: 238,
    });
    expect(await getDailyStat(day)).toMatchObject({ pacerSessionCount: 1 });
    expect((await pulse({ ...newer, pacerTargetWpm: 258 })).ok).toBe(true);
    expect(await getSession(start.sessionId)).toMatchObject({
      isPacerUsed: true,
      pacerTargetWpm: 258,
    });
  });

  it('should complete a session once, learn the baseline, and recompute effective WPM after a rating', async () => {
    await sendToBackground({ type: 'SESSION_START', payload: start });
    expect((await pulse(heartbeat)).ok).toBe(true);
    expect((await sendToBackground({ type: 'SESSION_START', payload: start })).ok).toBe(true);
    expect(await getSession(start.sessionId)).toMatchObject({ elapsedMs: 24_000, readWords: 80 });

    const end = { type: 'SESSION_END', payload: { sessionId: start.sessionId } } as const;
    expect((await sendToBackground(end)).ok).toBe(true);
    expect((await sendToBackground(end)).ok).toBe(true);
    expect((await getSettings()).baselineWpm).toBe(214);
    expect(await getSession(start.sessionId)).toMatchObject({ status: 'COMPLETED' });
    expect(
      await sendToBackground({
        type: 'SESSION_SUBMIT_RATING',
        payload: { sessionId: start.sessionId, comprehensionScore: 4 },
      }),
    ).toEqual({ ok: true, data: { effectiveWpm: 190 } });
    expect(await getDailyStat(day)).toMatchObject({ medianEffectiveWpm: 190 });
    expect((await getSettings()).baselineWpm).toBe(214);
    expect((await pulse(heartbeat)).ok).toBe(true);
    expect(await getSession(start.sessionId)).toMatchObject({
      status: 'COMPLETED',
      comprehensionScore: 4,
    });
  });

  it('should delete flickers and leave a completed session when the elapsed duration reaches 5s', async () => {
    const flicker: SessionHeartbeatPayload = {
      ...heartbeat,
      counters: {
        ...heartbeat.counters,
        elapsedMs: 4_999,
        focusedMs: 4_999,
        tabVisibleMs: 4_999,
        readWords: 19,
        focusedReadWords: 19,
        progressRatio: 0.095,
      },
      newSlices: [{ startOffsetMs: 0, endOffsetMs: 4_999, state: 'FOCUSED', wordsReadDelta: 19 }],
    };
    await sendToBackground({ type: 'SESSION_START', payload: start });
    expect(
      (
        await sendToBackground({
          type: 'SESSION_END',
          payload: { sessionId: start.sessionId, finalHeartbeat: flicker },
        })
      ).ok,
    ).toBe(true);
    expect(await getSession(start.sessionId)).toBeUndefined();
    expect(await listAttentionSlices(start.sessionId)).toEqual([]);
    expect(await getDailyStat(day)).toBeUndefined();
    expect((await pulse(flicker)).ok).toBe(false);
    expect(await getSession(start.sessionId)).toBeUndefined();

    const full: SessionHeartbeatPayload = {
      ...flicker,
      counters: { ...flicker.counters, elapsedMs: 5_000, focusedMs: 5_000, tabVisibleMs: 5_000 },
      newSlices: [
        ...flicker.newSlices,
        {
          startOffsetMs: 4_999,
          endOffsetMs: 5_000,
          state: 'FOCUSED',
          wordsReadDelta: 0,
        },
      ],
    };
    expect((await pulse(full)).ok).toBe(true);
    expect(
      (await sendToBackground({ type: 'SESSION_END', payload: { sessionId: start.sessionId } })).ok,
    ).toBe(true);
    expect(await getSession(start.sessionId)).toMatchObject({ status: 'COMPLETED', readWords: 19 });
    expect(await listAttentionSlices(start.sessionId)).toEqual([
      expect.objectContaining({ startOffsetMs: 0, endOffsetMs: 5_000, wordsReadDelta: 19 }),
    ]);
  });

  it('should reject malformed recovery metadata, counters, and previews before writing anything', async () => {
    for (const invalid of [
      { ...heartbeat, sessionStart: { ...start, sessionId: 'different' } },
      { ...heartbeat, sessionStart: { ...start, url: 'file:///private/doc.html' } },
      { ...heartbeat, sessionStart: { ...start, url: 'https://user:pass@reading.test/' } },
      { ...heartbeat, counters: { ...heartbeat.counters, tabVisibleMs: -1 } },
      { ...heartbeat, pacerTargetWpm: 801 },
      { ...heartbeat, pacerTargetWpm: 79 },
      { ...heartbeat, pacerTargetWpm: 237.5 },
      { ...heartbeat, newSlices: [{ ...heartbeat.newSlices[0], state: 'UNKNOWN' }] },
      {
        ...heartbeat,
        articleMeta: {
          title: 'Bad',
          totalWords: -10,
          cjkCharCount: 0,
          latinWordCount: 0,
          estimatedDurationMs: 0,
          contentMode: 'DYNAMIC',
        },
      },
      {
        ...heartbeat,
        articleMeta: {
          title: 'Bad',
          totalWords: Number.NaN,
          cjkCharCount: 0,
          latinWordCount: 0,
          estimatedDurationMs: 0,
          contentMode: 'DYNAMIC',
        },
      },
      {
        ...heartbeat,
        articleMeta: {
          title: 'Bad',
          totalWords: 100,
          cjkCharCount: 0,
          latinWordCount: 100,
          estimatedDurationMs: 10_000,
          contentMode: 'STREAMING',
        },
      },
      {
        ...heartbeat,
        newDiagnostics: [
          {
            type: 'STALL',
            offsetMs: 5_000,
            paragraphIndex: 0,
            paragraphPreview: '字'.repeat(50),
            durationMs: 1_000,
          },
        ],
      },
    ]) {
      expect(
        await chrome.runtime.sendMessage({ type: 'SESSION_HEARTBEAT', payload: invalid }),
      ).toMatchObject({ ok: false });
    }
    expect(
      await chrome.runtime.sendMessage({
        type: 'SESSION_SUBMIT_RATING',
        payload: { sessionId: start.sessionId, comprehensionScore: 6 },
      }),
    ).toMatchObject({ ok: false });
    expect(await getSession(start.sessionId)).toBeUndefined();
  });

  it('should persist dynamic article metadata monotonically and never downgrade contentMode or blank title', async () => {
    const dynamicStart: SessionStartPayload = {
      ...start,
      sessionId: 'dynamic-chat',
      title: 'Google Gemini',
      totalWords: 500,
      cjkCharCount: 500,
      latinWordCount: 0,
      estimatedDurationMs: 136_364,
    };
    expect((await sendToBackground({ type: 'SESSION_START', payload: dynamicStart })).ok).toBe(true);

    // Heartbeat 1: dynamic growth to 1800 words + updated title + DYNAMIC mode
    expect(
      (
        await pulse({
          ...heartbeat,
          sessionId: dynamicStart.sessionId,
          sessionStart: dynamicStart,
          articleMeta: {
            title: '深入理解 Transformer',
            totalWords: 1_800,
            cjkCharCount: 1_600,
            latinWordCount: 200,
            estimatedDurationMs: 490_909,
            contentMode: 'DYNAMIC',
          },
          counters: {
            ...heartbeat.counters,
            elapsedMs: 30_000,
            tabVisibleMs: 30_000,
            focusedMs: 30_000,
            readWords: 900,
            focusedReadWords: 900,
            progressRatio: 0.5,
          },
          newSlices: [
            { startOffsetMs: 0, endOffsetMs: 30_000, state: 'FOCUSED', wordsReadDelta: 900 },
          ],
        })
      ).ok,
    ).toBe(true);

    expect(await getSession(dynamicStart.sessionId)).toMatchObject({
      title: '深入理解 Transformer',
      totalWords: 1_800,
      cjkCharCount: 1_600,
      latinWordCount: 200,
      readWords: 900,
      progressRatio: 0.5,
      contentMode: 'DYNAMIC',
    });

    // Heartbeat 2: out-of-order smaller word count, STATIC mode, blank title -> must NOT regress
    expect(
      (
        await pulse({
          ...heartbeat,
          sessionId: dynamicStart.sessionId,
          sessionStart: dynamicStart,
          articleMeta: {
            title: '   ',
            totalWords: 900,
            cjkCharCount: 900,
            latinWordCount: 0,
            estimatedDurationMs: 245_455,
            contentMode: 'STATIC',
          },
          counters: {
            ...heartbeat.counters,
            elapsedMs: 35_000,
            tabVisibleMs: 35_000,
            focusedMs: 35_000,
            readWords: 900,
            focusedReadWords: 900,
            progressRatio: 0.5,
          },
          newSlices: [
            { startOffsetMs: 30_000, endOffsetMs: 35_000, state: 'FOCUSED', wordsReadDelta: 0 },
          ],
        })
      ).ok,
    ).toBe(true);

    expect(await getSession(dynamicStart.sessionId)).toMatchObject({
      title: '深入理解 Transformer',
      totalWords: 1_800,
      cjkCharCount: 1_600,
      latinWordCount: 200,
      contentMode: 'DYNAMIC',
      progressRatio: 0.5,
    });
  });
});
