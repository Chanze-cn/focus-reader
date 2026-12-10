// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ActiveTabStatus, BgRequest, TabRequest } from '@/types/messaging';
import { registerBackgroundHandlers } from '@/messaging/handlers';
import { db } from '@/storage/db';
import { getSiteRules, updateSettings } from '@/storage/settings-store';
import { toDateKey } from '@/utils/date';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '~~/entrypoints/popup/App';

const ARTICLE_URL = 'https://reader.example/long';
const TAB_ID = 7;

function useTab(url: string): void {
  const query: (options: chrome.tabs.QueryInfo) => Promise<chrome.tabs.Tab[]> = chrome.tabs.query;
  vi.mocked(query).mockResolvedValue([{ id: TAB_ID, url } as chrome.tabs.Tab]);
}

function respondInTab(listener: (request: TabRequest) => Promise<unknown>): void {
  const send: (id: number, request: TabRequest) => Promise<unknown> = chrome.tabs.sendMessage;
  vi.mocked(send).mockImplementation((_id, request) => listener(request));
}

function articleStatus(): ActiveTabStatus {
  return {
    isArticle: true,
    snapshot: {
      sessionId: 'reading-session',
      status: 'ACTIVE',
      currentState: 'FOCUSED',
      title: '文章示例',
      totalWords: 2_480,
      readWords: 1_042,
      progressRatio: 0.42,
      maxScrollRatio: 0.5,
      estimatedDurationMs: 660_000,
      remainingEstimatedMs: 300_000,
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
    },
    assist: {
      rulerEnabled: false,
      cleanTypographyEnabled: false,
      pacerEnabled: false,
      pacerTargetWpm: null,
      hudCollapsed: true,
    },
  };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('popup', () => {
  it('should request the dashboard and show actionable feedback when the background is unavailable', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '打开全屏数据看板' }));
    expect((await screen.findByRole('alert')).textContent).toContain('请重试');
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'OPEN_DASHBOARD',
      payload: {},
    });

    const sendMessage: (message: BgRequest) => Promise<unknown> = chrome.runtime.sendMessage;
    vi.mocked(sendMessage).mockImplementation(async (message) =>
      message.type === 'OPEN_DASHBOARD'
        ? { ok: true, data: { tabId: 1 } }
        : { ok: false, error: 'Unavailable' },
    );
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: '打开全屏数据看板' })),
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('should show the current metrics and control pause, resume, assist tools and session routing', async () => {
    useTab(ARTICLE_URL);
    const status = articleStatus();
    const snapshot = status.snapshot!;
    respondInTab(async (request) => {
      if (request.type === 'MANUAL_TOGGLE_TRACKING') {
        snapshot.status = request.payload.action === 'PAUSE' ? 'PAUSED' : 'ACTIVE';
      }
      if (request.type === 'UPDATE_INPAGE_ASSIST') {
        Object.assign(status.assist, request.payload);
        return { ok: true, data: status.assist };
      }
      return { ok: true, data: structuredClone(status) };
    });

    render(<App />);
    const card = within(await screen.findByRole('region', { name: '文章示例' }));
    for (const text of ['2,480 字', '约 11 分钟', '4m 12s', '5m 40s', '228 字/分', '2 次']) {
      expect(card.getByText(text)).toBeDefined();
    }
    expect(card.getByRole('meter').getAttribute('aria-valuenow')).toBe('74');
    expect(card.getByRole<HTMLProgressElement>('progressbar').value).toBe(42);

    fireEvent.click(card.getByRole('button', { name: '暂停阅读' }));
    const resume = await card.findByRole('button', { name: '继续阅读' });
    expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(TAB_ID, {
      type: 'MANUAL_TOGGLE_TRACKING',
      payload: { action: 'PAUSE' },
    });
    fireEvent.click(resume);
    await card.findByRole('button', { name: '暂停阅读' });

    for (const [label, key] of [
      ['高亮尺', 'rulerEnabled'],
      ['排版净化', 'cleanTypographyEnabled'],
      ['配速训练', 'pacerEnabled'],
    ] as const) {
      fireEvent.click(card.getByRole('button', { name: label, pressed: false }));
      await card.findByRole('button', { name: label, pressed: true });
      expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(TAB_ID, {
        type: 'UPDATE_INPAGE_ASSIST',
        payload: { [key]: true },
      });
    }

    await act(async () => fireEvent.click(card.getByRole('button', { name: '查看本篇复盘' })));
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'OPEN_DASHBOARD',
      payload: { route: 'sessions', sessionId: 'reading-session' },
    });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '全局设置' })));
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'OPEN_DASHBOARD',
      payload: { route: 'settings' },
    });
  });

  it('should poll the tab snapshot once per second and stop when the popup closes', async () => {
    vi.useFakeTimers();
    useTab(ARTICLE_URL);
    const status = articleStatus();
    const snapshot = status.snapshot!;
    respondInTab(async () => ({ ok: true, data: structuredClone(status) }));
    const view = render(<App />);
    await act(async () => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByRole('heading', { name: '文章示例' })).toBeDefined();
    expect(screen.getByText('专注中').className).toContain('bg-fr-focused-soft');
    snapshot.focusedMs = 253_000;
    snapshot.currentState = 'SKIMMING';
    await act(async () => vi.advanceTimersByTimeAsync(999));
    expect(screen.queryByText('4m 13s')).toBeNull();
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(screen.getByText('4m 13s')).toBeDefined();
    expect(screen.getByText('扫读中').className).toContain('bg-fr-skimming-soft');
    expect(screen.getByRole('progressbar').getAttribute('data-state')).toBe('SKIMMING');
    for (const [state, label, tone] of [
      ['STALLED', '卡顿提醒', 'bg-fr-stalled-soft'],
      ['DISTRACTED', '暂离中', 'bg-fr-subtle'],
    ] as const) {
      snapshot.currentState = state;
      await act(async () => vi.advanceTimersByTimeAsync(1_000));
      expect(screen.getByText(label).className).toContain(tone);
      expect(screen.getByRole('progressbar').getAttribute('data-state')).toBe(state);
    }
    snapshot.status = 'PAUSED';
    snapshot.currentState = 'FOCUSED';
    await act(async () => vi.advanceTimersByTimeAsync(1_000));
    expect(screen.getByText('已暂停').className).toContain('bg-fr-subtle');
    expect(screen.getByRole('progressbar').getAttribute('data-state')).toBe('DISTRACTED');
    expect(chrome.tabs.sendMessage).toHaveBeenCalledTimes(5);
    view.unmount();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(chrome.tabs.sendMessage).toHaveBeenCalledTimes(5);
  });

  it('should offer a manual start and keep the control available when the page has too little text', async () => {
    useTab(ARTICLE_URL);
    let allowManual = false;
    let active = false;
    const status = articleStatus();
    respondInTab(async (request) => {
      if (request.type === 'MANUAL_TOGGLE_TRACKING') active = allowManual;
      return { ok: true, data: active ? status : { ...status, isArticle: false, snapshot: null } };
    });
    render(<App />);
    const start = await screen.findByRole('button', { name: '在此页手动开启阅读监控' });
    expect(screen.getByText(/正文较短/)).toBeDefined();
    fireEvent.click(start);
    expect((await screen.findByRole('alert')).textContent).toContain('足够的可读正文');
    expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(TAB_ID, {
      type: 'MANUAL_TOGGLE_TRACKING',
      payload: { action: 'START' },
    });
    allowManual = true;
    await waitFor(() => expect((start as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(start);
    await screen.findByRole('heading', { name: '文章示例' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('should keep system tabs out of the content-script message path', async () => {
    useTab('chrome://settings');
    render(<App />);
    await screen.findByText(/浏览器系统页面无法启用阅读助手/);
    expect(chrome.tabs.sendMessage).not.toHaveBeenCalled();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('should offer to reload a page opened before the content script could connect', async () => {
    useTab(ARTICLE_URL);
    render(<App />);
    const reload = await screen.findByRole('button', { name: '刷新当前页' });
    expect(screen.queryByRole('alert')).toBeNull();
    vi.mocked(chrome.tabs.reload).mockImplementation(async () => {
      respondInTab(async () => ({ ok: true, data: articleStatus() }));
    });
    fireEvent.click(reload);
    await screen.findByRole('heading', { name: '文章示例' });
    expect(chrome.tabs.reload).toHaveBeenCalledExactlyOnceWith(TAB_ID);
  });

  it('should persist the three host choices and notify the active page after the rule is saved', async () => {
    useTab(ARTICLE_URL);
    await updateSettings({ defaultTriggerMode: 'MANUAL_ONLY' });
    const active = articleStatus();
    const inactive = { ...active, isArticle: false, snapshot: null };
    let status: ActiveTabStatus = inactive;
    const applied: string[] = [];
    respondInTab(async (request) => {
      if (request.type === 'SITE_RULE_UPDATED') {
        const [rule] = await getSiteRules();
        status = rule?.policy === 'FORCE_ALLOW' ? active : inactive;
        applied.push(rule?.policy ?? 'AUTO');
      }
      return { ok: true, data: status };
    });
    render(<App />);
    await screen.findByText(/当前为手动模式/);
    const allow = await screen.findByRole('radio', { name: '始终开启' });
    fireEvent.click(allow);
    await screen.findByRole('heading', { name: '文章示例' });
    expect(screen.getByRole('radio', { name: '始终开启', checked: true })).toBeDefined();
    expect(await getSiteRules()).toMatchObject([
      { pattern: 'reader.example', policy: 'FORCE_ALLOW' },
    ]);

    fireEvent.click(screen.getByRole('radio', { name: '在此站禁用' }));
    await screen.findByText(/此站的阅读监控已禁用/);
    expect(screen.queryByRole('button', { name: '在此页手动开启阅读监控' })).toBeNull();
    await waitFor(() => expect(applied).toEqual(['FORCE_ALLOW', 'BLOCK']));
    expect(await getSiteRules()).toMatchObject([{ pattern: 'reader.example', policy: 'BLOCK' }]);

    const auto = screen.getByRole<HTMLInputElement>('radio', { name: '智能自动' });
    await waitFor(() => expect(auto.matches(':disabled')).toBe(false));
    fireEvent.click(auto);
    await screen.findByText(/当前为手动模式/);
    await waitFor(() => expect(applied).toEqual(['FORCE_ALLOW', 'BLOCK', 'AUTO']));
    expect(await getSiteRules()).toEqual([]);
  });

  it('should show the saved daily totals, goal fraction and mean speed relative to the personal baseline', async () => {
    const unregister = registerBackgroundHandlers();
    try {
      await updateSettings({ baselineWpm: 220, dailyFocusGoalMinutes: 30 });
      await db.dailyStats.put({
        dateKey: toDateKey(),
        sessionCount: 3,
        completedCount: 2,
        totalReadWords: 3_742,
        totalTabVisibleMs: 1_650_000,
        totalFocusedMs: 1_320_000,
        avgFocusRate: 0.8,
        medianFocusedWpm: 230,
        medianEffectiveWpm: 218,
        avgEffectiveWpm: 233,
        totalRegressions: 0,
        regressionsPer1kWords: 0,
        pacerSessionCount: 0,
      });

      render(<App />);
      const today = within(screen.getByRole('region', { name: '今日训练简报' }));
      await today.findByText('22 / 30 分钟');
      expect(today.getByText('3,742 字')).toBeDefined();
      expect(today.getByText('233 字/分')).toBeDefined();
      expect(today.getByText('+6%').getAttribute('title')).toContain('个人基线');
      expect(today.getByText('专注率 80%')).toBeDefined();
      const progress = today.getByRole<HTMLProgressElement>('progressbar');
      expect(progress.value / progress.max).toBeCloseTo(22 / 30);
    } finally {
      cleanup();
      unregister();
      await db.delete();
    }
  });

  it('should show dynamic conversation badge and trigger RESCAN from Popup', async () => {
    useTab('https://chat.example.com/c/1');
    const dynamicStatus = articleStatus();
    dynamicStatus.snapshot!.contentMode = 'DYNAMIC';
    dynamicStatus.snapshot!.totalWords = 1_200;
    const actions: string[] = [];
    const sendToTabMock: (tabId: number, message: unknown) => Promise<unknown> =
      chrome.tabs.sendMessage;
    vi.mocked(sendToTabMock).mockImplementation(async (_tabId, raw) => {
      const message = raw as { type: string; payload?: { action?: string } };
      if (message.type === 'MANUAL_TOGGLE_TRACKING' && message.payload?.action) {
        actions.push(message.payload.action);
      }
      return { ok: true, data: dynamicStatus };
    });

    render(<App />);
    expect(await screen.findByText('动态对话')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: '重扫正文' }));
    await waitFor(() => expect(actions).toEqual(['RESCAN']));
  });
});
