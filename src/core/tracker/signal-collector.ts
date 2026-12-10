import type { ParagraphMeta } from '@/types/domain';
import type { TickSignals } from './attention-machine';

const SCROLL_WINDOW_MS = 3_000;
export const MICRO_ACTIVITY_WINDOW_MS = 10_000;
const EDITING_INPUT_GRACE_MS = 2_000;
const SCROLL_CONTAINER_MIN_OVERFLOW_PX = 16;
const VIEWPORT_TOP_RATIO = 0.1;
const VIEWPORT_BOTTOM_RATIO = 0.8;
const ACTIVITY_EVENTS = ['wheel', 'mousemove', 'touchstart'] as const;
const SCROLLABLE_OVERFLOW = new Set(['auto', 'scroll', 'overlay']);

export type ScrollTarget = Window | HTMLElement;

export function resolveScrollContainer(
  rootElement: HTMLElement | null,
  doc: Document,
): ScrollTarget {
  const view = doc.defaultView ?? window;
  let current: HTMLElement | null = rootElement;
  while (current && current !== doc.body && current !== doc.documentElement) {
    const overflowY = view.getComputedStyle(current).overflowY || current.style.overflowY;
    if (
      SCROLLABLE_OVERFLOW.has(overflowY) &&
      current.clientHeight > 0 &&
      current.scrollHeight > current.clientHeight + SCROLL_CONTAINER_MIN_OVERFLOW_PX
    ) {
      return current;
    }
    current = current.parentElement;
  }
  return view;
}

function getDeepActiveElement(doc: Document): Element | null {
  const active = doc.activeElement;
  return active?.shadowRoot?.activeElement ?? active;
}

function isEditableElement(element: Element | null): boolean {
  if (!element) return false;
  const tag = element.localName;
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if ((element as HTMLElement).isContentEditable) return true;
  const contentEditable = element.getAttribute('contenteditable');
  if (contentEditable !== null && contentEditable.toLowerCase() !== 'false') return true;
  return element.getAttribute('role') === 'textbox';
}

export interface SignalSample extends Omit<
  TickSignals,
  'currentViewportExpectedReadMs' | 'currentAnchorParagraphDwellMs'
> {
  scrollY: number;
  maxScrollRatio: number;
  visibleParagraphs: ParagraphMeta[];
  anchor: ParagraphMeta | null;
  isEditingInput: boolean;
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
  private scrollTarget: ScrollTarget;
  private scrollListener?: AbortController;
  private observer?: IntersectionObserver;
  private observerRoot: HTMLElement | null = null;
  private height = -1;
  private unfocusedAt: number | null;
  private lastActivityAt: number;
  private lastEditableInputAt = -Infinity;
  private receivedActivity = false;
  private deepestScrollY = 0;

  constructor(
    private readonly doc: Document,
    paragraphs: readonly ParagraphMeta[],
    private readonly now: () => number,
    private rootElement: HTMLElement | null = null,
  ) {
    if (!doc.defaultView) throw new Error('Reading signals require a browser window');
    this.view = doc.defaultView;
    this.scrollTarget = resolveScrollContainer(this.rootElement, this.doc);
    this.lastActivityAt = now();
    this.unfocusedAt = doc.hasFocus() ? null : this.lastActivityAt;

    this.setMetadata(paragraphs);
    this.syncObserver();

    const options = { passive: true, signal: this.listeners.signal };
    const activity = (): void => {
      this.lastActivityAt = this.now();
      this.receivedActivity = true;
    };
    for (const event of ACTIVITY_EVENTS) this.view.addEventListener(event, activity, options);
    this.view.addEventListener(
      'keydown',
      (event) => {
        if (this.isEditableEvent(event)) {
          this.lastEditableInputAt = this.now();
          return;
        }
        activity();
      },
      options,
    );
    doc.addEventListener(
      'input',
      (event) => {
        if (this.isEditableEvent(event)) {
          this.lastEditableInputAt = this.now();
        }
      },
      options,
    );
    doc.addEventListener('selectionchange', activity, options);
    this.bindScrollListener(activity);
    this.view.addEventListener(
      'resize',
      () => {
        this.refreshScrollTarget(activity);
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

  private readonly onScrollActivity = (): void => {
    this.lastActivityAt = this.now();
    this.receivedActivity = true;
  };

  private isElementTarget(target: ScrollTarget): target is HTMLElement {
    return target !== this.view;
  }

  private isEditableEvent(event: Event): boolean {
    const target = event.target instanceof Element ? event.target : null;
    return isEditableElement(target) || isEditableElement(getDeepActiveElement(this.doc));
  }

  private setMetadata(paragraphs: readonly ParagraphMeta[]): void {
    this.metadata.clear();
    let precedingWords = 0;
    for (const paragraph of paragraphs) {
      this.metadata.set(paragraph.element, { paragraph, precedingWords });
      precedingWords += paragraph.wordCount;
    }
  }

  private getCurrentScrollY(): number {
    return this.isElementTarget(this.scrollTarget)
      ? Math.max(0, this.scrollTarget.scrollTop)
      : Math.max(0, this.view.scrollY);
  }

  private getCurrentViewportHeight(): number {
    return this.isElementTarget(this.scrollTarget)
      ? this.scrollTarget.clientHeight
      : this.view.innerHeight;
  }

  private bindScrollListener(activity: () => void): void {
    this.scrollListener?.abort();
    this.scrollListener = new AbortController();
    this.scrollTarget.addEventListener(
      'scroll',
      () => {
        activity();
        if (this.doc.visibilityState === 'visible') {
          this.deepestScrollY = Math.max(this.deepestScrollY, this.getCurrentScrollY());
        }
      },
      { passive: true, signal: this.scrollListener.signal },
    );
  }

  private refreshScrollTarget(activity: () => void = this.onScrollActivity): boolean {
    const nextTarget = resolveScrollContainer(this.rootElement, this.doc);
    if (nextTarget === this.scrollTarget) return false;
    this.scrollTarget = nextTarget;
    this.deepestScrollY =
      this.doc.visibilityState === 'visible' ? this.getCurrentScrollY() : 0;
    this.positions = [];
    this.bindScrollListener(activity);
    this.syncObserver();
    return true;
  }

  updateParagraphs(
    paragraphs: readonly ParagraphMeta[],
    rootElement?: HTMLElement | null,
  ): void {
    if (rootElement !== undefined) this.rootElement = rootElement;
    const previousElements = new Set(this.metadata.keys());
    this.setMetadata(paragraphs);
    for (const element of [...this.visible.keys()]) {
      const next = this.metadata.get(element);
      if (!next) {
        this.visible.delete(element);
      } else {
        this.visible.set(element, next.paragraph);
      }
    }
    const targetChanged = this.refreshScrollTarget();
    if (targetChanged || !this.observer) return;
    for (const element of previousElements) {
      if (!this.metadata.has(element)) {
        this.observer.unobserve?.(element);
      }
    }
    for (const element of this.metadata.keys()) {
      if (!previousElements.has(element)) {
        this.observer.observe(element);
      }
    }
  }

  private syncObserver(): void {
    const height = this.getCurrentViewportHeight();
    const root = this.isElementTarget(this.scrollTarget) ? this.scrollTarget : null;
    if (height === this.height && root === this.observerRoot && this.observer) return;
    this.height = height;
    this.observerRoot = root;
    this.observer?.disconnect();
    this.visible.clear();
    // IntersectionObserver resolves percentage margins from the root width.
    const top = height * VIEWPORT_TOP_RATIO;
    const bottom = height * (1 - VIEWPORT_BOTTOM_RATIO);
    const observerOptions: IntersectionObserverInit = {
      ...(root ? { root } : {}),
      rootMargin: `-${Math.round(top)}px 0px -${Math.round(bottom)}px 0px`,
      threshold: [0, 0.25, 0.5, 0.75, 1],
    };
    this.observer = new this.view.IntersectionObserver((entries) => {
      for (const entry of entries) {
        const metadata = this.metadata.get(entry.target);
        if (metadata && entry.isIntersecting && entry.intersectionRatio > 0) {
          this.visible.set(entry.target, metadata.paragraph);
        } else {
          this.visible.delete(entry.target);
        }
      }
    }, observerOptions);
    for (const element of this.metadata.keys()) this.observer.observe(element);
  }

  sample(time: number): SignalSample {
    this.syncObserver();
    const containerTop = this.isElementTarget(this.scrollTarget)
      ? this.scrollTarget.getBoundingClientRect().top
      : 0;
    const viewportCenter =
      containerTop + (this.height * (VIEWPORT_TOP_RATIO + VIEWPORT_BOTTOM_RATIO)) / 2;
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

    const scrollY = this.getCurrentScrollY();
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
    const isEditingInput =
      isEditableElement(getDeepActiveElement(this.doc)) ||
      time - this.lastEditableInputAt <= EDITING_INPUT_GRACE_MS;

    let scrollEnd: number;
    if (this.isElementTarget(this.scrollTarget)) {
      scrollEnd = this.scrollTarget.scrollHeight - this.height;
    } else {
      const article = this.rootElement?.isConnected
        ? this.rootElement.getBoundingClientRect()
        : null;
      const articleEndScrollY = article ? article.bottom + scrollY - this.height : 0;
      scrollEnd =
        article && article.height > this.height && articleEndScrollY > 0
          ? articleEndScrollY
          : (this.doc.scrollingElement ?? this.doc.documentElement).scrollHeight - this.height;
    }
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
      isEditingInput,
    };
  }

  resetMotion(): void {
    this.positions = [];
  }

  dispose(): void {
    this.listeners.abort();
    this.scrollListener?.abort();
    this.observer?.disconnect();
    this.visible.clear();
  }
}
