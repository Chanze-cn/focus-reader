import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendToBackground, sendToTab } from '@/messaging/bus';
import { registerBackgroundHandlers } from '@/messaging/handlers';
import { db } from '@/storage/db';
import { toDateKey } from '@/utils/date';

let unregister: () => void;

beforeEach(() => {
  unregister = registerBackgroundHandlers();
});
afterEach(async () => {
  unregister();
  await db.delete();
});

describe('message bus', () => {
  it('should return typed background replies for PING and an empty daily summary', async () => {
    await expect(sendToBackground({ type: 'PING', payload: {} })).resolves.toEqual({
      ok: true,
      data: { pong: true },
    });
    await expect(sendToBackground({ type: 'GET_TODAY_SUMMARY', payload: {} })).resolves.toEqual({
      ok: true,
      data: {
        dateKey: toDateKey(),
        totalFocusedMs: 0,
        totalReadWords: 0,
        avgFocusRate: 0,
        avgEffectiveWpm: null,
      },
    });
  });

  it('should open only one dashboard when multiple requests arrive together and update its route', async () => {
    const extensionUrl = chrome.runtime.getURL('dashboard.html');
    const [first, second] = await Promise.all([
      sendToBackground({ type: 'OPEN_DASHBOARD', payload: {} }),
      sendToBackground({
        type: 'OPEN_DASHBOARD',
        payload: { route: 'sessions', sessionId: 'a&b' },
      }),
    ]);
    expect(first).toEqual({ ok: true, data: { tabId: 1 } });
    expect(second).toEqual(first);
    expect(chrome.tabs.create).toHaveBeenCalledExactlyOnceWith({ url: extensionUrl, active: true });
    expect(chrome.tabs.update).toHaveBeenLastCalledWith(1, {
      url: `${extensionUrl}?route=sessions&sessionId=a%26b`,
      active: true,
    });
    expect(chrome.windows.update).toHaveBeenLastCalledWith(1, { focused: true });
    await sendToBackground({ type: 'OPEN_DASHBOARD', payload: {} });
    expect(chrome.tabs.update).toHaveBeenLastCalledWith(1, { active: true });
    await sendToBackground({ type: 'OPEN_DASHBOARD', payload: { route: 'settings' } });
    expect(chrome.tabs.update).toHaveBeenLastCalledWith(1, {
      url: extensionUrl + '?tab=settings',
      active: true,
    });
  });

  it('should reject malformed and unavailable requests without throwing at the caller', async () => {
    await expect(
      chrome.runtime.sendMessage({ type: 'OPEN_DASHBOARD', payload: { route: 5 } }),
    ).resolves.toMatchObject({ ok: false });
    await expect(chrome.runtime.sendMessage({ type: 'PING', payload: [] })).resolves.toMatchObject({
      ok: false,
    });
    await expect(
      chrome.runtime.sendMessage({ type: 'UNKNOWN', payload: {} }),
    ).resolves.toMatchObject({ ok: false });
    expect(chrome.tabs.create).not.toHaveBeenCalled();
    await expect(
      sendToTab(10, { type: 'GET_ACTIVE_TAB_STATUS', payload: {} }),
    ).resolves.toMatchObject({
      ok: false,
      error: expect.stringContaining('Receiving end does not exist'),
    });
    const status = {
      isArticle: false,
      snapshot: null,
      assist: {
        rulerEnabled: false,
        cleanTypographyEnabled: false,
        pacerEnabled: false,
        pacerTargetWpm: null,
        hudCollapsed: true,
      },
    };
    const sendTabMessage: (tabId: number, message: unknown) => Promise<unknown> =
      chrome.tabs.sendMessage;
    vi.mocked(sendTabMessage).mockResolvedValueOnce({ ok: true, data: status });
    await expect(sendToTab(10, { type: 'GET_ACTIVE_TAB_STATUS', payload: {} })).resolves.toEqual({
      ok: true,
      data: status,
    });
    const sendMessage: (message: unknown) => Promise<unknown> = chrome.runtime.sendMessage;
    vi.mocked(sendMessage).mockResolvedValueOnce({ ok: true });
    await expect(sendToBackground({ type: 'PING', payload: {} })).resolves.toMatchObject({
      ok: false,
    });
  });
});
