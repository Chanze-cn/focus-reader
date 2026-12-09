---
req_id: REQ-009
zone: "ZONE-DETECTOR, ZONE-TRACKER, ZONE-STORAGE-BUS"
completed_at: 2026-12-09
verification_passed: true
exported_entrypoints:
  - "src/core/tracker/session-controller.ts#SessionController.touchPopupInspection"
  - "src/core/tracker/signal-collector.ts#MICRO_ACTIVITY_WINDOW_MS"
  - "src/storage/repositories/session-repo.ts#reconcileStaleActiveSessions"
  - "src/storage/repositories/session-repo.ts#StaleReconcileResult"
  - "src/types/storage.ts#HudSettingsPatch"
  - "src/types/messaging.ts#BgRequest"
cheatsheet_needs_update: false
---

# REQ-009 开发交付日志

## 实现与下游接口

- 正文提取保留语义根与常见布局包装，同时过滤真实侧栏和评论区。进度推进按可见未读段落加权。滚动深度采用正文底边，短正文或根节点失效时使用整页滚动高度。
- 纯扫读仍可产生原始 WPM。专注样本门槛同时用于当前速度和基线筛选。近期交互窗口为 10 秒。
- 后台关闭标签后按最后一次已保存的快照结算。浏览器启动、安装和看板载入时，清理已无活跃标签关联的超时会话。重复触发不会重复结算已完成的记录。
- REQ-010 可通过 `UPDATE_HUD_SETTINGS` 提交 `rulerHeightPx`，在查询 Popup 状态时调用 `SessionController.touchPopupInspection()`。标签页切走时立即进入失焦态。

## 验收

- 类型检查、Lint、全量单测、Chrome MV3 构建和覆盖率门禁通过。25 个测试文件共 223 项测试。
- `src/core/**` 的行与分支覆盖率均超过 85%。覆盖率报告总计 99.00% 行覆盖和 94.62% 分支覆盖，包含核心与存储代码。
- 用可控事件和 IndexedDB 模拟验证关页、迟到终止、重复清理、打开标签保护、看板清理、纯扫读基线隔离、10 秒微活动、正文末尾和高度持久化。
