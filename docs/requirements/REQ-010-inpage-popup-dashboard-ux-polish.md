---
req_id: REQ-010
title: "页面阅读辅助交互、Popup 四态同步、看板周期指标精修与正式版收口"
milestone: M6
priority: P1
status: READY
zone: "ZONE-UI-INPAGE, ZONE-UI-POPUP, ZONE-UI-DASHBOARD"
depends_on: [REQ-009]
context_docs:
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/standards/01-git-workflow.md
  - docs/standards/03-coding-standards.md
  - docs/standards/04-ui-design-system.md
  - docs/knowledge/02-system-architecture.md
  - docs/knowledge/03-attention-and-wpm-engine.md
  - docs/knowledge/05-multi-agent-topology.md
created_at: 2026-12-09
updated_at: 2026-12-09
---

# REQ-010：页面阅读辅助交互、Popup 四态同步、看板周期指标精修与正式版收口

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-010-inpage-popup-dashboard-ux-polish.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）
- **解决什么问题**：在完成 `REQ-008`（设置与备份）与 `REQ-009`（底层引擎与生命周期加固）后，用户真实阅读交互链路仍有 5 项体验短板与发版收口项待打磨：
  1. Pacer 按 `Space` 暂停会同时触发浏览器默认整屏下翻，Reading Ruler 按方向键会同步滚屏；
  2. HUD 默认折叠态下开启 Pacer 缺乏状态反馈，上滚进入 `review` 回看暂停后无提示且按 `Space` 无响应；
  3. HUD 调节高亮尺高度不持久化；打开 Popup 查看自己统计超过 3 秒反将阅读页判分心，且 Popup 徽章硬编码 `阅读中` 未反映真实四态；
  4. 看板总览「当前有效阅读速度」仅取周期最后一天单日值，30/90 天周期下极易受单篇异常值拉偏；且看板打开时需触发僵尸会话清理并允许删除超期失活会话；
  5. 需统一核验 `REQ-008` 合入后的设置页路由（`?route=settings`）、`zod` 备份校验闭环与正式发版版本号。
- **本需求交付后的核心效果**：全面打通页面 HUD / Pacer / Reading Ruler / Popup / 看板的顺手交互体验，完成全仓规范一致性核验与正式版本号升级（`v1.0.0` / `v1.1.0`）。

---

## 2. 范围边界（Scope）
### 2.1 本期包含（In-Scope）
1. **快捷键防滚动冲突改造（`src/hooks/use-pacer-playback.ts`、`src/ui/assist/ReadingRuler.tsx`）**：
   - `usePacerPlayback` 使用非 passive `keydown` 监听器，仅当命中 `Alt+P` 或（Pacer 启用时）`Space` 且通过 `isReadingShortcut(event)`（及非原生按钮/链接焦点）校验时调用 `event.preventDefault()`，杜绝按空格暂停时页面下翻一屏。
   - `ReadingRuler` 键盘微调改为 `Alt+ArrowUp` / `Alt+ArrowDown`（步长 `8px`），命中时调用 `event.preventDefault()`，不干扰普通方向键滚屏。
   - 同步修订 `docs/standards/03-coding-standards.md` §3.2 与 `docs/knowledge/03-attention-and-wpm-engine.md` §6.3，明确区分“被动信号采集监听（必须 `{ passive: true }`）”与“显式快捷键处理（命中后允许 `preventDefault()`）”。
2. **Pacer 折叠态可见性与回看恢复闭环（`src/ui/hud/FloatingCapsule.tsx`、`src/ui/hud/ReadingHudRoot.tsx`、`src/ui/assist/PacerOverlay.tsx`、`src/ui/assist/pacer-playback.ts`、`src/ui/styles/shadow-ui.css`）**：
   - 胶囊在 Pacer 启用时展示清爽精简状态（如 `Pacer 240` / `Pacer 暂停` / `回看暂停`），保持 `tabular-nums` 等宽防抖与单行 `32px` 高度。
   - `PacerOverlay` 为 `data-mode="paused"` 与 `data-mode="review"` 增加温和虚线轮廓/静态游标区分（遵循 `STD-04` 非惩罚配色，无闪烁）。
   - 当用户上滚进入 `review` 回看暂停态时，在胶囊上方/下方浮出温和单行轻提示条，提供一键「从此段继续」与关闭按钮；且按 `Space` 在 `review` / `finished` 态下直接触发 `restart()` 从当前视口段落继续。
3. **高亮尺高度持久化 + Popup 四态同步 + 查统计不判分心（`src/ui/hud/ReadingHudRoot.tsx`、`src/ui/popup/ActiveTabCard.tsx`、`src/messaging/content-handlers.ts`）**：
   - HUD 中调节 `RulerHeightControl` 滑块实时更新视觉高度，并在 `300ms` 防抖后发送 `UPDATE_HUD_SETTINGS({ rulerHeightPx })` 持久化至 `UserSettings`，刷新或 SPA 切页后保持用户高度。
   - Popup `ActiveTabCard` 右上角徽章同步映射真实状态（`PAUSED -> 已暂停`、`FOCUSED -> 专注中`、`SKIMMING -> 扫读中`、`STALLED -> 卡顿提醒`、`DISTRACTED -> 暂离中`）及对应 `Badge` 柔和语义色，与进度条颜色保持 100% 一致。
   - `content-handlers.ts` 响应 `GET_ACTIVE_TAB_STATUS` 时调用 `REQ-009` 提供的 `controller?.touchPopupInspection()`，避免用户查看 Popup 超过 3 秒反被记录为分心。
4. **看板总览周期 EWPM 稳定化与失活会话清理入口（`src/core/analytics/reading-insights.ts`、`src/ui/dashboard/OverviewTab.tsx`、`src/ui/dashboard/SessionDetailPanel.tsx`、`src/storage/repositories/analytics-repo.ts`）**：
   - `summarizeOverview` 将 `effectiveWpm` 从“取周期最后一日单日值”改为**周期内所有有效日 `medianEffectiveWpm` 的中位数**；`OverviewTab` 对应副文案同步更新为「周期内 EWPM 中位数」。
   - 看板查询初始化时幂等触发一次 `reconcileStaleActiveSessions()`；`SessionDetailPanel` 对已结算或已超期失活的会话允许确认删除。
5. **正式版收口核验（`package.json`、`entrypoints/dashboard/App.tsx`、`src/storage/backup-service.ts`）**：
   - 核验 `REQ-008` 合入后的设置页直达路由统一支持 `?route=settings`（若存在 `?tab=settings` 旧链接则统一为 `?route=settings` 或做兼容解析）。
   - 核验 `REQ-008` 备份导入是否已通过 `zod` 强校验（如尚未安装/接入 `zod`，则安装 `zod` 并补齐 `backup-service.ts` Schema 强校验与单测）。
   - 按 `STD-01` §4 语义化版本规范推进 `package.json` 版本号（若仍为 `0.0.1` 则升级为 `1.0.0`；若 `REQ-008` 已升为 `1.0.0` 则升级为 `1.1.0`），并完成全仓文档漂移核验。

### 2.2 本期不包含（Out-of-Scope）
- 不改动底层正文提取、四态状态机转移公式与 `tabs.onRemoved` 后台存储逻辑（已由 `REQ-009` 完成）。
- 不新增 PDF 阅读、仿生阅读、周报卡片等 V1.1+ 新功能需求（留待 `REQ-011 ~ REQ-013`）。

---

## 3. 核心功能与交互规格（Functional & UI Specifications）
严格遵循 `docs/standards/04-ui-design-system.md`（简洁清爽、呼吸留白、温和非惩罚配色、`tabular-nums` 等宽数字、Shadow DOM 隔离）：
1. **快捷键行为矩阵**：
   - 输入框 / `textarea` / `select` / `contenteditable` / Shadow DOM 输入控件 / 中文输入法组合态（`isComposing`）：**一律放行，不做任何拦截**。
   - 普通页面阅读态：`Alt+P` 开关 Pacer（`preventDefault`）；Pacer 开启且焦点不在原生按钮/链接时，`Space` 在 `playing <-> paused` 间切换，在 `review` / `finished` 时从当前视口段落重新开始（`preventDefault`）。
   - Reading Ruler 开启时：`Alt+↑` / `Alt+↓` 上下微调 8px（`preventDefault`），单独按 `↑` / `↓` 保持浏览器原生滚屏。
2. **Pacer 回看轻提示条**：仅在 `assist.pacerEnabled && pacer.mode === 'review'` 且用户未手动关闭本次提示时出现，采用 `fr-hud-panel` 1px 细边框清爽卡片样式，含「回看已暂停」文案与「从此段继续」按钮；一旦恢复播放或关闭 Pacer 即自动隐藏。
3. **Popup 状态徽章映射**：
   - `FOCUSED`：`专注中`（`focused` 薄荷青柔底）
   - `SKIMMING`：`扫读中`（`skimming` 天蓝柔底）
   - `STALLED`：`卡顿提醒`（`stalled` 温和琥珀柔底）
   - `DISTRACTED` / `PAUSED`：`暂离中` / `已暂停`（`neutral` 静谧灰柔底）

---

## 4. 技术契约与接口设计（Technical & Data Contracts）

```typescript
// src/ui/assist/pacer-playback.ts
export interface PacerPlayback {
  configure: (options: PacerOptions) => void;
  restart: () => void;
  togglePause: () => void; // playing -> paused; paused -> playing; review | finished -> restart()
  dispose: () => void;
}

// src/core/analytics/reading-insights.ts
// summarizeOverview(days) 中 effectiveWpm 改为周期内非空 day.medianEffectiveWpm 的中位数
export function summarizeOverview(days: readonly DailyStat[]): OverviewMetrics;
```

---

## 5. 拟新增 / 修改文件清单（Target File Changes）
| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 修改 | `src/hooks/use-pacer-playback.ts` | 非 passive `keydown` 并在命中 `Space` / `Alt+P` 时 `preventDefault()` |
| 修改 | `src/ui/assist/ReadingRuler.tsx` | 改为 `Alt+↑/↓` 微调并 `preventDefault()` |
| 修改 | `src/ui/assist/pacer-playback.ts` | `review` / `finished` 态下 `togglePause()` 转为 `restart()` |
| 修改 | `src/ui/hud/FloatingCapsule.tsx`、`src/ui/hud/ReadingHudRoot.tsx`、`src/ui/styles/shadow-ui.css` | 折叠态 Pacer 状态标识、`review` 轻提示条、`paused/review` 高亮框区分、高亮尺高度 300ms 防抖持久化 |
| 修改 | `src/messaging/content-handlers.ts` | 响应 `GET_ACTIVE_TAB_STATUS` 时触发 `controller?.touchPopupInspection()` |
| 修改 | `src/ui/popup/ActiveTabCard.tsx`、`src/ui/primitives/Badge.tsx` | 徽章映射四态文案与语义色 |
| 修改 | `src/core/analytics/reading-insights.ts`、`src/ui/dashboard/OverviewTab.tsx` | 总览 EWPM 改为周期中位数并同步副文案 |
| 修改 | `src/storage/repositories/analytics-repo.ts`、`src/ui/dashboard/SessionDetailPanel.tsx` | 看板初始化清理僵尸会话并允许删除失活会话 |
| 核验/修改 | `package.json`、`entrypoints/dashboard/App.tsx`、`src/storage/backup-service.ts` | 统一 `?route=settings`、核验 `zod` 备份校验、升级正式版本号 |
| 扩展测试 | `tests/ui/assist/reading-shortcuts.test.ts`、`tests/ui/hud/ReadingHudRoot.test.tsx`、`tests/ui/popup/App.test.tsx`、`tests/core/analytics/reading-insights.test.ts`、`tests/ui/dashboard/App.test.tsx` | 补充快捷键 `preventDefault`、Pacer 回看恢复、高亮尺持久化、Popup 四态与周期 EWPM 单测 |
| 修改文档 | `docs/standards/03-coding-standards.md`、`docs/knowledge/{00-AI-CHEATSHEET,03-attention-and-wpm-engine}.md`、`docs/roadmap/DEVELOPMENT-PLAN.md` | 同步快捷键规范、总览口径与发版状态 |

---

## 6. 边界条件与异常兜底（Edge Cases & Error Handling）
1. **窄屏（`< 360px`）胶囊防挤压**：胶囊同时显示常规指标与 Pacer 徽章时，优先保证状态圆点、百分比与 Pacer 模式不换行不溢屏，必要时隐藏「预计」前缀或次要文案。
2. **高速拖动高亮尺滑块**：仅在最后一次拖动停止 300ms 后发送一次 `UPDATE_HUD_SETTINGS`，组件卸载前清理防抖定时器，避免频繁写 `chrome.storage.local`；保存失败时给出温和错误提示且不丢失当前视觉高度。
3. **单日/零样本周期总览**：周期内仅 1 天有 `medianEffectiveWpm` 时中位数即该值；全周期均无有效速度样本时返回 `null` 展示 `—`，不显示 `NaN`。

---

## 7. 验收标准清单（Acceptance Criteria）
> Agent 完成开发后必须逐项实测核验，通过后勾选 `[x]`：

- [ ] **AC-1（快捷键零滚动冲突）**：单测验证 Pacer 开启后按 `Space` 调用 `preventDefault()` 且切换暂停/继续，在 `review` 态按 `Space` 从当前段重新开始；高亮尺仅响应 `Alt+↑/↓` 并调用 `preventDefault()`；在 `<input>`/`<textarea>`/`[contenteditable]` 内所有按键均不被拦截。
- [ ] **AC-2（HUD 与 Popup 交互闭环）**：折叠态胶囊可见 Pacer 状态，回看暂停展示「从此段继续」轻提示；高亮尺高度调整防抖持久化；Popup 徽章准确反映四态与暂停，打开 Popup 轮询期间不误判页面分心。
- [ ] **AC-3（看板周期口径与收口）**：总览 EWPM 采用周期中位数且单测覆盖单日/多日/空样本边界；设置页直达 `?route=settings` 正常，`zod` 备份校验与正式版本号核验无误。
- [ ] **AC-4（全工程交付门禁）**：`pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全部 0 错误通过。

---

## 8. Agent 交付收口检查单（Delivery & Writeback Checklist）
- [ ] 已核对代码、规范（`STD-03`）与知识库（`KB-03`、`00-AI-CHEATSHEET.md`）完全一致，无文档漂移。
- [ ] 已在 `docs/knowledge/dev-logs/REQ-010-dev-log.md` 写入带标准 YAML `exported_entrypoints` 头部的交接日志。
- [ ] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 中对应状态更新为 `DONE`。
- [ ] 已按 `docs/standards/01-git-workflow.md` 使用独立 `git worktree`（未在主仓库根目录切换分支）完成规范提交（携带 `[REQ-010]`），变基追平最新 `main` 后通过 `--no-ff` 合并进主仓库 `main`、推送 `origin main` 并清理临时 worktree 与分支。
