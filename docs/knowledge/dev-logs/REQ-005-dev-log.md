---
req_id: REQ-005
zone: "ZONE-UI-POPUP, ZONE-STORAGE-BUS"
completed_at: 2026-12-09
verification_passed: true
exported_entrypoints:
  - "src/hooks/use-popup-controller.ts#usePopupController"
  - "src/hooks/use-extension-theme.ts#useExtensionTheme"
  - "src/ui/popup/ActiveTabCard.tsx#ActiveTabCard"
  - "src/ui/popup/SitePolicySegment.tsx#SitePolicySegment"
  - "src/ui/popup/TodaySummaryCard.tsx#TodaySummaryCard"
  - "src/storage/settings-store.ts#setSiteHostPolicy"
  - "src/storage/settings-store.ts#subscribeSiteRules"
  - "src/storage/repositories/stats-repo.ts#getTodaySummary"
cheatsheet_needs_update: false
---

# REQ-005 开发交付日志

## 1. 实现与交互

- Popup 按 1 秒间隔读取当前标签页会话与今日简报。文章卡片展示覆盖率、估算耗时、专注及停留时长、当前字速和回读次数。系统页显示看板指引，未连接的旧标签页可直接刷新。
- 站点切换先保存 `fr_site_rules`，再发送 `SITE_RULE_UPDATED` 给当前页。内容端也监听规则变更，其他已打开的匹配页面同步生效。有效的禁用规则结束会话并隐藏 HUD。白名单对未追踪页面立即运行放宽门槛的检测。智能自动清除当前主机名规则，并继续按现有规则优先级匹配。
- 今日简报使用日表的专注时长、已读字数、加权专注率和平均有效 WPM。均值与中位数一并预聚合。旧日表行缺少均值时从同一自然日的有效会话补算。

## 2. 验收记录

| 验收 | 证据 |
| :--- | :--- |
| AC-1 页面状态 | 在独立 Chromium 配置中打开实际工具栏 Popup，验证活跃文章、未自动识别的短文、`chrome://version/` 与扩展重载前已经打开的标签页。旧标签页通过 Popup 刷新后恢复追踪。验收过程无应用控制台错误。 |
| AC-2 实时联动 | Chromium 验证每秒更新快照、暂停及恢复和三项辅助开关。短文可以手动开启，禁用后 HUD 即时消失，始终开启后短文立即激活，智能自动清除域名规则。存储测试覆盖旧域名写法、并发更新和保留路径规则。 |
| AC-3 简报准确 | 在扩展同源 IndexedDB 写入日汇总后，Popup 展示 `22 / 30 分钟`、`3,742 字`、`233 字/分`、`80%` 专注率和相对基线 `+6%`。进度条使用 `1320000 / 1800000ms`。仓储单测分别核对均值、中位数和旧记录回退。 |
| AC-4 门禁 | `pnpm typecheck`、`pnpm lint`、`pnpm test` 与 `pnpm build` 均通过。共 17 个测试文件、176 项测试。产物为 `.output/chrome-mv3`。 |

Chromium 实测 Popup 宽 360px、高度上限 540px，未出现横向溢出。卡片数值使用 `tabular-nums` 和 STD-04 主题 Token。`pnpm test:coverage` 通过，覆盖率统计范围内为 99.56% 行覆盖、95.11% 分支覆盖。

## 3. 下游接入

- REQ-006 可复用 Popup 已接通的 `UPDATE_INPAGE_ASSIST` 和内容端共享开关，挂接高亮尺、排版净化和配速训练视图。
- 「查看本篇复盘」传入 `route=sessions` 和 `sessionId`，由 REQ-007 接入会话详情。「全局设置」进入 `route=settings`，由 REQ-008 接入设置视图。
