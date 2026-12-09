---
req_id: REQ-002
title: 实现智能文章页检测、正文段落提取、中英混合计字与站点规则匹配引擎
milestone: M2
priority: P0
status: READY
zone: ZONE-DETECTOR
depends_on: [REQ-001]
context_docs:
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/standards/02-directory-structure.md
  - docs/standards/03-coding-standards.md
  - docs/knowledge/01-product-vision-and-glossary.md
  - docs/knowledge/03-attention-and-wpm-engine.md
  - docs/knowledge/04-data-model-and-storage.md
created_at: 2026-12-09
updated_at: 2026-12-09
---

# REQ-002：实现智能文章页检测、正文段落提取、中英混合计字与站点规则匹配引擎

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-002-article-detector-and-parser.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）
- **背景**：用户日常浏览网页既包括需要专注学习的技术文章、博客、专栏，也包括搜索引擎、邮箱、视频网站和后台管理系统。插件必须能够智能识别哪些页面是“可阅读文章”，精准提取正文段落结构并计算中英混合字数与预估耗时，同时尊重用户设定的网站黑白名单。
- **目标**：在 `src/core/detector/` 与 `src/core/site-rules/` 纯领域引擎层实现完整的 **站点规则匹配器、文章识别器、正文段落提取器与中英双轨计字器**，保证零 React 耦合且单测覆盖率 >= 90%。

---

## 2. 范围边界（Scope）
### 2.1 本期包含（In-Scope）
1. **站点黑白名单规则匹配器（`src/core/site-rules/rule-matcher.ts`）**：支持纯域名匹配（如 `zhihu.com` 自动匹配其子域名 `zhuanlan.zhihu.com`）、精确路径前缀匹配与 `*` 通配符匹配；输出触发策略 `BLOCK | FORCE_ALLOW | AUTO`。
2. **中英混合精准计字器（`src/core/detector/word-counter.ts`）**：按 `KB-03` 第 2 节规范精准统计 `cjkCharCount`、`latinWordCount`、`totalWords`（支持普通段落权重 `1.0` 与 `<pre>` 代码块降权 `0.35` 且单块上限 `120`），并基于 `baselineWpm` 计算 `estimatedDurationMs`。
3. **正文容器评分与段落分块提取器（`src/core/detector/content-extractor.ts`）**：识别最佳正文根节点，剔除导航/侧边栏/页脚/评论区/隐藏元素噪声，输出有序 `ParagraphMeta[]` 列表。
4. **文章页面综合判定器（`src/core/detector/article-detector.ts`）**：结合 Fast Reject URL 规则、正文总字数阈值（默认 `>= 300`）、链接密度（`< 0.45`）与段落数量（`>= 3`）输出判定结果；并支持手动模式（`forceManual = true`）下放宽字数门槛提取当前页面主要可读文本。

### 2.2 本期不包含（Out-of-Scope）
- 滚动/视口信号监听与注意力四态状态机（由 `REQ-003` 实现）。
- 页面进度条 UI 展示（由 `REQ-004` 实现）。

---

## 3. 核心功能与算法规格（Functional Specifications）
1. **规则匹配优先级（`matchSitePolicy(url, rules, defaultTriggerMode)`）**：
   - `SiteRule` 中 `BLOCK` 优先级高于 `FORCE_ALLOW`（若同时命中更具体的路径规则，按最长 pattern 优先；同长度下 `BLOCK` 优先）。
   - 若未命中任何规则：当 `UserSettings.defaultTriggerMode === 'MANUAL_ONLY'` 时返回 `MANUAL_WAIT`；当为 `'AUTO'` 时返回 `AUTO`。
2. **正文节点清洗规则**：
   - 忽略 `script, style, noscript, svg, canvas, iframe, form, button, nav, header, footer, aside` 以及 `aria-hidden="true"` 或计算样式不可见（`hidden` 属性 / `display: none`）的节点。
   - 忽略 class/id 命中 `/comment|sidebar|related|recommend|footer|navbar|breadcrumb|share|ad-|toc/i` 的外围干扰容器（注意避免误杀正文自身如 `article-body`）。
   - 提取叶子块级可读节点（`p, li, blockquote, h1, h2, h3, h4, pre`）；若某网站使用 `<div>` 直接承载大段纯文本（无子 `<p>`），需智能识别包含直接文本节点的叶子 `div` 作为段落块，兼容飞书/语雀/微信公众号/知乎等常见国内排版。
3. **段落预览摘要脱敏（`previewText`）**：
   - 压缩多余空白换行后截取前 `48` 个字符，超过加 `…`，绝不在 `ParagraphMeta` 之外缓存整篇原文字符串。

---

## 4. 技术契约与接口设计（Technical & Data Contracts）

```typescript
// src/core/site-rules/rule-matcher.ts
export type EffectiveTriggerPolicy = 'BLOCK' | 'FORCE_ALLOW' | 'AUTO' | 'MANUAL_WAIT';

export function resolveTriggerPolicy(
  url: string,
  rules: SiteRule[],
  defaultTriggerMode: 'AUTO' | 'MANUAL_ONLY',
): { policy: EffectiveTriggerPolicy; matchedRule?: SiteRule };

// src/core/detector/word-counter.ts
export interface WordCountResult {
  cjkCharCount: number;
  latinWordCount: number;
  rawTotalWords: number;
  weightedTotalWords: number; // 代码块按 0.35 权重且上限 120 折算后的有效阅读字数
}

export function countMixedWords(text: string, options?: { isCodeBlock?: boolean }): WordCountResult;
export function estimateReadingDurationMs(totalWords: number, baselineWpm: number): number;

// src/core/detector/article-detector.ts
export interface ArticleDetectionResult {
  isArticle: boolean;
  rejectReason?: 'UNSUPPORTED_PROTOCOL' | 'EXCLUDED_URL' | 'INSUFFICIENT_WORDS' | 'HIGH_LINK_DENSITY' | 'NO_CONTAINER';
  title: string;
  rootElement: HTMLElement | null;
  totalWords: number;
  cjkCharCount: number;
  latinWordCount: number;
  estimatedDurationMs: number;
  linkDensity: number;
  paragraphs: ParagraphMeta[];
}

export function detectAndExtractArticle(
  doc: Document,
  url: string,
  options: { baselineWpm: number; minArticleWords: number; forceManual?: boolean },
): ArticleDetectionResult;
```

---

## 5. 拟新增 / 修改文件清单（Target File Changes）
| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 新增 | `src/core/site-rules/rule-matcher.ts` | 域名/路径通配黑白名单策略匹配器 |
| 新增 | `src/core/detector/word-counter.ts` | CJK 与拉丁混合分词计字、代码块降权与预估耗时计算 |
| 新增 | `src/core/detector/content-extractor.ts` | DOM 候选容器打分、噪声剔除与 `ParagraphMeta[]` 抽取 |
| 新增 | `src/core/detector/article-detector.ts` | 综合判定入口（支持自动模式与手动强制提取模式） |
| 修改 | `vitest.config.ts` / `package.json` | 如需要 DOM 解析测试环境，配置 `jsdom` 或 `happy-dom` 测试环境支持 |
| 新增测试 | `tests/core/site-rules/rule-matcher.test.ts` | 子域名、路径通配、优先级冲突单测 |
| 新增测试 | `tests/core/detector/word-counter.test.ts` | 纯中文、纯英文、中英技术混排、标点过滤、代码块降权单测 |
| 新增测试 | `tests/core/detector/article-detector.test.ts` | 典型技术博客 HTML、微信公众号/知乎 div 排版、搜索结果页/导航页排除单测 |

---

## 6. 边界条件与异常兜底（Edge Cases & Error Handling）
1. **中英粘连技术词汇**：例如 `"在React19中使用useEffect和IndexedDB存储200条数据"` —— 汉字应计为 `13` 个 CJK 字，`React19`、`useEffect`、`IndexedDB`、`200` 应计为 `4` 个拉丁/数字词，合计 `17 WordUnits`，绝不能漏计粘连在汉字中间的英文单词。
2. **嵌套列表或块引用防重复计字**：当 `<blockquote>` 内部包裹了 `<p>`，或 `<li>` 内部嵌套了子 `<ul>/<li>` 时，提取叶子段落块必须做**祖先包含去重**，严禁父子块同时计入 `paragraphs` 导致字数翻倍！
3. **手动强制开启兜底（`forceManual: true`）**：用户在短文（如只有 120 字的知识点卡片）手动点击“开启阅读”时，跳过 `minArticleWords` 与 `EXCLUDED_URL` 限制，只要页面存在 `>= 30` 字可读文本即可成功构建会话。

---

## 7. 验收标准清单（Acceptance Criteria）
- [ ] **AC-1（计字精度）**：纯中文、纯英文、中英粘连混排、含大段 `<pre><code>` 的文章计字误差符合 `KB-03` 公式定义，且无父子 DOM 节点重复计字问题。
- [ ] **AC-2（识别准确率）**：单测覆盖标准 `<article>` 博客、无 `<article>` 的 `div` 专栏文章（正例识别为 `true`），以及搜索结果页、高链接密度门户首页、登录表单页、短文本页（反例识别为 `false` 并给出准确 `rejectReason`）。
- [ ] **AC-3（黑白名单匹配）**：域名级、子域名级、路径通配符级 `BLOCK` 与 `FORCE_ALLOW` 规则匹配 100% 准确。
- [ ] **AC-4（覆盖率与工程门禁）**：`src/core/detector/` 与 `src/core/site-rules/` 单元测试覆盖率 >= 90%，`pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全部通过。

---

## 8. Agent 交付收口检查单（Delivery & Writeback Checklist）
- [ ] 已核对代码接口与 `docs/knowledge/03-attention-and-wpm-engine.md` 完全一致。
- [ ] 已在 `docs/knowledge/dev-logs/REQ-002-dev-log.md` 写入本次开发交接日志（重点说明 `detectAndExtractArticle` 的调用方式供 `REQ-003` 直接接入）。
- [ ] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 中对应状态更新为 `DONE`。
- [ ] 已按 `docs/standards/01-git-workflow.md` 完成规范化 Git Commit（携带 `[REQ-002]`）。
