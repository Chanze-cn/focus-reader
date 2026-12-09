---
req_id: REQ-008
title: 实现个性化阅读设置、站点黑白名单完整管理与本地 JSON/CSV 数据备份导入导出
milestone: M5
priority: P1
status: READY
zone: "ZONE-UI-DASHBOARD, ZONE-STORAGE-BUS"
depends_on: [REQ-005, REQ-007]
context_docs:
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/standards/02-directory-structure.md
  - docs/standards/03-coding-standards.md
  - docs/standards/04-ui-design-system.md
  - docs/knowledge/01-product-vision-and-glossary.md
  - docs/knowledge/04-data-model-and-storage.md
created_at: 2026-12-09
updated_at: 2026-12-09
---

# REQ-008：实现个性化阅读设置、站点黑白名单完整管理与本地 JSON/CSV 数据备份导入导出

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-008-settings-and-data-backup.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）
- **背景**：作为一款纯本地 Local-First 架构的长期个人能力训练工具，用户需要能够精细调整符合自身阅读习惯的参数（如个人初始基线速度、每日目标、高亮尺宽度/遮罩度、排版净化行高、Pacer 默认提速梯度），集中管理所有白名单与黑名单网站规则，并且拥有 **100% 可靠的本地数据全量备份导入/导出与表格导出能力**，防止重装系统或更换电脑时丢失宝贵的长期训练数据。
- **目标**：实现 `src/storage/backup-service.ts`（含 `zod` 严格备份文件校验、增量合并/全量覆盖导入、UTF-8 BOM CSV 报表导出）与全屏看板中的 **`SettingsAndBackupTab.tsx`** 完整设置中心，完成 `v1.0.0` 产品交付闭环。

---

## 2. 范围边界（Scope）
### 2.1 本期包含（In-Scope）
1. **个性化阅读与界面偏好设置面板（`PreferencesSection.tsx`）**：
   - **外观与 HUD**：主题模式（`清爽浅色 / 护眼暖纸 / 静谧深色 / 跟随系统`）、默认触发模式（`智能自动识别文章 / 仅手动开启`）、自动识别最低字数阈值（`150 ~ 1000 字`）、是否显示顶部 3px 进度条、HUD 默认停靠角落、读完自动弹出理解度自评开关。
   - **阅读能力与训练目标**：每日专注阅读目标分钟数（`10 ~ 240 分钟`）、个人基线阅读速度 `baselineWpm`（支持手动校准及开关“根据近期阅读自动平滑更新基线”）、Pacer 配速训练默认提速幅度（`-10% ~ +30%`，默认 `+8%`）与自动平滑滚屏开关。
   - **视觉减负默认参数**：Reading Ruler 高亮尺默认高度（`24~96px`）与遮罩浓度（`0%~35%`）、排版净化模式默认行高（`1.5~2.2`）与字间距（`0~0.08em`），提供一段实时排版预览示例文本方便用户边调边看效果！
2. **网站黑白名单规则管理中心（`SiteRulesSection.tsx`）**：
   - 分类展示所有 `FORCE_ALLOW`（白名单）与 `BLOCK`（黑名单）规则，支持搜索、新增自定义域名/路径通配符（如 `*.readthedocs.io`、`internal.company.com/*`）、备注说明编辑与一键删除。
3. **本地数据备份与报表导出服务（`src/storage/backup-service.ts` + `DataBackupSection.tsx`）**：
   - **导出全量 JSON 备份**：严格按 `KB-04` 第 3 节 `FocusReaderBackupPayloadV1` 格式导出包含 `userSettings`、`siteRules`、`sessions`、`attentionSlices`、`diagnosticEvents`、`dailyStats` 的 `.json` 文件（文件名：`focus-reader-backup-YYYY-MM-DD.json`）。
   - **导入 JSON 备份还原**：
     - 使用 `zod` 对上传 JSON 进行完整性与字段类型强校验（损坏或非本应用文件给出清晰中文错误提示，绝不写入半截脏数据）。
     - 导入前展示备份文件摘要预览（导出时间、包含会话篇数、日期跨度），让用户选择 **「增量合并（推荐，按会话 ID 去重并自动重算每日统计）」** 或 **「全量覆盖（清空当前本地数据后恢复备份，需二次确认）」**，整个写入过程包裹在 Dexie `db.transaction('rw', ...)` 原子事务中。
   - **导出 CSV 分析报表**：支持一键导出「阅读会话明细表（`.csv`）」与「每日训练趋势汇总表（`.csv`）」，前置 `\uFEFF` UTF-8 BOM 头确保 Excel 直接双击打开中文零乱码。
   - **危险操作区**：提供带二次确认弹窗的「清空全部历史阅读记录」与「恢复默认设置」功能。

---

## 3. 技术契约与接口设计（Technical & Data Contracts）

```typescript
// src/storage/backup-service.ts
export interface BackupPreviewSummary {
  exportedAt: string;
  sessionCount: number;
  dateRange: { from: string | null; to: string | null };
  siteRuleCount: number;
}

export async function exportFullBackupJson(): Promise<FocusReaderBackupPayloadV1>;
export function parseAndValidateBackupJson(rawJson: string): {
  payload: FocusReaderBackupPayloadV1;
  summary: BackupPreviewSummary;
};
export async function importBackupPayload(
  payload: FocusReaderBackupPayloadV1,
  mode: 'MERGE' | 'REPLACE',
): Promise<{ importedSessions: number; skippedDuplicates: number }>;
export async function exportSessionsCsv(): Promise<string>;
export async function exportDailyStatsCsv(): Promise<string>;
```

---

## 4. 拟新增 / 修改文件清单（Target File Changes）
| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 新增 | `src/storage/backup-service.ts` | JSON 备份导出、`zod` Schema 校验、原子事务合并/覆盖导入、CSV 生成器 |
| 新增 | `src/ui/dashboard/settings/SettingsAndBackupTab.tsx` | 设置中心主容器 |
| 新增 | `src/ui/dashboard/settings/PreferencesSection.tsx` | 阅读基线、HUD、高亮尺与排版净化实时预览设置表单 |
| 新增 | `src/ui/dashboard/settings/SiteRulesSection.tsx` | 站点黑白名单搜索、新增、删除表格组件 |
| 新增 | `src/ui/dashboard/settings/DataBackupSection.tsx` | 本地数据统计体量展示、JSON 导入导出弹窗、CSV 下载与清空重置控件 |
| 修改 | `entrypoints/dashboard/App.tsx` | 挂载第四个一级页签 `设置与数据备份`，支持从 Popup 设置图标直跳 `?tab=settings` |
| 新增测试 | `tests/storage/backup-service.test.ts` | 测试导出后再 MERGE 幂等去重、REPLACE 全量替换、非法 JSON 拦截还原回滚、CSV BOM 与转义 |

---

## 5. 边界条件与异常兜底（Edge Cases & Error Handling）
1. **CSV 特殊字符转义**：文章标题若包含英文逗号 `,`、双引号 `"` 或换行符，必须严格按 RFC 4180 标准用双引号包裹并将内部双引号转义为 `""`，防止导出的 CSV 列错位。
2. **导入原子性与去重**：在 `MERGE` 模式下，若同一 `session.id` 本地已存在，保留 `endedAt` 更新（或有效时长更长）的版本，不重复插入其关联的 `attentionSlices` 与 `diagnosticEvents`（先按目标覆盖 `sessionId` 清理旧子切片再写入新切片），最后调用 `rebuildAllDailyStats()` 一次性重算所有涉及日期的 `DailyStat`，保证总账 100% 严丝合缝。

---

## 6. 验收标准清单（Acceptance Criteria）
- [ ] **AC-1（设置实时同步）**：修改主题、基线 WPM、高亮尺高度或排版净化行高后，通过 `chrome.storage.onChanged` 在已打开的文章页 HUD 与看板立即响应生效，并提供恢复默认值按钮。
- [ ] **AC-2（站点规则管理）**：支持按域名与通配路径新增、编辑、删除白名单与黑名单规则，非法空白输入有校验拦截。
- [ ] **AC-3（备份导入导出零损幂等）**：单测验证导出 JSON 后执行 `MERGE` 导入 0 重复污染、执行 `REPLACE` 100% 精确还原、传入畸形 JSON 被 `zod` 安全拦截且不破坏原库数据；CSV 包含 `\uFEFF` BOM 头且特殊标题转义正确。
- [ ] **AC-4（全工程收官门禁）**：`pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全部 0 错误通过。

---

## 7. Agent 交付收口检查单（Delivery & Writeback Checklist）
- [ ] 已核对 `FocusReaderBackupPayloadV1` 与 `docs/knowledge/04-data-model-and-storage.md` 完全一致。
- [ ] 已在 `docs/knowledge/dev-logs/REQ-008-dev-log.md` 写入本次开发交接日志。
- [ ] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 中对应状态更新为 `DONE`。
- [ ] 已按 `docs/standards/01-git-workflow.md` 使用独立 `git worktree`（未在主仓库根目录切换分支）完成规范提交（携带 `[REQ-008]`），变基追平最新 `main` 后通过 `--no-ff` 合并进主仓库 `main`、推送 `origin main` 并清理临时 worktree 与分支。
