import { useCallback, useState, type ReactElement } from 'react';
import {
  calendarDay,
  shiftDateKey,
  type DailyAttention,
  type DateRange,
} from '@/core/analytics/reading-insights';
import { useDashboardQuery } from '@/hooks/use-dashboard-query';
import { getDailyAttention } from '@/storage/repositories/analytics-repo';
import { ATTENTION_STATES } from '@/types/domain';
import { Card } from '@/ui/primitives/Card';
import { cn } from '@/utils/cn';
import { formatDuration } from '@/utils/format';
import { DashboardPending } from './DashboardStatus';
import { ATTENTION_COLORS, ATTENTION_LABELS, shortDate } from './format-dashboard';

const DAY_LENGTHS = ['focusedMs', 'skimmingMs', 'stalledMs', 'distractedMs'] as const;

// 日历按周纵向排列：上下移动一天，左右移动一周。
const CALENDAR_KEYS: Record<string, number | undefined> = {
  ArrowUp: -1,
  ArrowDown: 1,
  ArrowLeft: -7,
  ArrowRight: 7,
};

function totalAttention(day: DailyAttention): number {
  return day.focusedMs + day.skimmingMs + day.stalledMs + day.distractedMs;
}

function describeDay(day: DailyAttention): string {
  return DAY_LENGTHS.map((field, index) => {
    const state = ATTENTION_STATES[index]!;
    return `${ATTENTION_LABELS[state]} ${formatDuration(day[field])}`;
  }).join(' · ');
}

export function DailyFocusChart({ range }: { range: DateRange }): ReactElement {
  const query = useCallback(() => getDailyAttention(range), [range]);
  const result = useDashboardQuery(query);
  const [selectedDay, setSelectedDay] = useState<string>();

  if (result.status !== 'ready') {
    return <DashboardPending retry={result.status === 'error' ? result.retry : undefined} />;
  }

  const start = range.startDateKey ?? result.data[0]?.dateKey ?? range.endDateKey;
  const count = calendarDay(range.endDateKey) - calendarDay(start) + 1;
  const byDay = new Map(result.data.map((day) => [day.dateKey, day]));
  const days = Array.from({ length: count }, (_, index): DailyAttention => {
    const dateKey = shiftDateKey(start, index);
    return (
      byDay.get(dateKey) ?? { dateKey, focusedMs: 0, skimmingMs: 0, stalledMs: 0, distractedMs: 0 }
    );
  });
  const maxFocused = result.data.reduce((max, day) => Math.max(max, day.focusedMs), 1);
  const maxTotal = result.data.reduce((max, day) => Math.max(max, totalAttention(day)), 1);
  const leadingDays = (((calendarDay(start) + 3) % 7) + 7) % 7;
  const active =
    (selectedDay ? days.find((day) => day.dateKey === selectedDay) : undefined) ??
    result.data.at(-1);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Card className="min-w-0 space-y-4 p-5 sm:p-6">
        <h2 className="font-semibold">专注日历</h2>
        <div
          className="flex gap-2 overflow-x-auto pb-1"
          tabIndex={0}
          aria-label="按周排列的每日专注时长"
        >
          <div
            className="grid shrink-0 grid-rows-7 gap-1 text-[10px] leading-3 text-fr-secondary"
            aria-hidden="true"
          >
            {['一', '二', '三', '四', '五', '六', '日'].map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="grid grid-flow-col grid-rows-7 gap-1">
            {Array.from({ length: leadingDays }, (_, index) => (
              <span key={index} aria-hidden="true" />
            ))}
            {days.map(({ dateKey, focusedMs }, index) => {
              const text = `${dateKey} · 专注 ${formatDuration(focusedMs)}`;
              const selected = active?.dateKey === dateKey;
              const level = Math.ceil((4 * focusedMs) / maxFocused) / 4;
              return (
                <button
                  key={dateKey}
                  type="button"
                  data-calendar-day={dateKey}
                  aria-pressed={selected}
                  aria-label={text}
                  title={text}
                  tabIndex={selected || (!active && index === days.length - 1) ? 0 : -1}
                  onClick={() => setSelectedDay(dateKey)}
                  onFocus={() => setSelectedDay(dateKey)}
                  onKeyDown={(event) => {
                    const offset = CALENDAR_KEYS[event.key];
                    if (offset === undefined) return;
                    event.preventDefault();
                    const target = days[Math.max(0, Math.min(days.length - 1, index + offset))];
                    if (!target) return;
                    setSelectedDay(target.dateKey);
                    event.currentTarget.parentElement
                      ?.querySelector<HTMLButtonElement>(`[data-calendar-day="${target.dateKey}"]`)
                      ?.focus();
                  }}
                  className={cn(
                    'size-3 rounded-[3px] bg-fr-subtle aria-pressed:outline aria-pressed:outline-[1.5px] aria-pressed:outline-offset-1 aria-pressed:outline-fr-accent',
                  )}
                  style={
                    focusedMs
                      ? {
                          backgroundColor: `color-mix(in srgb, var(--fr-state-focused) ${level * 100}%, var(--fr-bg-subtle))`,
                        }
                      : undefined
                  }
                />
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-fr-secondary">
          <span className="mr-1">少</span>
          {[0, 0.25, 0.5, 0.75, 1].map((level) => (
            <span
              key={level}
              aria-hidden="true"
              className={cn('size-3 rounded-[3px]', level ? 'bg-fr-focused' : 'bg-fr-subtle')}
              style={level ? { opacity: level } : undefined}
            />
          ))}
          <span className="ml-1">多</span>
        </div>
      </Card>
      <Card className="min-w-0 space-y-4 p-5 sm:p-6">
        <h2 className="font-semibold">每日注意力时长</h2>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fr-secondary">
          {ATTENTION_STATES.map((state) => (
            <span key={state} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: ATTENTION_COLORS[state] }}
              />
              {ATTENTION_LABELS[state]}
            </span>
          ))}
        </div>
        <div className="overflow-x-auto">
          <div
            className="grid h-28 items-end gap-px border-b border-fr-border sm:gap-0.5"
            style={{ gridTemplateColumns: `repeat(${days.length}, minmax(3px, 1fr))` }}
          >
            {days.map((day) => {
              const ms = totalAttention(day);
              return ms ? (
                <button
                  key={day.dateKey}
                  type="button"
                  aria-pressed={active?.dateKey === day.dateKey}
                  className="flex flex-col-reverse overflow-hidden rounded-t-[3px] hover:opacity-75 aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-fr-accent"
                  style={{ height: `${(100 * ms) / maxTotal}%` }}
                  aria-label={`${day.dateKey} · ${describeDay(day)}`}
                  title={`${day.dateKey} · ${describeDay(day)}`}
                  onClick={() => setSelectedDay(day.dateKey)}
                  onFocus={() => setSelectedDay(day.dateKey)}
                  onPointerEnter={() => setSelectedDay(day.dateKey)}
                >
                  {DAY_LENGTHS.map((field, index) => (
                    <span
                      key={field}
                      className="w-full shrink-0"
                      style={{
                        height: `${(100 * day[field]) / ms}%`,
                        backgroundColor: ATTENTION_COLORS[ATTENTION_STATES[index]!],
                      }}
                    />
                  ))}
                </button>
              ) : (
                <span key={day.dateKey} aria-hidden="true" />
              );
            })}
          </div>
        </div>
        <div
          className="flex justify-between text-xs text-fr-secondary tabular-nums"
          aria-hidden="true"
        >
          <span>{shortDate(start)}</span>
          <span>{shortDate(range.endDateKey)}</span>
        </div>
        <p className="min-h-5 text-xs text-fr-secondary tabular-nums" aria-live="polite">
          {active ? `${active.dateKey} · ${describeDay(active)}` : '暂无注意力时长'}
        </p>
      </Card>
    </div>
  );
}
