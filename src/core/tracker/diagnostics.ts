import type { AttentionState, ParagraphMeta } from '@/types/domain';
import type { DiagnosticEventInput } from '@/types/storage';
import { stallThresholdMs } from './attention-machine';

const MIN_RETREAT_PX = 140;
const MIN_RETREAT_DWELL_MS = 1_500;
const TOP_NAVIGATION_PX = 100;
const TOP_NAVIGATION_WINDOW_MS = 2_000;
const REGRESSION_COOLDOWN_MS = 3_000;
const STALL_REGRESSION_WINDOW_MS = 15_000;

type Anchor = Pick<ParagraphMeta, 'index' | 'expectedReadMs' | 'previewText'>;
type ScrollSample = { scrollY: number; anchor: Anchor };
type Retreat = {
  origin: ScrollSample;
  startedAt: number;
  landedAt: number;
  used: boolean;
};

export function diagnosticEventKey(event: DiagnosticEventInput): string {
  return `${event.type}:${event.offsetMs}:${event.paragraphIndex}`;
}

export class ReadingDiagnostics {
  private previous: ScrollSample | null = null;
  private retreat: Retreat | null = null;
  private regressions: number[] = [];
  private totalRegressions = 0;
  private readonly paragraphDwell = new Map<number, number>();
  private readonly stalls = new Map<number, { offsetMs: number; durationMs: number }>();

  get regressionCount(): number {
    return this.totalRegressions;
  }

  get stallCount(): number {
    return this.stalls.size;
  }

  resetMotion(): void {
    this.previous = null;
    this.retreat = null;
  }

  recentRegressionCount(offsetMs: number): number {
    return this.regressions.filter((at) => offsetMs - at <= STALL_REGRESSION_WINDOW_MS).length;
  }

  observeScroll(
    offsetMs: number,
    scrollY: number,
    anchor: Anchor | null,
  ): DiagnosticEventInput | null {
    const previous = this.previous;
    this.previous = anchor ? { scrollY, anchor } : null;
    if (
      !previous ||
      !anchor ||
      scrollY > previous.scrollY ||
      anchor.index > previous.anchor.index
    ) {
      this.retreat = null;
      return null;
    }

    if (!this.retreat && scrollY < previous.scrollY) {
      this.retreat = { origin: previous, startedAt: offsetMs, landedAt: offsetMs, used: false };
    }
    const retreat = this.retreat;
    if (!retreat || retreat.used) return null;
    if (scrollY < TOP_NAVIGATION_PX && offsetMs - retreat.startedAt <= TOP_NAVIGATION_WINDOW_MS) {
      retreat.used = true;
      return null;
    }
    if (scrollY !== previous.scrollY || anchor.index !== previous.anchor.index)
      retreat.landedAt = offsetMs;
    if (
      retreat.origin.scrollY - scrollY < MIN_RETREAT_PX ||
      anchor.index >= retreat.origin.anchor.index ||
      offsetMs - retreat.landedAt < MIN_RETREAT_DWELL_MS ||
      offsetMs - (this.regressions.at(-1) ?? -Infinity) < REGRESSION_COOLDOWN_MS
    ) {
      return null;
    }

    retreat.used = true;
    this.totalRegressions += 1;
    this.regressions = this.regressions.filter((at) => offsetMs - at <= STALL_REGRESSION_WINDOW_MS);
    this.regressions.push(offsetMs);
    return {
      type: 'REGRESSION',
      offsetMs,
      paragraphIndex: anchor.index,
      paragraphPreview: null,
      durationMs: null,
    };
  }

  observeDwell(
    offsetMs: number,
    durationMs: number,
    anchor: Anchor | null,
    state: AttentionState,
  ): DiagnosticEventInput | null {
    if (!anchor || state === 'DISTRACTED' || durationMs <= 0) return null;
    const dwell = (this.paragraphDwell.get(anchor.index) ?? 0) + durationMs;
    this.paragraphDwell.set(anchor.index, dwell);
    if (state !== 'STALLED' || dwell <= stallThresholdMs(anchor.expectedReadMs)) return null;

    const stall = this.stalls.get(anchor.index) ?? { offsetMs, durationMs: 0 };
    stall.durationMs += durationMs;
    this.stalls.set(anchor.index, stall);
    return {
      type: 'STALL',
      offsetMs: stall.offsetMs,
      paragraphIndex: anchor.index,
      paragraphPreview: anchor.previewText,
      durationMs: stall.durationMs,
    };
  }
}
