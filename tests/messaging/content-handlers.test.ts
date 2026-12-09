// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { registerContentTracking } from '@/messaging/content-handlers';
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
  it('should rotate the session on the committed SPA entry and keep it across hash changes', async () => {
    const getController = registerContentTracking(context());
    await vi.advanceTimersByTimeAsync(600);
    const first = getController();
    expect(first?.getSnapshot().status).toBe('ACTIVE');

    window.dispatchEvent(new Event('wxt:locationchange'));
    await vi.advanceTimersByTimeAsync(10);
    expect(getController()).toBe(first);

    history.replaceState({}, '', '/articles/first#figure');
    navigation.dispatchEvent(new Event('currententrychange'));
    expect(getController()).toBe(first);
    history.pushState({}, '', '/articles/second?chapter=2');
    navigation.dispatchEvent(new Event('currententrychange'));
    expect(getController()).toBeNull();
    expect(first?.getSnapshot().status).toBe('COMPLETED');
    await vi.advanceTimersByTimeAsync(600);
    const second = getController();
    expect(second?.getSnapshot().status).toBe('ACTIVE');
    expect(second?.getSnapshot().sessionId).not.toBe(first?.getSnapshot().sessionId);

    window.dispatchEvent(new Event('pagehide'));
    expect(getController()).toBeNull();
    expect(second?.getSnapshot().status).toBe('COMPLETED');
  });
});
