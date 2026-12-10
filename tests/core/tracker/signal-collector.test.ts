// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveScrollContainer, SignalCollector } from '@/core/tracker/signal-collector';
import {
  readerParagraph,
  showParagraphs,
  stubReaderViewport,
  TestIntersectionObserver,
} from './fixtures';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000);
  stubReaderViewport();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('SignalCollector', () => {
  it('should use passive listeners with no geometry reads until a tick', () => {
    const windowListeners = vi.spyOn(window, 'addEventListener');
    const docListeners = vi.spyOn(document, 'addEventListener');
    const paragraph = readerParagraph(0);
    const collector = new SignalCollector(document, [paragraph], Date.now);
    showParagraphs(paragraph);

    window.dispatchEvent(new MouseEvent('mousemove'));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' }));
    window.dispatchEvent(new Event('wheel'));
    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('touchstart'));
    document.dispatchEvent(new Event('selectionchange'));
    expect(paragraph.element.getBoundingClientRect).not.toHaveBeenCalled();
    expect(windowListeners.mock.calls.map(([event]) => event)).toEqual(
      expect.arrayContaining([
        'scroll',
        'wheel',
        'mousemove',
        'keydown',
        'touchstart',
        'focus',
        'blur',
      ]),
    );
    for (const [, , options] of [...windowListeners.mock.calls, ...docListeners.mock.calls]) {
      expect(options).toEqual(
        expect.objectContaining({ passive: true, signal: expect.any(AbortSignal) }),
      );
    }
    expect(collector.sample(Date.now())).toMatchObject({
      hasMicroActivity: true,
      idleDurationMs: 0,
      anchor: paragraph,
    });
    vi.advanceTimersByTime(500);
    expect(collector.sample(Date.now()).idleDurationMs).toBe(500);
    collector.dispose();
    window.dispatchEvent(new MouseEvent('mousemove'));
    expect(collector.sample(Date.now()).idleDurationMs).toBe(500);
    expect(TestIntersectionObserver.instances[0]?.disconnect).toHaveBeenCalledOnce();
  });

  it('should rank viewport anchors and estimate swept words over a three-second downward window', () => {
    const previous = readerParagraph(0);
    const distant = readerParagraph(1, 80, 15_000, 10);
    const next = readerParagraph(2);
    const collector = new SignalCollector(document, [previous, distant, next], Date.now);
    const observer = TestIntersectionObserver.instances[0]!;
    expect(observer.options).toEqual({
      rootMargin: '-80px 0px -160px 0px',
      threshold: [0, 0.25, 0.5, 0.75, 1],
    });
    expect(observer.observe).toHaveBeenCalledTimes(3);
    showParagraphs(distant, previous);
    expect(collector.sample(Date.now()).anchor).toBe(previous);

    observer.notify({ target: previous.element, isIntersecting: true, intersectionRatio: 0 });
    showParagraphs(next);
    vi.stubGlobal('scrollY', 800);
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(1_000);
    expect(collector.sample(Date.now())).toMatchObject({
      anchor: next,
      recent3sScrollPx: 800,
      recent3sEstimatedTransientWpm: 10_800,
      visibleParagraphs: [distant, next],
      maxScrollRatio: 0.25,
    });
    vi.stubGlobal('scrollY', 0);
    vi.advanceTimersByTime(1_000);
    expect(collector.sample(Date.now())).toMatchObject({
      maxScrollRatio: 0.25,
      recent3sEstimatedTransientWpm: 0,
    });
    vi.advanceTimersByTime(4_000);
    expect(collector.sample(Date.now()).recent3sScrollPx).toBe(0);
    collector.dispose();
  });

  it('should rebuild visibility margins after resize and track focus and tab visibility independently', () => {
    const paragraph = readerParagraph(0);
    const collector = new SignalCollector(document, [paragraph], Date.now);
    showParagraphs(paragraph);
    window.dispatchEvent(new Event('blur'));
    vi.advanceTimersByTime(2_000);
    window.dispatchEvent(new Event('blur'));
    expect(collector.sample(Date.now())).toMatchObject({
      isWindowFocused: false,
      unfocusedDurationMs: 2_000,
    });
    window.dispatchEvent(new Event('focus'));
    vi.stubGlobal('innerHeight', 1_000);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    expect(collector.sample(Date.now())).toMatchObject({
      isTabVisible: false,
      isWindowFocused: true,
      unfocusedDurationMs: 0,
      anchor: null,
      visibleParagraphs: [],
    });
    expect(TestIntersectionObserver.instances[0]?.disconnect).toHaveBeenCalledOnce();
    expect(TestIntersectionObserver.instances[1]?.options.rootMargin).toBe('-100px 0px -200px 0px');
    collector.resetMotion();
    collector.dispose();
  });

  it('expires micro activity after ten seconds and resets the window on new input', () => {
    const collector = new SignalCollector(document, [], Date.now);
    expect(collector.sample(Date.now()).hasMicroActivity).toBe(false);
    window.dispatchEvent(new Event('wheel'));
    vi.advanceTimersByTime(10_000);
    expect(collector.sample(Date.now()).hasMicroActivity).toBe(true);
    vi.advanceTimersByTime(1);
    expect(collector.sample(Date.now()).hasMicroActivity).toBe(false);
    window.dispatchEvent(new Event('mousemove'));
    expect(collector.sample(Date.now()).hasMicroActivity).toBe(true);
    collector.dispose();
  });

  it('reaches full scroll depth at the article bottom before a long comments area', () => {
    const article = document.createElement('article');
    document.body.append(article);
    const bounds = vi
      .spyOn(article, 'getBoundingClientRect')
      .mockImplementation(() => new DOMRect(0, 100 - window.scrollY, 600, 1_500));
    const collector = new SignalCollector(document, [], Date.now, article);
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    expect(collector.sample(Date.now()).maxScrollRatio).toBe(0);
    vi.stubGlobal('scrollY', 400);
    expect(collector.sample(Date.now()).maxScrollRatio).toBe(0.5);
    visibility.mockReturnValue('hidden');
    vi.stubGlobal('scrollY', 800);
    window.dispatchEvent(new Event('scroll'));
    expect(collector.sample(Date.now()).maxScrollRatio).toBe(0.5);
    visibility.mockReturnValue('visible');
    expect(collector.sample(Date.now()).maxScrollRatio).toBe(1);
    bounds.mockReturnValue(new DOMRect(0, 0, 600, 500));
    expect(collector.sample(Date.now()).maxScrollRatio).toBe(0.25);
    article.remove();
    expect(collector.sample(Date.now()).maxScrollRatio).toBe(0.25);
    vi.stubGlobal('innerHeight', 4_000);
    expect(collector.sample(Date.now()).maxScrollRatio).toBe(0);
    collector.dispose();
  });

  it('should reject a detached document without a viewport', () => {
    const detached = document.implementation.createHTMLDocument();
    expect(() => new SignalCollector(detached, [], Date.now)).toThrow('browser window');
  });

  it('should resolve and track an internal scrollable container for scroll depth, observer root, and transient speed', () => {
    const scroller = document.createElement('div');
    scroller.style.overflowY = 'auto';
    Object.defineProperty(scroller, 'clientHeight', { value: 600, configurable: true });
    Object.defineProperty(scroller, 'scrollHeight', { value: 2_600, configurable: true });
    let scrollTop = 0;
    Object.defineProperty(scroller, 'scrollTop', {
      get: () => scrollTop,
      set: (value: number) => {
        scrollTop = value;
      },
      configurable: true,
    });
    vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 800, 600));

    const thread = document.createElement('div');
    scroller.append(thread);
    document.body.append(scroller);

    const p1El = document.createElement('p');
    const p2El = document.createElement('p');
    thread.append(p1El, p2El);
    vi.spyOn(p1El, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 320, 600, 120));
    vi.spyOn(p2El, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 320, 600, 120));
    const p1 = {
      index: 0,
      element: p1El,
      wordCount: 100,
      expectedReadMs: 20_000,
      previewText: '第一段',
      isCodeBlock: false,
    };
    const p2 = {
      index: 1,
      element: p2El,
      wordCount: 150,
      expectedReadMs: 30_000,
      previewText: '第二段',
      isCodeBlock: false,
    };

    expect(resolveScrollContainer(thread, document)).toBe(scroller);
    const collector = new SignalCollector(document, [p1, p2], Date.now, thread);
    const observer = TestIntersectionObserver.instances.at(-1)!;
    expect(observer.options).toEqual({
      root: scroller,
      rootMargin: '-60px 0px -120px 0px',
      threshold: [0, 0.25, 0.5, 0.75, 1],
    });

    showParagraphs(p1);
    expect(collector.sample(Date.now())).toMatchObject({
      scrollY: 0,
      maxScrollRatio: 0,
      anchor: p1,
    });

    scrollTop = 1_000;
    scroller.dispatchEvent(new Event('scroll'));
    observer.notify(
      { target: p1El, isIntersecting: false, intersectionRatio: 0 },
      { target: p2El, isIntersecting: true, intersectionRatio: 1 },
    );
    vi.advanceTimersByTime(1_000);
    const nextSample = collector.sample(Date.now());
    expect(nextSample).toMatchObject({
      scrollY: 1_000,
      maxScrollRatio: 0.5,
      recent3sScrollPx: 1_000,
      anchor: p2,
    });
    expect(nextSample.recent3sEstimatedTransientWpm).toBeGreaterThan(6_000);

    // updateParagraphs observes new paragraphs and unobserves removed ones
    const p3El = document.createElement('p');
    thread.append(p3El);
    const p3 = { ...p2, index: 2, element: p3El };
    collector.updateParagraphs([p2, p3], thread);
    expect(observer.observe).toHaveBeenCalledWith(p3El);
    expect(observer.unobserve).toHaveBeenCalledWith(p1El);
    collector.dispose();
  });

  it('should detect active editing inside textarea, contenteditable, and shadow DOM inputs', () => {
    const collector = new SignalCollector(document, [], Date.now);
    const textarea = document.createElement('textarea');
    document.body.append(textarea);
    textarea.focus();
    expect(collector.sample(Date.now()).isEditingInput).toBe(true);

    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    textarea.blur();
    // Still within 2s editable input grace window
    vi.advanceTimersByTime(1_000);
    expect(collector.sample(Date.now()).isEditingInput).toBe(true);
    vi.advanceTimersByTime(1_100);
    expect(collector.sample(Date.now()).isEditingInput).toBe(false);

    // Shadow DOM editable element (e.g. custom Web Component composer)
    const host = document.createElement('div');
    const shadow = host.attachShadow({ mode: 'open' });
    const editor = document.createElement('div');
    editor.setAttribute('contenteditable', 'true');
    shadow.append(editor);
    document.body.append(host);
    vi.spyOn(document, 'activeElement', 'get').mockReturnValue(host);
    vi.spyOn(shadow, 'activeElement', 'get').mockReturnValue(editor);
    expect(collector.sample(Date.now()).isEditingInput).toBe(true);
    collector.dispose();
  });
});
