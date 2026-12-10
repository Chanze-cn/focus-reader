---
req_id: REQ-013
zone: ZONE-CONTRACT + ZONE-STORAGE-BUS
completed_at: 2026-12-10
verification_passed: true
exported_entrypoints:
  - "src/types/domain.ts#ContentMode"
  - "src/types/domain.ts#CONTENT_MODES"
  - "src/types/domain.ts#LiveSessionSnapshot"
  - "src/types/storage.ts#ReadingSession"
  - "src/types/messaging.ts#DynamicArticleMeta"
  - "src/types/messaging.ts#SessionHeartbeatPayload"
  - "src/core/tracker/session-controller.ts#SessionController"
  - "src/messaging/tracking-handlers.ts#handleTrackingMessage"
  - "src/storage/backup-schema.ts#backupSchema"
cheatsheet_needs_update: false
---

# REQ-013 开发交付日志：动态内容元数据心跳同步、持久化更新与内容模式标识

## 1. 核心交付内容

1. **共享类型契约向后兼容扩展**（`src/types/domain.ts`、`src/types/storage.ts`、`src/types/messaging.ts`）：
   - 新增 `CONTENT_MODES = ['STATIC', 'DYNAMIC'] as const` 与 `ContentMode`。
   - `LiveSessionSnapshot` 扩展 `contentMode: ContentMode` 与 `dynamicWordDelta: WordUnit`（相对初始总字数的净增量）。
   - `ReadingSession` 新增可选兼容字段 `contentMode?: ContentMode`（历史 Dexie v1 记录缺省视为 `'STATIC'`，零破坏性迁移）。
   - `SessionHeartbeatPayload` 新增可选 `articleMeta?: DynamicArticleMeta`，`SessionStartPayload` 兼容可选 `contentMode`。
2. **Content Script 按需增量上报**（`src/core/tracker/session-controller.ts`）：
   - 通过 `metaVersion` / `confirmedMetaVersion` 与 `inFlightMetaVersions` 跟踪元数据变更，仅在 `syncArticle` 或 `document.title` 发生实际变化且尚未获后台确认时随心跳附带 `articleMeta`，静态文章零额外载荷。
   - 同步刷新 `startPayload` 副本，确保 Service Worker 重启恢复会话时直接拿到最新总字数与 `contentMode`。
3. **Background 校验与单调防乱序合并**（`src/messaging/tracking-handlers.ts`）：
   - `isDynamicArticleMeta` 严格校验非负有限数值与合法 `ContentMode`，畸形负载在写库前拒绝。
   - `applyHeartbeat` 在 `withSessionWrite` 事务内单调合并 `totalWords`、`cjkCharCount`、`latinWordCount`，按新总字数重算 `estimatedDurationMs` 与钳位 `progressRatio`，仅当新标题去空白后非空且变化时更新 `title`，并确保 `contentMode` 升级为 `'DYNAMIC'` 后永不降级。
4. **备份 Schema 向后兼容**（`src/storage/backup-schema.ts`）：
   - `sessionSchema` 新增可选 `contentMode: z.enum(CONTENT_MODES).optional()`，兼容导入不含该字段的旧版 V1 备份并完整往返保留 `DYNAMIC` 标记。

## 2. 下游交接说明（供 REQ-014 复用）

- HUD / Popup 可直接从 `LiveSessionSnapshot` 读取 `contentMode`（`'STATIC' | 'DYNAMIC'`）与 `dynamicWordDelta`（用于展示 `+N 字` 微提示及动态模式下抑制 85% 自动自评弹窗）。
- 看板可直接读取 `ReadingSession.contentMode`（缺省视为 `'STATIC'`）渲染「动态对话」标识。

## 3. 验证门禁结果

- `pnpm version:check`: PASS (`0.0.3`)
- `pnpm typecheck`: PASS (0 errors)
- `pnpm lint`: PASS (0 errors, 0 warnings)
- `pnpm test`: PASS (27 files, 259/259 tests passed)
- `pnpm build`: PASS (`.output/chrome-mv3` built successfully)
