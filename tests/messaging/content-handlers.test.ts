// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { registerContentTracking } from '@/messaging/content-handlers';
import { createInPageControls } from '@/messaging/inpage-controls';
import { setSiteHostPolicy, updateSettings } from '@/storage/settings-store';
import { stubReaderViewport } from '../core/tracker/fixtures';

let lifecycle: AbortController;
let navigation: EventTarget;

beforeEach(() => {
  vi.useFakeTimers();
  stubReaderViewport();
  lifecycle = new AbortController();
  navigation = new EventTarget();
  vi.stubGlobal('navigation', navigation);
  history.replaceState({}, '', '/articles/first');
  document.querySelector('article')!.innerHTML = `<p>${'文'.repeat(100)}</p>`.repeat(3);
});

afterEach(() => {
  lifecycle.abort();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function context(): ContentScriptContext {
  return {
    get isInvalid() {
      return lifecycle.signal.aborted;
    },
    get isValid() {
      return !lifecycle.signal.aborted;
    },
    setInterval: window.setInterval.bind(window),
    addEventListener: (
      target: EventTarget,
      type: string,
      handler: EventListener,
      options: AddEventListenerOptions,
    ) => target.addEventListener(type, handler, { ...options, signal: lifecycle.signal }),
    onInvalidated: (cb: () => void) =>
      lifecycle.signal.addEventListener('abort', cb, { once: true }),
  } as unknown as ContentScriptContext;
}

describe('content tracking lifecycle', () => {
  it('should publish the new baseline estimate on an open page while preserving the start baseline', async () => {
    const getController = registerContentTracking(context());
    await vi.advanceTimersByTimeAsync(600);
    const controller = getController();
    expect(controller?.baselineWpm).toBe(220);

    const listener = vi.fn();
    const unsubscribe = controller?.subscribeSnapshot(listener);
    await updateSettings({ baselineWpm: 300 });
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({
        estimatedDurationMs: 60_000,
        remainingEstimatedMs: 60_000,
      }),
    );
    expect(getController()).toBe(controller);
    expect(controller?.baselineWpm).toBe(220);
    unsubscribe?.();
  });

  it('should start a short page manually and apply host rules to the open page without a reload', async () => {
    document.querySelector('article')!.innerHTML = `<p>${'文'.repeat(100)}</p>`;
    const controls = createInPageControls();
    const getController = registerContentTracking(context(), { controls });
    await vi.advanceTimersByTimeAsync(600);
    expect(getController()).toBeNull();

    await expect(
      chrome.runtime.sendMessage({
        type: 'MANUAL_TOGGLE_TRACKING',
        payload: { action: 'START' },
      }),
    ).resolves.toMatchObject({ ok: true, data: { snapshot: { status: 'ACTIVE' } } });
    const first = getController();
    controls.updateAssist({ rulerEnabled: true });
    await setSiteHostPolicy(location.hostname, 'BLOCK');
    const update = { type: 'SITE_RULE_UPDATED', payload: {} };
    await expect(chrome.runtime.sendMessage(update)).resolves.toMatchObject({
      ok: true,
      data: { snapshot: null, assist: { rulerEnabled: false } },
    });
    expect(getController()).toBeNull();
    expect(first?.getSnapshot().status).toBe('COMPLETED');
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'SESSION_END' }),
    );
    await expect(
      chrome.runtime.sendMessage({
        type: 'MANUAL_TOGGLE_TRACKING',
        payload: { action: 'START' },
      }),
    ).resolves.toMatchObject({ ok: true, data: { snapshot: null } });

    await setSiteHostPolicy(location.hostname, 'FORCE_ALLOW');
    await expect(chrome.runtime.sendMessage(update)).resolves.toMatchObject({
      ok: true,
      data: { snapshot: { status: 'ACTIVE' } },
    });
    const second = getController();
    expect(second).not.toBe(first);
    await chrome.runtime.sendMessage(update);
    expect(getController()).toBe(second);
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'SESSION_START',
        payload: expect.objectContaining({ triggerMode: 'WHITELIST' }),
      }),
    );

    await setSiteHostPolicy(location.hostname, 'BLOCK');
    await vi.advanceTimersByTimeAsync(0);
    expect(getController()).toBeNull();
  });

  it('should rotate the session on the committed SPA entry and keep it across hash changes', async () => {
    const onControllerChange = vi.fn();
    const getController = registerContentTracking(context(), { onControllerChange });
    await vi.advanceTimersByTimeAsync(600);
    const first = getController();
    expect(first?.getSnapshot().status).toBe('ACTIVE');
    expect(onControllerChange).toHaveBeenLastCalledWith(first);

    window.dispatchEvent(new Event('wxt:locationchange'));
    await vi.advanceTimersByTimeAsync(10);
    expect(getController()).toBe(first);

    history.replaceState({}, '', '/articles/first#figure');
    navigation.dispatchEvent(new Event('currententrychange'));
    expect(getController()).toBe(first);
    history.pushState({}, '', '/articles/second?chapter=2');
    navigation.dispatchEvent(new Event('currententrychange'));
    expect(getController()).toBeNull();
    expect(onControllerChange).toHaveBeenLastCalledWith(null);
    expect(first?.getSnapshot().status).toBe('COMPLETED');
    await vi.advanceTimersByTimeAsync(600);
    const second = getController();
    expect(second?.getSnapshot().status).toBe('ACTIVE');
    expect(onControllerChange).toHaveBeenLastCalledWith(second);
    expect(second?.getSnapshot().sessionId).not.toBe(first?.getSnapshot().sessionId);

    window.dispatchEvent(new Event('pagehide'));
    expect(getController()).toBeNull();
    expect(second?.getSnapshot().status).toBe('COMPLETED');
  });

  it('should renew the focus grace during popup polling and let it expire after polling stops', async () => {
    const getController = registerContentTracking(context());
    await vi.advanceTimersByTimeAsync(600);
    expect(getController()?.getSnapshot().currentState).toBe('FOCUSED');
    vi.mocked(document.hasFocus).mockReturnValue(false);
    window.dispatchEvent(new Event('blur'));

    for (let second = 0; second < 6; second += 1) {
      await expect(
        chrome.runtime.sendMessage({ type: 'GET_ACTIVE_TAB_STATUS', payload: {} }),
      ).resolves.toMatchObject({
        ok: true,
        data: { snapshot: { currentState: 'FOCUSED', distractedMs: 0 } },
      });
      await vi.advanceTimersByTimeAsync(1_000);
    }

    await vi.advanceTimersByTimeAsync(3_000);
    expect(getController()?.getSnapshot().currentState).toBe('DISTRACTED');
  });

  it('should share page-local assist controls with extension messages and reset them on a new article', async () => {
    const controls = createInPageControls();
    registerContentTracking(context(), { controls });
    await vi.advanceTimersByTimeAsync(600);
    await expect(
      chrome.runtime.sendMessage({
        type: 'UPDATE_INPAGE_ASSIST',
        payload: { rulerEnabled: true, hudCollapsed: false, pacerTargetWpm: 250 },
      }),
    ).resolves.toMatchObject({
      ok: true,
      data: { rulerEnabled: true, hudCollapsed: false, pacerTargetWpm: 250 },
    });
    await expect(
      chrome.runtime.sendMessage({
        type: 'UPDATE_INPAGE_ASSIST',
        payload: { hudCollapsed: 'false' },
      }),
    ).resolves.toMatchObject({ ok: false });
    await updateSettings({ theme: 'dark', cleanTypographyDefaultEnabled: true });
    expect(controls.getSnapshot()).toMatchObject({
      settings: { theme: 'dark' },
      assist: { rulerEnabled: true, hudCollapsed: false, cleanTypographyEnabled: true },
    });
    await expect(
      chrome.runtime.sendMessage({
        type: 'GET_ACTIVE_TAB_STATUS',
        payload: {},
      }),
    ).resolves.toMatchObject({ ok: true, data: { assist: controls.getSnapshot().assist } });

    history.pushState({}, '', '/articles/second');
    navigation.dispatchEvent(new Event('currententrychange'));
    expect(controls.getSnapshot().assist).toMatchObject({
      rulerEnabled: false,
      cleanTypographyEnabled: true,
      hudCollapsed: true,
      pacerTargetWpm: null,
    });
  });

  it('should auto-activate via lazy wake-up when content appears 12 seconds after an initially empty page', async () => {
    document.body.innerHTML = '<main id="empty-chat"></main>';
    const getController = registerContentTracking(context());
    // Pass initial 600ms + 8s fast probe window + extra 3.4s (12s total)
    await vi.advanceTimersByTimeAsync(12_000);
    expect(getController()).toBeNull();

    // Insert 500-word article at t=12s
    document.querySelector('#empty-chat')!.innerHTML =
      `<article><p>${'文'.repeat(200)}</p><p>${'字'.repeat(150)}</p><p>${'章'.repeat(150)}</p></article>`;
    await vi.advanceTimersByTimeAsync(1_600);
    const active = getController();
    expect(active).not.toBeNull();
    expect(active?.getSnapshot()).toMatchObject({
      status: 'ACTIVE',
      totalWords: 500,
    });
  });

  it('should debounce and sync dynamically appended conversation turns during an active session', async () => {
    document.body.innerHTML = `<main id="chat"><article><p>${'一'.repeat(120)}</p><p>${'二'.repeat(120)}</p><p>${'三'.repeat(120)}</p></article></main>`;
    const getController = registerContentTracking(context());
    await vi.advanceTimersByTimeAsync(600);
    const active = getController();
    expect(active?.getSnapshot().totalWords).toBe(360);

    // Append a second conversation turn
    const turn2 = document.createElement('article');
    turn2.innerHTML = `<p>${'新'.repeat(240)}</p>`;
    document.querySelector('#chat')!.append(turn2);
    // Before 1200ms debounce settles, totalWords has not changed yet
    await vi.advanceTimersByTimeAsync(500);
    expect(active?.getSnapshot().totalWords).toBe(360);

    await vi.advanceTimersByTimeAsync(800);
    expect(active?.getSnapshot().totalWords).toBe(600);
    expect(active?.isDynamicContent).toBe(true);

    // Pausing stops dynamic sync until resumed
    await chrome.runtime.sendMessage({
      type: 'MANUAL_TOGGLE_TRACKING',
      payload: { action: 'PAUSE' },
    });
    const turn3 = document.createElement('article');
    turn3.innerHTML = `<p>${'停'.repeat(200)}</p>`;
    document.querySelector('#chat')!.append(turn3);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(active?.getSnapshot().totalWords).toBe(600);
  });
});
