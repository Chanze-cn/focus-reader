import type { ParagraphMeta } from '@/types/domain';
import { extractArticleContent } from './content-extractor';
import { estimateReadingDurationMs } from './word-counter';

const DEFAULT_MIN_ARTICLE_WORDS = 300;
const MANUAL_MIN_WORDS = 30;
const MIN_ARTICLE_PARAGRAPHS = 3;
const MAX_LINK_DENSITY = 0.45;
const EXCLUDED_PATH = /^\/(?:search|log-?in|sign-?in)(?:[/.]|$)/i;

export interface ArticleDetectionResult {
  isArticle: boolean;
  rejectReason?:
    | 'UNSUPPORTED_PROTOCOL'
    | 'EXCLUDED_URL'
    | 'INSUFFICIENT_WORDS'
    | 'HIGH_LINK_DENSITY'
    | 'NO_CONTAINER';
  title: string;
  rootElement: HTMLElement | null;
  totalWords: number;
  cjkCharCount: number;
  latinWordCount: number;
  estimatedDurationMs: number;
  linkDensity: number;
  paragraphs: ParagraphMeta[];
}

function isExcludedUrl(url: URL): boolean {
  const hostname = url.hostname.replace(/\.$/, '');
  return (
    EXCLUDED_PATH.test(url.pathname) ||
    hostname === 'mail.google.com' ||
    (/(^|\.)youtube\.com$/.test(hostname) &&
      /^\/(?:watch|shorts|live)(?:\/|$)/i.test(url.pathname)) ||
    (/(^|\.)bilibili\.com$/.test(hostname) && /^\/video(?:\/|$)/i.test(url.pathname)) ||
    (/(^|\.)baidu\.com$/.test(hostname) && url.pathname === '/s')
  );
}

function hasFullscreenCanvas(doc: Document): boolean {
  if (doc.fullscreenElement?.localName === 'canvas') return true;
  const view = doc.defaultView;
  if (!view) return false;

  return Array.from(doc.querySelectorAll('canvas')).some((canvas) => {
    const { top, left, right, bottom } = canvas.getBoundingClientRect();
    return top <= 0 && left <= 0 && right >= view.innerWidth && bottom >= view.innerHeight;
  });
}

export function detectAndExtractArticle(
  doc: Document,
  url: string,
  options: { baselineWpm: number; minArticleWords: number; forceManual?: boolean },
): ArticleDetectionResult {
  const title = doc.title.trim();
  const empty: ArticleDetectionResult = {
    isArticle: false,
    title,
    rootElement: null,
    totalWords: 0,
    cjkCharCount: 0,
    latinWordCount: 0,
    estimatedDurationMs: 0,
    linkDensity: 0,
    paragraphs: [],
  };
  let pageUrl: URL;
  try {
    pageUrl = new URL(url);
  } catch {
    return { ...empty, rejectReason: 'UNSUPPORTED_PROTOCOL' };
  }
  if (pageUrl.protocol !== 'http:' && pageUrl.protocol !== 'https:') {
    return { ...empty, rejectReason: 'UNSUPPORTED_PROTOCOL' };
  }

  const { baselineWpm, minArticleWords, forceManual = false } = options;
  if (!forceManual && isExcludedUrl(pageUrl)) return { ...empty, rejectReason: 'EXCLUDED_URL' };

  const content = extractArticleContent(doc, baselineWpm, forceManual);
  if (!content) return { ...empty, rejectReason: 'NO_CONTAINER' };
  const paragraphCount = content.paragraphs.filter(({ wordCount }) => wordCount > 0).length;
  if (!forceManual && paragraphCount < MIN_ARTICLE_PARAGRAPHS && hasFullscreenCanvas(doc)) {
    return { ...empty, rejectReason: 'NO_CONTAINER' };
  }

  const result = {
    ...content,
    title:
      title ||
      content.paragraphs.find(({ element }) => element.localName === 'h1')?.previewText ||
      '',
    estimatedDurationMs: estimateReadingDurationMs(content.totalWords, baselineWpm),
  };
  if (!forceManual && content.linkDensity >= MAX_LINK_DENSITY) {
    return { ...result, isArticle: false, rejectReason: 'HIGH_LINK_DENSITY' };
  }

  const autoMinimum =
    Number.isFinite(minArticleWords) && minArticleWords > 0
      ? minArticleWords
      : DEFAULT_MIN_ARTICLE_WORDS;
  if (
    content.totalWords < (forceManual ? MANUAL_MIN_WORDS : autoMinimum) ||
    (!forceManual && paragraphCount < MIN_ARTICLE_PARAGRAPHS)
  ) {
    return { ...result, isArticle: false, rejectReason: 'INSUFFICIENT_WORDS' };
  }
  return { ...result, isArticle: true };
}
