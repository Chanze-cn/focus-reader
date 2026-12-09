---
req_id: REQ-004
title: 实现 Shadow DOM 隔离的清爽页面阅读进度条 HUD 与读后理解度自评微卡片
milestone: M2
priority: P0
status: READY
zone: ZONE-UI-INPAGE
depends_on: [REQ-003]
context_docs:
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/standards/02-directory-structure.md
  - docs/standards/03-coding-standards.md
  - docs/standards/04-ui-design-system.md
  - docs/knowledge/01-product-vision-and-glossary.md
  - docs/knowledge/02-system-architecture.md
  - docs/knowledge/03-attention-and-wpm-engine.md
created_at: 2026-12-09
updated_at: 2026-12-09
---

# REQ-004：实现 Shadow DOM 隔离的清爽页面阅读进度条 HUD 与读后理解度自评微卡片

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-004-inpage-reading-hud.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）
- **背景**：用户在网页看文章或学习时，需要直观但不刺眼地感知「这篇文章有多长、预计还剩多久、我现在是否专注、实际专注时间 vs 页面总停留时间是多少、看字速度如何」，并在读完时能用 1 秒钟快速给自己的理解程度打个分，从而算出真实的“有效阅读速度（EWPM）”。
- **目标**：在 `entrypoints/content.tsx` 的独立 Shadow DOM 容器中渲染符合 `STD-04` 简洁清爽设计规范的 **页面阅读 HUD（顶部 3px 状态发丝进度条 + 可折叠/可停靠胶囊浮窗 + 读后 1~5 星理解度自评微卡片）**，做到视觉清爽克制、零宿主样式冲突、数字平稳无抖动。

---

## 2. 范围边界（Scope）
### 2.1 本期包含（In-Scope）
1. **顶部发丝级阅读进度条（`src/ui/hud/TopProgressBar.tsx`）**：
   - 固定于视口顶边（`position: fixed; top: 0; left: 0; right: 0; height: 3px; pointer-events: none`）。
   - 主进度宽度映射真实阅读覆盖进度 `progressRatio`（浅底衬条可微弱映射 `maxScrollRatio`），主色调随当前 `AttentionState` 平滑过渡（专注薄荷青 `#14B8A6`、扫读天蓝 `#38BDF8`、卡顿琥珀 `#F59E0B`、失焦/暂停柔和灰 `#94A3B8`）。
   - 支持在设置中关闭顶部进度条。
2. **清爽胶囊状态浮窗（`src/ui/hud/FloatingCapsule.tsx`）**：
   - **默认折叠胶囊态（高 `32px`，磨砂半透明毛玻璃圆角胶囊）**：
     - 展示：`[状态圆点 + 专注中/扫读中/卡顿提醒/已暂停] · 42% · 预计剩 3m · 228 字/分`（所有数值强制 `tabular-nums`）。
     - 支持一键极简最小化为一个 `28×28px` 静谧进度小圆环（完全不挡右下角网页内容）。
   - **点击展开详情抽屉卡片（宽 `272px`，圆角 `12px`，`1px` 清爽细边框）**：
     - **文章概览行**：总字数（如 `2,480 字`）· 预估总耗时（`约 11 分钟`）。
     - **耗时与专注对比双栏**：`实际专注阅读 4m 12s` vs `页面停留 5m 40s`（专注率 `74%`）· `回读 2 次`。
     - **快捷控制栏**：`暂停/继续统计` 按钮、阅读辅助工具槽位按钮（预留或联动 `高亮尺 / 排版净化 / Pacer` 开关状态）、`在看板中查看详情` 跳转按钮。
   - **角落停靠切换**：支持切换停靠于 `右下（默认） / 右上 / 左下`，防止遮挡部分网站的回到顶部按钮。
3. **读后理解度自评微卡片（`src/ui/hud/ComprehensionPrompt.tsx`）**：
   - **触发条件**：当本篇阅读 `progressRatio >= 0.85`（或滚动到底部且 `focusedMs >= 30_000`）、尚未评过分且 `UserSettings.enablePostReadRatingPrompt === true` 时，在胶囊上方温和滑出一张轻量自评小卡片（每篇会话最多自动弹出 1 次，可随时在展开面板中手动补评或修改）。
   - **交互设计**：标题「读完啦！这篇内容理解了多少？」，提供 1~5 档简洁清爽评分按钮（`1 吃力` ~ `5 透彻`）+ `跳过` 关闭按钮；点击任一星级立即通过 `SESSION_SUBMIT_RATING` 提交，展示 `有效阅读速度 EWPM: xxx 字/分 (比个人基线 +6%)` 的温和正向鼓励微反馈，2.5 秒后自动优雅收起。

### 2.2 本期不包含（Out-of-Scope）
- 高亮尺 Reading Ruler、排版净化与 Pacer 配速引导层本身（由 `REQ-006` 实现，但本需求在 HUD 展开抽屉中预留好标准开关入口，绑定 `UPDATE_INPAGE_ASSIST` 状态）。

---

## 3. UI 与样式隔离硬约束（UI & Isolation Constraints）
1. **100% Shadow DOM 隔离**：必须通过 WXT `createShadowRootUi` 挂载，CSS 独立编译注入 Shadow Root 内；宿主网页无论是暗黑极客博客还是带激进全局 `button { all: unset }` / `* { box-sizing: content-box }` 的老旧站点，HUD 外观必须纹丝不动、完全一致。
2. **最高层级不遮挡关键交互**：`z-index: 2147483640`，顶部 `3px` 进度条必须 `pointer-events: none`；全屏播放网页视频（`document.fullscreenElement !== null`）或打印网页（`@media print`）时自动隐藏全部 HUD！
3. **色彩克制**：严格遵循 `STD-04`，不使用任何刺眼红/荧光色；深浅色跟随 `UserSettings.theme`（`system` 时响应 `prefers-color-scheme`）。

---

## 4. 拟新增 / 修改文件清单（Target File Changes）
| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 新增 | `src/ui/hud/TopProgressBar.tsx` | 视口顶部 3px 四态平滑阅读进度条 |
| 新增 | `src/ui/hud/FloatingCapsule.tsx` | 极简圆环 / 胶囊态 / 展开详情抽屉三级清爽状态浮窗 |
| 新增 | `src/ui/hud/ComprehensionPrompt.tsx` | 读后 1~5 星理解度自评与 EWPM 即时正向反馈微卡片 |
| 新增 | `src/ui/hud/ReadingHudRoot.tsx` | 订阅 `SessionController`、管理全屏隐藏与停靠位置的 HUD 根容器 |
| 新增 | `src/utils/format.ts` | 时长格式化（`4m 12s` / `约 3.5 分钟`）、千分位字数格式化工具 |
| 修改 | `entrypoints/content.tsx` | 将 `ReadingHudRoot` 挂载至 Shadow Root 并与 `SessionController` 及配置联动 |
| 新增测试 | `tests/ui/hud/ReadingHudRoot.test.tsx` | 测试四态展示文案、折叠/展开交互、进度 >= 85% 自评弹出与评分提交 |
| 新增测试 | `tests/utils/format.test.ts` | 时间与字数格式化边界测试 |

---

## 5. 边界条件与异常兜底（Edge Cases & Error Handling）
1. **全屏视频与打印场景**：监听 `fullscreenchange` 与 `@media print`，全屏观影或 `Cmd+P` 导出网页 PDF 时 HUD 自动完全隐藏，绝不印在用户的打印文档上。
2. **极短初读期 WPM 展示**：刚开始阅读前 15 秒尚未满足有效 WPM 统计门槛时，胶囊速度位温和显示 `测速中…` 或个人基线预估，绝不跳出 `9999 字/分` 或 `NaN` 等跳变乱数。

---

## 6. 验收标准清单（Acceptance Criteria）
- [ ] **AC-1（清爽外观与防抖）**：顶部 3px 进度条与右下胶囊符合 `STD-04` 清爽毛玻璃细边框风格，所有动态数字具备 `tabular-nums`，每秒走表时胶囊宽度与文字零水平抖动。
- [ ] **AC-2（数据完整展示）**：展开抽屉准确展示本页总字数、预估耗时、实际专注时长、页面停留时长、专注率、实时 WPM 与回读次数，支持一键暂停/继续与角落切换。
- [ ] **AC-3（读后自评闭环）**：阅读进度达到 85% 时温和滑出自评卡片（每篇仅自动弹一次），评分后正确更新 `comprehensionScore` 与 `effectiveWpm` 并给出正向反馈。
- [ ] **AC-4（样式隔离与门禁）**：全屏/打印自动隐藏；新增组件与工具单测全部通过，`pnpm typecheck && pnpm lint && pnpm test && pnpm build` 0 错误。

---

## 7. Agent 交付收口检查单（Delivery & Writeback Checklist）
- [ ] 已确认所有样式严格隔离在 Shadow DOM 内，未向宿主页面 `document.head` 泄漏任何全局样式。
- [ ] 已在 `docs/knowledge/dev-logs/REQ-004-dev-log.md` 写入本次开发交接日志（说明 HUD 展开抽屉中预留的辅助工具开关回调供 `REQ-006` 对接）。
- [ ] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 中对应状态更新为 `DONE`。
- [ ] 已按 `docs/standards/01-git-workflow.md` 从 `main` 基线切分支完成规范提交（携带 `[REQ-004]`），并通过 `--no-ff` 合并回 `main`、删除临时特性分支，确认最终停留在干净的 `main` 分支。
