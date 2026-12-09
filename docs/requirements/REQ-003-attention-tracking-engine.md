---
req_id: REQ-003
title: 实现注意力四态状态机、回读与卡顿诊断引擎及跨端心跳持久化闭环
milestone: M2
priority: P0
status: DONE
zone: "ZONE-TRACKER, ZONE-STORAGE-BUS"
depends_on: [REQ-002]
context_docs:
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/standards/02-directory-structure.md
  - docs/standards/03-coding-standards.md
  - docs/knowledge/01-product-vision-and-glossary.md
  - docs/knowledge/02-system-architecture.md
  - docs/knowledge/03-attention-and-wpm-engine.md
  - docs/knowledge/04-data-model-and-storage.md
created_at: 2026-12-09
updated_at: 2026-12-09
---

# REQ-003：实现注意力四态状态机、回读与卡顿诊断引擎及跨端心跳持久化闭环

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-003-attention-tracking-engine.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）
- **背景**：识别出文章与段落后，需要在后台以极低性能开销（`< 1% CPU`）持续监测用户的真实阅读状态：区分用户是在**专注推进（`FOCUSED`）**、**快速扫读（`SKIMMING`）**、**在难懂段落卡顿挣扎（`STALLED`）**，还是已经**切出标签页或走神发呆（`DISTRACTED`）**；同时精准捕捉阅读障碍常见特征（**向上回读次数**、**段落卡顿热点**），计算真实阅读覆盖进度与看字速度（WPM / EWPM），并可靠落盘至本地 IndexedDB。
- **目标**：完成 `src/core/tracker/` 全部纯算法模块与单元测试，并将其接入 `entrypoints/content.tsx` 与 `entrypoints/background.ts`，打通从网页打开、每 1 秒本地状态更新、每 5 秒增量心跳落库、SPA 切页切换到页面关闭的完整追踪闭环。

---

## 2. 范围边界（Scope）
### 2.1 本期包含（In-Scope）
1. **被动行为信号与视口段落观察器（`src/core/tracker/signal-collector.ts`）**：
   - 使用 `{ passive: true }` 采集滚动位移、键鼠/选词微交互活动时间戳、`visibilitychange` 与 `focus/blur` 窗口焦点信号。
   - 使用 `IntersectionObserver`（活跃视口带 `10% ~ 80%`）追踪当前可见的 `ParagraphMeta` 集合。
2. **注意力四态状态机与段落覆盖进度引擎（`src/core/tracker/attention-machine.ts`）**：
   - 严格按 `KB-03` 第 3、4 节规则实现 1 秒 Tick 状态转移（`FOCUSED / SKIMMING / STALLED / DISTRACTED`）、游程编码切片（`AttentionSlice`）合并、段落已读达标（`0.25 × expectedReadMs`）判定及 `readWords / focusedReadWords / progressRatio / maxScrollRatio` 实时累计。
   - 支持手动暂停（`PAUSED`）与恢复，暂停期间不累计任何活跃或分心时长。
3. **阅读障碍与分心诊断器（`src/core/tracker/diagnostics.ts`）**：
   - 向上回读检测（`REGRESSION`：单次上滚 `>= 140px` 跨段回退且停留 `>= 1500ms`，过滤滚回页首 `< 100px` 导航行为，`3000ms` 冷却防抖）。
   - 段落卡顿热点检测（`STALL`：段落累计停留 `> max(2.5 × expectedReadMs, 20000ms)` 且进入 `STALLED` 态）。
   - 标签页切出记录（`TAB_SWITCH`：记录离开时刻与切回后统计的离开持续时长）。
4. **阅读速度计算与基线平滑更新器（`src/core/tracker/wpm-calculator.ts`）**：
   - 计算 `rawWpm`、`focusedWpm`、折算理解度后的 `effectiveWpm`（最低有效门槛：`activeReadingMs >= 20000 && readWords >= 60`），以及最近 10 篇有效会话中位数平滑基线计算。
5. **Content Script <-> Background 协调与心跳持久化**：
   - 在 `content.tsx` 中创建 `SessionController` 实例（向外暴露 `subscribeSnapshot(listener)` 供 `REQ-004` HUD 直接订阅每秒实时状态，无需等待 5 秒心跳！）。
   - 每 5 秒（以及 `visibilitychange: hidden`、`pagehide`、`wxt:locationchange` 时立即）向 Background 发送 `SESSION_HEARTBEAT` / `SESSION_END`。
   - Background 端完善 `handlers.ts`：处理 `SESSION_START`、`SESSION_HEARTBEAT`、`SESSION_SUBMIT_RATING`、`SESSION_END`、`GET_ACTIVE_TAB_STATUS`，调用 `session-repo` 与 `stats-repo` 落库，并在插件图标 Badge 上温和显示当前页进度或专注标记（可选简洁显示如 `42%`）。

### 2.2 本期不包含（Out-of-Scope）
- 页面内可视化进度条 HUD 与理解度打分弹窗界面（由 `REQ-004` 订阅本模块 `SessionController` 实现）。
- Popup 界面与全屏看板图表渲染（由 `REQ-005`、`REQ-007` 实现）。

---

## 3. 核心功能与技术规格（Functional & Technical Specifications）
1. **实时快照接口（供 `REQ-004` / `REQ-005` 消费）**：
   ```typescript
   export interface LiveSessionSnapshot {
     sessionId: string;
     status: 'ACTIVE' | 'PAUSED' | 'COMPLETED';
     currentState: AttentionState;
     title: string;
     totalWords: number;
     readWords: number;
     progressRatio: number;         // 0 ~ 1
     maxScrollRatio: number;        // 0 ~ 1
     estimatedDurationMs: number;
     remainingEstimatedMs: number;  // 基于剩余未读字数与当前/基线速度估算剩余时间
     elapsedMs: number;
     tabVisibleMs: number;
     focusedMs: number;
     skimmingMs: number;
     stalledMs: number;
     distractedMs: number;
     focusRate: number;             // 0 ~ 1
     currentWpm: number | null;     // 实时专注阅读速度
     regressionCount: number;
     stallCount: number;
     comprehensionScore: 1 | 2 | 3 | 4 | 5 | null;
   }
   ```
2. **心跳增量切片幂等安全**：
   - Content Script 维护尚未确认同步的增量 `pendingSlices` 与 `pendingDiagnostics`；当状态在两次心跳之间延续同一 `AttentionState` 时，`session-repo.appendOrMergeSlices(sessionId, slices)` 应自动将数据库中最后一条相同 `state` 且首尾相连（`prev.endOffsetMs === next.startOffsetMs`）的 `AttentionSlice` 合并延长，确保数据库中切片紧凑连续。
3. **无效闪退过滤**：
   - 若用户点开一篇文章不到 5 秒且 `readWords < 20` 即关闭页面，`SESSION_END` 时自动删除该条无效瞬时记录并重算 `dailyStats`，避免污染用户的阅读历史列表。

---

## 4. 拟新增 / 修改文件清单（Target File Changes）
| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 新增 | `src/core/tracker/signal-collector.ts` | 被动 DOM 事件与 `IntersectionObserver` 信号采集 |
| 新增 | `src/core/tracker/attention-machine.ts` | 1 秒 Tick 四态注意力状态机与段落已读进度计算 |
| 新增 | `src/core/tracker/diagnostics.ts` | 回读（Regression）、段落卡顿（Stall）、切出（TabSwitch）检测器 |
| 新增 | `src/core/tracker/wpm-calculator.ts` | WPM / EWPM / 剩余时间预估与滑动基线平滑公式 |
| 新增 | `src/core/tracker/session-controller.ts` | 串联检测器、信号采集、每秒状态更新与 5 秒心跳上报的会话协调器 |
| 修改 | `src/storage/repositories/session-repo.ts` & `src/storage/settings-store.ts` | 新增会话事务边界、诊断持续时间更新和基线设置写入，复用 `stats-repo.ts` 重算日统计 |
| 修改 | `src/messaging/handlers.ts` | 通过既有 `entrypoints/background.ts` 注册会话生命周期消息与进度角标 |
| 修改 | `entrypoints/content.tsx` | 接入站点规则检查、自动/延迟二次文章检测、SPA `wxt:locationchange` 切页会话轮转 |
| 新增 | `src/messaging/{content-handlers,tracking-handlers}.ts` | 页面生命周期、消息校验、会话事务及速度与基线更新 |
| 新增测试 | `tests/core/tracker/attention-machine.test.ts` | 使用 `vi.useFakeTimers()` 测试四态切换边界、动态发呆阈值、暂停恢复 |
| 新增测试 | `tests/core/tracker/diagnostics.test.ts` | 测试正常回读 vs 滚回页首排除、3s 冷却防抖、段落卡顿热点识别 |
| 新增测试 | `tests/core/tracker/wpm-calculator.test.ts` | 测试最低样本门槛、5 档理解度折算 EWPM、最近 10 篇中位数基线更新 |
| 新增测试 | `tests/core/tracker/{signal-collector,session-controller}.test.ts`、`tests/messaging/content-handlers.test.ts`、`tests/storage/tracking.test.ts` | 验证被动采集、心跳与生命周期、SPA 轮转和事务恢复 |

---

## 5. 边界条件与异常兜底（Edge Cases & Error Handling）
1. **动态加载长文 / 延迟渲染页面**：页面初次 `document_idle` 若未识别为文章，启动最多 `8 秒` 节流观察，一旦异步正文渲染达标立即启动会话；一旦达标或满 8 秒立即断开该探测 `MutationObserver`。
2. **MV3 Background 休眠唤醒恢复**：若用户打开文章放置 10 分钟导致 Background Service Worker 曾休眠回收，下一次收到 `SESSION_HEARTBEAT` 时若发现 `sessions` 表已有该 `sessionId` 直接增量更新；即使极端情况下记录缺失也能根据快照自动补建，绝不报错丢失。
3. **页内锚点点击（`#section-2`）**：同 pathname + search 下的 `#hash` 变化不视为离开当前文章，不切断当前 `ReadingSession`。

---

## 6. 验收标准清单（Acceptance Criteria）
- [x] **AC-1（四态准确性）**：单测验证平稳滚动保持 `FOCUSED`、超速滚动超过 3.2 倍基线进入 `SKIMMING`、切出 Tab 或无操作超时进入 `DISTRACTED`、单段停留超 2.5 倍预期（`>= 20s`）且有微操作进入 `STALLED`。
- [x] **AC-2（诊断准确性）**：向上回滚跨段停留记为 `REGRESSION`（快速回到顶部 `< 100px` 不误报）；卡顿段落记录前 48 字脱敏预览与卡顿时长。
- [x] **AC-3（持久化与游程合并）**：连续 60 秒专注阅读并历经 12 次 5 秒心跳后，`attentionSlices` 表仅合并为 1 条 `0ms ~ 60000ms` 的 `FOCUSED` 切片，`dailyStats` 当日数据同步准确更新。
- [x] **AC-4（性能与门禁）**：所有事件监听均带 `{ passive: true }`，`src/core/tracker/` 单测覆盖率 >= 88%，`pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全部通过。

---

## 7. Agent 交付收口检查单（Delivery & Writeback Checklist）
- [x] 已核对所有状态枚举与计算公式严格匹配 `docs/knowledge/03-attention-and-wpm-engine.md`。
- [x] 已在 `docs/knowledge/dev-logs/REQ-003-dev-log.md` 写入交接日志（清晰说明 `SessionController` 的状态订阅接口供 `REQ-004` / `REQ-006` 使用）。
- [x] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 中对应状态更新为 `DONE`。
- [x] 已按 `docs/standards/01-git-workflow.md` 从 `main` 切出特性分支并完成规范提交。已通过 `--no-ff` 合并回 `main`，删除临时特性分支并推送到 `origin/main`，确认本地 `main` 干净。
