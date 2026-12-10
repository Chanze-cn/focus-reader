import { vi } from 'vitest';
import type { ArticleDetectionResult } from '@/core/detector/article-detector';
import type { ParagraphMeta } from '@/types/domain';

export class TestIntersectionObserver {
  static instances: TestIntersectionObserver[] = [];
  readonly observe = vi.fn();
  readonly unobserve = vi.fn();
  readonly disconnect = vi.fn();

  constructor(
    private readonly callback: IntersectionObserverCallback,
    readonly options: IntersectionObserverInit,
  ) {
    TestIntersectionObserver.instances.push(this);
  }

  notify(
    ...entries: { target: Element; isIntersecting: boolean; intersectionRatio: number }[]
  ): void {
    this.callback(entries as IntersectionObserverEntry[], this as unknown as IntersectionObserver);
  }
}

export function stubReaderViewport(): void {
  TestIntersectionObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', TestIntersectionObserver);
  vi.stubGlobal('innerHeight', 800);
  vi.stubGlobal('scrollY', 0);
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(4_000);
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  document.body.innerHTML = '<article></article>';
}

export function readerParagraph(
  index: number,
  wordCount = 100,
  expectedReadMs = 20_000,
  top = 250,
): ParagraphMeta {
  const element = document.createElement('p');
  document.querySelector('article')!.append(element);
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, top, 100, 200));
  return { index, wordCount, expectedReadMs, element, previewText: '可见段落', isCodeBlock: false };
}

export function readerArticle(paragraphs: ParagraphMeta[]): ArticleDetectionResult {
  const words = paragraphs.reduce((sum, paragraph) => sum + paragraph.wordCount, 0);
  return {
    isArticle: true,
    title: '测试文章',
    rootElement: document.querySelector('article'),
    totalWords: words,
    cjkCharCount: words,
    latinWordCount: 0,
    linkDensity: 0,
    estimatedDurationMs: (words * 60_000) / 220,
    paragraphs,
  };
}

export function showParagraphs(...paragraphs: ParagraphMeta[]): void {
  TestIntersectionObserver.instances.at(-1)!.notify(
    ...paragraphs.map(({ element }) => ({
      target: element,
      isIntersecting: true,
      intersectionRatio: 1,
    })),
  );
}
