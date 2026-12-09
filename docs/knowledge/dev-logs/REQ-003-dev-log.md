---
req_id: REQ-003
zone: "ZONE-TRACKER, ZONE-STORAGE-BUS"
completed_at: 2026-12-09
verification_passed: true
exported_entrypoints:
  - "src/core/tracker/session-controller.ts#SessionController"
  - "src/messaging/content-handlers.ts#registerContentTracking"
  - "src/core/tracker/signal-collector.ts#SignalCollector"
  - "src/core/tracker/attention-machine.ts#evaluateAttentionTick"
  - "src/core/tracker/attention-machine.ts#ReadingProgress"
  - "src/core/tracker/diagnostics.ts#ReadingDiagnostics"
  - "src/core/tracker/wpm-calculator.ts#calculateReadingWpm"
  - "src/core/tracker/wpm-calculator.ts#calculateEffectiveWpm"
  - "src/core/tracker/wpm-calculator.ts#calculateBaselineWpm"
  - "src/types/messaging.ts#SessionHeartbeatPayload"
  - "src/storage/repositories/session-repo.ts#withSessionWrite"
cheatsheet_needs_update: false
---

# REQ-003 开发交付日志

## 1. 核心变更

- 复用 REQ-002 的站点策略和正文段落，按视口高度的 10%–80% 采集可见性，每秒计算注意力四态、阅读覆盖率、回读、卡顿和速度。键鼠事件仅用于更新时间与滚动位置。
- 内容端支持自动检测、动态正文重测、暂停与恢复。SPA 路由以已生效的地址为准，锚点切换沿用会话。
- 每 5 秒同步累计数据和未确认增量。后台沿用 IndexedDB v1，在同一事务中保存会话、合并相邻同态切片、更新诊断和日汇总。旧心跳与重复最终提交保持幂等。

## 2. 生命周期与恢复口径

- `elapsedMs` 保留自然跨度。暂停期间停止累计注意力、可见时长与进度，恢复后保留切片间隔。标签重新可见时补全 `TAB_SWITCH` 离开时长。
- 页面在回复中确认落库后才移除发送缓存。心跳含启动元数据，可重建缺失的有效会话。早到且暂未入库的短读心跳等待下一次重试。切页与关页直接提交最新快照及未确认批次。
- 日统计按本地开始日期归档。合格会话完成时按最近 10 篇更新基线。提交评分后更新有效 WPM，已结束会话的样本资格变化时再刷新基线。

## 3. 验证实录

| 验收 | 证据 |
| :--- | :--- |
| AC-1 四态 | 滚动方向、速度阈值、失焦宽限、静默上下限、卡顿停留与暂停间隔均通过单测。 |
| AC-2 诊断 | 覆盖回读距离、跨段、停留、冷却和页首排除。卡顿摘要随同一事件累计时长，标签切出恢复时补全时长。 |
| AC-3 持久化 | 60 秒专注、12 次 5 秒心跳最终只有一条 `0–60000ms` 的 `FOCUSED` 切片，当日专注时长为 60000ms。另验证丢回复、服务工作线程重建和事务回滚。 |
| AC-4 门禁 | `pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build` 和 `pnpm test:coverage` 通过。15 个文件共 148 个测试，新增 41 个。追踪层行覆盖率 99.69%，分支覆盖率 95.71%。 |

最终构建在独立 Chromium 配置中通过延迟正文识别、首个心跳落库、进度角标、暂停恢复、标签切出、锚点保留、SPA 轮转和关闭标签页的验证。受控文章的约 6 秒稳态采样中，渲染主线程任务时间占比为 0.097%。

## 4. 下游接入

- REQ-004 和 REQ-006 可从 `registerContentTracking(ctx)` 的返回函数读取当前 `SessionController`。页面有会话时调用 `subscribeSnapshot(listener)`，该订阅立即给出快照，随后在 Tick 和生命周期变化时发布更新。返回的取消订阅函数可在 HUD 卸载或切页时调用。
- `getSnapshot()` 读取当前值，`submitRating(score)` 在后台确认后更新快照。页面路由轮转时重新获取控制器。
- REQ-005 可通过 `GET_ACTIVE_TAB_STATUS` 获取当前快照，通过 `MANUAL_TOGGLE_TRACKING` 的 `START`、`PAUSE`、`RESUME`、`STOP` 控制会话。
