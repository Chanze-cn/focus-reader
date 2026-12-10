---
req_id: REQ-012
zone: ZONE-DETECTOR + ZONE-TRACKER
completed_at: 2026-12-10
verification_passed: true
exported_entrypoints:
  - "src/core/detector/content-extractor.ts#extractArticleContent"
  - "src/core/tracker/signal-collector.ts#resolveScrollContainer"
  - "src/core/tracker/signal-collector.ts#SignalCollector"
  - "src/core/tracker/signal-collector.ts#ScrollTarget"
  - "src/core/tracker/attention-machine.ts#ReadingProgress"
  - "src/core/tracker/attention-machine.ts#evaluateAttentionTick"
  - "src/core/tracker/session-controller.ts#SessionController"
  - "src/messaging/content-handlers.ts#registerContentTracking"
cheatsheet_needs_update: false
---

# REQ-012 开发交付日志：动态增容与 AI 对话页正文聚合、内部滚动与输入态保护

## 1. 核心交付内容

1. **多 `<article>` 对话流聚合与输入区过滤**（`src/core/detector/content-extractor.ts`）：
   - 将 `textarea`、`input`、`[contenteditable=""]`、`[contenteditable="true" i]`、`[contenteditable="plaintext-only" i]`、`[role="textbox"]` 加入 `IGNORED_ELEMENTS`，排除 AI 提示词输入框与草稿噪声。
   - 在 `extractArticleContent` 选出最佳 `ARTICLE_SELECTOR` 容器后，扫描其所属 `<main>` / `[role="main"]`（或共同祖先）下的独立、低链接密度（`< 0.45`）实质正文 `<article>` 块；若 `>= 2` 个，则聚合至其最近公共扫描容器（兼容自定义 Web Component 包装元素向上回退至 `<main>`），同时保证单篇传统博客行为零回归。
2. **内部滚动容器自动解析与输入态采样**（`src/core/tracker/signal-collector.ts`）：
   - 新增 `resolveScrollContainer(rootElement, doc)`，在初始化、`resize` 及 `updateParagraphs()` 时查找最近 `overflowY` 为 `auto/scroll/overlay` 且 `scrollHeight > clientHeight + 16` 的祖先元素，否则回退 `window`。
   - 命中内部滚动容器时自动切换 `scroll` 监听、`scrollTop`、`clientHeight`、`IntersectionObserver` `root`、视口中心基准与 `maxScrollRatio` 分母。
   - 采样 `isEditingInput`（支持 1 层 `activeElement.shadowRoot?.activeElement` 穿透及 2000ms 可编辑输入宽限），并提供 `updateParagraphs(paragraphs, rootElement)` 增量增删观察节点。
3. **基于 DOM 引用的增量段落追踪与输入态保护**（`src/core/tracker/attention-machine.ts`、`src/core/tracker/session-controller.ts`）：
   - `ReadingProgress` 升级为 `WeakMap<HTMLElement, ParagraphTrackState>`，新增 `syncParagraphs()`：已读段落增幅 `< 20` 字或 `< 25%` 不重计；流式显著增长（`>= 20` 字且 `>= 25%`）仅将增量字数作为待读余量。
   - `evaluateAttentionTick` 优先响应 `isEditingInput`，返回 `DISTRACTED` 并由 `SessionController` 重置 `anchorDwellMs` 且跳过滚动诊断。
   - `SessionController` 新增 `syncArticle(nextArticle)` 与 `isDynamicContent`（净增 `>= 50` 字触发），保证同会话 `totalWords` 单调不减、已读进度不回退。
4. **延迟自动唤醒与防抖增量同步**（`src/messaging/content-handlers.ts`）：
   - 8 秒快探超时后转入低开销 `childList + subtree` 延迟唤醒观察器（`1500ms` 防抖），支持空白 SPA/对话页延迟插入正文后自动激活。
   - 会话活跃期间挂载 `1200ms` 防抖 + `4000ms` 流式保底（净增 `>= 30` 字）增量重扫器，自动忽略 `fr-reading-ui` 自身变更，并在 `PAUSE` / `STOP` / `pagehide` / SPA 切页时彻底销毁。

## 2. 下游交接说明（供 REQ-013 / REQ-014 复用）

- `SessionController.isDynamicContent` 已暴露为只读 getter，供 `REQ-013` 在心跳中同步 `contentMode` 与动态 `totalWords` / `title` 元数据。
- `SessionController.syncArticle(nextArticle)` 返回 `boolean` 表示是否发生实质更新并立即触发 `publish()`，下游 HUD / Pacer 可直接订阅快照或监听 `article.paragraphs` 变化。

## 3. 验证门禁结果

- `pnpm version:check`: PASS (`0.0.2`)
- `pnpm typecheck`: PASS (0 errors)
- `pnpm lint`: PASS (0 errors, 0 warnings)
- `pnpm test`: PASS (27 files, 256/256 tests passed)
- `pnpm build`: PASS (`.output/chrome-mv3` built successfully)
