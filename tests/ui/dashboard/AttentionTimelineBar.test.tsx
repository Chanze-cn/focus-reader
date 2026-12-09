// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { buildSessionTimeline } from '@/core/analytics/session-timeline';
import type { DiagnosticEvent } from '@/types/storage';
import { AttentionTimelineBar } from '@/ui/dashboard/AttentionTimelineBar';
import { attentionSlice } from '../../fixtures/reading-records';

afterEach(cleanup);

describe('attention timeline', () => {
  it('should preserve natural progress, pause gaps, all four states, and diagnostic offsets', () => {
    const events: DiagnosticEvent[] = [
      {
        sessionId: 'one',
        type: 'REGRESSION',
        offsetMs: 15_000,
        paragraphIndex: 1,
        paragraphPreview: null,
        durationMs: null,
      },
      {
        sessionId: 'one',
        type: 'STALL',
        offsetMs: 45_000,
        paragraphIndex: 3,
        paragraphPreview: '复杂段落',
        durationMs: 12_000,
      },
      {
        sessionId: 'one',
        type: 'TAB_SWITCH',
        offsetMs: 90_000,
        paragraphIndex: null,
        paragraphPreview: null,
        durationMs: 10_000,
      },
    ];
    const timeline = buildSessionTimeline(
      100_000,
      [
        attentionSlice('one', 0, 30_000),
        attentionSlice('one', 30_000, 40_000, 'SKIMMING'),
        attentionSlice('one', 40_000, 60_000, 'STALLED'),
        attentionSlice('one', 80_000, 100_000, 'DISTRACTED'),
      ],
      events,
    );
    render(<AttentionTimelineBar timeline={timeline} />);
    const bar = screen.getByRole('group', { name: '注意力时间轴' });
    const segments = within(bar).getAllByRole<HTMLButtonElement>('button');
    expect(segments.map(({ style }) => [style.left, style.width])).toEqual([
      ['0%', '30%'],
      ['30%', '10%'],
      ['40%', '20%'],
      ['80%', '20%'],
    ]);
    const markers = within(
      screen.getByRole('group', { name: '诊断事件' }),
    ).getAllByRole<HTMLButtonElement>('button');
    expect(markers.map(({ style }) => style.left)).toEqual(['15%', '45%', '90%']);
    fireEvent.focus(screen.getByRole('button', { name: /00:45 · 段落卡顿/ }));
    expect(screen.getByRole('status').textContent).toBe('00:45 · 段落卡顿 · 第 4 段 · 12s');
    fireEvent.pointerEnter(screen.getByRole('button', { name: /00:00 – 00:30 · 专注/ }));
    expect(screen.getByRole('status').textContent).toContain('30s · 推进 50 字');
  });

  it('should show a graceful empty timeline and use late recorded bounds when present', () => {
    const timeline = buildSessionTimeline(0, [], []);
    render(<AttentionTimelineBar timeline={timeline} />);
    expect(screen.getByText('这篇会话暂无时间轴数据。')).toBeDefined();
    const late = buildSessionTimeline(10_000, [attentionSlice('one', 0, 50_000)], []);
    expect(late.elapsedMs).toBe(50_000);
    expect(late.segments[0]?.widthPercent).toBe(100);
  });
});
