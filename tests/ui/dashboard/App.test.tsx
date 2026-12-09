// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '~~/entrypoints/dashboard/App';
import { registerBackgroundHandlers } from '@/messaging/handlers';
import { db } from '@/storage/db';
import { getSessionDetail } from '@/storage/repositories/session-repo';
import { getDailyStat, recomputeDailyStat } from '@/storage/repositories/stats-repo';
import { getSettings } from '@/storage/settings-store';
import { toDateKey } from '@/utils/date';
import { attentionSlice, readingSession } from '../../fixtures/reading-records';

beforeEach(async () => {
  window.history.replaceState(null, '', '/dashboard.html');
  await db.open();
});

afterEach(async () => {
  cleanup();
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
  it('should show onboarding, persist theme changes, and expose the settings slot', async () => {
    render(<App />);
    expect(await screen.findByText('这个时段还没有阅读记录')).toBeDefined();
    const theme = screen.getByRole('combobox', { name: '主题' });
    fireEvent.change(theme, { target: { value: 'warm-paper' } });
    await waitFor(async () => expect((await getSettings()).theme).toBe('warm-paper'));
    expect(document.documentElement.dataset.theme).toBe('warm-paper');
    fireEvent.change(theme, { target: { value: 'dark' } });
    await waitFor(async () => expect((await getSettings()).theme).toBe('dark'));
    expect(document.documentElement.dataset.theme).toBe('dark');
    fireEvent.click(screen.getByRole('link', { name: '设置与数据备份' }));
    expect(screen.getByText('设置与数据备份将在后续版本开放。')).toBeDefined();
  });

  it('should show trends, change range, and navigate to diagnostics with that range', async () => {
    await seedSession('report');
    render(<App />);
    expect(await screen.findByRole('heading', { name: '阅读速度趋势' })).toBeDefined();
    expect(await screen.findByRole('heading', { name: '专注日历' })).toBeDefined();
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
});
