import type { AttentionSlice, DiagnosticEvent } from '@/types/storage';

interface TimelineSegment {
  slice: AttentionSlice;
  leftPercent: number;
  widthPercent: number;
}

interface TimelineMarker {
  event: DiagnosticEvent;
  leftPercent: number;
}

export interface SessionTimeline {
  elapsedMs: number;
  segments: TimelineSegment[];
  markers: TimelineMarker[];
}

export function buildSessionTimeline(
  elapsedMs: number,
  slices: readonly AttentionSlice[],
  events: readonly DiagnosticEvent[],
): SessionTimeline {
  let end = Math.max(0, elapsedMs);
  for (const slice of slices) end = Math.max(end, slice.endOffsetMs);
  for (const event of events) end = Math.max(end, event.offsetMs);
  const percent = (ms: number): number => (100 * ms) / Math.max(end, 1);

  return {
    elapsedMs: end,
    segments: slices.map((slice) => ({
      slice,
      leftPercent: percent(slice.startOffsetMs),
      widthPercent: percent(slice.endOffsetMs - slice.startOffsetMs),
    })),
    markers: events.map((event) => ({ event, leftPercent: percent(event.offsetMs) })),
  };
}
