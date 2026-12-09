import type { ParagraphMeta } from '@/types/domain';
import type { TickSignals } from './attention-machine';

const SCROLL_WINDOW_MS = 3_000;
export const MICRO_ACTIVITY_WINDOW_MS = 10_000;
const VIEWPORT_TOP_RATIO = 0.1;
const VIEWPORT_BOTTOM_RATIO = 0.8;
const ACTIVITY_EVENTS = ['wheel', 'mousemove', 'keydown', 'touchstart'] as const;

export interface SignalSample extends Omit<
  TickSignals,
  'currentViewportExpectedReadMs' | 'currentAnchorParagraphDwellMs'
> {
  scrollY: number;
  maxScrollRatio: number;
  visibleParagraphs: ParagraphMeta[];
  anchor: ParagraphMeta | null;
}

export class SignalCollector {
  private readonly view: Window & typeof globalThis;
  private readonly listeners = new AbortController();
  private readonly visible = new Map<Element, ParagraphMeta>();
  private readonly metadata = new Map<
    Element,
    { paragraph: ParagraphMeta; precedingWords: number }
  >();
  private positions: { time: number; scrollY: number; words: number | null }[] = [];
  private observer?: IntersectionObserver;
  private height = -1;
  private unfocusedAt: number | null;
  private lastActivityAt: number;
  private receivedActivity = false;
  private deepestScrollY = 0;

  constructor(
    private readonly doc: Document,
    paragraphs: readonly ParagraphMeta[],
    private readonly now: () => number,
    private readonly rootElement: HTMLElement | null = null,
  ) {
    if (!doc.defaultView) throw new Error('Reading signals require a browser window');
    this.view = doc.defaultView;
    this.lastActivityAt = now();
    this.unfocusedAt = doc.hasFocus() ? null : this.lastActivityAt;

    let precedingWords = 0;
    for (const paragraph of paragraphs) {
      this.metadata.set(paragraph.element, { paragraph, precedingWords });
      precedingWords += paragraph.wordCount;
    }
    this.syncObserver();

    const options = { passive: true, signal: this.listeners.signal };
    const activity = (): void => {
      this.lastActivityAt = this.now();
      this.receivedActivity = true;
    };
    for (const event of ACTIVITY_EVENTS) this.view.addEventListener(event, activity, options);
    doc.addEventListener('selectionchange', activity, options);
    this.view.addEventListener(
      'scroll',
      () => {
        activity();
        if (this.doc.visibilityState === 'visible') {
          this.deepestScrollY = Math.max(this.deepestScrollY, this.view.scrollY);
        }
      },
      options,
    );
    this.view.addEventListener(
      'blur',
      () => {
        this.unfocusedAt ??= this.now();
      },
      options,
    );
    this.view.addEventListener(
      'focus',
      () => {
        this.unfocusedAt = null;
      },
      options,
    );
  }

  private syncObserver(): void {
    const height = this.view.innerHeight;
    if (height === this.height) return;
    this.height = height;
    this.observer?.disconnect();
    this.visible.clear();
    // IntersectionObserver resolves percentage margins from the root width.
    const top = height * VIEWPORT_TOP_RATIO;
    const bottom = height * (1 - VIEWPORT_BOTTOM_RATIO);
    this.observer = new this.view.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const metadata = this.metadata.get(entry.target);
          if (metadata && entry.isIntersecting && entry.intersectionRatio > 0) {
            this.visible.set(entry.target, metadata.paragraph);
          } else {
            this.visible.delete(entry.target);
          }
        }
      },
      {
        rootMargin: `-${Math.round(top)}px 0px -${Math.round(bottom)}px 0px`,
        threshold: [0, 0.25, 0.5, 0.75, 1],
      },
    );
    for (const element of this.metadata.keys()) this.observer.observe(element);
  }

  sample(time: number): SignalSample {
    this.syncObserver();
    const viewportCenter = (this.height * (VIEWPORT_TOP_RATIO + VIEWPORT_BOTTOM_RATIO)) / 2;
    let anchor: ParagraphMeta | null = null;
    let words: number | null = null;
    let closest = Infinity;
    const visibleParagraphs = [...this.visible.values()];
    for (const paragraph of visibleParagraphs) {
      const rect = paragraph.element.getBoundingClientRect();
      const distance = Math.max(rect.top - viewportCenter, viewportCenter - rect.bottom, 0);
      if (distance >= closest) continue;
      closest = distance;
      anchor = paragraph;
      const position = Math.max(
        0,
        Math.min(1, (viewportCenter - rect.top) / Math.max(rect.height, 1)),
      );
      words =
        (this.metadata.get(paragraph.element)?.precedingWords ?? 0) +
        position * paragraph.wordCount;
    }

    const scrollY = Math.max(0, this.view.scrollY);
    this.positions = this.positions.filter((position) => time - position.time <= SCROLL_WINDOW_MS);
    const first = this.positions[0];
    this.positions.push({ time, scrollY, words });
    const recent3sScrollPx = first ? scrollY - first.scrollY : 0;
    const recent3sEstimatedTransientWpm =
      first && first.words !== null && words !== null && recent3sScrollPx > 0
        ? (Math.max(0, words - first.words) * 60_000) / Math.max(1_000, time - first.time)
        : 0;
    const isTabVisible = this.doc.visibilityState === 'visible';
    if (isTabVisible) this.deepestScrollY = Math.max(this.deepestScrollY, scrollY);
    const idleDurationMs = Math.max(0, time - this.lastActivityAt);
    const article = this.rootElement?.isConnected ? this.rootElement.getBoundingClientRect() : null;
    const articleEndScrollY = article ? article.bottom + scrollY - this.height : 0;
    const scrollEnd =
      article && article.height > this.height && articleEndScrollY > 0
        ? articleEndScrollY
        : (this.doc.scrollingElement ?? this.doc.documentElement).scrollHeight - this.height;
    const maxScrollRatio = scrollEnd > 0 ? Math.min(1, this.deepestScrollY / scrollEnd) : 0;

    return {
      isTabVisible,
      isWindowFocused: this.unfocusedAt === null,
      unfocusedDurationMs: this.unfocusedAt === null ? 0 : Math.max(0, time - this.unfocusedAt),
      idleDurationMs,
      hasMicroActivity: this.receivedActivity && idleDurationMs <= MICRO_ACTIVITY_WINDOW_MS,
      recent3sScrollPx,
      recent3sEstimatedTransientWpm,
      scrollY,
      maxScrollRatio,
      visibleParagraphs,
      anchor,
    };
  }

  resetMotion(): void {
    this.positions = [];
  }

  dispose(): void {
    this.listeners.abort();
    this.observer?.disconnect();
    this.visible.clear();
  }
}
