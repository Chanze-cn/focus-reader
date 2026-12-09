// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionController } from '@/core/tracker/session-controller';
import { sendToBackground } from '@/messaging/bus';
import { registerBackgroundHandlers } from '@/messaging/handlers';
import { db } from '@/storage/db';
import {
  getSession,
  listAttentionSlices,
  listDiagnosticEvents,
} from '@/storage/repositories/session-repo';
import { getDailyStat } from '@/storage/repositories/stats-repo';
import { toDateKey } from '@/utils/date';
import type { ParagraphMeta } from '@/types/domain';
import type {
  SessionEndPayload,
  SessionHeartbeatPayload,
  SessionRatingPayload,
  SessionStartPayload,
} from '@/types/messaging';
import {
  readerArticle,
  readerParagraph,
  showParagraphs,
  stubReaderViewport,
  TestIntersectionObserver,
} from './fixtures';

const SESSION_ID = 'reader-session';
const TEST_DATE = new Date('2026-12-09T12:00:00');
let unregister: () => void;
let controller: SessionController | undefined;
let writes: Promise<unknown>[];

beforeEach(async () => {
  vi.useFakeTimers({
    toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
  });
  vi.setSystemTime(TEST_DATE);
  stubReaderViewport();
  await db.open();
  unregister = registerBackgroundHandlers();
  writes = [];
});

async function flush(): Promise<void> {
  while (writes.length) await Promise.all(writes.splice(0));
}

afterEach(async () => {
  controller?.stop();
  controller = undefined;
  await flush();
  unregister();
  await db.delete();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function start(paragraphs: ParagraphMeta[]) {
  const lostReplies = new Set<number>();
  const transport = {
    start: vi.fn((payload: SessionStartPayload) => {
      const request = sendToBackground({ type: 'SESSION_START', payload });
      writes.push(request);
      return request;
    }),
    heartbeat: vi.fn((payload: SessionHeartbeatPayload) => {
      const request = sendToBackground({ type: 'SESSION_HEARTBEAT', payload }).then(
        (reply) => reply.ok && !lostReplies.has(payload.counters.elapsedMs),
      );
      writes.push(request);
      return request;
    }),
    end: vi.fn((payload: SessionEndPayload) => {
      const request = sendToBackground({ type: 'SESSION_END', payload });
      writes.push(request);
      return request;
    }),
    rate: vi.fn((payload: SessionRatingPayload) =>
      sendToBackground({ type: 'SESSION_SUBMIT_RATING', payload }),
    ),
  };
  const reading = new SessionController({
    document,
    article: readerArticle(paragraphs),
    sessionId: SESSION_ID,
    url: 'https://example.com/post?utm_source=reader#chapter',
    triggerMode: 'AUTO',
    baselineWpm: 220,
    transport,
    now: Date.now,
  });
  controller = reading;
  return { reading, transport, lostReplies };
}

describe('SessionController', () => {
  it('honors Popup focus grace while still distracting immediately on a tab switch', async () => {
    const { reading } = start([]);
    window.dispatchEvent(new Event('blur'));
    await vi.advanceTimersByTimeAsync(2_000);
    reading.touchPopupInspection();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(reading.getSnapshot().currentState).toBe('FOCUSED');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(reading.getSnapshot().currentState).toBe('DISTRACTED');

    reading.touchPopupInspection();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(reading.getSnapshot().currentState).toBe('FOCUSED');
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(reading.getSnapshot().currentState).toBe('DISTRACTED');
  });

  it('should coalesce twelve 5s heartbeats into one 60s focused slice and update the daily row', async () => {
    const paragraph = readerParagraph(0, 320, 85_000);
    const { reading, transport } = start([paragraph]);
    const subscription = vi.fn();
    const unsubscribe = reading.subscribeSnapshot(subscription);
    showParagraphs(paragraph);
    await flush();

    for (let index = 0; index < 12; index += 1) {
      window.dispatchEvent(new MouseEvent('mousemove'));
      await vi.advanceTimersByTimeAsync(5_000);
      await flush();
    }

    expect(transport.heartbeat).toHaveBeenCalledTimes(12);
    expect(subscription).toHaveBeenCalledTimes(61);
    expect(reading.getSnapshot()).toMatchObject({
      status: 'ACTIVE',
      currentState: 'FOCUSED',
      readWords: 320,
      focusedMs: 60_000,
      tabVisibleMs: 60_000,
      focusRate: 1,
      currentWpm: 320,
      remainingEstimatedMs: 0,
    });
    expect(await listAttentionSlices(SESSION_ID)).toEqual([
      expect.objectContaining({
        startOffsetMs: 0,
        endOffsetMs: 60_000,
        state: 'FOCUSED',
        wordsReadDelta: 320,
      }),
    ]);
    expect(await getSession(SESSION_ID)).toMatchObject({
      url: 'https://example.com/post',
      focusedReadWords: 320,
      baselineWpmAtStart: 220,
      focusedWpm: 320,
    });
    expect(await getDailyStat(toDateKey(TEST_DATE))).toMatchObject({
      sessionCount: 1,
      completedCount: 1,
      totalReadWords: 320,
      totalFocusedMs: 60_000,
      totalTabVisibleMs: 60_000,
      avgFocusRate: 1,
      medianEffectiveWpm: 320,
    });
    unsubscribe();
    reading.stop();
    await flush();
    expect(subscription).toHaveBeenCalledTimes(61);
    expect(await getSession(SESSION_ID)).toMatchObject({ status: 'COMPLETED' });
  });

  it('should retry acknowledged-but-unconfirmed ranges without duplicating words or time', async () => {
    const paragraph = readerParagraph(0, 120, 10_000);
    const { reading, transport, lostReplies } = start([paragraph]);
    showParagraphs(paragraph);
    lostReplies.add(5_000);
    await flush();
    await vi.advanceTimersByTimeAsync(5_000);
    await flush();
    await vi.advanceTimersByTimeAsync(5_000);
    await flush();
    expect(transport.heartbeat.mock.calls[1]?.[0].newSlices).toEqual([
      { state: 'FOCUSED', startOffsetMs: 0, endOffsetMs: 5_000, wordsReadDelta: 120 },
      { state: 'FOCUSED', startOffsetMs: 5_000, endOffsetMs: 10_000, wordsReadDelta: 0 },
    ]);
    expect(await listAttentionSlices(SESSION_ID)).toEqual([
      expect.objectContaining({ startOffsetMs: 0, endOffsetMs: 10_000, wordsReadDelta: 120 }),
    ]);
    reading.stop();
    reading.stop();
    expect(transport.end).toHaveBeenCalledOnce();
  });

  it('should omit paused time from attention, then account for a hidden interval even when timers are throttled', async () => {
    const { reading, transport } = start([]);
    await flush();
    await vi.advanceTimersByTimeAsync(2_000);
    reading.pause();
    reading.pause();
    await flush();
    await vi.advanceTimersByTimeAsync(6_000);
    expect(reading.getSnapshot()).toMatchObject({
      status: 'PAUSED',
      focusedMs: 2_000,
      tabVisibleMs: 2_000,
    });
    expect(await getSession(SESSION_ID)).toMatchObject({ status: 'PAUSED' });

    reading.resume();
    reading.resume();
    await vi.advanceTimersByTimeAsync(1_000);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(reading.getSnapshot().currentState).toBe('DISTRACTED');
    expect(transport.heartbeat.mock.lastCall?.[0].newDiagnostics).toMatchObject([
      { type: 'TAB_SWITCH', offsetMs: 9_000, durationMs: null },
    ]);
    vi.setSystemTime(Date.now() + 10_000);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    document.dispatchEvent(new Event('visibilitychange'));
    reading.stop();
    await flush();

    expect(await getSession(SESSION_ID)).toMatchObject({
      status: 'COMPLETED',
      elapsedMs: 19_000,
      focusedMs: 3_000,
      tabVisibleMs: 3_000,
      distractedMs: 10_000,
      tabSwitchCount: 1,
    });
    expect(
      (await listAttentionSlices(SESSION_ID)).map(({ startOffsetMs, endOffsetMs, state }) => [
        startOffsetMs,
        endOffsetMs,
        state,
      ]),
    ).toEqual([
      [0, 2_000, 'FOCUSED'],
      [8_000, 9_000, 'FOCUSED'],
      [9_000, 19_000, 'DISTRACTED'],
    ]);
    expect(await listDiagnosticEvents(SESSION_ID)).toEqual([
      expect.objectContaining({ type: 'TAB_SWITCH', offsetMs: 9_000, durationMs: 10_000 }),
    ]);
  });

  it('should mark only more than 15s of visible Pacer playback and persist the running speed', async () => {
    const { reading, transport } = start([readerParagraph(0, 160, 60_000)]);
    reading.setPacerPlayback(238);
    await vi.advanceTimersByTimeAsync(7_000);
    reading.pause();
    await vi.advanceTimersByTimeAsync(8_000);
    reading.resume();
    reading.setPacerPlayback(258);
    await vi.advanceTimersByTimeAsync(8_000);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(8_000);
    await flush();
    expect(
      transport.heartbeat.mock.calls.every(([payload]) => payload.pacerTargetWpm === undefined),
    ).toBe(true);
    expect(await getSession(SESSION_ID)).toMatchObject({
      isPacerUsed: false,
      pacerTargetWpm: null,
    });

    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    reading.setPacerPlayback(278);
    await vi.advanceTimersByTimeAsync(1_000);
    reading.stop();
    await flush();

    expect(transport.end.mock.lastCall?.[0].finalHeartbeat?.pacerTargetWpm).toBe(278);
    expect(await getSession(SESSION_ID)).toMatchObject({
      isPacerUsed: true,
      pacerTargetWpm: 278,
      status: 'COMPLETED',
    });
    expect(await getDailyStat(toDateKey(TEST_DATE))).toMatchObject({ pacerSessionCount: 1 });
  });

  it('should report regressions, accumulate a single stall, and publish a confirmed rating', async () => {
    const earlier = readerParagraph(0, 80, 4_000);
    const later = readerParagraph(1, 100, 10_000);
    const { reading, transport } = start([earlier, later]);
    await flush();
    vi.stubGlobal('scrollY', 900);
    showParagraphs(later);
    await vi.advanceTimersByTimeAsync(1_000);
    const observer = TestIntersectionObserver.instances.at(-1)!;
    observer.notify({ target: later.element, isIntersecting: false, intersectionRatio: 0 });
    showParagraphs(earlier);
    vi.stubGlobal('scrollY', 650);
    window.dispatchEvent(new Event('scroll'));
    for (let index = 0; index < 5; index += 1) {
      window.dispatchEvent(new MouseEvent('mousemove'));
      await vi.advanceTimersByTimeAsync(5_000);
      await flush();
    }
    expect(reading.getSnapshot()).toMatchObject({
      currentState: 'STALLED',
      regressionCount: 1,
      stallCount: 1,
    });
    transport.rate.mockResolvedValueOnce({ ok: false, error: 'Could not save the rating' });
    expect(await reading.submitRating(3)).toBe(false);
    expect(await reading.submitRating(4)).toBe(true);
    expect(reading.getSnapshot().comprehensionScore).toBe(4);
    reading.stop();
    await flush();
    expect(await listDiagnosticEvents(SESSION_ID)).toMatchObject([
      { type: 'REGRESSION', paragraphIndex: earlier.index },
      {
        type: 'STALL',
        paragraphIndex: earlier.index,
        paragraphPreview: earlier.previewText,
        durationMs: 5_000,
      },
    ]);
  });

  it('should persist the current counters and use the acknowledged EWPM between heartbeats', async () => {
    const paragraph = readerParagraph(0, 300, 82_000);
    const { reading, transport } = start([paragraph]);
    showParagraphs(paragraph);
    await vi.advanceTimersByTimeAsync(20_000);
    await flush();
    expect(await getSession(SESSION_ID)).toMatchObject({ readWords: 0, effectiveWpm: null });

    await vi.advanceTimersByTimeAsync(1_000);
    expect(reading.getSnapshot()).toMatchObject({ progressRatio: 1, currentWpm: 857 });
    expect(await reading.submitRating(4)).toBe(true);
    expect(reading.effectiveWpmAtRating).toBe(814);
    expect(transport.heartbeat).toHaveBeenCalledTimes(4);
    expect(await getSession(SESSION_ID)).toMatchObject({
      focusedMs: 21_000,
      readWords: 300,
      comprehensionScore: 4,
      effectiveWpm: 814,
    });
    expect(await getDailyStat(toDateKey(TEST_DATE))).toMatchObject({ medianEffectiveWpm: 814 });
    expect(await reading.submitRating(5)).toBe(true);
    expect(reading.effectiveWpmAtRating).toBe(857);
    expect(await listAttentionSlices(SESSION_ID)).toEqual([
      expect.objectContaining({ startOffsetMs: 0, endOffsetMs: 21_000, wordsReadDelta: 300 }),
    ]);
  });
});
