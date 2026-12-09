---
req_id: REQ-005
title: 实现插件 Popup 快捷控制台、手动会话开关与当前站点黑白名单一键配置
milestone: M2
priority: P0
status: DONE
zone: ZONE-UI-POPUP
depends_on: [REQ-003]
context_docs:
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/standards/02-directory-structure.md
  - docs/standards/03-coding-standards.md
  - docs/standards/04-ui-design-system.md
  - docs/knowledge/01-product-vision-and-glossary.md
  - docs/knowledge/02-system-architecture.md
  - docs/knowledge/04-data-model-and-storage.md
created_at: 2026-12-09
updated_at: 2026-12-09
---

# REQ-005：实现插件 Popup 快捷控制台、手动会话开关与当前站点黑白名单一键配置

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-005-popup-and-site-rules.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）
- **背景**：用户点击浏览器工具栏上的插件图标时，希望一眼看到当前正在读的文章数据以及今天整体的专注阅读成果；同时，当遇到某个短文/特殊排版网页未被自动识别时能**一键手动开启本页阅读**，或者遇到不需要监控的工作后台系统时能**一键将该域名加入黑名单永不打扰**。
- **目标**：打造固定 `360px` 宽、三段式清爽卡片布局的 Popup 快捷控制台，打通 Popup <-> Active Tab Content Script <-> Background 实时双向联动。

---

## 2. 范围边界（Scope）
### 2.1 本期包含（In-Scope）
1. **顶栏（Header Bar）**：
   - 左侧品牌标识「清读 FocusReader」；右侧「打开全屏看板」按钮与「全局设置」快捷跳转按钮。
2. **当前标签页状态与控制主卡片（Current Tab Card）**：
   - **情况 A（当前页存在活跃/暂停的阅读会话）**：
     - 展示文章标题（单行省略）、阅读覆盖进度条、总字数与预估耗时。
     - 核心四宫格指标：`实际专注时长`、`页面停留时长（含专注率%）`、`当前速度 WPM`、`向上回读次数`。
     - 操作按钮：`暂停 / 继续阅读`、`高亮尺` / `排版净化` / `配速训练` 三个轻量图标开关按钮（发送 `UPDATE_INPAGE_ASSIST` 指令）、`查看本篇复盘` 按钮。
   - **情况 B（当前页被判定为非文章页或处于手动等待模式）**：
     - 清爽温和说明当前未开启追踪的原因（如“当前页面字数较少或非文章页” / “该域名已设为不自动开启”）。
     - 提供主操作按钮 **「在此页手动开启阅读监控」**（向 Content Script 发送 `MANUAL_TOGGLE_TRACKING(START)`，触发 `forceManual: true` 检测提取）。
   - **情况 C（浏览器内置特殊页，如 `chrome://`、`edge://`、空白新标签页）**：
     - 友好提示浏览器系统页面不支持注入阅读助手，引导前往全屏看板查看历史统计。
3. **当前域名自动触发策略条（Site Rule Quick Switcher）**：
   - 针对当前 Tab 域名（如 `juejin.cn`），提供直观的三选一分段胶囊选择器（Segmented Control）：
     - `智能自动`（默认，移除该域名特殊规则）
     - `始终开启`（写入 `FORCE_ALLOW` 白名单规则并立即在当前页激活）
     - `在此站禁用`（写入 `BLOCK` 黑名单规则并立即结束/隐藏当前页 HUD）
4. **今日阅读训练简报卡片（Today Summary Card）**：
   - 展示今日专注阅读时长 / 每日目标进度条（如 `22 / 30 分钟`）、今日累计已读字数、今日平均有效 WPM（及相对个人 `baselineWpm` 的涨跌徽章，如 `+6%`）。

### 2.2 本期不包含（Out-of-Scope）
- 全量黑白名单列表的批量搜索编辑（由 `REQ-008` 设置中心提供）。

---

## 3. 拟新增 / 修改文件清单（Target File Changes）
| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 新增 | `src/ui/popup/ActiveTabCard.tsx` | 当前页实时阅读指标、手动开启与辅助快捷开关卡片 |
| 新增 | `src/ui/popup/SitePolicySegment.tsx` | 当前域名「智能自动 / 始终开启 / 在此站禁用」三态切换器 |
| 新增 | `src/ui/popup/TodaySummaryCard.tsx` | 今日专注目标完成度、字数与 WPM 简报卡片 |
| 新增 | `src/hooks/use-popup-controller.ts` | 查询当前活动 Tab 状态、每秒轮询/订阅实时快照与今日统计的 Hook |
| 修改 | `entrypoints/popup/App.tsx` | 组装 360px 三段式清爽 Popup 视图 |
| 修改 | `src/messaging/content-handlers.ts` | 复用快照和手动追踪接口，接入 `SITE_RULE_UPDATED` 与规则变更监听 |
| 修改 | `src/storage/settings-store.ts`、`src/storage/repositories/stats-repo.ts` | 串行保存单站点策略并预聚合平均有效 WPM |
| 扩展测试 | `tests/ui/popup/App.test.tsx` | 验证文章页、非文章页、系统页与历史旧 Tab，覆盖站点规则和简报 |

---

## 4. 边界条件与异常兜底（Edge Cases & Error Handling）
1. **已打开的老标签页（插件刚安装/重载尚未注入 Content Script）**：当 `sendToTab` 捕获 `Could not establish connection. Receiving end does not exist` 时，Popup 不报错崩溃，而是温和提示「此页面在插件启动前打开，点击刷新页面即可启用阅读追踪」并提供「刷新当前页」快捷按钮（`chrome.tabs.reload`）。
2. **实时跳动同步**：当 Popup 处于打开状态时，每 `1000ms` 轻量拉取一次当前活动 Tab 快照，保证 Popup 上看到的专注秒数与页面 HUD 同步增长。

---

## 5. 验收标准清单（Acceptance Criteria）
- [x] **AC-1（三态页面兼容）**：在活跃文章页、普通非文章页、`chrome://` 系统页以及未刷新的历史旧 Tab 打开 Popup，均有清爽得体的 UI 状态与操作引导，零控制台报错。
- [x] **AC-2（手动开关与黑白名单即时生效）**：点击「在此页手动开启」立即在页面唤起追踪；切换域名策略为「在此站禁用」立即停止当前页追踪并存入 `fr_site_rules`。
- [x] **AC-3（今日简报准确）**：今日专注分钟数、目标进度条、阅读总字数与平均 WPM 与 `dailyStats` 表数据完全一致。
- [x] **AC-4（单测与门禁）**：Popup 核心组件单测通过，`pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全部 0 错误通过。

---

## 6. Agent 交付收口检查单（Delivery & Writeback Checklist）
- [x] 已确认视觉尺寸（`360px` 宽）、色彩 Token 与 `tabular-nums` 严格遵守 `STD-04`。
- [x] 已在 `docs/knowledge/dev-logs/REQ-005-dev-log.md` 写入本次开发交接日志。
- [x] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 中对应状态更新为 `DONE`。
- [x] 已按 `docs/standards/01-git-workflow.md` 从 `main` 基线切分支完成规范提交（携带 `[REQ-005]`），并通过 `--no-ff` 合并回 `main`、删除临时特性分支，确认最终停留在干净的 `main` 分支。
