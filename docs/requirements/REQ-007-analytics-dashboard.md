---
req_id: REQ-007
title: 实现内置全屏专注力复盘、阅读障碍诊断与长期阅读速度成长看板
milestone: M4
priority: P0
status: READY
zone: ZONE-UI-DASHBOARD
depends_on: [REQ-003]
context_docs:
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/standards/02-directory-structure.md
  - docs/standards/03-coding-standards.md
  - docs/standards/04-ui-design-system.md
  - docs/knowledge/01-product-vision-and-glossary.md
  - docs/knowledge/03-attention-and-wpm-engine.md
  - docs/knowledge/04-data-model-and-storage.md
created_at: 2026-12-09
updated_at: 2026-12-09
---

# REQ-007：实现内置全屏专注力复盘、阅读障碍诊断与长期阅读速度成长看板

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-007-analytics-dashboard.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）
- **背景**：用户记录阅读数据的终极目的是回答两个核心问题：
  1. **「我阅读时的问题到底出在哪？」**（一篇文章里哪些时间段是专注的、哪些是不专注的？我是因为频繁切标签页分心，还是在某几个长难段落反复回读卡顿？平均读到第几分钟注意力开始下降？）
  2. **「长期来看，我的看字速度和专注力到底有没有进步？」**（我的有效阅读速度 EWPM 是否稳步上升？每千字回读率是否在下降？）
- **目标**：在插件内置全屏页面 `entrypoints/dashboard/` 中，按照 `STD-04` 清爽呼吸感 Bento 卡片风格，实现 **「总览与能力成长看板」「单篇深度时间轴与卡顿诊断复盘」「阅读问题洞察与训练中心」** 三大核心视图。

---

## 2. 范围边界（Scope）
### 2.1 本期包含（In-Scope）
1. **清爽看板全局框架与导航（`src/ui/dashboard/DashboardLayout.tsx`）**：
   - `max-w-6xl` 居中留白布局，顶部清爽导航 Tab：`总览与成长趋势` · `单篇复盘与时间轴` · `阅读诊断与训练洞察` · `设置与数据备份（预留挂载位供 REQ-008 接入）`，右上角提供快速主题切换与时间范围筛选器（`近 7 天` / `近 30 天` / `近 90 天` / `全部`）。
2. **视图一：总览与长期成长趋势（`OverviewTab.tsx`）**：
   - **四大核心指标 Bento 卡片**（均附环比变化提示）：
     1. `累计专注阅读时长`（附总页面停留对比与平均专注率 `%`）
     2. `当前有效阅读速度 (EWPM)`（附相对初始/上周期提升幅度，如 `+14% ↑`）
     3. `每千字平均回读次数`（阅读流畅度核心指标，下降用清爽青绿标记为正向进步！）
     4. `累计有效阅读字数 & 完成篇数`
   - **长期看字速度成长双线图（`SpeedGrowthChart.tsx`）**：
     - 横轴日期，展示每日/单篇 `专注阅读速度 (focusedWpm)` 与 `有效阅读速度 (effectiveWpm)` 曲线，并叠加平滑的 7 日移动平均趋势线与当前 `baselineWpm` 参考虚线。
   - **每日专注打卡热力日历与专注时长柱状堆积图（`DailyFocusChart.tsx`）**：
     - 直观展示每天 `专注时长` vs `扫读/卡顿/分心停留` 的时间构成。
3. **视图二：单篇阅读历史与专注时间轴深度复盘（`SessionsTab.tsx` + `SessionDetailDrawer/Panel.tsx`）**：
   - **阅读会话列表**：支持按域名、是否完成、是否使用 Pacer 训练筛选，支持删除误录的单条历史记录（删除后自动重算对应 `dailyStats`）。
   - **单篇深度复盘详情面板**（从 HUD/Popup 点击“查看本篇详情”携带 `?sessionId=xxx` 可直接定位展开）：
     - **耗时三联对比条**：`预估阅读耗时` vs `实际专注耗时` vs `页面总停留时长`。
     - **横向四态专注时间轴色带图（`AttentionTimelineBar.tsx`）**：
       - 将整场会话从 `00:00` 到结束的所有 `AttentionSlice` 按真实时间比例绘制为连续圆角横向色带（专注薄荷青 `#14B8A6`、扫读天蓝 `#38BDF8`、卡顿琥珀 `#F59E0B`、分心浅灰 `#CBD5E1`）。
       - 鼠标悬停任意色块显示精确时间区间（如 `03:15 - 05:40 · 专注阅读 2m 25s · 推进 540 字`）。
       - 在色带上方/下方标注所有 `DiagnosticEvent` 事件锚点（回读点、卡顿点、切出标签页点）。
     - **卡顿热点段落回看列表**：展示本篇触发 `STALL` 的段落序号、前 48 字摘要预览与停留秒数，帮用户直观回忆“当时卡在了哪一段内容”。
     - 支持在复盘页补评或修改该篇文章的 1~5 星理解度评分。
4. **视图三：个人阅读瓶颈诊断与训练建议（`DiagnosticsTab.tsx`）**：
   - 基于本地历史会话纯前端统计生成 **清爽可读的个性化诊断卡片**（纯确定性统计规则计算，无需外部 AI 接口）：
     - **注意力耐力曲线（Attention Stamina Curve）**：统计用户在阅读开始后 `0~3分钟`、`3~8分钟`、`8~15分钟`、`15分钟以上` 四个时间桶的平均专注率与分心发生率，指出用户的“注意力疲劳临界点”（例如：`你在单篇阅读满 10 分钟后分心率上升明显，建议长文每 10 分钟短暂闭眼休息`）。
     - **每千字回读率流畅度趋势图**：追踪随时间推移回读率是否下降。
     - **Pacer 训练增益对比卡片**：对比开启 Pacer 会话与普通阅读会话的平均专注率、回读率与有效 WPM 差异，给出下一阶段推荐的日常训练目标配速。
   - **空数据友好引导态（Empty State）**：当刚安装尚无阅读记录时，展示清爽简洁的新手引导卡片（告知打开任意一篇文章即可开始第一次记录，绝不展示空白报错图表）。

### 2.2 本期不包含（Out-of-Scope）
- 全局设置表单、站点规则批量管理与 JSON/CSV 导入导出（由 `REQ-008` 在看板第四个 Tab 实现）。

---

## 3. 技术与查询性能要求（Technical Specifications）
1. **聚合查询层封装**：所有跨天趋势、注意力耐力分桶统计、Pacer 对比聚合逻辑必须封装在 `src/storage/repositories/stats-repo.ts`（或 `src/core/analytics/` 纯计算函数）中并编写单元测试，UI 图表组件只接收格式化好的干净 ViewModel。
2. **大数据量流畅度**：即使本地积累 `1,000+` 篇会话记录，列表须采用分页查询（如每页 20 条，按 `startedAt` 倒序索引检索），90 天趋势图优先直接读取预聚合的 `dailyStats` 表，首屏渲染耗时 `< 50ms`。

---

## 4. 拟新增 / 修改文件清单（Target File Changes）
| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 新增 | `src/core/analytics/reading-insights.ts` | 注意力耐力分桶、回读流畅度趋势、7 日移动平均与 Pacer 增益纯函数分析器 |
| 修改 | `src/storage/repositories/stats-repo.ts` & `session-repo.ts` | 增加时间范围查询、单篇含切片/诊断完整详情查询、单条会话删除联动重算 |
| 新增 | `src/ui/dashboard/DashboardLayout.tsx` | 全屏看板顶栏导航、时间筛选器与主题容器 |
| 新增 | `src/ui/dashboard/OverviewTab.tsx`, `SpeedGrowthChart.tsx`, `DailyFocusChart.tsx` | 总览 Bento KPI 卡片与长期 WPM/EWPM 成长趋势图表 |
| 新增 | `src/ui/dashboard/SessionsTab.tsx`, `AttentionTimelineBar.tsx`, `SessionDetailPanel.tsx` | 历史列表、单篇四态专注时间轴色带与卡顿段落复盘面板 |
| 新增 | `src/ui/dashboard/DiagnosticsTab.tsx` | 注意力耐力疲劳点诊断、回读率改善曲线与 Pacer 训练成效对比视图 |
| 修改 | `entrypoints/dashboard/App.tsx` | 集成三大看板 Tab 及 URL 参数 `?sessionId=` 直达单篇复盘逻辑 |
| 新增测试 | `tests/core/analytics/reading-insights.test.ts` | 测试空数据、单篇数据、多天趋势移动平均、注意力耐力临界点识别单测 |
| 新增测试 | `tests/ui/dashboard/AttentionTimelineBar.test.tsx` | 测试四态时间轴比例计算与诊断打点渲染 |

---

## 5. 验收标准清单（Acceptance Criteria）
- [ ] **AC-1（清爽高颜值看板）**：整体界面遵循 `STD-04` 纯净浅底 + 1px 细边框 Bento 布局，支持浅色/暖纸/深色切换，空数据状态优雅清晰。
- [ ] **AC-2（单篇时间轴精准复盘）**：点击任意一篇文章（或从页面 HUD 跳转），能清晰看到横向四态专注时间轴色带、预估/专注/停留三项时间对比、回读/卡顿事件锚点与卡顿段落摘要，并支持补评理解度与删除记录。
- [ ] **AC-3（长期进步与问题诊断可视化）**：准确渲染 WPM vs EWPM 成长趋势线、每千字回读率趋势以及注意力耐力分时段诊断结论。
- [ ] **AC-4（单测与门禁）**：分析聚合函数单测覆盖率 >= 90%，`pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全部 0 错误通过。

---

## 6. Agent 交付收口检查单（Delivery & Writeback Checklist）
- [ ] 已确认看板第四个导航页签已留好清晰的 `SettingsTab` 接入点供 `REQ-008` 挂载。
- [ ] 已在 `docs/knowledge/dev-logs/REQ-007-dev-log.md` 写入本次开发交接日志。
- [ ] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 中对应状态更新为 `DONE`。
- [ ] 已按 `docs/standards/01-git-workflow.md` 从 `main` 基线切分支完成规范提交（携带 `[REQ-007]`），并通过 `--no-ff` 合并回 `main`、删除临时特性分支，确认最终停留在干净的 `main` 分支。
