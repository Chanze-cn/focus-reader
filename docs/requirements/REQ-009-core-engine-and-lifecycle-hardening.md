---
req_id: REQ-009
title: "核心正文识别、注意力追踪引擎与 MV3 会话生命周期加固"
milestone: M6
priority: P0
status: READY
zone: "ZONE-DETECTOR, ZONE-TRACKER, ZONE-STORAGE-BUS"
depends_on: [REQ-008]
context_docs:
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/standards/02-directory-structure.md
  - docs/standards/03-coding-standards.md
  - docs/knowledge/02-system-architecture.md
  - docs/knowledge/03-attention-and-wpm-engine.md
  - docs/knowledge/04-data-model-and-storage.md
  - docs/knowledge/05-multi-agent-topology.md
created_at: 2026-12-09
updated_at: 2026-12-09
---

# REQ-009：核心正文识别、注意力追踪引擎与 MV3 会话生命周期加固

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-009-core-engine-and-lifecycle-hardening.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）
- **解决什么问题**：在 `REQ-001 ~ REQ-008` 完成全功能闭环后，代码与真实网页场景审计暴露出 6 项底层检测、追踪算法与 MV3 生命周期缺陷：
  1. 正文提取器的 `NOISE_NAME` 命中 `<body>` / `<main>` / 外层布局容器的 `has-sidebar`、`with-navbar` 等常见状态类时会整页误杀（`NO_CONTAINER`）；
  2. `ReadingProgress.advance()` 的字数权重分母未剔除已读段落，导致阅读进度滞后与 WPM 偏低；
  3. MV3 关页/崩溃丢失 `pagehide` 的 `SESSION_END` 后会遗留永久 `ACTIVE` 僵尸会话，无法参与基线更新且在看板中不可删除；
  4. 纯扫读（`SKIMMING`）会话会算出被下限截断的 `focusedWpm = 40` 并污染个人基线 `baselineWpm`；
  5. `SignalCollector.hasMicroActivity` 动过一次键鼠即永久为 `true`，偏离 `KB-03` 语义；
  6. `maxScrollRatio` 按整页 `scrollHeight` 计算，在长评论区/推荐流网页上被严重稀释。
- **本需求交付后的核心效果**：彻底修复上述核心引擎与存储生命周期缺陷，并为下游 `REQ-010` 的交互精修提供后端契约支撑（高亮尺高度持久化与 Popup 查看宽限），同时对齐 `STD-02` 模块分层依赖文档。

---

## 2. 范围边界（Scope）
### 2.1 本期包含（In-Scope）
1. **正文提取器噪声误杀修复（`src/core/detector/content-extractor.ts`）**：
   - `body`、`main`、`[role="main"]`、`article`、`[role="article"]` 等语义根容器不再因 `NOISE_NAME` 命中 `id/className` 而被整棵忽略。
   - 普通容器（`div` / `section` 等）匹配噪声类名时，排除布局状态修饰前缀（如 `has-*`、`with-*`、`no-*`、`layout-*`、`page-*`），避免误杀常见文档站/博客外层包装节点；依然稳定剔除真实的侧栏、评论区、推荐流、导航与广告子树。
2. **段落已读进度分母修正（`src/core/tracker/attention-machine.ts`）**：
   - `ReadingProgress.advance()` 仅将**未读且 `wordCount > 0`** 的可见段落计入权重分母，确保每秒阅读推进时长 100% 分配给尚未达标的可见段落，不再被已读段落吞噬。
3. **MV3 会话生命周期与僵尸 `ACTIVE` 会话自动收口（`entrypoints/background.ts`、`src/messaging/tracking-handlers.ts`、`src/storage/repositories/session-repo.ts`）**：
   - 后台在 `chrome.storage.session` 持久化 `tabId -> sessionId` 活跃映射，监听 `chrome.tabs.onRemoved`：标签页关闭时若对应会话仍非 `COMPLETED`，自动按最后落库状态收口为 `COMPLETED`（符合 `< 5s && < 20 字` 闪退条件则清理），重算 `dailyStats` 并按资格更新基线。
   - 新增幂等清理方法 `reconcileStaleActiveSessions(nowMs?, staleThresholdMs = 30 * 60_000)`：将最后心跳（`endedAt ?? startedAt`）距今超过阈值且所属标签页已不存在的 `ACTIVE`/`PAUSED` 僵尸会话自动收口为 `COMPLETED`（或清理闪退会话），在 `chrome.runtime.onStartup` / `onInstalled` 及看板入口调用。
4. **纯扫读会话不污染 `focusedWpm` 与基线（`src/core/tracker/wpm-calculator.ts`）**：
   - `rawWpm` 沿用 `activeReadingMs >= 20_000 && readWords >= 60` 门槛。
   - `focusedWpm` 额外要求 **`focusedMs >= 15_000 && focusedReadWords >= 40`**；不达标时 `focusedWpm` 与 `effectiveWpm` 均为 `null`，自然排除在 `isBaselineSample` 与基线更新之外。
5. **近期微活动时间窗与正文底部 `maxScrollRatio`（`src/core/tracker/signal-collector.ts`、`src/core/tracker/session-controller.ts`）**：
   - `hasMicroActivity` 改为近期微活动时间窗：自上次用户交互以来不超过 `MICRO_ACTIVITY_WINDOW_MS = 10_000`（且已收到过至少一次被动交互信号）时为 `true`，否则为 `false`。
   - `SignalCollector` 接收可选 `rootElement: HTMLElement | null`，基于正文容器底边坐标相对视口高度计算 `maxScrollRatio`（若容器失效或正文高度不超过视口高度，则安全回退至整页 `scrollHeight` 逻辑，确保数值始终在 `[0, 1]`）。
6. **为 `REQ-010` 预留的后端与控制器契约（`src/types/storage.ts`、`src/storage/settings-store.ts`、`src/messaging/handlers.ts`、`src/core/tracker/session-controller.ts`）**：
   - `HudSettingsPatch`、`updateHudSettings` 与 `UPDATE_HUD_SETTINGS` 消息路由扩展支持可选 `rulerHeightPx`（校验范围 `24 ~ 96` 有限数值，四舍五入取整持久化）。
   - `SessionController` 新增 `touchPopupInspection(graceMs = 3_000)`，记录 Popup 检查宽限截止时间；宽限期内若 `isTabVisible === true` 且仅因打开 Popup 导致 `isWindowFocused === false`，暂缓进入 `DISTRACTED` 失焦态。
7. **架构与知识库文档同步**：
   - 更新 `docs/standards/02-directory-structure.md` §2 依赖图补齐 `STORE --> CORE` 箭头（匹配 `REQ-007` 已落地的仓储调用纯分析函数分层）。
   - 同步 `KB-02`、`KB-03`、`KB-04` 与 `00-AI-CHEATSHEET.md`。

### 2.2 本期不包含（Out-of-Scope）
- 页面内 HUD / Pacer / Reading Ruler 快捷键与视觉改造、Popup 徽章展示、看板总览 KPI 口径修改及版本号发版收口（均归属 `REQ-010`，保持 `ZONE` 写锁隔离）。
- 不修改 `REQ-008` 已实现的设置中心与备份业务表单 UI。

---

## 3. 核心功能与交互规格（Functional & UI Specifications）
本需求聚焦纯引擎、存储与后台通信层，无新增视觉页面；所有行为变化均通过确定性算法阈值与状态机规则约束：
1. **正文噪声过滤规则**：语义根元素（`body / main / [role="main"] / article / [role="article"]`）不参与 `NOISE_NAME` 类名黑名单检查；非语义块级元素的 `id / className` 按空白拆分为独立 token 后，跳过 `has-* / with-* / no-* / layout-* / page-*` 状态修饰类，仅当其余 token 命中噪声词时才判定为噪声子树。
2. **进度推进守恒规则**：同一 Tick 内若存在 3 个可见段落（2 段已读、1 段未读），`durationMs` 100% 计入该未读段落；若当前可见段落均已读，返回 `0`。
3. **专注速度门槛**：满足 `activeReadingMs >= 20_000 && readWords >= 60` 即产出 `rawWpm`；只有同时满足 `focusedMs >= 15_000 && focusedReadWords >= 40` 时才产出 `focusedWpm`（限制在 `40 ~ 1200`）。
4. **僵尸会话判定**：`status !== 'COMPLETED'` 且 `nowMs - (endedAt ?? startedAt) >= 30 * 60_000`（或在 `tabs.onRemoved` 触发时直接匹配 `tabId`）即执行幂等结算。

---

## 4. 技术契约与接口设计（Technical & Data Contracts）

```typescript
// src/types/storage.ts（向后兼容扩展）
export interface HudSettingsPatch {
  position?: HudPosition;
  showTopProgressBar?: boolean;
  rulerHeightPx?: number;
}

// src/storage/repositories/session-repo.ts
export interface StaleReconcileResult {
  completedIds: string[];
  deletedIds: string[];
  affectedDateKeys: string[];
}
export function reconcileStaleActiveSessions(
  nowMs?: number,
  staleThresholdMs?: number,
  activeSessionIds?: ReadonlySet<string>,
): Promise<StaleReconcileResult>;

// src/core/tracker/session-controller.ts
export class SessionController {
  touchPopupInspection(graceMs?: number): void;
}
```

---

## 5. 拟新增 / 修改文件清单（Target File Changes）
| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 修改 | `src/core/detector/content-extractor.ts` | 放行语义根容器并按 token 排除布局修饰类，消除正文误杀 |
| 修改 | `src/core/tracker/attention-machine.ts` | `ReadingProgress.advance()` 权重分母剔除已读段落 |
| 修改 | `src/core/tracker/wpm-calculator.ts` | `focusedWpm` 增加 `focusedMs >= 15s && focusedReadWords >= 40` 独立门槛 |
| 修改 | `src/core/tracker/signal-collector.ts` | `hasMicroActivity` 改用 10s 近期时间窗；`maxScrollRatio` 支持相对正文容器底部计算 |
| 修改 | `src/core/tracker/session-controller.ts` | 传入 `article.rootElement`；新增 `touchPopupInspection()` 失焦宽限 |
| 修改 | `src/types/storage.ts`、`src/storage/settings-store.ts` | `HudSettingsPatch` 与 `updateHudSettings` 支持 `rulerHeightPx` |
| 修改 | `src/storage/repositories/session-repo.ts` | 新增 `reconcileStaleActiveSessions()` 幂等结算僵尸会话 |
| 修改 | `src/messaging/handlers.ts`、`src/messaging/tracking-handlers.ts`、`entrypoints/background.ts` | 扩展 `UPDATE_HUD_SETTINGS`；用 `chrome.storage.session` 跟踪 `tabId -> sessionId`，监听 `tabs.onRemoved` 与启动收口 |
| 扩展测试 | `tests/core/detector/article-detector.test.ts`、`tests/core/tracker/*.test.ts`、`tests/storage/{tracking,session-repo,settings-store,messaging}.test.ts` | 补充全部 6 项缺陷的定向回归单测 |
| 修改文档 | `docs/standards/02-directory-structure.md`、`docs/knowledge/{00-AI-CHEATSHEET,02-system-architecture,03-attention-and-wpm-engine,04-data-model-and-storage}.md` | 同步分层依赖图、算法阈值与生命周期规范 |

---

## 6. 边界条件与异常兜底（Edge Cases & Error Handling）
1. **无 `chrome.storage.session` 环境（Vitest 单元测试或受限环境）**：自动降级为内存 `Map<number, string>`，不抛异常。
2. **多标签页同时读写与竞态**：`tabs.onRemoved` 收口与可能晚到一步的 `SESSION_END` 均在 `withSessionWrite` 事务内幂等判断 `if (previous?.status === 'COMPLETED') return`，绝不重复更新基线或破坏日汇总。
3. **正文容器动态卸载或极短正文**：当 `rootElement` 脱离文档（`!isConnected`）或正文底部已在首屏内（`articleEndScrollY <= 0`）时，`maxScrollRatio` 平滑回退到文档高度或根据正文已完全进入视口返回 `1`（仅在可见时更新）。
4. **Popup 宽限不掩盖真实切 Tab**：`touchPopupInspection` 仅豁免 `isTabVisible === true && !isWindowFocused` 场景；若用户切去其他标签页（`!isTabVisible`），依然立即判定 `DISTRACTED`。

---

## 7. 验收标准清单（Acceptance Criteria）
> Agent 完成开发后必须逐项实测核验，通过后勾选 `[x]`：

- [ ] **AC-1（正文提取防误杀）**：单测覆盖 `<body class="single-post has-sidebar">`、`<div class="layout-with-navbar"><main>...</main></div>` 等典型站点结构可正常识别正文，且真实 `<div class="sidebar">` / `<section id="comments">` 仍被准确剔除。
- [ ] **AC-2（进度分母与 WPM 口径）**：单测验证已读段落不再稀释未读段落推进时长；纯扫读 25s / 200 字会话产出 `rawWpm` 但 `focusedWpm === null` 且不污染基线；10s 无操作后 `hasMicroActivity` 自动回落 `false`。
- [ ] **AC-3（MV3 生命周期与正文滚动深度）**：单测模拟 `tabs.onRemoved`（未收到 `SESSION_END`）与 30 分钟僵尸会话均能幂等收口为 `COMPLETED` 并按资格更新基线与 `dailyStats`；长评论区页面读至正文末尾时 `maxScrollRatio` 达到 `1`。
- [ ] **AC-4（契约扩展与工程门禁）**：`UPDATE_HUD_SETTINGS` 支持持久化 `rulerHeightPx`；`src/core/**` 覆盖率 >= 85%，`pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全部 0 错误通过。

---

## 8. Agent 交付收口检查单（Delivery & Writeback Checklist）
- [ ] 已核对代码中的数据结构、阈值与 `docs/knowledge/`、`docs/standards/02-directory-structure.md` 及 `00-AI-CHEATSHEET.md` 完全一致。
- [ ] 已在 `docs/knowledge/dev-logs/REQ-009-dev-log.md` 写入带标准 YAML `exported_entrypoints` 头部的交接日志。
- [ ] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 中对应状态更新为 `DONE`。
- [ ] 已按 `docs/standards/01-git-workflow.md` 使用独立 `git worktree`（未在主仓库根目录切换分支）完成规范提交（携带 `[REQ-009]`），变基追平最新 `main` 后通过 `--no-ff` 合并进主仓库 `main`、推送 `origin main` 并清理临时 worktree 与分支。
