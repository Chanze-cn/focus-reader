// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as ReactDOMClient from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '~~/entrypoints/dashboard/App';
import { registerBackgroundHandlers } from '@/messaging/handlers';
import { db } from '@/storage/db';
import { getSessionDetail, STALE_SESSION_THRESHOLD_MS } from '@/storage/repositories/session-repo';
import { getDailyStat, recomputeDailyStat } from '@/storage/repositories/stats-repo';
import {
  DEFAULT_USER_SETTINGS,
  getSettings,
  getSiteRules,
  updateSettings,
} from '@/storage/settings-store';
import { toDateKey } from '@/utils/date';
import { shiftDateKey } from '@/core/analytics/reading-insights';
import { attentionSlice, readingSession } from '../../fixtures/reading-records';

vi.mock('react-dom/client', { spy: true });

beforeEach(async () => {
  window.history.replaceState(null, '', '/dashboard.html');
  await db.open();
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await db.delete();
});

async function seedSession(id: string): Promise<string> {
  const dateKey = toDateKey();
  await db.sessions.add(readingSession(id, { dateKey }));
  await db.attentionSlices.add(attentionSlice(id, 0, 100_000));
  await db.diagnosticEvents.add({
    sessionId: id,
    type: 'STALL',
    offsetMs: 65_000,
    paragraphIndex: 2,
    paragraphPreview: '这里需要放慢速度。',
    durationMs: 20_000,
  });
  await recomputeDailyStat(dateKey);
  return dateKey;
}

describe('dashboard entry point', () => {
  it('should show onboarding, persist theme changes, and open reading preferences', async () => {
    render(<App />);
    expect(await screen.findByText('这个时段还没有阅读记录')).toBeDefined();
    fireEvent.click(screen.getByRole('radio', { name: '护眼暖纸' }));
    await waitFor(async () => expect((await getSettings()).theme).toBe('warm-paper'));
    expect(document.documentElement.dataset.theme).toBe('warm-paper');
    fireEvent.click(screen.getByRole('radio', { name: '静谧深色' }));
    await waitFor(async () => expect((await getSettings()).theme).toBe('dark'));
    expect(document.documentElement.dataset.theme).toBe('dark');
    fireEvent.click(screen.getByRole('link', { name: '设置与数据备份' }));
    expect(await screen.findByRole('heading', { name: '外观与页面浮条' })).toBeDefined();
  });

  it('should save settings from the settings shortcut and require confirmation before resetting', async () => {
    window.history.replaceState(null, '', '/dashboard.html?tab=settings');
    render(<App />);
    const baseline = await screen.findByRole('spinbutton', { name: '个人基线阅读速度' });
    fireEvent.change(baseline, { target: { value: '360' } });
    fireEvent.blur(baseline);
    await waitFor(async () => expect((await getSettings()).baselineWpm).toBe(360));
    await updateSettings({ theme: 'warm-paper', rulerHeightPx: 84 });
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('warm-paper');
      expect((screen.getByRole('slider', { name: '高亮尺高度' }) as HTMLInputElement).value).toBe(
        '84',
      );
    });

    const reset = screen.getByRole('button', { name: '恢复默认设置' });
    fireEvent.click(reset);
    expect((await getSettings()).baselineWpm).toBe(360);
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    fireEvent.click(reset);
    fireEvent.click(screen.getByRole('button', { name: '确认恢复' }));
    expect(await screen.findByText('已恢复默认设置。')).toBeDefined();
    await expect(getSettings()).resolves.toEqual(DEFAULT_USER_SETTINGS);
  });

  it('should validate, search, edit and delete rules from both lists', async () => {
    window.history.replaceState(null, '', '/dashboard.html?tab=settings');
    render(<App />);
    const pattern = await screen.findByRole('textbox', { name: '域名或通配路径' });
    await waitFor(() => expect((pattern as HTMLInputElement).disabled).toBe(false));
    const add = screen.getByRole('button', { name: '添加规则' });
    fireEvent.change(pattern, { target: { value: '  ' } });
    fireEvent.click(add);
    expect(await screen.findByText(/请输入有效的域名/)).toBeDefined();
    await expect(getSiteRules()).resolves.toEqual([]);

    const wildcard = '*.readthedocs.io/guide/*';
    fireEvent.change(pattern, { target: { value: wildcard } });
    fireEvent.click(add);
    const edit = await screen.findByRole('button', { name: '编辑 ' + wildcard });
    fireEvent.click(edit);
    fireEvent.click(screen.getByRole('radio', { name: '黑名单' }));
    fireEvent.change(screen.getByRole('textbox', { name: '备注' }), {
      target: { value: '暂时停用' },
    });
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }));
    await waitFor(async () =>
      expect(await getSiteRules()).toMatchObject([
        { pattern: wildcard, policy: 'BLOCK', note: '暂时停用' },
      ]),
    );
    const search = screen.getByRole('searchbox', { name: '搜索规则' });
    fireEvent.change(search, { target: { value: 'unmatched' } });
    expect(screen.queryByText(wildcard)).toBeNull();
    fireEvent.change(search, { target: { value: '暂时停用' } });
    fireEvent.click(await screen.findByRole('button', { name: '删除 ' + wildcard }));
    await waitFor(async () => expect(await getSiteRules()).toEqual([]));
  });

  it('should show trends, change range, and navigate to diagnostics with that range', async () => {
    const dateKey = await seedSession('report');
    render(<App />);
    expect(await screen.findByRole('heading', { name: '阅读速度趋势' })).toBeDefined();
    expect(screen.getByText('周期内 EWPM 中位数')).toBeDefined();
    expect(await screen.findByRole('heading', { name: '专注日历' })).toBeDefined();
    const calendarDay = (key: string) =>
      document.querySelector<HTMLButtonElement>(`[data-calendar-day="${key}"]`)!;
    await waitFor(() => expect(calendarDay(dateKey)).not.toBeNull());
    const day = calendarDay(dateKey);
    const previous = shiftDateKey(dateKey, -1);
    fireEvent.click(day);
    expect(day.getAttribute('aria-pressed')).toBe('true');
    expect(day.tabIndex).toBe(0);
    expect(screen.getByText(new RegExp(`^${dateKey} · 专注 .* · 分心`))).toBeDefined();
    fireEvent.keyDown(day, { key: 'ArrowUp' });
    const before = calendarDay(previous);
    expect(before.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(before);
    expect(screen.getByText(new RegExp(`^${previous} · 专注`))).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: '近 7 天' }));
    expect(window.location.search).toContain('range=7');
    expect(await screen.findByRole('heading', { name: '累计有效阅读字数' })).toBeDefined();
    fireEvent.click(screen.getByRole('link', { name: '阅读诊断与训练洞察' }));
    expect(await screen.findByRole('heading', { name: '注意力耐力曲线' })).toBeDefined();
    expect(screen.getByRole('heading', { name: '回读流畅度趋势' })).toBeDefined();
    expect(screen.getByText('238 字/分')).toBeDefined();
  });

  it('should open deep-linked detail, save the rescore, and remove the record and daily totals', async () => {
    const dateKey = await seedSession('detail');
    const unregister = registerBackgroundHandlers();
    window.history.replaceState(null, '', '/dashboard.html?sessionId=detail');
    try {
      render(<App />);
      expect(await screen.findByRole('heading', { name: '本地阅读样例' })).toBeDefined();
      expect(screen.getByText('这里需要放慢速度。')).toBeDefined();
      expect(screen.getByText('实际专注')).toBeDefined();
      fireEvent.click(screen.getByRole('button', { name: '3 星' }));
      await waitFor(() =>
        expect(screen.getByRole('button', { name: '3 星' }).getAttribute('aria-pressed')).toBe(
          'true',
        ),
      );
      expect((await getSessionDetail('detail'))?.session.effectiveWpm).toBe(160);
      expect((await getDailyStat(dateKey))?.medianEffectiveWpm).toBe(160);
      fireEvent.click(screen.getByRole('button', { name: '删除记录' }));
      fireEvent.click(screen.getByRole('button', { name: '确认删除' }));
      expect(await screen.findByRole('heading', { name: '阅读历史' })).toBeDefined();
      expect(await getSessionDetail('detail')).toBeNull();
      expect(await getDailyStat(dateKey)).toBeUndefined();
      expect(window.location.search).not.toContain('sessionId');
    } finally {
      unregister();
    }
  });

  it('should settle stale sessions once before dashboard startup and allow confirmed deletion', async () => {
    const id = 'expired';
    const dateKey = await seedSession(id);
    const endedAt = Date.now() - STALE_SESSION_THRESHOLD_MS - 60_000;
    await db.sessions.update(id, { status: 'PAUSED', endedAt, startedAt: endedAt - 100_000 });
    const unregister = registerBackgroundHandlers();
    window.history.replaceState(null, '', '/dashboard.html?sessionId=' + id);
    const root = document.createElement('div');
    root.id = 'root';
    document.body.append(root);
    const createRoot = vi.mocked(ReactDOMClient.createRoot).mockClear();

    try {
      await act(async () => {
        await import('~~/entrypoints/dashboard/main');
      });
      const remove = await screen.findByRole<HTMLButtonElement>('button', { name: '删除记录' });
      expect(remove.disabled).toBe(false);
      expect((await getSessionDetail(id))?.session.status).toBe('COMPLETED');
      expect(chrome.runtime.sendMessage).toHaveBeenCalledExactlyOnceWith({
        type: 'RECONCILE_STALE_SESSIONS',
        payload: {},
      });
      fireEvent.click(remove);
      fireEvent.click(screen.getByRole('button', { name: '确认删除' }));
      expect(await screen.findByRole('heading', { name: '阅读历史' })).toBeDefined();
      expect(await getSessionDetail(id)).toBeNull();
      expect(await getDailyStat(dateKey)).toBeUndefined();
    } finally {
      act(() => createRoot.mock.results[0]?.value.unmount());
      root.remove();
      unregister();
    }
  });

  it('should reconcile a stale detail before deleting and protect sessions with an open tab', async () => {
    const dateKey = await seedSession('late-expired');
    const endedAt = Date.now() - STALE_SESSION_THRESHOLD_MS - 60_000;
    await db.sessions.update('late-expired', {
      status: 'ACTIVE',
      endedAt,
      startedAt: endedAt - 100_000,
    });
    const unregister = registerBackgroundHandlers();
    const query: (options: chrome.tabs.QueryInfo) => Promise<chrome.tabs.Tab[]> = chrome.tabs.query;
    vi.mocked(query).mockResolvedValue([{ id: 11 } as chrome.tabs.Tab]);
    Object.assign(chrome.storage, {
      session: { get: async () => ({ 'fr_active_reading_tab:11': 'late-expired' }) },
    });
    window.history.replaceState(null, '', '/dashboard.html?sessionId=late-expired');
    try {
      render(<App />);
      fireEvent.click(await screen.findByRole('button', { name: '删除记录' }));
      fireEvent.click(screen.getByRole('button', { name: '确认删除' }));
      expect((await screen.findByRole('alert')).textContent).toContain('仍关联阅读标签页');
      expect((await getSessionDetail('late-expired'))?.session.status).toBe('ACTIVE');

      vi.mocked(query).mockResolvedValue([]);
      fireEvent.click(screen.getByRole('button', { name: '删除记录' }));
      fireEvent.click(screen.getByRole('button', { name: '确认删除' }));
      expect(await screen.findByRole('heading', { name: '阅读历史' })).toBeDefined();
      expect(await getSessionDetail('late-expired')).toBeNull();
      expect(await getDailyStat(dateKey)).toBeUndefined();
    } finally {
      unregister();
    }
  });

  it('should display dynamic learning badge in SessionsTab and SessionReview for DYNAMIC sessions', async () => {
    await seedSession('dynamic-study');
    await db.sessions.update('dynamic-study', {
      title: 'Gemini 并发渲染深度问答',
      contentMode: 'DYNAMIC',
    });
    window.history.replaceState(null, '', '/dashboard.html?tab=sessions');
    render(<App />);
    expect(await screen.findByText('动态学习')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Gemini 并发渲染深度问答/ }));
    expect(await screen.findByRole('heading', { name: 'Gemini 并发渲染深度问答' })).toBeDefined();
    expect(screen.getByText('动态学习')).toBeDefined();
  });
});
