// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInPageControls } from '@/messaging/inpage-controls';
import {
  DEFAULT_USER_SETTINGS,
  getSettings,
  subscribeSettings,
  updateHudSettings,
} from '@/storage/settings-store';
import type { ComprehensionScore, LiveSessionSnapshot, ParagraphMeta } from '@/types/domain';
import { ReadingHudRoot } from '@/ui/hud/ReadingHudRoot';
import { readerParagraph, stubReaderViewport } from '../../core/tracker/fixtures';

function mockBackgroundReply(data: unknown): void {
  const sendMessage: (message: unknown) => Promise<unknown> = chrome.runtime.sendMessage;
  vi.mocked(sendMessage).mockResolvedValue({ ok: true, data });
}

function createSession(initial: Partial<LiveSessionSnapshot> = {}) {
  let snapshot: LiveSessionSnapshot = {
    sessionId: 'first-session',
    status: 'ACTIVE',
    currentState: 'FOCUSED',
    title: '阅读示例',
    totalWords: 2_480,
    readWords: 1_042,
    estimatedDurationMs: 660_000,
    progressRatio: 0.42,
    maxScrollRatio: 0.63,
    remainingEstimatedMs: 180_000,
    elapsedMs: 420_000,
    tabVisibleMs: 340_000,
    focusedMs: 252_000,
    skimmingMs: 40_000,
    stalledMs: 30_000,
    distractedMs: 18_000,
    focusRate: 0.74,
    currentWpm: 228,
    regressionCount: 2,
    stallCount: 1,
    comprehensionScore: null,
    contentMode: 'STATIC',
    dynamicWordDelta: 0,
    ...initial,
  };
  const listeners = new Set<(value: LiveSessionSnapshot) => void>();
  function publish(patch: Partial<LiveSessionSnapshot>): void {
    snapshot = { ...snapshot, ...patch };
    for (const listener of listeners) listener(snapshot);
  }
  const controller = {
    article: { rootElement: null as HTMLElement | null, paragraphs: [] as ParagraphMeta[] },
    baselineWpm: 220,
    setPacerPlayback: vi.fn(),
    getSnapshot: () => snapshot,
    subscribeSnapshot(listener: (value: LiveSessionSnapshot) => void) {
      listener(snapshot);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    pause: vi.fn(() => publish({ status: 'PAUSED' })),
    resume: vi.fn(() => publish({ status: 'ACTIVE' })),
    submitRating: vi.fn(async (comprehensionScore: ComprehensionScore) => {
      publish({ comprehensionScore });
      return true;
    }),
    effectiveWpmAtRating: 233,
  };
  return { controller, publish, listeners };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('in-page reading HUD', () => {
  it('should show each attention state and keep early speed in its measurement state', () => {
    const { controller, publish } = createSession({ currentWpm: null });
    const { container } = render(
      <ReadingHudRoot controller={controller} controls={createInPageControls()} />,
    );
    expect(screen.getByText('测速中…')).toBeDefined();
    expect(screen.getByText('专注中')).toBeDefined();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('42');
    expect(container.querySelector('.fr-hud-progress-scroll')?.getAttribute('style')).toContain(
      '0.63',
    );
    expect(container.querySelector('.fr-hud')?.classList.contains('tabular-nums')).toBe(true);
    for (const [currentState, label] of [
      ['SKIMMING', '扫读中'],
      ['STALLED', '卡顿提醒'],
      ['DISTRACTED', '暂离中'],
    ] as const) {
      act(() => publish({ currentState }));
      expect(screen.getByText(label)).toBeDefined();
      expect(container.querySelector('.fr-hud')?.getAttribute('data-state')).toBe(currentState);
    }
  });

  it('should show accurate details, pause and resume, minimize to a ring, and open the session route', async () => {
    const { controller } = createSession();
    const controls = createInPageControls();
    mockBackgroundReply({ tabId: 1 });
    render(<ReadingHudRoot controller={controller} controls={controls} />);
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    const details = within(screen.getByRole('region', { name: '阅读详情' }));
    for (const metric of [
      '2,480 字',
      '约 11 分钟',
      '4m 12s',
      '5m 40s',
      '专注率 74%',
      '228 字/分',
      '回读 2 次',
    ]) {
      expect(details.getByText(metric)).toBeDefined();
    }
    fireEvent.click(details.getByRole('button', { name: '暂停统计' }));
    expect(controller.pause).toHaveBeenCalledOnce();
    expect(screen.getByText('已暂停')).toBeDefined();
    fireEvent.click(details.getByRole('button', { name: '继续统计' }));
    expect(controller.resume).toHaveBeenCalledOnce();
    fireEvent.click(details.getByRole('button', { name: '高亮尺' }));
    expect(controls.getSnapshot().assist.rulerEnabled).toBe(true);
    expect(details.getByRole('button', { name: '高亮尺', pressed: true })).toBeDefined();
    await act(async () => {
      fireEvent.click(details.getByRole('button', { name: '在看板中查看详情' }));
    });
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'OPEN_DASHBOARD',
      payload: { route: 'sessions', sessionId: 'first-session' },
    });
    fireEvent.click(screen.getByRole('button', { name: '最小化阅读胶囊' }));
    expect(screen.queryByRole('region', { name: '阅读详情' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '恢复阅读胶囊，进度 42%' }));
    expect(screen.getByRole('button', { expanded: false })).toBeDefined();
  });

  it('should read HUD preferences and send dock and progress settings through the background', async () => {
    const { controller } = createSession();
    const controls = createInPageControls();
    mockBackgroundReply(null);
    const { container } = render(<ReadingHudRoot controller={controller} controls={controls} />);
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: '右上' }));
      fireEvent.click(screen.getByRole('switch', { name: '顶部进度条' }));
    });
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'UPDATE_HUD_SETTINGS',
      payload: { position: 'top-right' },
    });
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'UPDATE_HUD_SETTINGS',
      payload: { showTopProgressBar: false },
    });
    act(() =>
      controls.setSettings({
        ...DEFAULT_USER_SETTINGS,
        theme: 'warm-paper',
        hudSitePositions: { [window.location.hostname]: 'top-right' },
        showTopProgressBar: false,
      }),
    );
    expect(container.querySelector('.fr-hud-corner')?.getAttribute('data-position')).toBe(
      'top-right',
    );
    expect(container.querySelector('.fr-hud')?.getAttribute('data-theme')).toBe('warm-paper');
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('should cancel Pacer keys only when handled and restart from the visible paragraph', () => {
    vi.useFakeTimers();
    stubReaderViewport();
    const first = readerParagraph(0, 40, 10_000, 250);
    const second = readerParagraph(1, 40, 10_000, 600);
    const { controller } = createSession();
    const controls = createInPageControls();
    const { container } = render(
      <ReadingHudRoot
        controller={{
          ...controller,
          article: { rootElement: document.querySelector('article'), paragraphs: [first, second] },
        }}
        controls={controls}
      />,
    );
    function press(target: EventTarget, options: KeyboardEventInit): boolean {
      const event = new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        composed: true,
        ...options,
      });
      act(() => {
        target.dispatchEvent(event);
      });
      return event.defaultPrevented;
    }

    const space = { code: 'Space' };
    const altP = { altKey: true, code: 'KeyP' };
    expect(press(document.body, space)).toBe(false);
    expect(press(document.body, altP)).toBe(true);
    const overlay = container.querySelector<HTMLElement>('.fr-pacer-highlight')!;
    expect(overlay.dataset.mode).toBe('playing');
    expect(screen.getByText('Pacer 238')).toBeDefined();

    const host = document.createElement('div');
    host.innerHTML =
      '<input><textarea></textarea><div contenteditable><span>编辑</span></div><a href="#here">链接</a>';
    document.body.appendChild(host);
    const editor = document.createElement('input');
    host.attachShadow({ mode: 'open' }).append(editor);
    for (const target of [...host.querySelectorAll('input, textarea, span, a'), editor]) {
      expect(press(target, space)).toBe(false);
      expect(press(target, altP)).toBe(false);
    }
    host.remove();
    expect(press(document.body, { ...space, isComposing: true })).toBe(false);
    expect(press(document.body, space)).toBe(true);
    expect(screen.getByText('Pacer 暂停')).toBeDefined();
    expect(overlay.dataset.mode).toBe('paused');
    expect(press(document.body, { ...space, repeat: true })).toBe(true);
    expect(overlay.dataset.mode).toBe('paused');
    expect(press(document.body, space)).toBe(true);

    function scrollTo(y: number): void {
      vi.stubGlobal('scrollY', y);
      fireEvent.scroll(window);
      act(() => vi.advanceTimersToNextFrame());
    }

    scrollTo(600);
    scrollTo(400);
    expect(overlay.dataset.mode).toBe('review');
    expect(screen.getByText('回看暂停')).toBeDefined();
    expect(screen.getByText('回看已暂停')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: '关闭回看提示' }));
    expect(screen.queryByText('回看已暂停')).toBeNull();

    vi.mocked(first.element.getBoundingClientRect).mockReturnValue(new DOMRect(0, -300, 100, 200));
    expect(press(document.body, space)).toBe(true);
    act(() => vi.advanceTimersToNextFrame());
    expect(overlay.dataset.mode).toBe('playing');
    expect(overlay.style.transform).toBe('translate3d(0px, 600px, 0)');

    scrollTo(600);
    scrollTo(400);
    fireEvent.click(screen.getByRole('button', { name: '从此段继续' }));
    expect(screen.queryByText('回看已暂停')).toBeNull();
    expect(overlay.dataset.mode).toBe('playing');
    act(() => vi.advanceTimersByTime(12_000));
    expect(overlay.dataset.mode).toBe('finished');
    expect(press(document.body, space)).toBe(true);
    expect(overlay.dataset.mode).toBe('playing');
  });

  it('should move the ruler only on unhandled Alt and arrow shortcuts', () => {
    vi.useFakeTimers();
    const { controller } = createSession();
    const controls = createInPageControls();
    controls.updateAssist({ rulerEnabled: true, hudCollapsed: false });
    const { container } = render(<ReadingHudRoot controller={controller} controls={controls} />);
    const ruler = container.querySelector<HTMLElement>('.fr-reading-ruler')!;
    const readTop = () => parseFloat(ruler.style.getPropertyValue('--fr-ruler-top'));
    const initialTop = readTop();

    for (const [target, altKey, prevented, offset] of [
      [document.body, false, false, 0],
      [screen.getByRole('slider'), true, false, 0],
      [document.body, true, true, 8],
    ] as const) {
      const event = new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        key: 'ArrowDown',
        altKey,
      });
      act(() => {
        target.dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(prevented);
      act(() => vi.advanceTimersToNextFrame());
      expect(readTop()).toBe(initialTop + offset);
    }
  });

  it('should debounce the ruler setting, keep an unsaved preview, and load the persisted height on remount', async () => {
    vi.useFakeTimers();
    const controls = createInPageControls();
    controls.updateAssist({ rulerEnabled: true, hudCollapsed: false });
    const unsubscribe = subscribeSettings(controls.setSettings);
    const send: (message: unknown) => Promise<unknown> = chrome.runtime.sendMessage;
    vi.mocked(send).mockResolvedValueOnce({ ok: false, error: '保存失败' });
    vi.mocked(send).mockImplementation(async () => {
      await updateHudSettings('reader.example', { rulerHeightPx: 72 });
      return { ok: true, data: null };
    });

    const { controller } = createSession();
    const view = render(<ReadingHudRoot controller={controller} controls={controls} />);
    const slider = screen.getByRole('slider', { name: '高亮尺高度' });
    const changeHeight = (value: number) =>
      fireEvent.change(slider, { target: { value: String(value) } });
    const height = () =>
      view.container
        .querySelector<HTMLElement>('.fr-reading-ruler')
        ?.style.getPropertyValue('--fr-ruler-height');
    try {
      changeHeight(48);
      await act(async () => vi.advanceTimersByTimeAsync(200));
      changeHeight(64);
      expect(height()).toBe('64px');
      await act(async () => vi.advanceTimersByTimeAsync(299));
      expect(send).not.toHaveBeenCalled();
      await act(async () => vi.advanceTimersByTimeAsync(1));
      expect(send).toHaveBeenCalledExactlyOnceWith({
        type: 'UPDATE_HUD_SETTINGS',
        payload: { rulerHeightPx: 64 },
      });
      expect(height()).toBe('64px');
      expect(screen.getByRole('alert').textContent).toContain('无法保存高亮尺高度');

      changeHeight(72);
      await act(async () => vi.advanceTimersByTimeAsync(300));
      expect(screen.queryByRole('alert')).toBeNull();
      expect((await getSettings()).rulerHeightPx).toBe(72);
      changeHeight(84);
      view.unmount();
      await vi.advanceTimersByTimeAsync(300);
      expect(send).toHaveBeenCalledTimes(2);

      const replacementControls = createInPageControls();
      replacementControls.setSettings(await getSettings());
      replacementControls.updateAssist({ rulerEnabled: true, hudCollapsed: false });
      render(
        <ReadingHudRoot controller={createSession().controller} controls={replacementControls} />,
      );
      expect(screen.getByRole<HTMLInputElement>('slider').valueAsNumber).toBe(72);
    } finally {
      unsubscribe();
    }
  });

  it('should prompt once per session, submit a score, and allow a later correction', async () => {
    vi.useFakeTimers();
    const controls = createInPageControls();
    const first = createSession({ progressRatio: 0.849 });
    const second = createSession({ sessionId: 'second-session', progressRatio: 0.85 });
    const { rerender } = render(
      <ReadingHudRoot controller={first.controller} controls={controls} />,
    );
    expect(screen.queryByRole('region', { name: '理解度自评' })).toBeNull();
    act(() => first.publish({ progressRatio: 0.85 }));
    fireEvent.click(screen.getByRole('button', { name: '跳过' }));
    act(() => first.publish({ progressRatio: 0.99 }));
    expect(screen.queryByRole('region', { name: '理解度自评' })).toBeNull();

    rerender(<ReadingHudRoot controller={second.controller} controls={controls} />);
    expect(first.listeners.size).toBe(0);
    expect(screen.getByText('读完啦！这篇内容理解了多少？')).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '5 星 透彻' }));
    });
    expect(second.controller.submitRating).toHaveBeenCalledWith(5);
    expect(screen.getByRole('status').textContent).toContain('233 字/分');
    expect(screen.getByRole('status').textContent).toContain('比个人基线 +6%');
    act(() => vi.advanceTimersByTime(2_499));
    expect(screen.getByRole('status')).toBeDefined();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    fireEvent.click(screen.getByRole('button', { name: '修改理解度' }));
    expect(screen.getByRole('button', { name: '5 星 透彻', pressed: true })).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '4 星 大意' }));
    });
    expect(second.controller.submitRating).toHaveBeenLastCalledWith(4);
  });

  it('should require 30 focused seconds at the bottom and honor the automatic prompt preference', () => {
    const { controller, publish } = createSession({ maxScrollRatio: 1, focusedMs: 29_999 });
    const controls = createInPageControls();
    const settings = { ...DEFAULT_USER_SETTINGS, enablePostReadRatingPrompt: false };
    render(<ReadingHudRoot controller={controller} controls={controls} />);
    expect(screen.queryByRole('region', { name: '理解度自评' })).toBeNull();
    act(() => controls.setSettings(settings));
    act(() => publish({ focusedMs: 30_000 }));
    expect(screen.queryByRole('region', { name: '理解度自评' })).toBeNull();
    act(() => controls.setSettings({ ...settings, enablePostReadRatingPrompt: true }));
    expect(screen.getByRole('region', { name: '理解度自评' })).toBeDefined();
  });

  it('should hide the HUD during fullscreen and restore it on exit', () => {
    const { controller } = createSession();
    render(<ReadingHudRoot controller={controller} controls={createInPageControls()} />);
    let fullscreenElement: HTMLElement | null = document.body;
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreenElement,
    });
    try {
      fireEvent(document, new Event('fullscreenchange'));
      expect(screen.queryByRole('progressbar')).toBeNull();
      expect(screen.queryByRole('button', { expanded: false })).toBeNull();
      fullscreenElement = null;
      fireEvent(document, new Event('fullscreenchange'));
      expect(screen.getByRole('progressbar')).toBeDefined();
    } finally {
      Reflect.deleteProperty(document, 'fullscreenElement');
    }
  });

  it('should suppress automatic rating in DYNAMIC mode, show a 3s +N word toast, and allow manual rating', () => {
    vi.useFakeTimers();
    const { controller, publish } = createSession({
      contentMode: 'DYNAMIC',
      totalWords: 500,
      progressRatio: 0.9,
    });
    const controls = createInPageControls();
    render(<ReadingHudRoot controller={controller} controls={controls} />);

    // AC-1: 90% progress in DYNAMIC mode does NOT auto-open rating prompt
    expect(screen.queryByRole('region', { name: '理解度自评' })).toBeNull();

    // AC-2: +620 word growth shows gentle toast and merges rapid growth, hiding after 3000ms
    act(() => publish({ totalWords: 1_000, dynamicWordDelta: 500 }));
    expect(screen.getByRole('status').textContent).toBe('+500 字');
    act(() => vi.advanceTimersByTime(1_000));
    act(() => publish({ totalWords: 1_120, dynamicWordDelta: 620 }));
    expect(screen.getByRole('status').textContent).toBe('+620 字');
    act(() => vi.advanceTimersByTime(2_999));
    expect(screen.getByRole('status').textContent).toBe('+620 字');
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole('status')).toBeNull();

    // Manual rating and dynamic badge in HUD details still work
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    expect(screen.getByText('动态内容')).toBeDefined();
    expect(screen.getByRole('button', { name: '重新扫描正文' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: '理解度自评' }));
    expect(screen.getByRole('region', { name: '理解度自评' })).toBeDefined();
  });

  it('should continue Pacer playback across dynamically appended paragraphs without resetting position', () => {
    vi.useFakeTimers();
    stubReaderViewport();
    const p1 = readerParagraph(0, 10, 2_500, 120);
    const p2 = readerParagraph(1, 10, 2_500, 320);
    const { controller, publish } = createSession({ contentMode: 'DYNAMIC', totalWords: 20 });
    controller.article = { rootElement: document.querySelector('article'), paragraphs: [p1] };
    const controls = createInPageControls();
    controls.updateAssist({ pacerEnabled: true, pacerTargetWpm: 600 });

    render(<ReadingHudRoot controller={controller} controls={controls} />);
    expect(screen.getByText('Pacer 600')).toBeDefined();

    // Advance until p1 finishes -> Pacer enters finished state
    act(() => vi.advanceTimersByTime(2_000));
    expect(screen.getByText('Pacer 已结束')).toBeDefined();

    // Append p2 dynamically and publish snapshot update
    controller.article = { rootElement: document.querySelector('article'), paragraphs: [p1, p2] };
    act(() => publish({ totalWords: 30, dynamicWordDelta: 10 }));

    // Pressing Space resumes from the newly appended paragraph (p2)
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    });
    expect(screen.getByText('Pacer 600')).toBeDefined();
  });
});
