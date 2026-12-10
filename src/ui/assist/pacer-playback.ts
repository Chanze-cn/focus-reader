import { buildPacerSchedule, PacerProgress } from '@/core/pacer/pacer-engine';
import type { ParagraphMeta } from '@/types/domain';
import { measurePacerParagraph } from './pacer-layout';

const REVIEW_SCROLL_PX = 140;
const START_VIEWPORT_RATIO = 0.1;
const FOLLOW_THRESHOLD_RATIO = 0.75;
const FOLLOW_DESTINATION_RATIO = 0.3;

export type PacerMode = 'playing' | 'paused' | 'review' | 'finished';

export interface PacerOptions {
  targetWpm: number;
  autoScroll: boolean;
  suspended: boolean;
}

interface PacerPlayback {
  configure: (options: PacerOptions) => void;
  syncArticle: (article: {
    rootElement: HTMLElement | null;
    paragraphs: readonly ParagraphMeta[];
  }) => void;
  restart: () => void;
  togglePause: () => void;
  dispose: () => void;
}

export function mountPacerPlayback(
  overlay: HTMLDivElement,
  article: { rootElement: HTMLElement | null; paragraphs: readonly ParagraphMeta[] },
  onModeChange: (mode: PacerMode) => void,
  onTargetChange: (targetWpm: number | null) => void,
): PacerPlayback {
  let { paragraphs, rootElement } = article;
  const events = new AbortController();
  const listenerOptions = { passive: true, signal: events.signal };
  const progress = new PacerProgress();
  const shadowRoot = overlay.getRootNode();
  const print = window.matchMedia?.('print');
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(queueLayout) : null;
  let options: PacerOptions | undefined;
  let mode: PacerMode = 'finished';
  let paragraph = -1;
  let resumeFromIndex: number | null = null;
  let layout: ReturnType<typeof measurePacerParagraph> | undefined;
  let stepStartedAt = 0;
  let timer: number | undefined;
  let frame: number | undefined;
  let followOnPaint = false;
  let layoutDirty = false;
  let following = false;
  let reverseWheelPx = 0;
  let peakScrollY = window.scrollY;
  let activeTarget: number | null = null;

  function canPlay(): boolean {
    return (
      mode === 'playing' &&
      !!options &&
      !options.suspended &&
      document.visibilityState === 'visible' &&
      !print?.matches
    );
  }

  function setMode(next: PacerMode): void {
    mode = next;
    overlay.dataset.mode = next;
    onModeChange(next);
  }

  function freezeStep(): void {
    if (timer === undefined) return;
    window.clearTimeout(timer);
    timer = undefined;
    progress.spend(performance.now() - stepStartedAt);
  }

  function cancelFollow(): void {
    if (!following) return;
    following = false;
    window.scrollTo({ top: window.scrollY, behavior: 'instant' });
  }

  function queuePaint(follow = false): void {
    followOnPaint ||= follow;
    frame ??= window.requestAnimationFrame(paint);
  }

  function queueLayout(): void {
    layoutDirty = true;
    queuePaint();
  }

  function paint(): void {
    frame = undefined;
    if (layoutDirty) {
      layoutDirty = false;
      refreshLayout();
    }
    const follow = followOnPaint && reverseWheelPx === 0;
    const reversal = reverseWheelPx;
    followOnPaint = false;
    reverseWheelPx = 0;
    if (canPlay()) {
      if (reversal >= REVIEW_SCROLL_PX || peakScrollY - window.scrollY >= REVIEW_SCROLL_PX) {
        setMode('review');
        synchronize();
      } else {
        if (reversal > 0) cancelFollow();
        peakScrollY = Math.max(peakScrollY, window.scrollY);
      }
    }

    const step = progress.step;
    const element = paragraphs[paragraph]?.element;
    if (!step || !element?.isConnected || !layout || options?.suspended || print?.matches) {
      overlay.hidden = true;
      return;
    }

    const rect = element.getBoundingClientRect();
    const split = step.totalSubLines > 1;
    const available = Math.max(0, rect.height - layout.topInset - layout.bottomInset);
    const height = split ? available / step.totalSubLines : rect.height;
    const top = split ? rect.top + layout.topInset + step.subLineIndex * height : rect.top;
    overlay.hidden = height <= 0 || rect.width <= 0;
    overlay.style.width = rect.width + 'px';
    overlay.style.height = height + 'px';
    overlay.style.transform = `translate3d(${rect.left}px, ${top}px, 0)`;

    if (
      follow &&
      !overlay.hidden &&
      canPlay() &&
      options?.autoScroll &&
      top > window.innerHeight * FOLLOW_THRESHOLD_RATIO
    ) {
      following = !reducedMotion?.matches;
      window.scrollBy({
        top: top - window.innerHeight * FOLLOW_DESTINATION_RATIO,
        behavior: following ? 'smooth' : 'instant',
      });
    }
  }

  function synchronize(follow = false): void {
    const nextTarget = canPlay() && progress.step ? (options?.targetWpm ?? null) : null;
    if (nextTarget === null) {
      freezeStep();
      cancelFollow();
    } else if (timer === undefined) {
      if (activeTarget === null) peakScrollY = window.scrollY;
      stepStartedAt = performance.now();
      timer = window.setTimeout(advance, progress.remainingMs);
    }
    if (activeTarget !== nextTarget) {
      activeTarget = nextTarget;
      onTargetChange(nextTarget);
    }
    queuePaint(follow);
  }

  function refreshLayout(): void {
    const current = paragraphs[paragraph];
    if (!current || !options) return;
    const nextLayout = measurePacerParagraph(current.element);
    const sameLineCount = nextLayout.lineCount === layout?.lineCount;
    layout = nextLayout;
    if (!sameLineCount) reschedule();
  }

  function reschedule(): void {
    const current = paragraphs[paragraph];
    if (!current || !options || !layout) return;
    freezeStep();
    const { lineCount } = layout;
    progress.reflow(buildPacerSchedule([current], options.targetWpm, () => lineCount));
    synchronize();
  }

  function selectParagraph(index: number, referenceY?: number): void {
    freezeStep();
    const previous = paragraphs[paragraph]?.element;
    if (previous && previous !== rootElement) observer?.unobserve(previous);
    paragraph = index;
    const current = paragraphs[index];
    if (!current || !options) {
      progress.start([]);
      setMode('finished');
      return;
    }

    if (current.element !== rootElement) observer?.observe(current.element);
    const nextLayout = measurePacerParagraph(current.element);
    layout = nextLayout;
    const segments = buildPacerSchedule([current], options.targetWpm, () => nextLayout.lineCount);
    let fraction = 0;
    if (referenceY !== undefined && segments.length > 1) {
      const rect = current.element.getBoundingClientRect();
      const contentHeight = Math.max(1, rect.height - nextLayout.topInset - nextLayout.bottomInset);
      fraction = (referenceY - rect.top - nextLayout.topInset) / contentHeight;
    }
    progress.start(segments, fraction);
  }

  function findParagraph(start: number, referenceY: number): number {
    for (let index = start; index < paragraphs.length; index += 1) {
      const current = paragraphs[index];
      if (!current?.element.isConnected || current.wordCount <= 0) continue;
      const rect = current.element.getBoundingClientRect();
      if (rect.height > 0 && rect.bottom > referenceY) return index;
    }
    return -1;
  }

  function advance(): void {
    timer = undefined;
    if (!progress.next()) selectParagraph(findParagraph(paragraph + 1, -Infinity));
    synchronize(true);
  }

  function restart(): void {
    cancelFollow();
    if (resumeFromIndex !== null && resumeFromIndex < paragraphs.length) {
      const startIndex = findParagraph(resumeFromIndex, -Infinity);
      resumeFromIndex = null;
      if (startIndex !== -1) {
        selectParagraph(startIndex);
        if (progress.step) {
          peakScrollY = window.scrollY;
          setMode('playing');
        }
        synchronize(true);
        return;
      }
    }
    resumeFromIndex = null;
    const referenceY = window.innerHeight * START_VIEWPORT_RATIO;
    selectParagraph(findParagraph(0, referenceY), referenceY);
    if (progress.step) {
      peakScrollY = window.scrollY;
      setMode('playing');
    }
    synchronize(true);
  }

  function onWheel(event: WheelEvent): void {
    if (!following || event.ctrlKey) return;
    if (shadowRoot instanceof ShadowRoot && event.composedPath().includes(shadowRoot)) return;
    const pixelScale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
    if (event.deltaY < 0) {
      // The browser can absorb the first reverse wheel while a smooth scroll is in flight.
      reverseWheelPx -= event.deltaY * pixelScale;
      queuePaint();
    }
  }

  window.addEventListener('scroll', () => queuePaint(), listenerOptions);
  window.addEventListener('wheel', onWheel, listenerOptions);
  window.addEventListener('resize', queueLayout, listenerOptions);
  document.addEventListener(
    'scrollend',
    () => {
      following = false;
    },
    listenerOptions,
  );
  document.addEventListener('visibilitychange', () => synchronize(), listenerOptions);
  print?.addEventListener('change', () => synchronize(), listenerOptions);
  if (rootElement) observer?.observe(rootElement);

  return {
    configure(next) {
      const previous = options;
      options = next;
      if (!previous) {
        restart();
        return;
      }
      if (previous.targetWpm !== next.targetWpm) reschedule();
      if (!next.autoScroll) cancelFollow();
      synchronize(previous.suspended && !next.suspended);
    },
    syncArticle(nextArticle) {
      const previousLength = paragraphs.length;
      const currentElement = paragraphs[paragraph]?.element ?? null;
      if (nextArticle.rootElement !== rootElement) {
        if (rootElement) observer?.unobserve(rootElement);
        rootElement = nextArticle.rootElement;
        if (rootElement) observer?.observe(rootElement);
      }
      paragraphs = nextArticle.paragraphs;
      if (currentElement) {
        const relocated = paragraphs.findIndex((item) => item.element === currentElement);
        if (relocated !== -1) paragraph = relocated;
      }
      if (mode === 'finished' && paragraphs.length > previousLength && resumeFromIndex === null) {
        resumeFromIndex = previousLength;
      }
      queuePaint();
    },
    restart,
    togglePause() {
      if (mode === 'review' || mode === 'finished') {
        restart();
        return;
      }
      setMode(mode === 'playing' ? 'paused' : 'playing');
      synchronize();
    },
    dispose() {
      events.abort();
      observer?.disconnect();
      freezeStep();
      cancelFollow();
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      if (activeTarget !== null) onTargetChange(null);
      overlay.hidden = true;
    },
  };
}
