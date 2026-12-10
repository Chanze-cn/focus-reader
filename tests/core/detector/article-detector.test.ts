// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectAndExtractArticle } from '@/core/detector/article-detector';

const ARTICLE_URL = 'https://blog.example.com/posts/focus-reader';
const OPTIONS = { baselineWpm: 200, minArticleWords: 300 };

function render(body: string, title = ''): void {
  document.head.innerHTML = '';
  document.title = title;
  document.body.innerHTML = body;
}

function paragraphs(blocks: number, wordsPerBlock: number): string {
  return `<p>${'文'.repeat(wordsPerBlock)}</p>`.repeat(blocks);
}

function detect(
  options: Partial<Parameters<typeof detectAndExtractArticle>[2]> = {},
  url = ARTICLE_URL,
) {
  return detectAndExtractArticle(document, url, { ...OPTIONS, ...options });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('detectAndExtractArticle', () => {
  it('should select a semantic article and ignore chrome, hidden nodes, and noise without changing the DOM', () => {
    render(
      `
      <header>${paragraphs(3, 250)}</header>
      <nav>${paragraphs(3, 250)}</nav>
      <main>
        <section>${paragraphs(3, 250)}</section>
        <article class="article-body" id="post">
          <p>清读 ${'文'.repeat(98)}<span aria-hidden="TRUE">这些字不计入</span></p>
          <p>${'文'.repeat(100)}<button>此处文字不计入</button></p>
          <p>${'文'.repeat(100)}<span class="folded">这些字不计入</span></p>
          <p hidden>${'文'.repeat(100)}</p>
          <p style="visibility: hidden">${'文'.repeat(100)}</p>
          <section style="content-visibility:hidden">${paragraphs(3, 100)}</section>
          <div class="folded">${paragraphs(3, 200)}</div>
          <div class="post-comments">${paragraphs(3, 200)}</div>
          <section id="toc">${paragraphs(3, 200)}</section>
          <div class="ad-banner">${paragraphs(3, 200)}</div>
          <div role="navigation">${paragraphs(3, 200)}</div>
          <aside>${paragraphs(3, 200)}</aside>
          <footer>${paragraphs(3, 200)}</footer>
          <svg><text>这些字不计入</text></svg>
          <script>const hidden = '这段代码不计入';</script>
        </article>
      </main>
    `,
      '  清读博客  ',
    );
    document.head.insertAdjacentHTML('beforeend', '<style>.folded { display: none }</style>');
    const before = document.documentElement.outerHTML;

    const result = detect();
    expect(result).toMatchObject({
      isArticle: true,
      title: '清读博客',
      rootElement: document.querySelector('#post'),
      totalWords: 300,
      cjkCharCount: 300,
      latinWordCount: 0,
      estimatedDurationMs: 90_000,
      linkDensity: 0,
    });
    expect(
      result.paragraphs.map(({ wordCount, index, expectedReadMs }) => [
        wordCount,
        index,
        expectedReadMs,
      ]),
    ).toEqual([
      [100, 0, 30_000],
      [100, 1, 30_000],
      [100, 2, 30_000],
    ]);
    expect(result.rejectReason).toBeUndefined();
    expect(document.documentElement.outerHTML).toBe(before);
  });

  it('keeps semantic roots and layout modifiers while excluding actual sidebars and comments', () => {
    render(`
      <div class="layout-with-navbar has-sidebar page-recommendations">
        <main id="comments-layout" class="with-navbar">
          ${paragraphs(3, 100)}
          <div class="layout-wide sidebar">${paragraphs(3, 200)}</div>
          <section id="comments">${paragraphs(3, 200)}</section>
        </main>
      </div>
    `);
    document.body.className = 'single-post has-sidebar';
    expect(detect()).toMatchObject({
      isArticle: true,
      totalWords: 300,
      rootElement: document.querySelector('main'),
    });
    document.body.className = '';
  });

  it('should cluster direct-text divs without semantic markup and keep their document order', () => {
    render(`
      <div class="sidebar">${paragraphs(3, 200)}</div>
      <div id="shell">
        <div id="column" class="protocol-notes">
          <div id="opening">${'开'.repeat(75)}<span>${'篇'.repeat(25)}</span></div>
          <div id="body">${'正'.repeat(100)}</div>
          <div id="ending">${'结'.repeat(105)}</div>
        </div>
      </div>
    `);
    const result = detect();
    expect(result.isArticle).toBe(true);
    expect(result.rootElement).toBe(document.querySelector('#column'));
    expect(result.totalWords).toBe(305);
    expect(result.paragraphs.map(({ element }) => element.id)).toEqual([
      'opening',
      'body',
      'ending',
    ]);
  });

  it('should rank competing semantic containers by visible non-link text', () => {
    render(`
      <main>
        <article><p><a href="/links">${'链'.repeat(400)}</a></p><p>目录</p></article>
        <div role="article" id="body">${paragraphs(3, 100)}</div>
        <section>${paragraphs(3, 200)}</section>
      </main>
    `);
    const result = detect();
    expect(result.isArticle).toBe(true);
    expect(result.rootElement).toBe(document.querySelector('#body'));
    expect(result.totalWords).toBe(300);
  });

  it('should read columns whose paragraph text is wrapped in inline spans', () => {
    render(`
      <div id="js_content">
        <section><span>${'导'.repeat(100)}</span></section>
        <section><span>${'文'.repeat(100)}</span></section>
        <div><span>${'尾'.repeat(100)}</span></div>
      </div>
    `);
    const result = detect();
    expect(result).toMatchObject({ isArticle: true, totalWords: 300 });
    expect(result.rootElement).toBe(document.querySelector('#js_content'));
    expect(result.paragraphs.map(({ element }) => element.localName)).toEqual([
      'section',
      'section',
      'div',
    ]);
  });

  it('should extract nested quotes and list items once and apply the pre block cap', () => {
    render(`
      <article>
        <blockquote id="quote">外层引用<p id="mixed">在React19中使用useEffect和IndexedDB存储200条数据</p></blockquote>
        <ul>
          <li id="outer">外层项目<p id="first">第一项</p><ul><li id="nested">子项</li></ul></li>
        </ul>
        <pre id="code"><code>${'token '.repeat(390)}<span class="token comment">${'token '.repeat(10)}</span></code></pre>
      </article>
    `);
    const result = detect({ minArticleWords: 100 });
    expect(result).toMatchObject({
      isArticle: true,
      cjkCharCount: 15,
      latinWordCount: 404,
      totalWords: 139,
      estimatedDurationMs: 41_700,
    });
    expect(
      result.paragraphs.map(({ element, wordCount, isCodeBlock }) => [
        element.id,
        wordCount,
        isCodeBlock,
      ]),
    ).toEqual([
      ['mixed', 14, false],
      ['first', 3, false],
      ['nested', 2, false],
      ['code', 120, true],
    ]);
    expect(result.paragraphs[2]?.expectedReadMs).toBe(2_500);
  });

  it('should compact previews, preserve Unicode characters at the limit, and use a visible H1 as fallback', () => {
    render(`
      <article>
        <h1>清读指南</h1>
        <p>${'𠀀'.repeat(48)}</p>
        <p>  第一行<br>  第二行
          <span hidden>不可见</span>  ${'𠀀'.repeat(49)}</p>
      </article>
    `);
    const result = detect({ minArticleWords: 90 });
    expect(result.title).toBe('清读指南');
    expect(result.paragraphs[1]?.previewText).toBe('𠀀'.repeat(48));
    expect(result.paragraphs[2]?.previewText).toBe(`第一行 第二行 ${'𠀀'.repeat(40)}…`);
    expect(result.paragraphs[2]).not.toHaveProperty('text');
  });

  it.each([
    [44, true, undefined],
    [45, false, 'HIGH_LINK_DENSITY'],
    [100, false, 'HIGH_LINK_DENSITY'],
  ])(
    'should enforce a strict link density limit at %i percent',
    (linked, isArticle, rejectReason) => {
      const text = `<p><a href="/topic">${'链'.repeat(linked)}</a>${'文'.repeat(100 - linked)}</p>`;
      render(`<main>${text.repeat(3)}</main>`);
      expect(detect()).toMatchObject({ isArticle, totalWords: 300, linkDensity: linked / 100 });
      expect(detect().rejectReason).toBe(rejectReason);
    },
  );

  it.each([
    'https://www.google.com/search?q=reader',
    'https://www.baidu.com/s?wd=reader',
    'https://app.example.com/login/',
    'https://app.example.com/signin',
    'https://mail.google.com./mail/u/0/',
    'https://www.youtube.com/watch?v=1234',
    'https://www.bilibili.com/video/BV1234',
  ])('should reject excluded URL %s before reading content', (url) => {
    render(`<article>${paragraphs(3, 100)}</article>`);
    const walker = vi.spyOn(document, 'createTreeWalker');
    expect(detect({}, url)).toMatchObject({
      isArticle: false,
      rejectReason: 'EXCLUDED_URL',
      rootElement: null,
      paragraphs: [],
    });
    expect(walker).not.toHaveBeenCalled();
  });

  it.each([
    'https://www.youtube.com/blog/searching',
    'https://youtube.com.example/watch',
    'https://docs.example.com/login-guide',
    'http://docs.example.com/concepts/search',
  ])(
    'should accept an article on URL %s when only part of its path or domain resembles an exclusion',
    (url) => {
      render(`<article>${paragraphs(3, 100)}</article>`);
      expect(detect({}, url).isArticle).toBe(true);
    },
  );

  it.each(['not a URL', 'about:blank', 'chrome://settings', 'file:///tmp/article.html'])(
    'should reject unsupported URL %s even for manual requests',
    (url) => {
      render(`<article>${paragraphs(3, 100)}</article>`);
      expect(detect({ forceManual: true }, url)).toMatchObject({
        isArticle: false,
        rejectReason: 'UNSUPPORTED_PROTOCOL',
        totalWords: 0,
        rootElement: null,
      });
    },
  );

  it('should reject a login form when its only text appears inside the form', () => {
    render(
      `<main><form>${paragraphs(3, 100)}<input type="password"><button>登录</button></form></main>`,
    );
    expect(detect({}, 'https://example.com/account')).toMatchObject({
      isArticle: false,
      rejectReason: 'NO_CONTAINER',
      rootElement: null,
      paragraphs: [],
    });
  });

  it('should enforce the configured minimum word count and fall back to 300 for invalid settings', () => {
    render(`<article>${paragraphs(3, 99)}</article>`);
    expect(detect()).toMatchObject({
      isArticle: false,
      rejectReason: 'INSUFFICIENT_WORDS',
      totalWords: 297,
    });
    expect(detect({ minArticleWords: 297 }).isArticle).toBe(true);
    expect(detect({ minArticleWords: NaN }).isArticle).toBe(false);
    expect(detect({ minArticleWords: 0 }).isArticle).toBe(false);
  });

  it('should require three nonzero blocks even if the other blocks pass the word threshold', () => {
    render(`<article>${paragraphs(2, 151)}<pre>token</pre></article>`);
    expect(detect()).toMatchObject({
      isArticle: false,
      rejectReason: 'INSUFFICIENT_WORDS',
      totalWords: 302,
    });
  });

  it.each([
    [29, false, 'INSUFFICIENT_WORDS'],
    [30, true, undefined],
    [120, true, undefined],
  ])(
    'should permit manual detection of %i words with an excluded URL, one block, and dense links',
    (words, isArticle, rejectReason) => {
      render(`<main><a href="/article">${'文'.repeat(words)}</a></main>`);
      const result = detect({ forceManual: true }, 'https://example.com/search');
      expect(result).toMatchObject({ isArticle, totalWords: words, linkDensity: 1 });
      expect(result.paragraphs).toHaveLength(1);
      expect(result.rejectReason).toBe(rejectReason);
    },
  );

  it('should treat text wrapped by a link as link text without inflating total text', () => {
    render(`<main><a href="/article">${paragraphs(3, 100)}</a></main>`);
    expect(detect()).toMatchObject({
      isArticle: false,
      rejectReason: 'HIGH_LINK_DENSITY',
      linkDensity: 1,
    });
  });

  it('should count standalone links in container density without adding them to paragraph word totals', () => {
    render(`<main>${paragraphs(3, 100)}<a href="/more">${'链'.repeat(300)}</a></main>`);
    expect(detect()).toMatchObject({
      isArticle: false,
      rejectReason: 'HIGH_LINK_DENSITY',
      totalWords: 300,
      linkDensity: 0.5,
    });
  });

  it('should reject a fullscreen canvas without an article but permit explicit reading of accompanying text', () => {
    render(`<main><canvas></canvas>${paragraphs(1, 100)}</main>`);
    const canvas = document.querySelector('canvas')!;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, window.innerWidth, window.innerHeight),
    );
    expect(detect()).toMatchObject({ isArticle: false, rejectReason: 'NO_CONTAINER' });
    expect(detect({ forceManual: true }).isArticle).toBe(true);

    document.querySelector('main')!.insertAdjacentHTML('beforeend', paragraphs(2, 100));
    expect(detect().isArticle).toBe(true);
  });

  it('should read detached documents and ignore inline hidden content', () => {
    const detached = document.implementation.createHTMLDocument();
    detached.body.innerHTML = `<article>${paragraphs(3, 100)}<p style="display:none">隐藏文字</p></article>`;
    expect(detectAndExtractArticle(detached, ARTICLE_URL, OPTIONS)).toMatchObject({
      isArticle: true,
      totalWords: 300,
      cjkCharCount: 300,
    });
  });

  it('should aggregate multi-turn conversation articles and exclude editable prompt inputs', () => {
    render(`
      <main id="chat-main">
        <div id="turns">
          <article class="turn"><p>${'问'.repeat(60)}</p></article>
          <article class="turn"><p>${'答'.repeat(160)}</p><p>${'解'.repeat(120)}</p></article>
          <article class="turn"><p>${'续'.repeat(140)}</p></article>
        </div>
        <div class="composer">
          <textarea>${'草'.repeat(200)}</textarea>
          <input value="${'输'.repeat(100)}" />
          <div contenteditable="true"><p>${'编'.repeat(150)}</p></div>
          <div role="textbox"><p>${'框'.repeat(120)}</p></div>
        </div>
      </main>
    `);
    const result = detect({}, 'https://chat.example.com/c/123');
    expect(result).toMatchObject({
      isArticle: true,
      rootElement: document.querySelector('#turns'),
      totalWords: 480,
      cjkCharCount: 480,
    });
    expect(result.paragraphs).toHaveLength(4);
  });

  it('should aggregate multi-turn articles inside custom wrapper elements up to main', () => {
    render(`
      <main id="ai-app">
        <chat-history>
          <article><p>${'一'.repeat(120)}</p></article>
          <article><p>${'二'.repeat(120)}</p></article>
          <article><p>${'三'.repeat(120)}</p></article>
        </chat-history>
      </main>
    `);
    const result = detect({}, 'https://gemini.example.com/app/abc');
    expect(result).toMatchObject({
      isArticle: true,
      rootElement: document.querySelector('#ai-app'),
      totalWords: 360,
    });
    expect(result.paragraphs).toHaveLength(3);
  });
});
