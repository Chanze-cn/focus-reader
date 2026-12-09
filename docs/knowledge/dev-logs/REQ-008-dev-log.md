---
req_id: REQ-008
zone: "ZONE-UI-DASHBOARD, ZONE-STORAGE-BUS"
completed_at: 2026-12-09
verification_passed: true
exported_entrypoints:
  - "src/ui/dashboard/settings/SettingsAndBackupTab.tsx#SettingsAndBackupTab"
  - "src/storage/backup-service.ts#exportFullBackupJson"
  - "src/storage/backup-service.ts#parseAndValidateBackupJson"
  - "src/storage/backup-service.ts#importBackupPayload"
  - "src/storage/backup-service.ts#exportSessionsCsv"
  - "src/storage/backup-service.ts#exportDailyStatsCsv"
  - "src/storage/backup-service.ts#clearReadingHistory"
  - "src/storage/repositories/stats-repo.ts#rebuildAllDailyStats"
  - "src/core/site-rules/rule-matcher.ts#isValidSiteRulePattern"
  - "src/core/tracker/session-controller.ts#SessionController.updateDisplayBaseline"
cheatsheet_needs_update: false
---

# REQ-008 开发交付日志

## 功能与兼容性

- Popup 的全局设置打开 `?tab=settings`。主题、阅读基线、文章识别、浮条、阅读目标、Pacer 和视觉减负参数写入现有偏好存储。行高、字距在提交前提供排版预览。
- 站点规则支持搜索、新增、修改和删除。设置页与现有策略匹配共用域名及通配路径语法。
- JSON V1 备份包含偏好、站点规则和四张历史表。增量合并保留已有偏好并按会话 ID 选择版本，重建按日统计。全量覆盖恢复备份中的全部数据。两类 CSV 均采用 UTF-8 BOM。
- 清空与覆盖使已打开文章页结束当前会话。后台通过重置时间过滤旧心跳和早先排队的自适应基线写入。现有 Dexie 索引和版本继续适用。

## 验收

| 验收项 | 结果 |
| :--- | :--- |
| AC-1 | 在构建后的 Chromium MV3 扩展中，从 Popup 进入设置并修改暖纸主题、基线、高亮尺和行高，在同一个未刷新的文章会话中验证预估时长更新、高亮尺 72px、行高 2.05。恢复默认值后恢复浅色及默认参数。 |
| AC-2 | 在 Chromium 设置页验证空白拦截、通配规则新增、备注搜索、名单切换和删除。390px 宽度下页面无横向溢出。 |
| AC-3 | 浏览器实测 JSON 预览、畸形文件拦截、同一备份增量导入去重、覆盖确认及清空后的还原。两次导出除导出时间外逐字段一致，两种 CSV 文件均有 UTF-8 BOM。单测覆盖明细主键冲突、写入失败回滚、旧心跳和并发基线写入。 |
| AC-4 | `pnpm typecheck`、`pnpm lint`、`pnpm test` 与 `pnpm build` 通过，25 个测试文件、215 个测试。覆盖率门禁通过，存储层行覆盖率 96.99%。Rollup 在构建时报告两条 Zod 依赖注释警告，成功产出 `.output/chrome-mv3`。 |
