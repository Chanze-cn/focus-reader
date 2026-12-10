import type { ArticleDetectionResult } from '@/core/detector/article-detector';
import { PACER_TRAINING_THRESHOLD_MS } from '@/core/pacer/pacer-engine';
import type {
  AttentionState,
  ComprehensionScore,
  LiveSessionSnapshot,
  ParagraphMeta,
  SessionStatus,
} from '@/types/domain';
import type {
  BgResponse,
  DynamicArticleMeta,
  MessageResult,
  SessionEndPayload,
  SessionHeartbeatPayload,
  SessionRatingPayload,
  SessionStartPayload,
} from '@/types/messaging';
import type { AttentionSliceInput, DiagnosticEventInput } from '@/types/storage';
import { evaluateAttentionTick, ReadingProgress, TICK_INTERVAL_MS } from './attention-machine';
import { diagnosticEventKey, ReadingDiagnostics } from './diagnostics';
import { SignalCollector } from './signal-collector';
import { estimateReadingDurationMs } from '@/core/detector/word-counter';
import { calculateReadingWpm, calculateRemainingEstimatedMs } from './wpm-calculator';

const HEARTBEAT_INTERVAL_MS = 5_000;
const DYNAMIC_CONTENT_MIN_GROWTH_WORDS = 50;
const STATE_TIME_FIELD = {
  FOCUSED: 'focusedMs',
  SKIMMING: 'skimmingMs',
  STALLED: 'stalledMs',
  DISTRACTED: 'distractedMs',
} as const;

interface SessionTransport {
  start(payload: SessionStartPayload): Promise<unknown>;
  heartbeat(payload: SessionHeartbeatPayload): Promise<boolean>;
  end(payload: SessionEndPayload): Promise<unknown>;
  rate(payload: SessionRatingPayload): Promise<MessageResult<BgResponse<'SESSION_SUBMIT_RATING'>>>;
}

interface SessionControllerOptions {
  document: Document;
  article: ArticleDetectionResult;
  sessionId: string;
  url: string;
  triggerMode: SessionStartPayload['triggerMode'];
  baselineWpm: number;
  transport: SessionTransport;
  now?: () => number;
  setInterval?: (callback: () => void, delayMs: number) => number;
}

export class SessionController {
  private readonly view: Window;
  private readonly clock: () => number;
  private readonly startedAt: number;
  private readonly startPayload: SessionStartPayload;
  private readonly progress = new ReadingProgress();
  private readonly diagnostics = new ReadingDiagnostics();
  private readonly listeners = new Set<(snapshot: LiveSessionSnapshot) => void>();
  private readonly visibilityListener = new AbortController();
  private readonly counters = {
    elapsedMs: 0,
    tabVisibleMs: 0,
    focusedMs: 0,
    skimmingMs: 0,
    stalledMs: 0,
    distractedMs: 0,
    readWords: 0,
    focusedReadWords: 0,
    progressRatio: 0,
    maxScrollRatio: 0,
    regressionCount: 0,
    stallCount: 0,
    tabSwitchCount: 0,
  };
  private readonly pendingDiagnostics = new Map<string, DiagnosticEventInput>();
  private pendingSlices: AttentionSliceInput[] = [];
  private draftSlice: AttentionSliceInput | null = null;
  private awayEvent: DiagnosticEventInput | null = null;
  private collector: SignalCollector | null = null;
  private timer: number | undefined;
  private status: SessionStatus = 'ACTIVE';
  private state: AttentionState;
  private visible: boolean;
  private lastTickAt: number;
  private lastHeartbeatAt: number;
  private anchor: ParagraphMeta | null = null;
  private anchorDwellMs = 0;
  private comprehensionScore: ComprehensionScore | null = null;
  private ratingEffectiveWpm: number | null = null;
  private pacerRunningSince: number | null = null;
  private pacerRunningMs = 0;
  private pacerTargetWpm: number | null = null;
  private displayBaselineWpm: number;
  private popupInspectionUntil = -Infinity;
  private currentArticle: ArticleDetectionResult;
  private readonly initialTotalWords: number;
  private dynamicContent = false;
  private metaVersion = 0;
  private confirmedMetaVersion = 0;
  private readonly inFlightMetaVersions = new WeakMap<SessionHeartbeatPayload, number>();

  constructor(private readonly options: SessionControllerOptions) {
    const { document, article, sessionId, url, triggerMode, baselineWpm, transport } = options;
    if (!document.defaultView) throw new Error('Reading sessions require a browser window');
    this.view = document.defaultView;
    this.currentArticle = article;
    this.initialTotalWords = article.totalWords;
    this.displayBaselineWpm = baselineWpm;
    this.clock = options.now ?? (() => Math.round(performance.timeOrigin + performance.now()));
    this.startedAt = this.lastTickAt = this.lastHeartbeatAt = this.clock();
    this.visible = document.visibilityState === 'visible';
    this.state = this.visible ? 'FOCUSED' : 'DISTRACTED';
    this.startPayload = {
      sessionId,
      url,
      domain: new URL(url).hostname,
      triggerMode,
      isPacerUsed: false,
      startedAt: this.startedAt,
      baselineWpmAtStart: baselineWpm,
      title: article.title,
      totalWords: article.totalWords,
      cjkCharCount: article.cjkCharCount,
      latinWordCount: article.latinWordCount,
      estimatedDurationMs: article.estimatedDurationMs,
    };
    this.startSampling();
    document.addEventListener('visibilitychange', this.onVisibilityChange, {
      passive: true,
      signal: this.visibilityListener.signal,
    });
    // A later heartbeat carries the same metadata if the worker misses the start.
    void transport.start(this.startPayload).catch(() => undefined);
  }

  get article(): { rootElement: HTMLElement | null; paragraphs: readonly ParagraphMeta[] } {
    return this.currentArticle;
  }

  get isDynamicContent(): boolean {
    return this.dynamicContent;
  }

  get baselineWpm(): number {
    return this.options.baselineWpm;
  }

  syncArticle(nextArticle: ArticleDetectionResult): boolean {
    if (this.status === 'COMPLETED' || !nextArticle.isArticle || nextArticle.paragraphs.length === 0) {
      return false;
    }
    const prev = this.currentArticle;
    const nextTotalWords = Math.max(prev.totalWords, nextArticle.totalWords);
    const nextCjk = Math.max(prev.cjkCharCount, nextArticle.cjkCharCount);
    const nextLatin = Math.max(prev.latinWordCount, nextArticle.latinWordCount);
    const nextTitle = nextArticle.title || prev.title;
    const paragraphsChanged =
      nextArticle.paragraphs.length !== prev.paragraphs.length ||
      nextArticle.paragraphs.some((paragraph, index) => {
        const previous = prev.paragraphs[index];
        return (
          !previous ||
          previous.element !== paragraph.element ||
          previous.wordCount !== paragraph.wordCount
        );
      });
    const changed =
      nextTotalWords !== prev.totalWords ||
      nextTitle !== prev.title ||
      nextArticle.rootElement !== prev.rootElement ||
      paragraphsChanged;
    if (!changed) return false;

    if (nextTotalWords - this.initialTotalWords >= DYNAMIC_CONTENT_MIN_GROWTH_WORDS) {
      this.dynamicContent = true;
    }

    this.currentArticle = {
      ...nextArticle,
      title: nextTitle,
      totalWords: nextTotalWords,
      cjkCharCount: nextCjk,
      latinWordCount: nextLatin,
      estimatedDurationMs: estimateReadingDurationMs(nextTotalWords, this.options.baselineWpm),
    };
    this.syncStartPayloadMeta();
    this.metaVersion += 1;
    this.progress.syncParagraphs(this.currentArticle.paragraphs);
    this.collector?.updateParagraphs(
      this.currentArticle.paragraphs,
      this.currentArticle.rootElement,
    );
    this.counters.progressRatio = Math.min(
      1,
      this.counters.readWords / Math.max(this.currentArticle.totalWords, 1),
    );
    this.publish();
    return true;
  }

  updateDisplayBaseline(baselineWpm: number): void {
    if (baselineWpm === this.displayBaselineWpm) return;
    this.displayBaselineWpm = baselineWpm;
    this.publish();
  }

  setPacerPlayback(targetWpm: number | null): void {
    if (targetWpm !== null && (this.status !== 'ACTIVE' || !this.visible)) return;
    const at = this.now();
    if (this.pacerRunningSince !== null) this.pacerRunningMs += at - this.pacerRunningSince;
    this.pacerRunningSince = targetWpm === null ? null : at;
    if (targetWpm !== null) this.pacerTargetWpm = targetWpm;
  }

  getSnapshot(): LiveSessionSnapshot {
    const { baselineWpm, sessionId } = this.options;
    const article = this.currentArticle;
    const counters = this.counters;
    const currentWpm = calculateReadingWpm(counters).focusedWpm;
    return {
      sessionId,
      status: this.status,
      currentState: this.state,
      title: article.title,
      totalWords: article.totalWords,
      estimatedDurationMs:
        this.displayBaselineWpm === baselineWpm
          ? article.estimatedDurationMs
          : estimateReadingDurationMs(article.totalWords, this.displayBaselineWpm),
      readWords: counters.readWords,
      progressRatio: counters.progressRatio,
      maxScrollRatio: counters.maxScrollRatio,
      remainingEstimatedMs: calculateRemainingEstimatedMs(
        article.totalWords,
        counters.readWords,
        this.displayBaselineWpm,
        currentWpm,
      ),
      elapsedMs: counters.elapsedMs,
      tabVisibleMs: counters.tabVisibleMs,
      focusedMs: counters.focusedMs,
      skimmingMs: counters.skimmingMs,
      stalledMs: counters.stalledMs,
      distractedMs: counters.distractedMs,
      focusRate: counters.focusedMs / Math.max(counters.tabVisibleMs, 1),
      currentWpm,
      regressionCount: counters.regressionCount,
      stallCount: counters.stallCount,
      comprehensionScore: this.comprehensionScore,
      contentMode: this.dynamicContent ? 'DYNAMIC' : 'STATIC',
      dynamicWordDelta: Math.max(0, article.totalWords - this.initialTotalWords),
    };
  }

  subscribeSnapshot(listener: (snapshot: LiveSessionSnapshot) => void): () => void {
    listener(this.getSnapshot());
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  get effectiveWpmAtRating(): number | null {
    return this.ratingEffectiveWpm;
  }

  async submitRating(comprehensionScore: ComprehensionScore): Promise<boolean> {
    const payload = this.captureHeartbeat();
    const { sessionId, ...heartbeat } = payload;
    const isLive = this.status !== 'COMPLETED';
    try {
      const result = await this.options.transport.rate({
        sessionId,
        comprehensionScore,
        ...(isLive && { heartbeat }),
      });
      if (!result.ok) return false;
      if (isLive) this.confirmHeartbeat(payload);
      this.comprehensionScore = comprehensionScore;
      this.ratingEffectiveWpm = result.data.effectiveWpm;
      this.publish();
      return true;
    } catch {
      return false;
    }
  }

  pause(): void {
    if (this.status !== 'ACTIVE') return;
    const at = this.now();
    this.advance(at, true);
    this.finishAwayEvent();
    this.stopSampling();
    this.status = 'PAUSED';
    this.setPacerPlayback(null);
    this.publish();
    this.sendHeartbeat(at);
  }

  resume(): void {
    if (this.status !== 'PAUSED') return;
    this.lastTickAt = this.now();
    this.counters.elapsedMs = this.lastTickAt - this.startedAt;
    this.visible = this.options.document.visibilityState === 'visible';
    this.state = this.visible ? 'FOCUSED' : 'DISTRACTED';
    this.status = 'ACTIVE';
    this.startSampling();
    this.publish();
    this.sendHeartbeat(this.lastTickAt);
  }

  stop(): void {
    if (this.status === 'COMPLETED') return;
    const at = this.now();
    if (this.status === 'ACTIVE') this.advance(at, true);
    this.counters.elapsedMs = at - this.startedAt;
    this.finishAwayEvent();
    this.stopSampling();
    this.visibilityListener.abort();
    this.setPacerPlayback(null);
    const { sessionId, ...finalHeartbeat } = this.captureHeartbeat();
    this.status = 'COMPLETED';
    this.publish();
    this.listeners.clear();
    // Dispatch now, including unacknowledged slices, so pagehide needs no async continuation.
    void this.options.transport.end({ sessionId, finalHeartbeat }).catch(() => undefined);
  }

  touchPopupInspection(graceMs = 3_000): void {
    this.popupInspectionUntil = this.now() + graceMs;
  }

  private now(): number {
    return Math.max(this.lastTickAt, this.clock());
  }

  private publish(): void {
    if (!this.listeners.size) return;
    const snapshot = this.getSnapshot();
    for (const listener of this.listeners) listener(snapshot);
  }

  private startSampling(): void {
    this.collector = new SignalCollector(
      this.options.document,
      this.currentArticle.paragraphs,
      this.clock,
      this.currentArticle.rootElement,
    );
    const schedule = this.options.setInterval ?? this.view.setInterval.bind(this.view);
    this.timer = schedule(() => {
      const at = this.now();
      const previous = this.state;
      this.advance(at, false);
      if (previous !== this.state || at - this.lastHeartbeatAt >= HEARTBEAT_INTERVAL_MS) {
        this.sendHeartbeat(at);
      }
      this.publish();
    }, TICK_INTERVAL_MS);
  }

  private stopSampling(): void {
    this.view.clearInterval(this.timer);
    this.collector?.dispose();
    this.collector = null;
    this.anchor = null;
    this.anchorDwellMs = 0;
    this.diagnostics.resetMotion();
  }

  private onVisibilityChange = (): void => {
    const visible = this.options.document.visibilityState === 'visible';
    if (this.status !== 'ACTIVE' || visible === this.visible) return;
    const at = this.now();
    this.advance(at, true);
    this.visible = visible;
    this.collector?.resetMotion();
    this.diagnostics.resetMotion();
    this.anchorDwellMs = 0;
    this.state = visible ? 'FOCUSED' : 'DISTRACTED';
    if (visible) {
      this.finishAwayEvent();
    } else {
      this.popupInspectionUntil = -Infinity;
      this.setPacerPlayback(null);
      this.awayEvent = {
        type: 'TAB_SWITCH',
        offsetMs: this.counters.elapsedMs,
        paragraphIndex: this.anchor?.index ?? null,
        paragraphPreview: null,
        durationMs: null,
      };
      this.counters.tabSwitchCount += 1;
      this.queueDiagnostic(this.awayEvent);
    }
    this.sendHeartbeat(at);
    this.publish();
  };

  private finishAwayEvent(): void {
    if (!this.awayEvent) return;
    this.queueDiagnostic({
      ...this.awayEvent,
      durationMs: this.counters.elapsedMs - this.awayEvent.offsetMs,
    });
    this.awayEvent = null;
  }

  private advance(at: number, boundary: boolean): void {
    const start = this.lastTickAt - this.startedAt;
    const duration = at - this.lastTickAt;
    if (!this.collector || duration <= 0) return;
    this.lastTickAt = at;
    const offset = at - this.startedAt;
    const documentTitle = this.options.document.title.trim();
    if (documentTitle && documentTitle !== this.currentArticle.title) {
      this.currentArticle = { ...this.currentArticle, title: documentTitle };
      this.syncStartPayloadMeta();
      this.metaVersion += 1;
    }
    const sample = this.collector.sample(at);
    const anchor = this.visible ? sample.anchor : null;
    this.anchorDwellMs =
      anchor && anchor.index === this.anchor?.index
        ? this.anchorDwellMs + duration
        : anchor
          ? duration
          : 0;
    this.anchor = anchor;

    if (!boundary && this.visible && sample.isWindowFocused && !sample.isEditingInput) {
      this.queueDiagnostic(this.diagnostics.observeScroll(offset, sample.scrollY, anchor));
    }
    this.state = boundary
      ? this.state
      : evaluateAttentionTick(
          {
            ...sample,
            isTabVisible: this.visible,
            isWindowFocused:
              sample.isWindowFocused || (this.visible && at < this.popupInspectionUntil),
            currentViewportExpectedReadMs: this.progress.expectedUnreadMs(sample.visibleParagraphs),
            currentAnchorParagraphDwellMs: this.anchorDwellMs,
          },
          {
            baselineWpm: this.options.baselineWpm,
            anchorExpectedReadMs: anchor?.expectedReadMs ?? 0,
            recentRegressionCount: this.diagnostics.recentRegressionCount(offset),
          },
        );
    if (this.state === 'DISTRACTED') {
      this.anchorDwellMs = 0;
      this.diagnostics.resetMotion();
    }
    const words = this.progress.advance(sample.visibleParagraphs, this.state, duration);
    this.queueDiagnostic(this.diagnostics.observeDwell(offset, duration, anchor, this.state));
    const counters = this.counters;
    counters.elapsedMs = offset;
    counters.tabVisibleMs += this.visible ? duration : 0;
    counters[STATE_TIME_FIELD[this.state]] += duration;
    counters.readWords += words;
    counters.focusedReadWords += this.state === 'FOCUSED' ? words : 0;
    counters.progressRatio = Math.min(
      1,
      counters.readWords / Math.max(this.currentArticle.totalWords, 1),
    );
    if (this.visible)
      counters.maxScrollRatio = Math.max(counters.maxScrollRatio, sample.maxScrollRatio);
    counters.regressionCount = this.diagnostics.regressionCount;
    counters.stallCount = this.diagnostics.stallCount;
    if (this.draftSlice?.state === this.state && this.draftSlice.endOffsetMs === start) {
      this.draftSlice.endOffsetMs = offset;
      this.draftSlice.wordsReadDelta += words;
    } else {
      this.sealSlice();
      this.draftSlice = {
        state: this.state,
        startOffsetMs: start,
        endOffsetMs: offset,
        wordsReadDelta: words,
      };
    }
  }

  private queueDiagnostic(event: DiagnosticEventInput | null): void {
    if (event) this.pendingDiagnostics.set(diagnosticEventKey(event), event);
  }

  private sealSlice(): void {
    if (!this.draftSlice) return;
    this.pendingSlices.push(this.draftSlice);
    this.draftSlice = null;
  }

  private syncStartPayloadMeta(): void {
    this.startPayload.title = this.currentArticle.title;
    this.startPayload.totalWords = this.currentArticle.totalWords;
    this.startPayload.cjkCharCount = this.currentArticle.cjkCharCount;
    this.startPayload.latinWordCount = this.currentArticle.latinWordCount;
    this.startPayload.estimatedDurationMs = this.currentArticle.estimatedDurationMs;
    if (this.dynamicContent) this.startPayload.contentMode = 'DYNAMIC';
  }

  private captureHeartbeat(): SessionHeartbeatPayload {
    this.sealSlice();
    const runningMs = this.pacerRunningSince === null ? 0 : this.now() - this.pacerRunningSince;
    const trained = this.pacerRunningMs + runningMs > PACER_TRAINING_THRESHOLD_MS;
    const articleMeta: DynamicArticleMeta | undefined =
      this.metaVersion > this.confirmedMetaVersion
        ? {
            title: this.currentArticle.title,
            totalWords: this.currentArticle.totalWords,
            cjkCharCount: this.currentArticle.cjkCharCount,
            latinWordCount: this.currentArticle.latinWordCount,
            estimatedDurationMs: this.currentArticle.estimatedDurationMs,
            contentMode: this.dynamicContent ? 'DYNAMIC' : 'STATIC',
          }
        : undefined;
    const payload: SessionHeartbeatPayload = {
      sessionId: this.options.sessionId,
      ...(trained && this.pacerTargetWpm !== null && { pacerTargetWpm: this.pacerTargetWpm }),
      ...(articleMeta && { articleMeta }),
      sessionStart: { ...this.startPayload },
      status: this.status === 'PAUSED' ? 'PAUSED' : 'ACTIVE',
      counters: { ...this.counters },
      newSlices: [...this.pendingSlices],
      newDiagnostics: [...this.pendingDiagnostics.values()],
    };
    if (articleMeta) this.inFlightMetaVersions.set(payload, this.metaVersion);
    return payload;
  }

  private sendHeartbeat(at: number): void {
    this.lastHeartbeatAt = at;
    const payload = this.captureHeartbeat();
    void this.options.transport
      .heartbeat(payload)
      .then((confirmed) => {
        if (confirmed) this.confirmHeartbeat(payload);
      })
      .catch(() => undefined);
  }

  private confirmHeartbeat(payload: SessionHeartbeatPayload): void {
    const confirmedMeta = this.inFlightMetaVersions.get(payload);
    if (confirmedMeta !== undefined) {
      this.confirmedMetaVersion = Math.max(this.confirmedMetaVersion, confirmedMeta);
    }
    const through = payload.newSlices.at(-1)?.endOffsetMs ?? 0;
    this.pendingSlices = this.pendingSlices.filter((slice) => slice.endOffsetMs > through);
    for (const event of payload.newDiagnostics) {
      const key = diagnosticEventKey(event);
      if (this.pendingDiagnostics.get(key) === event) this.pendingDiagnostics.delete(key);
    }
  }
}
