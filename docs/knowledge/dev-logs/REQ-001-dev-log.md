---
req_id: REQ-001
zone: "ZONE-CONTRACT, ZONE-STORAGE-BUS"
completed_at: 2026-12-09
verification_passed: true
exported_entrypoints:
  - "src/types/domain.ts#ParagraphMeta"
  - "src/types/domain.ts#LiveSessionSnapshot"
  - "src/storage/db.ts#db"
  - "src/storage/repositories/session-repo.ts#createSession"
  - "src/storage/repositories/session-repo.ts#appendOrMergeSlices"
  - "src/storage/repositories/session-repo.ts#appendDiagnosticEvents"
  - "src/storage/repositories/stats-repo.ts#recomputeDailyStat"
  - "src/storage/settings-store.ts#getSettings"
  - "src/storage/settings-store.ts#getSiteRules"
  - "src/messaging/bus.ts#sendToBackground"
  - "src/messaging/bus.ts#sendToTab"
  - "src/messaging/handlers.ts#registerBackgroundHandlers"
  - "src/utils/date.ts#toDateKey"
  - "src/utils/url.ts#normalizeArticleUrl"
cheatsheet_needs_update: false
---

# REQ-001 开发交付日志

## 1. 核心变更

- 初始化 WXT、React 19、TypeScript Strict、Tailwind、Dexie 和 Vitest，打通四端入口。工程与 Manifest 初始版本为 `0.0.1`。
- 实现 `FocusReaderDB` v1 四表、会话和诊断明细仓储、日统计重算以及 `chrome.storage.local` 配置订阅。
- 注册 `PING`、`OPEN_DASHBOARD`、`GET_TODAY_SUMMARY`。Popup 可复用全屏看板标签页，看板可保存主题偏好，页面内入口通过 `fr-reading-ui` 挂载空 Shadow DOM 容器。
- 提供三套样式 Token、`Button`、`Card`、`Switch`、`Badge` 和 `ProgressBar`，以及 16、32、48、128 像素的薄荷青图标。

## 2. 实现边界

- 切片使用相邻同态区间游程合并，重放已覆盖区间时字数保持稳定。会话删除级联清除切片和诊断，并重算所属日期汇总。
- 设置读写通过 Web Locks 协调同源窗口与后台。规则按 `id` 替换或删除，设置读取会给已有的部分配置补齐默认值。
- `OPEN_DASHBOARD` 串行处理并发请求，通过 URL 查询参数传递 `route` 和 `sessionId`。无参数的请求聚焦现有页面并保留当前路由。

## 3. 验证实录

- `pnpm typecheck` 与 `pnpm lint` 通过。静态核对 KB-03、KB-04 和 REQ-003 的共享接口字段及可选性。
- `pnpm test` 的 5 个测试文件和 19 个测试全部通过。`pnpm test:coverage` 的存储层行覆盖率为 99.31%。
- `pnpm build` 产出 `.output/chrome-mv3`，确认 Manifest V3、权限、四个入口和图标尺寸。`pnpm zip` 产出 `.output/focus-reader-0.0.1-chrome.zip`，压缩包完整性检查通过。
- 独立 Chromium 配置加载最终产物，验证 360px Popup、一键打开和复用看板、带参数跳转、三套配色、主题刷新恢复、跟随系统、扩展源 IndexedDB 和宿主样式隔离。

## 4. 下游交接

- `REQ-002` 可从 `getSettings`、`getSiteRules` 读取配置，用 `normalizeArticleUrl` 归一化文章地址，用 `ParagraphMeta` 传递仅驻留页面内存的段落引用。
- `REQ-003` 在 Background 接入会话路由，将会话更新、切片追加、诊断追加和日统计重算纳入同一 Dexie 事务。用 `toDateKey(startedAt)` 得到本地日期键。
- `REQ-005` 可直接调用 `GET_TODAY_SUMMARY` 获取加权专注率和平均有效 WPM。`REQ-007` 从 `dailyStats` 读取日中位 WPM 并接入 `sessions` 复盘路由。
