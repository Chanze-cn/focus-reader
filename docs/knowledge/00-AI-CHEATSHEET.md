---
doc_id: KB-CHEATSHEET
title: FocusReader AI 全局高密度速查表（Single-Page Context Anchor）
status: ACTIVE
last_updated: 2026-12-10
ai_consumption_tier: L0-MANDATORY
max_lines_budget: 200
---

# 00. FocusReader AI 全局高密度速查表（AI Cheat Sheet）

> **AI 使用指南**：本表浓缩全仓 90% 高频核心契约。任何 Agent 进入仓库后**优先读取本表**建立全局记忆，再按文末路由表按需深潜具体章节，避免盲目全库 `grep` 浪费上下文窗口。

---

## 1. 工程命令与 Worktree 并行铁律速查 `<!-- @ai-card: commands -->`
- **技术栈**：`WXT (MV3)` + `React 19` + `TypeScript 5 (Strict)` + `Tailwind CSS` + `Dexie.js (IndexedDB)` + `Vitest` + `pnpm`
- **五道交付必过门禁**：`pnpm version:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build`（产出 `.output/chrome-mv3`）
- **版本管理与发版审批**：`pnpm version:suggest`（生成版本号建议）· `pnpm version:bump <ver>`（经用户确认后更新 `package.json` 与 `CHANGELOG.md`）· Skill：`.agents/skills/version-and-release/SKILL.md`
- **本地加载与分发**：`pnpm install` 后可用 `pnpm dev` 热更新或加载 `.output/chrome-mv3`。`pnpm zip` 生成 Chrome 压缩包。
- **Worktree-Only 并行隔离与人工确认合流铁律（严禁在主仓库目录 `<MAIN_REPO>` 切分支，严禁未经用户确认擅自合入 `main`！）**：
  1. **防撞车认领**：先跑 `git worktree list` 与 `git branch --list "feat/REQ-*"`，自动认领时**必须跳过已有活跃分支/worktree 或 `zone` 写锁冲突的需求**。
  2. **创建隔离 Worktree（唯一从 `main` 切出）**：若当前在主目录 `<MAIN_REPO>`，执行 `git worktree add -b feat/REQ-xxx-<slug> .worktrees/REQ-xxx-<slug> main && cd .worktrees/REQ-xxx-<slug> && pnpm install --frozen-lockfile --prefer-offline`（若宿主工具已置于外部隔离 worktree，直接 `git checkout -B feat/REQ-xxx-<slug> main`）。
  3. **先建议、待确认、再合流（`STD-07`）**：在隔离 worktree 内提交后运行 `pnpm version:suggest`，向用户呈报**合入建议与版本号建议**并等待明确确认；获批后再按需 `pnpm version:bump <ver>` -> `git rebase main && pnpm version:check && pnpm typecheck && pnpm test` -> `git -C "<MAIN_REPO>" merge --no-ff <branch>` -> `git -C "<MAIN_REPO>" push origin main` -> 卸载临时 worktree 并删除已合并分支。
- **提示词模板入口**：任何任务不知道用什么提示词模板时，直查 [`docs/prompts/INDEX.md`](../prompts/INDEX.md)。

---

## 2. 八大架构红线铁律 `<!-- @ai-card: iron-laws -->`
1. **同源 IndexedDB 铁律**：**严禁** Content Script 直接调用 `window.indexedDB` / `Dexie`（会误写入宿主网站域名下）！Content Script 只能通过消息总线每 **5s** 发送 `SESSION_HEARTBEAT` 由同源 Background 统一写库；Popup 与 Dashboard 同属 `chrome-extension://` 可直读 `src/storage/*`。
2. **Shadow DOM 绝对隔离**：页面内所有浮层（3px 进度条、HUD 胶囊、自评卡片、Reading Ruler、Pacer）**必须**用 WXT `createShadowRootUi` 挂载在独立 Shadow Root 内，全屏观影（`fullscreenElement`）与打印（`@media print`）自动隐藏。
3. **可逆排版净化唯一例外**：仅「防串行排版净化」可在正文根节点加 `[data-fr-clean-typography="active"]`，关闭时必须 **100% 无痕还原 DOM**。
4. **`src/core/` 纯洁性铁律**：`src/core/**` 纯领域算法层**严禁**导入 `react`、`src/ui/*` 或直接读写 `Dexie`，单测覆盖率 `>= 85%`。
5. **零卡顿 `<1% CPU` 预算**：信号采集监听必须带 `{ passive: true }`，显式快捷键只在匹配且焦点允许时拦截默认行为；段落可见性用 `IntersectionObserver`（活跃视口带 `10% ~ 80%`）；状态机固定 **1000ms** 离散 Tick。
6. **等宽防抖与防串行排版**：所有动态时长、百分比、WPM 数字强制加 `tabular-nums`；多行文本一律 `text-left`（**禁用** `text-justify`）。
7. **温和清爽非惩罚配色**：遵循 `STD-04` 薄荷青清爽风，**禁用**刺眼警报红（`#FF0000`）标记分心或卡顿。
8. **零隐私越界**：零外部网络请求；默认**不保存网页全文原文**（仅存标题、规范化 URL、域名、字数及卡顿段落前 48 字脱敏摘要）。

---

## 3. 核心指标公式与算法阈值速查 `<!-- @ai-card: formulas -->`

| 指标 / 状态 | 标准字段名 | 精确公式与默认阈值常量（单一事实源：`KB-03`） |
| :--- | :--- | :--- |
| **混合计字单元** | `totalWords` (`WordUnit`) | `1 CJK字符 = 1` + `1 拉丁/数字词 = 1`；`<pre>` 代码块权重 `0.35`（单块折算上限 `120`） |
| **自动激活门槛** | `isArticle` | HTTP(S) 且未命中内置 URL 排除，`totalWords >= minArticleWords`（默认 300）&& `linkDensity < 0.45` && 有效文本块 `>= 3`。手动或白名单用 `forceManual: true`，HTTP(S) 折算字数 `>= 30`。 |
| **站点规则冲突** | `resolveTriggerPolicy` | 最长命中 pattern 优先，等长时 `BLOCK` 优先。无命中时由设置返回 `AUTO` 或 `MANUAL_WAIT`。 |
| **预估阅读耗时** | `estimatedDurationMs` | `(totalWords / baselineWpm) * 60000`（初始默认 `baselineWpm = 220`） |
| **微活动与正文滚深** | `hasMicroActivity` / `maxScrollRatio` | 收到交互后 `<=10s` 为有微活动。`resolveScrollContainer` 自动识别内部可滚容器（`overflowY: auto/scroll/overlay` 且溢出 `>16px`），命中时按容器 `scrollTop/(scrollHeight-clientHeight)`，否则按正文底边或整页可滚高度（`[0,1]`）。 |
| **段落已读与动态同步** | `readWords` / `progressRatio` | 段落处于 `10%~80%` 活跃视口且在 `FOCUSED\|SKIMMING` 累计停留 `>= 0.25 * expectedReadMs`。`ReadingProgress` 按 DOM 引用维护身份，`syncParagraphs` 对流式增长 `>=20` 字且 `>=25%` 仅计增量；会话 `syncArticle` 单调保底且净增 `>=50` 字标为动态会话。 |
| **1. 失焦/输入豁免** | `DISTRACTED` | `isEditingInput`（含 1 层 Shadow DOM 输入框与 2s 宽限） \|\| `!isTabVisible` \|\| (`!isWindowFocused` >= `3000ms`) \|\| `idleMs > clamp(viewportExpectedMs*1.8, 30s, 75s)`。可见标签页使用 `touchPopupInspection()` 提供默认 3 秒失焦豁免。 |
| **2. 快速扫读态** | `SKIMMING` | 非分心且近 3s 视口扫过瞬时字速 `> max(baselineWpm * 3.2, 650)` |
| **3. 卡顿停滞态** | `STALLED` | 非分心且有微操作，同一主导段停留 `> max(expectedMs * 2.5, 20000ms)` 或 15s 内回读 `>= 2` 次 |
| **4. 专注阅读态** | `FOCUSED` | 除上述三态外的平稳推进与合理屏内静读；**专注率** `focusRate = focusedMs / max(tabVisibleMs, 1)` |
| **向上回读事件** | `REGRESSION` | 单次上滚 `>= 140px` 跨 `>= 1` 段且停留 `>= 1500ms`（排除 2s 内直滚页首 `< 100px`），冷却 `3000ms` |
| **专注 / 原始字速** | `focusedWpm` / `rawWpm` | 共用门槛 `activeReadingMs >= 20000 && readWords >= 60`。专注另需 `focusedMs >= 15000 && focusedReadWords >= 40`，按 `focusedReadWords / focusedMs * 60000` 取整限制在 40–1200。未达专注门槛，专注与有效 WPM 都为 `null`。 |
| **有效阅读速度** | `effectiveWpm` (`ewpm`) | `round(focusedWpm * factor)`；理解度 1~5 星系数：`1->0.40, 2->0.60, 3->0.80, 4->0.95, 5->1.00` (`null->1.0`) |
| **HUD 自动自评与增容提示** | `enablePostReadRatingPrompt` | 活跃、未失焦、非 `DYNAMIC`、HUD 可见且未评分时，`progressRatio >= 0.85` 或 `maxScrollRatio >= 1 && focusedMs >= 30000` 每会话提示一次，反馈 `2500ms` 后收起。`DYNAMIC` 模式禁用自动自评，新增 `>=50` 字时展示 `3000ms` `+N 字` 微提示。 |
| **基线滑动更新** | `baselineWpm` | 近 10 篇有效会话（评过分则需 `>=3星`）`focusedWpm` 中位数：`round(0.7*old + 0.3*median)` |
| **Pacer 训练配速** | `pacerTargetWpm` | 默认推荐 `round(baselineWpm * (1 + pacerStepIncrementRatio))`（默认 `+8%`），限制到 `80–800`。`<=45` 字整段推进，长段按视觉行拆分。每步 `(segmentWords / targetWpm) * 60000`，段尾另加 `250ms`，句末标点段尾加 `400ms`。 |
| **Pacer 跟随与训练标记** | `pacerTargetWpm` / `isPacerUsed` | 引导行低于视口 `75%` 时可滚至 `30%`。连续上滚 `>=140px` 暂停回看。可见且实际播放累计 `>15s` 后，心跳携带目标配速，后台持久化训练标记。 |
| **看板周期有效速度** | `OverviewMetrics.effectiveWpm` | 非空 `DailyStat.medianEffectiveWpm` 的周期中位数，偶数样本取中间两值均值，零样本返回 `null`。 |

---

## 4. 本地存储 Schema 速查 `<!-- @ai-card: storage -->`
- **IndexedDB (`FocusReaderDB` v1 via Dexie — `src/storage/db.ts`)**：
  - `sessions`: `'id, url, domain, status, startedAt, dateKey, isPacerUsed'`（按 Pacer 筛选时过滤布尔字段；可选 `contentMode?: 'STATIC' | 'DYNAMIC'`，旧记录缺省按 `'STATIC'`）
  - `attentionSlices`: `'++id, sessionId, [sessionId+startOffsetMs], state'` *(必须做连续同状态 RLE 游程合并！)*
  - `diagnosticEvents`: `'++id, sessionId, type, [sessionId+type]'` *(`type`: `'REGRESSION' | 'STALL' | 'TAB_SWITCH'`)*
  - `dailyStats`: `'dateKey'` *(主键 `'YYYY-MM-DD'`，含每千字回读次数 `regressionsPer1kWords` 与今日简报使用的 `avgEffectiveWpm`)*
- **`chrome.storage.local` 键名（`src/storage/settings-store.ts`）**：
  - `fr_user_settings` (`UserSettings`，默认 `theme: 'light'`) | `fr_site_rules` (`SiteRule[]`, `policy`: `'FORCE_ALLOW' | 'BLOCK'`)
  - `hudSitePositions` 按 `hostname` 保存角落偏好，缺省使用 `hudDefaultPosition`。`showTopProgressBar` 控制顶部进度条。
  - `setSiteHostPolicy` 在写锁内更新纯主机名规则。`null` 移除该规则，保留路径、通配符和上级域名规则。
  - `fr_history_reset_at` 在清空历史或覆盖还原时更新，为旧会话心跳和排队的基线更新提供检查时间。
- **`chrome.storage.session`**。以 `fr_active_reading_tab:<tabId>` 记录会话 ID。关页按最后一次落库快照结算。启动、安装和看板入口回收无活动标签且至少 30 分钟未更新的开放会话。
- **备份 V1**。`MERGE` 按会话 ID 去重并重算日表，`REPLACE` 恢复四张表、偏好与规则。CSV 使用 UTF-8 BOM。

---

## 5. 跨端消息总线速查 `<!-- @ai-card: messaging -->`
- **通用 Background 路由**。`PING` 校验连接，`OPEN_DASHBOARD` 复用看板标签，`GET_TODAY_SUMMARY` 汇总当日指标。
- **CS -> Background**。`SESSION_START` 确定基线，`SESSION_HEARTBEAT` 每 5 秒或状态变化时保存累计计数及未确认增量（正文增容或标题变化时附带 `articleMeta`，后台单调合并总字数且 `contentMode` 只升不降），`SESSION_SUBMIT_RATING` 可合并心跳并返回当次有效 WPM，`SESSION_END` 含最终增量并丢弃 `<5s && <20字` 的会话。`UPDATE_HUD_SETTINGS` 合并站点停靠位置、全局进度条开关和全局 `rulerHeightPx`（24–96，校验后取整）。HUD 滑块实时预览，防抖 300ms 后保存。
- **Dashboard -> Background**。`RECONCILE_STALE_SESSIONS` 在首次渲染前触发会话收口。确认删除开放的超期记录前再结算，关联已打开标签页的会话保留。
- **Popup -> CS / Background**。Popup 每 1 秒查询 `GET_ACTIVE_TAB_STATUS` 和 `GET_TODAY_SUMMARY`。内容端每次状态查询刷新 3 秒窗口失焦豁免。`MANUAL_TOGGLE_TRACKING` 支持 `START|PAUSE|RESUME|STOP|RESCAN` 控制或重扫页面会话，`UPDATE_INPAGE_ASSIST` 更新内容端共享开关与折叠状态。`SITE_RULE_UPDATED` 使当前页重读已保存规则。有效策略为 `BLOCK` 时结束会话并隐藏 HUD。

---

## 6. 清爽 UI 设计 Token 速查 `<!-- @ai-card: ui-tokens -->`
- **表面/文字 (Light | Warm-Paper | Dark)**：`--fr-bg-app` (`#F8FAFC` | `#F7F4EE` | `#0B1120`) · `--fr-bg-surface` (`#FFFFFF` | `#FCFBF8` | `#111827`) · `--fr-border-default` (`#E2E8F0` | `#E5E0D5` | `#1F2937`) · `--fr-text-primary` (`#0F172A` | `#1C1917` | `#F1F5F9`)
- **四态语义色**：`FOCUSED` 薄荷青 `#0D9488 / #14B8A6` · `SKIMMING` 天蓝 `#0284C7 / #38BDF8` · `STALLED` 温和琥珀 `#D97706 / #F59E0B` · `DISTRACTED` 静谧灰 `#94A3B8`
- **复盘色带**：专注、扫读和卡顿复用 `--fr-hud-*`。分心使用 `--fr-timeline-distracted`（浅色 `#CBD5E1`，深色沿用分心状态色）。
- **阅读快捷键**：`Alt+P` 切换 Pacer。启用时 `Space` 暂停/继续，回看或结束时从当前段重启。高亮尺用 `Alt+↑/↓` 移动 `8px`。
- **组件形态**：看板卡片 `rounded-xl` (`12px`) + `1px` 细边框**无阴影**；Popup 固定宽 `360px`；顶部进度条高 `3px`；胶囊 HUD 高 `32px`，极简圆环 `28px`，详情抽屉宽 `272px`。
- **控件美学红线（`STD-04` §4.1）**：禁用裸原生 `<select>` / `<input type="checkbox">` / `<input type="file">` / `window.confirm()`；短枚举用 `SegmentedControl`，长列表用自定义 `Select`，范围参数用 `Slider`，高危确认用温和琥珀 `ConfirmDialog`，状态回馈用柔底 `AlertBanner`。

---

## 7. 概念 -> 源码路径 -> 测试路径 -> 详版知识库路由表 `<!-- @ai-card: file-router -->`

| 业务概念 / 改动目标 | 唯一源码归属路径 | 对应测试路径 | 必读详版文档 |
| :--- | :--- | :--- | :--- |
| 全局类型契约（冻结共享区） | `src/types/{domain,storage,messaging}.ts` | `pnpm typecheck` | `KB-01`, `KB-02`, `KB-04`, `REQ-013` |
| 站点黑白名单匹配 | `src/core/site-rules/rule-matcher.ts#resolveTriggerPolicy` | `tests/core/site-rules/rule-matcher.test.ts` | `KB-04` §2.2, `REQ-002` |
| 文章检测与正文 DOM 映射（含多轮聚合） | `src/core/detector/article-detector.ts#detectAndExtractArticle`、`src/core/detector/content-extractor.ts#extractArticleContent` | `tests/core/detector/article-detector.test.ts` | `KB-03` §1, `REQ-002`, `REQ-012` |
| 中英混合计字与预估耗时 | `src/core/detector/word-counter.ts` | `tests/core/detector/word-counter.test.ts` | `KB-03` §2, `REQ-002` |
| 信号采集、内部滚动、四态与输入保护 | `src/core/tracker/{signal-collector,attention-machine,diagnostics,wpm-calculator}.ts` | `tests/core/tracker/*.test.ts` | `KB-03` §3-6, `REQ-003`, `REQ-012` |
| 页面会话、动态增容、延迟唤醒与 SPA | `src/core/tracker/session-controller.ts#SessionController`、`src/messaging/content-handlers.ts#registerContentTracking` | `tests/core/tracker/session-controller.test.ts`、`tests/messaging/content-handlers.test.ts` | `KB-02` §2, `REQ-003`, `REQ-012` |
| Pacer 渐进配速调度算法 | `src/core/pacer/pacer-engine.ts#buildPacerSchedule`、`PacerProgress` | `tests/core/pacer/pacer-engine.test.ts` | `KB-03` §6.3, `REQ-006` |
| 看板趋势、耐力与 Pacer 对比 | `src/core/analytics/reading-insights.ts`、`src/storage/repositories/analytics-repo.ts` | `tests/core/analytics/reading-insights.test.ts`、`tests/storage/analytics-repo.test.ts` | `KB-03` §7、`KB-04` §1.6 |
| Dexie v1 / 会话 / 按日汇总 | `src/storage/db.ts`, `src/storage/repositories/*` | `tests/storage/session-repo.test.ts` | `KB-04`, `REQ-001` |
| 配置与站点规则 | `src/storage/settings-store.ts` | `tests/storage/settings-store.test.ts`、`tests/ui/dashboard/App.test.tsx` | `KB-04` §2、`REQ-008` |
| 本地 JSON 还原与 CSV 导出 | `src/storage/{backup-service,backup-schema}.ts`、`src/storage/repositories/stats-repo.ts#rebuildAllDailyStats` | `tests/storage/backup-service.test.ts`、`tests/storage/tracking.test.ts` | `KB-04` §3、`REQ-008` |
| 跨端通信总线与 BG 路由 | `src/messaging/{bus,handlers}.ts`, `entrypoints/background.ts` | `tests/storage/messaging.test.ts` | `KB-02` §3 |
| 心跳恢复、动态元数据合并与原子落库 | `src/messaging/tracking-handlers.ts`、`src/storage/repositories/session-repo.ts#withSessionWrite` | `tests/storage/tracking.test.ts`、`tests/core/tracker/session-controller.test.ts` | `KB-02` §3、`KB-04` §1、`REQ-013` |
| 关页与僵尸会话收口 | `src/messaging/tracking-lifecycle.ts`、`src/storage/repositories/session-repo.ts#reconcileStaleActiveSessions` | `tests/storage/tracking.test.ts` | `KB-02` §3、`KB-04` §1.7 |
| 基础组件 / 三套主题 | `src/ui/primitives/*`, `src/ui/dashboard/ThemeControl.tsx`, `src/ui/styles/*`, `src/hooks/use-dashboard-theme.ts` | `tests/ui/primitives/primitives.test.tsx`、`pnpm build` | `STD-04`, `REQ-001`, `REQ-011` |
| 页面 Shadow HUD、增容提示与自评 | `src/ui/hud/{ReadingHudRoot,FloatingCapsule,HudDetails,use-dynamic-word-toast}.tsx`, `entrypoints/content.tsx`, `src/ui/styles/shadow-ui.css` | `tests/ui/hud/ReadingHudRoot.test.tsx` | `STD-04` §5.1, `KB-03` §6.4, `REQ-004`, `REQ-014` |
| 页面辅助开关共享状态 | `src/messaging/inpage-controls.ts#createInPageControls` | `tests/messaging/content-handlers.test.ts` | `KB-02` §2–3, `REQ-004` |
| 阅读时长与字数格式化 | `src/utils/format.ts` | `tests/utils/format.test.ts` | `REQ-004` |
| 高亮尺、排版净化与 Pacer 动态续播 | `src/ui/assist/*`、`src/hooks/use-{pacer-playback,ruler-height}.ts` | `tests/ui/assist/*.test.ts`、`tests/ui/hud/ReadingHudRoot.test.tsx` | `STD-04` §5.2, `REQ-006`, `REQ-014` |
| 360px Popup 控制台、重扫与今日简报 | `src/ui/popup/*`, `src/hooks/use-popup-controller.ts`, `entrypoints/popup/*` | `tests/ui/popup/App.test.tsx`、`tests/storage/session-repo.test.ts` | `STD-04` §5.3, `KB-02` §3.2, `KB-04` §1.5, `REQ-005`, `REQ-014` |
| 全屏看板、动态标识与单篇时间轴 | `entrypoints/dashboard/{main,App}.tsx`、`src/ui/dashboard/{SessionsTab,SessionDetailPanel,SessionReview,AttentionTimelineBar}.tsx` | `tests/ui/dashboard/*.test.tsx` | `KB-02` §3.2、`STD-04` §5.4、`REQ-007`, `REQ-014` |
| 阅读偏好、站点规则与备份界面 | `src/ui/dashboard/settings/{SettingsAndBackupTab,BackupFileField}.tsx`（`?tab=settings`） | `tests/ui/dashboard/App.test.tsx`、Chromium 扩展验收 | `KB-02` §3.2、`KB-04` §2–3、`REQ-008`, `REQ-011` |
