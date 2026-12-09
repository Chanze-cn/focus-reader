---
req_id: REQ-004
zone: ZONE-UI-INPAGE
completed_at: 2026-12-09
verification_passed: true
exported_entrypoints:
  - "src/ui/hud/ReadingHudRoot.tsx#ReadingHudRoot"
  - "src/messaging/content-handlers.ts#registerContentTracking"
  - "src/messaging/inpage-controls.ts#createInPageControls"
  - "src/core/tracker/session-controller.ts#SessionController"
  - "src/types/messaging.ts#SessionRatingPayload"
  - "src/types/messaging.ts#InPageAssistPatch"
  - "src/storage/settings-store.ts#updateHudSettings"
  - "src/utils/format.ts#formatDuration"
  - "src/utils/format.ts#formatEstimatedDuration"
  - "src/utils/format.ts#formatWordCount"
cheatsheet_needs_update: false
---

# REQ-004 开发交付日志

## 1. 实现与交互

- `entrypoints/content.tsx` 通过 WXT 将 React HUD 和独立样式挂在 `fr-reading-ui`。HUD 订阅当前文章会话的快照，SPA 切页时重新绑定。系统主题、全屏及打印由 Shadow UI 单独响应。
- 进度条同时呈现真实阅读覆盖率和浅色滚动衬条。胶囊保留固定指标列，支持详情抽屉和极简圆环。顶部进度条开关与三处停靠位置可从抽屉调整，后台按站点主机名记忆停靠偏好。
- 自动自评的触发条件及门槛见 [KB-03 §6.4](../03-attention-and-wpm-engine.md#64-hud-理解度自评触发与反馈)。
- 评分附带当前计数和未确认切片及诊断。后台在一个事务中保存进度、评分与日汇总，反馈采用该次确认的有效 WPM。未达到速度样本门槛时可先保存评分，持续阅读后再计算速度。

## 2. 验收记录

| 验收 | 证据 |
| :--- | :--- |
| AC-1 外观与防抖 | Chromium 实测顶部进度条 3px、胶囊高 32px、等宽数字固定列与 10px 磨砂。覆盖率、倒计时及速度变化前后的列位置一致。320px 视口内胶囊宽 296px。 |
| AC-2 数据与控制 | 单测逐项验证字数、估算、两项耗时、专注率、速度与回读。Chromium 验证宽 272px 的抽屉、28px 圆环、暂停计时、恢复、停靠选择和跨 SPA 复用站点偏好。看板收到本篇会话 ID。 |
| AC-3 自评闭环 | 单测覆盖 85% 边界、滚动到底部且至少专注 30 秒、每会话只自动弹一次、跳过、2.5 秒反馈和补评。会话集成测试在第 21 秒跨 5 秒心跳间隔写入最新计数与 EWPM。Chromium 验证评分由 4 星改为 5 星，IndexedDB 记录与评分算法一致，首次反馈与落库数值一致。 |
| AC-4 隔离与门禁 | Chromium 在宿主 `button { all: unset }` 和全局 `content-box` 下渲染样式。进度层可穿透点击，宿主样式注入数为 0。通过原生全屏进入与退出、打印介质隐藏及跟随系统主题验证。 |

`pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build` 和 `pnpm test:coverage` 均通过。17 个文件共 167 个测试，新增 19 个。追踪层行覆盖率 99.41%，分支覆盖率 95.32%。扩展构建产物为 `.output/chrome-mv3`。

## 3. 下游接入

- REQ-005 可用 `GET_ACTIVE_TAB_STATUS` 读取 `assist`，通过 `sendToTab(tabId, { type: 'UPDATE_INPAGE_ASSIST', payload })` 更新页面偏好。内容端消息和 HUD 抽屉共享同一状态。
- REQ-006 可复用入口处的 `controls`。使用 `subscribe` 与 `getSnapshot().assist` 读取高亮尺、排版净化和 Pacer 状态，控件回调使用 `updateAssist(patch)`。React 组件可沿用 `useSyncExternalStore(controls.subscribe, controls.getSnapshot)`。页面轮转时清理上一页辅助工具实例。
- REQ-007 可沿用 HUD 发送的 `OPEN_DASHBOARD`，从 `route=sessions` 与 `sessionId` 直接定位本篇会话。对已结束会话提交评分时可以只传 ID 与评分。
