---
req_id: REQ-011
title: "全端 UI 组件清爽升级、表单弹窗美学精修与 v1.0.0 正式版收口"
milestone: M6
priority: P1
status: READY
zone: "ZONE-CONTRACT, ZONE-UI-INPAGE, ZONE-UI-DASHBOARD"
depends_on: [REQ-010]
context_docs:
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/standards/01-git-workflow.md
  - docs/standards/02-directory-structure.md
  - docs/standards/03-coding-standards.md
  - docs/standards/04-ui-design-system.md
  - docs/knowledge/05-multi-agent-topology.md
created_at: 2026-12-09
updated_at: 2026-12-09
---

# REQ-011：全端 UI 组件清爽升级、表单弹窗美学精修与 v1.0.0 正式版收口

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-011-ui-components-and-visual-polish.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）
- **解决什么问题**：全仓 UI 走查发现，看板、设置中心与页面 HUD 仍多处直接裸用浏览器原生控件与系统弹窗，与 `STD-04`「简洁清爽 · 呼吸留白 · 温和无压」设计语言存在明显割裂：
  1. 看板顶栏主题切换、设置页 4 处枚举、历史页 3 处筛选、HUD 停靠位置均使用裸原生 `<select>`，弹出操作系统默认灰白菜单，在暖纸/深色主题下违和感强烈；
  2. 设置页 5 项连续范围参数（高亮尺高度、遮罩浓度、行高、字距、Pacer 提速幅度）全部采用枯燥 `<input type="number">`，缺乏拖动即时预览，且预览卡片不支持高亮尺视觉模拟；
  3. 数据备份页 3 处危险确认直接弹出浏览器原生 `window.confirm()`，文件导入使用丑陋原生 `<input type="file">`，成功与报错信息均为无语义区分的灰色纯文本；
  4. 页面内 HUD 抽屉存在裸 `<input type="checkbox">`、裸 `<select>`、默认样式 `range` 滑块，且操作按钮缺少轻量图标与主次层次；
  5. `Switch` 开关缺少滑动过渡动效、专注日历格子不可点击联动、看板顶栏两行布局略显松散。
- **本需求交付后的核心效果**：按照已升级的 `STD-04` 组件美学规范，补齐一套清爽统一的底层原子组件（`SegmentedControl` / `Select` / `Slider` / `ConfirmDialog` / `AlertBanner`），全端替换所有违和原生表单与系统弹窗，精修看板顶栏、专注日历与 HUD 抽屉视觉质感，并完成 `v1.0.0` 正式版版本号升级与全仓文档漂移巡检。

---

## 2. 范围边界（Scope）
### 2.1 本期包含（In-Scope）
1. **清爽原子组件体系升级（`src/ui/primitives/`）**：
   - **`SegmentedControl.tsx`（分段胶囊选择器）**：支持纯文字、图标+文字或色块+文字模式；支持 `radiogroup` / 方向键切换无障碍语义；提供标准尺寸与紧凑尺寸（供顶栏、设置页、历史筛选复用）。
   - **`Select.tsx`（自定义清爽下拉组件）**：彻底取代动态长列表（如历史页站点筛选）的原生 `<select>`；触发器采用 `1px` 细边框 + `ChevronDown` 图标；自定义弹出面板严格遵循当前主题 Token（Light / Warm-Paper / Dark），支持点击外部关闭、`Esc` 关闭、上下方向键导航与选中勾选标记。
   - **`Slider.tsx`（薄荷青清爽范围滑块）**：支持实时展示当前值与单位（强制 `tabular-nums`）、左右起止刻度或范围提示、拖动实时预览回调（`onValueChange`）与松手/失焦提交回调（`onValueCommit`），兼容键盘方向键微调。
   - **`ConfirmDialog.tsx`（非阻塞清爽二次确认弹窗）**：基于原生 `<dialog>` 或无障碍模态层实现，严格遵循 `STD-04` 圆角 `12px` + `1px` 细边框 + 温和琥珀色警示（**禁用刺眼正红**），支持 `Esc` 取消、焦点管理与明确主次操作按钮，彻底消灭 `window.confirm()`。
   - **`AlertBanner.tsx`（语义化状态反馈条）**：支持 `success`（薄荷青柔底 `--fr-state-focused-soft` + `CheckCircle2`）、`warning`/`error`（温和琥珀柔底 `--fr-state-stalled-soft` + `AlertCircle`）、`info`（天蓝柔底 `--fr-state-skimming-soft`），统一替换全站灰文本成功/错误反馈。
   - **升级 `Switch.tsx`**：将滑块圆点由 `justify-start/end` 跳变改为 `translate-x` 平滑过渡动效（`220ms cubic-bezier(0.16, 1, 0.3, 1)`，兼容 `prefers-reduced-motion: reduce`）与柔和 hover 态。
2. **看板顶栏与主题切换视觉升级（`src/ui/dashboard/DashboardLayout.tsx`）**：
   - 顶栏主题切换器由原生 `<select>` 升级为**紧凑图标式分段胶囊**（`Sun` 浅色 / `BookOpen` 暖纸 / `Moon` 深色 / `Monitor` 跟随系统，附清晰 `aria-label` 与当前高亮态），一键点击即时换肤。
   - 精修顶栏信息层次：宽屏下将品牌标识、一级导航与紧凑主题切换整合为清爽紧凑的顶部导航栏，窄屏优雅折行，减少冗余垂直占高。
3. **设置与备份中心全面美学升级（`src/ui/dashboard/settings/*`）**：
   - **`PreferencesSection.tsx`**：外观主题升级为可视化**主题色卡/图标分段选择**（4 选项直观呈现底色与文字色缩略预览）；默认触发方式（2 项）、浮条默认停靠位置（3 项）升级为 `SegmentedControl`。
   - **`AssistPreferences.tsx` & `PreferencesSection.tsx`**：高亮尺高度（24–96px）、遮罩浓度（0–35%）、排版净化行高（1.5–2.2）、字距（0–0.08em）与 Pacer 默认提速幅度（-10% ~ +30%）全部升级为 `Slider` 滑块，拖动即时响应；「实时排版预览」卡片同步叠加可交互模拟 Reading Ruler 聚焦窗与上下遮罩层，拖动高亮尺高度与遮罩浓度时所见即所得。
   - **`SiteRulesSection.tsx`**：名单类型（白名单 / 黑名单）改用 `SegmentedControl`，错误提示改用 `AlertBanner`。
   - **`DataBackupSection.tsx`**：3 处 `window.confirm()`（全量覆盖、清空历史、恢复默认设置）全部替换为 `ConfirmDialog`；选择 JSON 文件升级为可点击/可拖拽虚线上传区（`Upload` 图标 + 文件名与大小回显）；导出/导入/重置成功与错误反馈统一改用 `AlertBanner`。
4. **历史筛选与专注日历交互精修（`src/ui/dashboard/SessionsTab.tsx`、`src/ui/dashboard/DailyFocusChart.tsx`）**：
   - `SessionsTab` 中「阅读完成度」「Pacer 训练」改为清爽 `SegmentedControl`，「站点」动态长列表改用自定义 `Select` 组件。
   - `DailyFocusChart` 左侧「专注日历」热力格改为可点击、可键盘聚焦按钮，选中后带薄荷青细外框高亮，并与右侧「每日注意力时长」柱状图及底部明细文本双向联动。
5. **页面内 HUD 抽屉细节精修（`src/ui/hud/HudDetails.tsx`、`src/ui/assist/ReadingRuler.tsx`、`src/ui/styles/shadow-ui.css`）**：
   - 抽屉内「顶部进度条」由裸 `<input type="checkbox">` 改为精致小型 Shadow DOM Toggle Switch；「停靠位置」由裸 `<select>` 改为三格迷你分段按钮（`左下 / 右下 / 右上`）。
   - 给抽屉内「暂停/继续统计」「理解度自评」「高亮尺」「排版净化」「Pacer」补齐与 Popup 一致的 `Lucide` 轻量小图标（`13px`），拉清主操作与辅助开关视觉层次。
   - 在 `shadow-ui.css` 中定制跨系统一致的清爽 `range` 轨道与薄荷青拇指滑块样式（适配浅色 / 暖纸 / 深色三套主题）。
6. **正式版收口与版本号升级（`package.json`）**：
   - 将 `package.json` 版本号由 `0.0.1` 升级为 **`1.0.0`**（同步验证 `.output/chrome-mv3/manifest.json` 产出 `"version": "1.0.0"`）。
   - 完成全仓规范与知识库一致性复核，确保零残留裸 `<select>`、零 `window.confirm()`。

### 2.2 本期不包含（Out-of-Scope）
- 不引入重型第三方 UI 组件库（如 Ant Design / MUI / Radix 全家桶），全部原子组件基于项目现有 React 19 + Tailwind CSS + Lucide 轻量自研，保证扩展包体清爽克制。
- 不修改底层注意力算法、存储 Schema 与消息通信协议。

---

## 3. 核心功能与交互规格（Functional & UI Specifications）
所有组件必须严格对齐 `docs/standards/04-ui-design-system.md`（尤其是新增的 §4.2 表单控件、弹出层与反馈组件红线规范）：
1. **零裸原生控件核查清单**：
   - 全仓 `src/ui/` 与 `entrypoints/` 下不允许存在未定制的 `<select>`、`<input type="checkbox">`、`<input type="file">` 与 `window.confirm()`。
2. **主题色卡/图标切换器**：
   - 看板顶栏：4 格紧凑图标分段胶囊，当前选中态为 `--fr-bg-surface`（或 `--fr-state-focused-soft`）+ `--fr-accent-strong`，点击即时持久化并全端同步。
   - 设置页：4 张小型主题预览卡片（展示对应 `--fr-bg-app` / `--fr-bg-surface` / `--fr-state-focused` 微缩色块 + 中文名），选中带 `1.5px` 薄荷青边框。
3. **无障碍与键盘支持**：
   - `SegmentedControl` 支持 `Tab` 聚焦与点击/空格/回车切换；`Select` 支持 `ArrowUp/ArrowDown/Enter/Escape`；`ConfirmDialog` 打开时焦点落入弹窗内，按 `Escape` 或点击遮罩取消，且默认不将高危确认按钮设为自动聚焦以防误按回车。
   - 所有新增动效全面响应 `@media (prefers-reduced-motion: reduce)`。

---

## 4. 技术契约与接口设计（Technical & Data Contracts）

```typescript
// src/ui/primitives/SegmentedControl.tsx
export interface SegmentedOption<Value extends string> {
  value: Value;
  label: string;
  icon?: ReactNode;
  ariaLabel?: string;
}
export function SegmentedControl<Value extends string>(props: {
  label: string;
  value: Value;
  options: readonly SegmentedOption<Value>[];
  onChange: (value: Value) => void;
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}): ReactElement;

// src/ui/primitives/Select.tsx
export function Select<Value extends string>(props: {
  label: string;
  value: Value;
  options: readonly { value: Value; label: string }[];
  onChange: (value: Value) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}): ReactElement;

// src/ui/primitives/Slider.tsx
export function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  formatValue?: (value: number) => string;
  disabled?: boolean;
  onValueChange: (value: number) => void;
  onValueCommit?: (value: number) => void;
}): ReactElement;

// src/ui/primitives/ConfirmDialog.tsx
export function ConfirmDialog(props: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'neutral' | 'warning';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}): ReactElement | null;

// src/ui/primitives/AlertBanner.tsx
export function AlertBanner(props: {
  tone: 'success' | 'warning' | 'info';
  children: ReactNode;
  className?: string;
}): ReactElement;
```

---

## 5. 拟新增 / 修改文件清单（Target File Changes）
| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 新增 | `src/ui/primitives/SegmentedControl.tsx` | 通用清爽分段胶囊选择器（支持图标/紧凑尺寸） |
| 新增 | `src/ui/primitives/Select.tsx` | 自定义主题适配清爽下拉面板（键盘与外部点击关闭） |
| 新增 | `src/ui/primitives/Slider.tsx` | 薄荷青清爽范围滑块（实时预览 + 提交回调） |
| 新增 | `src/ui/primitives/ConfirmDialog.tsx` | 温和非惩罚风格的二次确认弹窗组件 |
| 新增 | `src/ui/primitives/AlertBanner.tsx` | 成功/警告/提示语义反馈条 |
| 修改 | `src/ui/primitives/Switch.tsx` | 补充平滑滑块过渡动效与 hover 态 |
| 修改 | `src/ui/dashboard/DashboardLayout.tsx` | 顶栏主题图标分段切换与紧凑一体化布局 |
| 修改 | `src/ui/dashboard/SessionsTab.tsx`、`src/ui/dashboard/DailyFocusChart.tsx` | 替换原生筛选下拉；专注日历格子点击/聚焦双向联动 |
| 修改 | `src/ui/dashboard/settings/{PreferenceFields,PreferencesSection,AssistPreferences,SiteRulesSection,DataBackupSection}.tsx` | 全面替换为主题色卡、`SegmentedControl`、`Slider`（含高亮尺模拟预览）、拖拽上传区、`ConfirmDialog` 与 `AlertBanner` |
| 修改 | `src/ui/hud/HudDetails.tsx`、`src/ui/assist/ReadingRuler.tsx`、`src/ui/styles/shadow-ui.css` | HUD 迷你 Switch、三格停靠分段、轻量图标与自定义清爽 range 滑块 |
| 修改 | `package.json` | 升级版本号至 `1.0.0` |
| 新增/扩展测试 | `tests/ui/primitives/*.test.tsx`、`tests/ui/dashboard/{App,SettingsAndBackupTab}.test.tsx`、`tests/ui/hud/ReadingHudRoot.test.tsx` | 覆盖自定义 `Select` 键盘交互、`Slider` 预览提交、`ConfirmDialog` 确认/取消、专注日历点击联动与 HUD 新控件 |
| 复核文档 | `docs/standards/{02-directory-structure,04-ui-design-system}.md`、`docs/knowledge/00-AI-CHEATSHEET.md` | 核对最终实现与规范 100% 一致并补全导出路径 |

---

## 6. 边界条件与异常兜底（Edge Cases & Error Handling）
1. **自定义 `Select` 超长列表与视口防裁切**：当站点域名超过 8 个时，弹出列表设 `max-h-60 overflow-y-auto` 与 `overscroll-behavior: contain`，超长域名使用 `truncate` + `title` 提示，避免撑破布局。
2. **文件拖拽导入异常文件**：拖拽非 `.json` 文件或空文件时通过 `AlertBanner(tone="warning")` 给出清晰中文错误提示，绝不崩溃或残留上一次有效预览。
3. **Slider 快速拖动不狂刷存储**：视觉减负滑块拖动中仅更新预览状态，松手/失焦（或短防抖）再写入 `chrome.storage.local`，避免高频触发跨标签页存储变更广播。
4. **Shadow DOM 内样式隔离**：HUD 抽屉新增的 Switch、分段按钮与自定义 `range` 样式全部写在 `src/ui/styles/shadow-ui.css` 内，不依赖宿主页面字体/rem 基准，且不向宿主页面泄漏任何样式。

---

## 7. 验收标准清单（Acceptance Criteria）
> Agent 完成开发后必须逐项实测核验，通过后勾选 `[x]`：

- [ ] **AC-1（全仓零裸原生控件）**：全仓 `src/ui/` 与 `entrypoints/` 不存在未美化的 `<select>`、`<input type="checkbox">`、`<input type="file">` 与 `window.confirm()`；主题切换（顶栏 + 设置页）支持浅色 / 暖纸 / 深色 / 跟随系统一键切换且三主题配色和谐。
- [ ] **AC-2（表单、滑块与弹窗体验）**：设置页 5 项范围参数升级为 `Slider` 且实时预览卡片同步呈现行高/字距/高亮尺窗口与遮罩；备份页支持拖拽导入、`ConfirmDialog` 二次确认与 `AlertBanner` 语义反馈。
- [ ] **AC-3（HUD 与看板交互打磨）**：HUD 抽屉采用迷你 Switch、三格停靠分段、轻量图标与定制 range 滑块；`Switch` 具备平滑过渡；专注日历格子点击/键盘选中与右侧每日时长及底部明细联动；`package.json` 与构建产物 `manifest.json` 版本号均为 `1.0.0`。
- [ ] **AC-4（全工程交付门禁）**：新增与既有单测 100% 通过，`pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全部 0 错误通过。

---

## 8. Agent 交付收口检查单（Delivery & Writeback Checklist）
- [ ] 已核对代码与 `docs/standards/04-ui-design-system.md`、`docs/standards/02-directory-structure.md` 及 `00-AI-CHEATSHEET.md` 完全一致。
- [ ] 已在 `docs/knowledge/dev-logs/REQ-011-dev-log.md` 写入带标准 YAML `exported_entrypoints` 头部的交接日志。
- [ ] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 中对应状态更新为 `DONE`。
- [ ] 已按 `docs/standards/01-git-workflow.md` 使用独立 `git worktree`（未在主仓库根目录切换分支）完成规范提交（携带 `[REQ-011]`），变基追平最新 `main` 后通过 `--no-ff` 合并进主仓库 `main`、推送 `origin main` 并清理临时 worktree 与分支。
