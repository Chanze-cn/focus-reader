// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInPageControls } from '@/messaging/inpage-controls';
import { DEFAULT_USER_SETTINGS } from '@/storage/settings-store';
import type { ComprehensionScore, LiveSessionSnapshot } from '@/types/domain';
import { ReadingHudRoot } from '@/ui/hud/ReadingHudRoot';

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
    ...initial,
  };
  const listeners = new Set<(value: LiveSessionSnapshot) => void>();
  function publish(patch: Partial<LiveSessionSnapshot>): void {
    snapshot = { ...snapshot, ...patch };
    for (const listener of listeners) listener(snapshot);
  }
  const controller = {
    article: { rootElement: null, paragraphs: [] },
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
      fireEvent.change(screen.getByRole('combobox', { name: '停靠位置' }), {
        target: { value: 'top-right' },
      });
      fireEvent.click(screen.getByRole('checkbox', { name: '顶部进度条' }));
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
});
