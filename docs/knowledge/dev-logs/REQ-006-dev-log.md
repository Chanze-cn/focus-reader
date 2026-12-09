---
req_id: REQ-006
zone: ZONE-UI-INPAGE
completed_at: 2026-12-09
verification_passed: true
exported_entrypoints:
  - "src/core/pacer/pacer-engine.ts#buildPacerSchedule"
  - "src/core/pacer/pacer-engine.ts#calculateRecommendedPacerWpm"
  - "src/core/pacer/pacer-engine.ts#PacerProgress"
  - "src/core/tracker/session-controller.ts#SessionController.setPacerPlayback"
  - "src/ui/assist/ReadingRuler.tsx#ReadingRuler"
  - "src/ui/assist/clean-typography.ts#applyCleanTypography"
  - "src/ui/assist/PacerOverlay.tsx#PacerOverlay"
  - "src/types/messaging.ts#SessionHeartbeatPayload"
cheatsheet_needs_update: false
---

# REQ-006 开发交付日志

## 1. 实现

- HUD 和 Popup 共享高亮尺、排版净化及 Pacer 开关。高亮尺默认高 36px，HUD 支持在 24–96px 调节。被动键鼠监听将渲染合并到动画帧。
- 排版净化的样式限定于已识别正文，支持还原原属性及样式。默认开启时遵循用户设置，切换文章后重新应用新会话的默认值。
- Pacer 根据正文高度与行高计算虚拟行。调速或重排沿用已走过的进度。手动上滚时暂停，自动滚动期间首个反向滚轮可以中止跟随。全屏、打印及隐藏标签页时停止推进。
- 可见且实际播放累计超过 15 秒后，内容端在心跳中携带目标配速。后台在一个事务内更新训练标记、目标速度与日训练次数，并兼容旧心跳及服务工作线程重建。

## 2. 验收

| 条目 | 结果 |
| :--- | :--- |
| AC-1 高亮尺 | Chromium 验证默认 36px、1.5px 导引线、8% 遮罩、上下键移动、高度极值、链接点击及真实划词。 |
| AC-2 排版净化 | Chromium 验证 16px 正文的行高变为 28.8px、字距变为 0.4px、段后间距 19.2px，正文改为左对齐。正文内导航样式保留，关闭后属性、样式节点和原计算样式复原。 |
| AC-3 配速训练 | Chromium 验证 220 基线推荐 238 字/分、实时调速、暂停继续、输入框保护、75% 到 30% 跟随、上滚回看、窗口重排、打印与全屏隐藏，以及 SPA 换页清理。原生 Popup 的三项开关同步到 HUD 和辅助层。训练会话写入 258 字/分及日训练次数。 |
| AC-4 自动化 | 特性 worktree 通过 177 个测试。与 REQ-005 合流后通过 186 个测试。两处的 `pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build`、`pnpm test:coverage` 均通过，Pacer 引擎行覆盖率 100%，分支覆盖率 96.87%。 |

Chrome MV3 构建产物位于 `.output/chrome-mv3`。

## 3. 下游交接

- REQ-007 可继续查询 `ReadingSession.isPacerUsed`、`pacerTargetWpm` 以及 `DailyStat.pacerSessionCount`。字段说明见 [KB-04 §1.2](../04-data-model-and-storage.md#12-表-1sessions单次阅读会话主表)。
- HUD 通过 `UPDATE_INPAGE_ASSIST` 所使用的共享状态读取开关。配速设置与快捷键行为见 [KB-03 §6.3](../03-attention-and-wpm-engine.md#63-循序渐进-pacer-配速引导调度算法)。
