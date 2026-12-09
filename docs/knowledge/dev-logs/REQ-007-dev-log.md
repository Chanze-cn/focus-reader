---
req_id: REQ-007
zone: ZONE-UI-DASHBOARD
completed_at: 2026-12-09
verification_passed: true
exported_entrypoints:
  - "entrypoints/dashboard/App.tsx#App"
  - "src/ui/dashboard/DashboardLayout.tsx#DashboardLayout"
  - "src/ui/dashboard/SettingsTab.tsx#SettingsTab"
  - "src/core/analytics/reading-insights.ts#buildReadingTrend"
  - "src/core/analytics/reading-insights.ts#calculateAttentionStamina"
  - "src/core/analytics/reading-insights.ts#comparePacerSessions"
  - "src/core/analytics/session-timeline.ts#buildSessionTimeline"
  - "src/storage/repositories/analytics-repo.ts#getOverviewReport"
  - "src/storage/repositories/analytics-repo.ts#getDailyAttention"
  - "src/storage/repositories/analytics-repo.ts#getDiagnosticsReport"
  - "src/storage/repositories/session-repo.ts#listSessionPage"
  - "src/storage/repositories/session-repo.ts#getSessionDetail"
cheatsheet_needs_update: false
---

# REQ-007 开发交付日志

## 1. 功能与数据

- 总览提供近 7、30、90 天及全部范围的专注、有效字速、回读和有效字数。图表展示专注 WPM、EWPM、7 日有效字速均线、基线、专注日历及每日注意力时长。
- 历史支持组合筛选和索引分页。单篇复盘比较预估阅读、实际专注和页面停留，并展示可键盘访问的四态色带、诊断事件与卡顿段落。
- 已结束的会话可确认删除。补评沿用后台评分事务，删除连同切片、诊断和日汇总在同一写事务内更新。
- 训练诊断按自然会话偏移计算注意力耐力，支持按每千字回读趋势和 Pacer 对比查看变化。公式和样本口径见 [KB-03 §7](../03-attention-and-wpm-engine.md#7-看板聚合与诊断)。
- 三主题沿用插件本地设置。`settings` 路由直接挂载 `src/ui/dashboard/SettingsTab.tsx`，供 REQ-008 接入。

## 2. 验收记录

| 验收 | 证据 |
| :--- | :--- |
| AC-1 | 真实 Chromium MV3 验证空库引导、浅色/暖纸/深色、390 px 窄屏布局与 90 天看板。 |
| AC-2 | HUD 与 Popup 均能携带 `sessionId` 直达同一会话。三项耗时、四态及三类事件均可查看。4 星改为 3 星后 EWPM 从 238 变为 201，确认删除后会话明细归零、当日会话数从 12 变为 11。 |
| AC-3 | 单测覆盖 7 日均线、四个耐力桶、回读率、Pacer 分组与空数据。真实 Chromium 渲染 1,008 条会话、4,032 条切片和 84 天日汇总，历史首页返回 20 条。 |
| AC-4 | `pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build`、`pnpm test:coverage` 均通过，共 203 项测试。分析函数行覆盖率 100%，分支覆盖率 96.77%。 |

首屏趋势直接查询 `dailyStats`，历史和诊断按需加载。近 90 天范围的最终构建在含千余条历史会话的 Chromium 测试库中复测 5 次。从看板框架提交到首屏指标提交为 6.5–37.0 ms。浏览器冷启动后的首次完整导航为 91.3 ms，4 次重载的完整导航为 18.6–25.4 ms。
