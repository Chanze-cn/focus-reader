import { useState, type ReactElement } from 'react';
import type { SessionTimeline } from '@/core/analytics/session-timeline';
import { ATTENTION_STATES, type DiagnosticEventType } from '@/types/domain';
import type { AttentionSlice, DiagnosticEvent } from '@/types/storage';
import { cn } from '@/utils/cn';
import { formatDuration, formatWordCount } from '@/utils/format';
import { ATTENTION_LABELS, EVENT_LABELS, formatOffset } from './format-dashboard';

const TIMELINE_COLORS = {
  FOCUSED: 'var(--fr-hud-focused)',
  SKIMMING: 'var(--fr-hud-skimming)',
  STALLED: 'var(--fr-hud-stalled)',
  DISTRACTED: 'var(--fr-timeline-distracted)',
};

const LANES: Record<DiagnosticEventType, string> = {
  REGRESSION: 'top-0 rotate-45 rounded-[2px] bg-fr-stalled',
  STALL: 'top-3 rounded-full bg-fr-stalled',
  TAB_SWITCH: 'top-6 rounded-[2px] bg-fr-distracted',
};

function describeSlice(slice: AttentionSlice): string {
  const { state, startOffsetMs, endOffsetMs, wordsReadDelta } = slice;
  return (
    `${formatOffset(startOffsetMs)} – ${formatOffset(endOffsetMs)} · ${ATTENTION_LABELS[state]} ` +
    `${formatDuration(endOffsetMs - startOffsetMs)} · 推进 ${formatWordCount(wordsReadDelta)} 字`
  );
}

function describeEvent(event: DiagnosticEvent): string {
  const { offsetMs, type, paragraphIndex, durationMs } = event;
  const paragraph = paragraphIndex === null ? '' : ` · 第 ${paragraphIndex + 1} 段`;
  const duration = durationMs === null ? '' : ` · ${formatDuration(durationMs)}`;
  return `${formatOffset(offsetMs)} · ${EVENT_LABELS[type]}${paragraph}${duration}`;
}

export function AttentionTimelineBar({ timeline }: { timeline: SessionTimeline }): ReactElement {
  const [active, setActive] = useState<{ kind: 'slice' | 'event'; index: number }>();
  const slice = active?.kind === 'slice' ? timeline.segments[active.index]?.slice : undefined;
  const event = active?.kind === 'event' ? timeline.markers[active.index]?.event : undefined;

  if (!timeline.segments.length && !timeline.markers.length) {
    return <p className="text-sm text-fr-secondary">这篇会话暂无时间轴数据。</p>;
  }

  return (
    <div className="space-y-3 tabular-nums">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fr-secondary">
        {ATTENTION_STATES.map((state) => (
          <span key={state} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2 rounded-full"
              style={{ backgroundColor: TIMELINE_COLORS[state] }}
            />
            {ATTENTION_LABELS[state]}
          </span>
        ))}
      </div>
      <div className="px-2">
        {timeline.markers.length > 0 && (
          <div className="relative h-10" role="group" aria-label="诊断事件">
            {timeline.markers.map(({ event, leftPercent }, index) => {
              const label = describeEvent(event);
              const select = (): void => setActive({ kind: 'event', index });
              return (
                <button
                  key={event.id ?? index}
                  type="button"
                  aria-label={label}
                  title={label}
                  className={cn(
                    'absolute size-3 -translate-x-1/2 border-2 border-fr-surface',
                    LANES[event.type],
                  )}
                  style={{ left: `${leftPercent}%` }}
                  onClick={select}
                  onFocus={select}
                  onPointerEnter={select}
                />
              );
            })}
          </div>
        )}
        <div
          className="relative h-8 rounded-full bg-fr-subtle"
          role="group"
          aria-label="注意力时间轴"
        >
          {timeline.segments.map(({ slice, leftPercent, widthPercent }, index) => {
            const label = describeSlice(slice);
            const select = (): void => setActive({ kind: 'slice', index });
            return (
              <button
                key={slice.startOffsetMs}
                type="button"
                aria-label={label}
                title={label}
                className={cn(
                  'absolute h-full focus-visible:z-10',
                  leftPercent === 0 && 'rounded-l-full',
                  slice.endOffsetMs === timeline.elapsedMs && 'rounded-r-full',
                )}
                style={{
                  left: `${leftPercent}%`,
                  width: `${widthPercent}%`,
                  backgroundColor: TIMELINE_COLORS[slice.state],
                }}
                onClick={select}
                onFocus={select}
                onPointerEnter={select}
              />
            );
          })}
        </div>
        <div className="mt-1 flex justify-between text-xs text-fr-secondary">
          <span>00:00</span>
          <span>{formatOffset(timeline.elapsedMs)}</span>
        </div>
      </div>
      <output
        className="block min-h-8 rounded-md bg-fr-subtle px-3 py-1.5 text-sm text-fr-secondary"
        aria-live="polite"
      >
        {slice ? describeSlice(slice) : event ? describeEvent(event) : '选择色块或事件点查看详情。'}
      </output>
    </div>
  );
}
