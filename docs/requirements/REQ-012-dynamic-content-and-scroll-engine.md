---
req_id: REQ-012
title: "实现动态增容与 AI 对话页的正文聚合、内部滚动容器追踪与输入态保护"
milestone: M7
priority: P0
status: READY
zone: ZONE-DETECTOR + ZONE-TRACKER
depends_on: [REQ-011]
context_docs:
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/knowledge/02-system-architecture.md
  - docs/knowledge/03-attention-and-wpm-engine.md
  - docs/standards/02-directory-structure.md
  - docs/standards/03-coding-standards.md
created_at: 2026-12-10
updated_at: 2026-12-10
---

# REQ-012：实现动态增容与 AI 对话页的正文聚合、内部滚动容器追踪与输入态保护

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-012-dynamic-content-and-scroll-engine.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）

- **解决什么问题**：
  用户高频在 **Gemini、ChatGPT、Claude、DeepSeek、Kimi、Perplexity、Notion** 等 AI 对话与现代动态 Web 应用中学习阅读。当前引擎基于「传统静态长文」假设，在动态增容与内部滚动页面上存在四类核心失效：
  1. **一次性快照与 8 秒探测截止**：打开空白/短对话页超过 8 秒（`DETECTION_WINDOW_MS = 8_000`）后 `MutationObserver` 永久放弃自动激活；会话启动后 `SessionController` 冻结初始 `paragraphs` 与 `totalWords`，后续多轮对话新增数千字全部漏计。
  2. **多 `<article>` 对话回合被截断**：`content-extractor.ts` 中 `ARTICLE_SELECTOR` 优先级高于 `MAIN_SELECTOR`，在将每轮回复渲染为独立 `<article>` 的对话站点上，只会选中单条最长 `<article>`，丢失其余轮次内容。
  3. **内部滚动容器失灵**：此类 Web App 通常锁定 `window` 滚动（`overflow: hidden; height: 100vh`），由内部 `overflow-y: auto/scroll` 容器承载滚动。当前 `SignalCollector` 只监听 `window.scrollY` 与文档根滚动高度，导致 `maxScrollRatio`、`recent3sScrollPx`、`SKIMMING` 与向上回读检测 `REGRESSION` 全部失效。
  4. **输入 Prompt 污染阅读数据**：用户在页面底部输入框（`textarea` / `[contenteditable="true"]`）打字提问时，`keydown` 被当成阅读微活动，撰写耗时被误计为上一轮回答的阅读时长甚至触发 `STALLED` 卡顿。

- **本需求交付后的核心效果**：
  1. AI 对话页与动态加载文档页在多轮新增内容后能够**自动唤醒并持续增量纳入新段落与新字数**，且对流式打字（Streaming）防抖稳定，不重复计已读字数；
  2. 自动识别正文所属的**内部可滚动容器**并以其作为 `IntersectionObserver` 根与滚动深度/速度来源；
  3. 用户在输入框敲 Prompt 期间自动进入**输入态豁免**，不误判卡顿、不污染 `focusedWpm`。

---

## 2. 范围边界（Scope）

### 2.1 本期包含（In-Scope）
- **多轮对话容器聚合与输入区过滤**（`src/core/detector/content-extractor.ts`）：
  - 当 `<main>` / `[role="main"]` 内存在 `>= 2` 个含正文文本的同级或后代 `<article>` / `[role="article"]` 块时，优先聚合其共同内容容器（`<main>` 或公共对话流容器），而非只取单个 `<article>`；
  - 将 `textarea`、`input`、`[contenteditable="true"]`、`[contenteditable=""]`、`[role="textbox"]` 及其内部文本纳入 `IGNORED_ELEMENTS`，避免用户正在输入的草稿或提示词占位符混入正文字数。
- **内部滚动容器自动解析**（`src/core/tracker/signal-collector.ts`）：
  - 新增纯辅助函数 `resolveScrollContainer(rootElement, doc)`：从 `rootElement` 向上遍历查找最近的可滚动祖先元素（`overflowY` 为 `auto` / `scroll` / `overlay` 且 `scrollHeight > clientHeight + 16`），找不到时回退到 `window`；
  - 当命中内部滚动容器时：
    - `scroll` 监听绑定到该容器；
    - `scrollY` 读取 `container.scrollTop`，视口高度读取 `container.clientHeight`，可滚动总高度读取 `container.scrollHeight - container.clientHeight`；
    - `IntersectionObserver` 的 `root` 设为该容器，活跃带仍保持容器可见高度的 `10% ~ 80%`；
    - 视口中心坐标基于容器的 `getBoundingClientRect().top + clientHeight * 0.45` 计算。
- **动态增量段落追踪与流式稳定合并**（`src/core/tracker/attention-machine.ts`、`src/core/tracker/session-controller.ts`、`src/messaging/content-handlers.ts`）：
  - **延展动态唤醒**：页面初始不满足自动激活字数门槛（`INSUFFICIENT_WORDS`）时，在 8 秒高频探测结束后，保留一个低开销防抖观察器（`subtree: true, childList: true`，防抖 `1500ms`，不监听高频 `characterData`），在页面出现实质 DOM 块增长时重新尝试自动检测（遵循 `BLOCK` / `MANUAL_WAIT` 策略）。
  - **会话期增量刷新（Dynamic Content Sync）**：会话启动后，对正文根容器（或 `document.body` 当根容器替换时）挂载防抖 `1200ms` 的增量重扫器：
    - **流式防抖**：仅当 DOM 静默 `>= 1200ms`（流式吐字暂歇或结束）或距上次重扫已满 `4000ms` 且字数净增 `>= 30` 时，才执行一次 `extractArticleContent` 增量合并；
    - **`ReadingProgress.syncParagraphs(nextParagraphs)`**：以 DOM 元素引用（`WeakMap<HTMLElement, ParagraphTrackState>`）维持段落已读身份：
      - 若某已读段落 DOM 未变且字数增幅 `< 25%`（或 `< 20` 字），保持已读状态且**不重复计入 `readWords`**；
      - 若某段落在流式输出期间曾被标为已读但随后字数显著增长（新增 `>= 20` 字且 `>= 25%`），仅将**增量字数**作为待读余量继续追踪，避免重复计数或漏计；
      - 新追加段落自动加入 `SignalCollector` 的 `IntersectionObserver` 监听集合；
    - 同步更新 `SessionController` 内部的 `totalWords`、`cjkCharCount`、`latinWordCount`、`estimatedDurationMs`、`paragraphs` 与 `isDynamicContent` 标志（一旦会话期间发生有效正文增容 `>= 50` 字，即标记为动态内容会话），并触发 `publish()` 通知订阅方。
- **输入态豁免（Prompt 撰写保护）**（`src/core/tracker/signal-collector.ts`、`src/core/tracker/attention-machine.ts`）：
  - `SignalCollector` 采样 `isEditingInput: boolean`（检查 `document.activeElement` 是否为 `INPUT`、`TEXTAREA`、`SELECT` 或 `isContentEditable`，以及是否在近 `2000ms` 内发生过可编辑区输入）；
  - 当 `isEditingInput === true` 时，`evaluateAttentionTick` 判定不推进 `STALLED` 与 `SKIMMING`，返回 `DISTRACTED`（或保持非阅读态，不累加 `focusedMs` / `stalledMs` / `readWords`，不产生卡顿诊断），并在 `SessionController` 中重置 `anchorDwellMs = 0`，避免写 Prompt 拉低真实阅读 WPM。

### 2.2 本期不包含（Out-of-Scope）
- 后台 IndexedDB 存储 Schema 与心跳同步 `totalWords` 持久化变更（归属 `REQ-013`）。
- HUD `+N 字` 动态提示气泡、动态模式关闭自动自评、Pacer 动态追加队列与 Popup 重扫按钮（归属 `REQ-014`）。
- 针对单一 AI 网站的脆弱硬编码 CSS Selector（必须坚持通用语义与结构特征算法）。

---

## 3. 核心功能与交互规格（Functional & UI Specifications）

1. **多 `<article>` 聚合判定规则**：
   - 在 `extractArticleContent` 扫描完毕所有候选容器后，若最佳容器为某个 `ARTICLE_SELECTOR` 节点，向上检查其所属 `<main>` / `[role="main"]` 或最近共同父容器内是否包含 `>= 2` 个独立 `ARTICLE_SELECTOR` 且每个块均有正文文本；若满足，则将聚合容器作为 `rootElement`，汇总其下全部合法正文段落（排除导航、侧边栏与输入区）。
   - 传统单篇博客（页面只有一个 `<article>`）行为保持 100% 不变，确保 `REQ-002` 与 `REQ-009` 既有 35+ 篇网页单测全绿。
2. **内部滚动容器检测性能约束**：
   - 仅在 `SignalCollector` 初始化、窗口 `resize` 或正文容器 `rootElement` 变更时重新解析滚动容器，禁止在 1000ms Tick 内频繁调用 `getComputedStyle` 遍历祖先链。
   - 所有事件监听仍严格遵循 `{ passive: true }`。
3. **增量同步性能预算**：
   - 流式输出每秒 30 次 DOM 变更时，防抖器仅在流式稳定后（`1200ms`）或最大间隔（`4000ms`）触发一次轻量重扫，主线程开销仍控制在 `< 1%` CPU 预算内。
   - 若重扫后正文容器失效或总字数骤降（如页面局部重渲染），采用保护策略：保留当前已累计的 `readWords` 不回退，`totalWords` 仅在合法非空提取结果时更新，且 `progressRatio` 始终钳位在 `[0, 1]`。

---

## 4. 技术契约与接口设计（Technical & Data Contracts）

```ts
// src/core/tracker/signal-collector.ts
export type ScrollTarget = Window | HTMLElement;

export function resolveScrollContainer(
  rootElement: HTMLElement | null,
  doc: Document,
): ScrollTarget;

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

// src/core/tracker/attention-machine.ts
export interface TickSignals {
  // ...既有字段保持不变
  isEditingInput?: boolean;
}

export class ReadingProgress {
  syncParagraphs(paragraphs: readonly ParagraphMeta[]): void;
  // 保持既有 expectedUnreadMs / advance 签名向后兼容
}

// src/core/tracker/session-controller.ts
export class SessionController {
  syncArticle(nextArticle: ArticleDetectionResult): boolean;
  // 返回是否发生了实质正文更新（字数或段落变化）
}
```

---

## 5. 拟新增 / 修改文件清单（Target File Changes）

| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 修改 | `src/core/detector/content-extractor.ts` | 多 `<article>` 对话流聚合、过滤可编辑输入区与文本框噪声 |
| 修改 | `src/core/tracker/signal-collector.ts` | 新增 `resolveScrollContainer`、支持内部滚动容器监听与 `IntersectionObserver` root、采集 `isEditingInput`、支持 `updateParagraphs()` |
| 修改 | `src/core/tracker/attention-machine.ts` | `ReadingProgress` 升级为基于 DOM 元素的增量段落追踪（`syncParagraphs`）；`evaluateAttentionTick` 接入 `isEditingInput` 保护 |
| 修改 | `src/core/tracker/session-controller.ts` | 支持 `syncArticle()` 动态更新 `article` / `totalWords` / `paragraphs` / `progressRatio` 并通知监听者 |
| 修改 | `src/messaging/content-handlers.ts` | 放宽动态页低开销延迟唤醒，并在会话活跃期间挂载防抖增量重扫器调用 `controller.syncArticle()` |
| 新增/修改测试 | `tests/core/detector/article-detector.test.ts` | 补充多轮 AI 对话（多 `<article>` + 输入框）提取用例 |
| 新增/修改测试 | `tests/core/tracker/signal-collector.test.ts` | 补充内部滚动容器识别、滚动深度与 `isEditingInput` 采集用例 |
| 新增/修改测试 | `tests/core/tracker/attention-machine.test.ts` | 补充 `syncParagraphs` 流式增容不重复计字、增量补齐与输入态保护用例 |
| 新增/修改测试 | `tests/core/tracker/session-controller.test.ts` | 补充多轮对话动态新增字数后进度重算与不丢失已读进度用例 |
| 新增/修改测试 | `tests/messaging/content-handlers.test.ts` | 补充 8 秒后动态内容达标自动激活及会话期增量同步用例 |

---

## 6. 边界条件与异常兜底（Edge Cases & Error Handling）

1. **虚拟列表（Virtual Scrolling）卸载旧段落 DOM**：若页面在滚动时卸载了早期已读段落 DOM，`SessionController.syncArticle` 不得因为提取到的当前 DOM 字数变小而扣减 `counters.readWords`，`totalWords` 应取 `Math.max(previousTotalWords, nextArticle.totalWords)`（在同 URL 同会话内单调不减，直到 SPA 切换 URL 开启新会话）。
2. **Shadow DOM 内输入或第三方富文本编辑器**：`isEditingInput` 需沿 `activeElement.shadowRoot?.activeElement` 向下穿透一层检测，防止 Web Components 输入框（如 Gemini 的自定义富文本组件）漏判。
3. **动态重扫与页面卸载竞态**：会话 `stop()` / `pause()` / `pagehide` 或 SPA 路由切换时，必须立即销毁增量 `MutationObserver` 与防抖定时器，杜绝内存泄漏。
4. **纯静态页面零回归**：当页面无 DOM 新增时，增量观察器不触发任何重扫，零额外 CPU 开销。

---

## 7. 验收标准清单（Acceptance Criteria）

- [ ] **AC-1（多轮对话提取）**：包含 3 轮独立 `<article>` 与底部 `textarea` / `contenteditable` 输入框的模拟 AI 对话页面，`detectAndExtractArticle` 能完整聚合全部 3 轮正文且不含输入框文字。
- [ ] **AC-2（内部滚动容器）**：当 `window` 不可滚而内部 `div`（`overflow-y: auto`）可滚时，`SignalCollector` 正确追踪该容器的 `scrollTop`、`maxScrollRatio`、视口可见段落、扫读速度与回读事件。
- [ ] **AC-3（增量追踪与防重计）**：会话启动时 500 字，读完 400 字后动态追加 1000 字新段落，`totalWords` 更新为 1500，`readWords` 保持 400 不重复累加、`progressRatio` 平滑回落至 `400/1500`，继续阅读新增段落后进度可推进至 100%。
- [ ] **AC-4（输入态保护）**：焦点处于 `textarea` 或 `contenteditable` 并持续按键 30 秒期间，不触发 `STALLED` 卡顿、不累加 `focusedMs` 与 `readWords`；移出焦点恢复阅读后正常恢复追踪。
- [ ] **AC-5（延迟唤醒）**：初始空白页在打开 12 秒后插入 500 字长文，插件能自动激活追踪会话（非黑名单/非手动模式下）。
- [ ] **AC-6（工程门禁）**：`pnpm version:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全部 0 错误通过。

---

## 8. Agent 交付收口检查单（Delivery & Writeback Checklist）

- [ ] 已同步更新 `docs/knowledge/03-attention-and-wpm-engine.md` 与 `docs/knowledge/00-AI-CHEATSHEET.md` 中的动态增容、内部滚动容器与输入态豁免规则。
- [ ] 已在 `docs/knowledge/dev-logs/REQ-012-dev-log.md` 写入带标准 YAML `exported_entrypoints` 头部的交接日志。
- [ ] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 状态更新为 `DONE`。
- [ ] 已按 `docs/standards/07-versioning-and-release.md` 在隔离 Worktree 内提交并运行 `pnpm version:suggest`，向用户呈报「合入 `main` 与版本号确认单」，仅在获批后合入 `main` 并清理 Worktree。
