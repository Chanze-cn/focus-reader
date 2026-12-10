import type { ParagraphMeta } from '@/types/domain';
import { countMixedWords, estimateReadingDurationMs } from './word-counter';

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const IGNORED_ELEMENTS =
  'script, style, noscript, svg, canvas, iframe, form, button, nav, header, footer, aside, textarea, input, [contenteditable=""], [contenteditable="true" i], [contenteditable="plaintext-only" i], [role="textbox"], [hidden], [aria-hidden="true" i], [role="navigation"]';
const NOISE_NAME =
  /comment|sidebar|related|recommend|footer|navbar|breadcrumb|share|(?:^|[\s_-])(?:ad-|toc(?:$|[\s_-]))/i;
const PARAGRAPH_SELECTOR = 'p, li, blockquote, h1, h2, h3, h4, pre';
const ARTICLE_SELECTOR =
  'article, [role="article"], .post-content, .article-content, .markdown-body';
const MAIN_SELECTOR = 'main, [role="main"]';
const SEMANTIC_ROOT_SELECTOR = `body, article, [role="article"], ${MAIN_SELECTOR}`;
const LAYOUT_MODIFIER = /^(?:has|with|no|layout|page)-/i;
const FALLBACK_SELECTOR = 'body, div, section, td';
const CONTAINER_SELECTOR = `${ARTICLE_SELECTOR}, ${MAIN_SELECTOR}, ${FALLBACK_SELECTOR}`;
const TEXT_BREAK_SELECTOR = `br, ${PARAGRAPH_SELECTOR}, ${CONTAINER_SELECTOR}`;
const NOISE_CONTAINER_SELECTOR = `${CONTAINER_SELECTOR}, p, li, ul, ol, dl, table, details, blockquote`;
const MIN_PARAGRAPH_READ_MS = 2_500;
const PREVIEW_CHARACTERS = 48;
const SUBSTANTIVE_ARTICLE_MAX_LINK_DENSITY = 0.45;

interface ExtractedContent {
  rootElement: HTMLElement;
  totalWords: number;
  cjkCharCount: number;
  latinWordCount: number;
  linkDensity: number;
  paragraphs: ParagraphMeta[];
}

interface CountedBlock {
  paragraph: Omit<ParagraphMeta, 'index'>;
  cjkCharCount: number;
  latinWordCount: number;
}

interface ContainerCandidate {
  element: HTMLElement;
  start: number;
  end: number;
  priority: number;
  score: number;
  linkDensity: number;
}

function isIgnored(element: HTMLElement): boolean {
  if (element.matches(IGNORED_ELEMENTS)) return true;
  if (
    element.matches(NOISE_CONTAINER_SELECTOR) &&
    !element.matches(SEMANTIC_ROOT_SELECTOR) &&
    [element.id, ...element.classList].some(
      (token) => !LAYOUT_MODIFIER.test(token) && NOISE_NAME.test(token),
    )
  ) {
    return true;
  }

  const style = element.ownerDocument.defaultView?.getComputedStyle(element) ?? element.style;
  return (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    style.visibility === 'collapse' ||
    style.getPropertyValue('content-visibility') === 'hidden'
  );
}

function readBlock(
  element: HTMLElement,
  baselineWpm: number,
  isReadable: (element: Element) => boolean,
): CountedBlock | null {
  const walker = element.ownerDocument.createTreeWalker(
    element,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    (node) =>
      node.nodeType === Node.ELEMENT_NODE && !isReadable(node as Element)
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  );
  let text = '';
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += (node as Text).data;
    } else if ((node as Element).matches(TEXT_BREAK_SELECTOR)) {
      text += ' ';
    }
  }

  text = text.replace(/\s+/g, ' ').trim();
  const isCodeBlock = element.localName === 'pre';
  const { cjkCharCount, latinWordCount, rawTotalWords, weightedTotalWords } = countMixedWords(
    text,
    {
      isCodeBlock,
    },
  );
  if (rawTotalWords === 0) return null;

  const preview = Array.from(text.slice(0, PREVIEW_CHARACTERS * 2))
    .slice(0, PREVIEW_CHARACTERS)
    .join('');
  return {
    paragraph: {
      element,
      wordCount: weightedTotalWords,
      isCodeBlock,
      expectedReadMs: Math.max(
        MIN_PARAGRAPH_READ_MS,
        estimateReadingDurationMs(weightedTotalWords, baselineWpm),
      ),
      previewText: preview.length < text.length ? `${preview}…` : preview,
    },
    cjkCharCount,
    latinWordCount,
  };
}

function findLowestCommonAncestor(elements: readonly HTMLElement[]): HTMLElement | null {
  const first = elements[0];
  if (!first) return null;
  let common: HTMLElement | null = first;
  for (let index = 1; index < elements.length; index += 1) {
    const target = elements[index]!;
    while (common && !common.contains(target)) {
      common = common.parentElement;
    }
    if (!common) return null;
  }
  return common;
}

function resolveAggregatedCandidate(
  best: ContainerCandidate,
  candidates: ReadonlyMap<HTMLElement, ContainerCandidate>,
  articleCandidates: readonly ContainerCandidate[],
): ContainerCandidate {
  if (best.priority !== 2) return best;
  const scope = best.element.closest<HTMLElement>(MAIN_SELECTOR);
  const substantive = articleCandidates.filter(
    (candidate) =>
      candidate.score > 0 &&
      candidate.linkDensity < SUBSTANTIVE_ARTICLE_MAX_LINK_DENSITY &&
      (!scope || scope.contains(candidate.element)),
  );
  const independent = substantive.filter(
    (candidate) =>
      !substantive.some(
        (other) => other.element !== candidate.element && other.element.contains(candidate.element),
      ),
  );
  if (independent.length < 2) return best;

  let current = findLowestCommonAncestor(independent.map((candidate) => candidate.element));
  while (current) {
    const hit = candidates.get(current);
    if (hit) return hit;
    if (current === scope) break;
    current = current.parentElement;
  }
  return (scope && candidates.get(scope)) ?? best;
}

export function extractArticleContent(
  doc: Document,
  baselineWpm: number,
  forceManual: boolean,
): ExtractedContent | null {
  if (!doc.body) return null;
  const readableElements = new WeakMap<Element, boolean>();
  const blocks: CountedBlock[] = [];
  const candidates = new Map<HTMLElement, ContainerCandidate>();
  const articleCandidates: ContainerCandidate[] = [];
  let totalTextLength = 0;
  let totalLinkTextLength = 0;
  let best: ContainerCandidate | undefined;

  function isReadable(element: Element): element is HTMLElement {
    const cached = readableElements.get(element);
    if (cached !== undefined) return cached;
    const readable = element.namespaceURI === HTML_NAMESPACE && !isIgnored(element as HTMLElement);
    readableElements.set(element, readable);
    return readable;
  }

  function scan(element: Element, inLink: boolean, canExtractBlock: boolean): void {
    if (!isReadable(element)) return;
    const start = blocks.length;
    const textBefore = totalTextLength;
    const linkTextBefore = totalLinkTextLength;
    const isLinked = inLink || element.localName === 'a';

    // Scan children first so a list item or quote cannot duplicate its readable descendants.
    const canExtractChild = canExtractBlock && element.localName !== 'pre';
    for (const child of element.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        scan(child as Element, isLinked, canExtractChild);
      } else if (child.nodeType === Node.TEXT_NODE) {
        const length = (child as Text).data.replace(/\s/g, '').length;
        totalTextLength += length;
        if (isLinked) totalLinkTextLength += length;
      }
    }
    if (!canExtractBlock) return;

    const isContainer = element.matches(CONTAINER_SELECTOR);
    if (
      blocks.length === start &&
      (element.matches(PARAGRAPH_SELECTOR) ||
        element.matches('div, section') ||
        (forceManual && isContainer))
    ) {
      const block = readBlock(element, baselineWpm, isReadable);
      if (block) blocks.push(block);
    }

    if (!isContainer || blocks.length === start) return;
    const priority = element.matches(ARTICLE_SELECTOR) ? 2 : Number(element.matches(MAIN_SELECTOR));
    const textLength = totalTextLength - textBefore;
    const linkTextLength = totalLinkTextLength - linkTextBefore;
    const score = textLength - linkTextLength;
    const candidate: ContainerCandidate = {
      element,
      start,
      end: blocks.length,
      priority,
      score,
      linkDensity: linkTextLength / textLength,
    };
    candidates.set(element, candidate);
    if (priority === 2) articleCandidates.push(candidate);
    if (!best || priority > best.priority || (priority === best.priority && score > best.score)) {
      best = candidate;
    }
  }

  if (doc.documentElement && !isReadable(doc.documentElement)) return null;
  scan(doc.body, false, true);
  if (!best) return null;
  best = resolveAggregatedCandidate(best, candidates, articleCandidates);

  let totalWords = 0;
  let cjkCharCount = 0;
  let latinWordCount = 0;
  const paragraphs = blocks.slice(best.start, best.end).map((block, index) => {
    totalWords += block.paragraph.wordCount;
    cjkCharCount += block.cjkCharCount;
    latinWordCount += block.latinWordCount;
    return { ...block.paragraph, index };
  });

  return {
    rootElement: best.element,
    totalWords,
    cjkCharCount,
    latinWordCount,
    linkDensity: best.linkDensity,
    paragraphs,
  };
}
