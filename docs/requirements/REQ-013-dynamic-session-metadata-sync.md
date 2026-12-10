---
req_id: REQ-013
title: "实现动态内容元数据心跳同步、持久化更新与内容模式标识"
milestone: M7
priority: P0
status: READY
zone: ZONE-CONTRACT + ZONE-STORAGE-BUS
depends_on: [REQ-012]
context_docs:
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/knowledge/02-system-architecture.md
  - docs/knowledge/04-data-model-and-storage.md
  - docs/standards/02-directory-structure.md
  - docs/standards/03-coding-standards.md
created_at: 2026-12-10
updated_at: 2026-12-10
---

# REQ-013：实现动态内容元数据心跳同步、持久化更新与内容模式标识

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-013-dynamic-session-metadata-sync.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）

- **解决什么问题**：
  `REQ-012` 让页面端（Content Script）能够实时感知 AI 对话与动态页面的字数增长，但当前跨端通信协议与 IndexedDB 落库层（`src/types/messaging.ts`、`src/messaging/tracking-handlers.ts`）仅在 `SESSION_START` 写入一次 `totalWords`、`cjkCharCount`、`latinWordCount`、`estimatedDurationMs` 与 `title`。后续 `SESSION_HEARTBEAT` / `SESSION_END` 无法同步增长后的总字数，导致：
  1. 看板与历史记录里保存的 `totalWords` 永远停留在第一轮对话的初始字数，出现 `readWords > totalWords` 的数据不一致；
  2. AI 对话页（如 Gemini）初始标题常为泛称（如 `Google Gemini`），第一轮生成后才更新为具体对话标题，当前不会同步更新已落库的 `title`；
  3. 上层 HUD / Popup / 看板无法区分某次会话是「静态长文」还是「动态增容对话」，无法做针对性交互优化。

- **本需求交付后的核心效果**：
  打通「Content Script 动态增容 -> 心跳增量元数据上报 -> Background 原子安全更新 IndexedDB -> 备份/导出完整兼容」的数据闭环，确保动态会话的总字数、预估耗时、标题与动态模式标识在全端严格一致。

---

## 2. 范围边界（Scope）

### 2.1 本期包含（In-Scope）
- **共享类型契约扩展（向后兼容）**（`src/types/domain.ts`、`src/types/storage.ts`、`src/types/messaging.ts`）：
  - `ContentMode = 'STATIC' | 'DYNAMIC'`；
  - `LiveSessionSnapshot` 新增字段：`contentMode: ContentMode`、`dynamicWordDelta: number`（最近一次动态增容字数或相对初始字数的净增量，供 HUD 提示）；
  - `ReadingSession` 新增可选兼容字段 `contentMode?: ContentMode`（历史旧数据缺省视为 `'STATIC'`，无需破坏性迁移 Dexie v1 主索引）；
  - `SessionHeartbeatPayload` 新增可选字段 `articleMeta?: DynamicArticleMeta`（包含 `title`、`totalWords`、`cjkCharCount`、`latinWordCount`、`estimatedDurationMs`、`contentMode`）。
- **Content Script 心跳附带最新正文元数据**（`src/core/tracker/session-controller.ts`）：
  - 当会话发生动态正文增容（`syncArticle`）或 `document.title` 变更时，在下次 `SESSION_HEARTBEAT` / `SESSION_END` 中附带最新 `articleMeta`；
  - `startPayload` 同步保持最新元数据，确保 Worker 休眠重启恢复会话时直接拿到最新总字数。
- **Background 安全更新与单调防乱序保护**（`src/messaging/tracking-handlers.ts`）：
  - 校验 `payload.articleMeta` 字段合法性（全部非负有限数字、合法 `contentMode`）；
  - 在 `withSessionWrite` 锁内合并 `articleMeta` 到已落库 `ReadingSession`：
    - `totalWords`、`cjkCharCount`、`latinWordCount` 采用单调保护（`Math.max(existing, incoming)`），防止异步乱序到达的旧心跳把总字数写回小值；
    - `estimatedDurationMs` 按最新 `totalWords` 与会话基线重算；
    - `title` 当 `incoming.title.trim()` 非空且变化时更新；
    - `contentMode` 一旦升级为 `'DYNAMIC'` 不再降级回 `'STATIC'`；
    - `progressRatio` 基于更新后的 `totalWords` 钳位在 `[0, 1]`。
- **备份导入导出 Schema 兼容**（`src/storage/backup-schema.ts`、`src/storage/backup-service.ts`）：
  - Zod Schema 允许可选的 `contentMode?: 'STATIC' | 'DYNAMIC'`，保证旧版备份文件 100% 兼容导入，新版导出保留该字段。

### 2.2 本期不包含（Out-of-Scope）
- HUD、Popup、看板 UI 展示改动（归属 `REQ-014`）。
- 新增 Dexie 复合索引或升级数据库大版本号（`contentMode` 无需新建索引即可在内存与详情中消费）。

---

## 3. 核心功能与交互规格（Functional & UI Specifications）

1. **向后兼容铁律**：
   - 所有历史已存在的 IndexedDB `sessions` 记录及旧版 JSON 备份文件均不含 `contentMode` 字段，读取与导入时不得报错，默认按 `'STATIC'` 处理。
2. **心跳载荷轻量化**：
   - 仅当 `articleMeta` 相对上次已确认心跳发生变化时（或首次随 `sessionStart` 恢复时）才携带 `articleMeta`，避免静态文章每 5 秒重复发送冗余标题与字数字段。
3. **日汇总统计（`DailyStat`）一致性**：
   - 当动态会话在结算或更新期间 `totalWords` / `readWords` 增长时，`recomputeDailyStat` 仍准确汇总最新 `readWords`、`focusedMs` 与 `effectiveWpm`，不出现重复累加。

---

## 4. 技术契约与接口设计（Technical & Data Contracts）

```ts
// src/types/domain.ts
export type ContentMode = 'STATIC' | 'DYNAMIC';

// src/types/messaging.ts
export interface DynamicArticleMeta {
  title: string;
  totalWords: number;
  cjkCharCount: number;
  latinWordCount: number;
  estimatedDurationMs: number;
  contentMode: ContentMode;
}

export interface SessionHeartbeatPayload {
  // ...既有字段
  articleMeta?: DynamicArticleMeta;
}
```

---

## 5. 拟新增 / 修改文件清单（Target File Changes）

| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 修改 | `src/types/domain.ts` | 新增 `ContentMode`，扩展 `LiveSessionSnapshot` |
| 修改 | `src/types/storage.ts` | `ReadingSession` 新增可选 `contentMode?: ContentMode` |
| 修改 | `src/types/messaging.ts` | 新增 `DynamicArticleMeta`，扩展 `SessionHeartbeatPayload` |
| 修改 | `src/core/tracker/session-controller.ts` | 维护 `contentMode` 与 `dynamicWordDelta`，在变动时随心跳携带 `articleMeta` |
| 修改 | `src/messaging/tracking-handlers.ts` | 校验并原子合并 `articleMeta`（单调保护 `totalWords`、更新 `title` 与 `contentMode`） |
| 修改 | `src/storage/backup-schema.ts` | 兼容可选 `contentMode` 字段校验 |
| 新增/修改测试 | `tests/storage/tracking.test.ts` | 补充心跳更新动态总字数、标题、防乱序回退与 `contentMode` 升级用例 |
| 新增/修改测试 | `tests/storage/backup-service.test.ts` | 补充含/不含 `contentMode` 备份导入导出兼容用例 |

---

## 6. 边界条件与异常兜底（Edge Cases & Error Handling）

1. **乱序心跳防回退**：心跳 A（`totalWords: 1500`）先落库，延迟的心跳 B（`totalWords: 500`）后到达时，`totalWords` 必须维持 `1500`，不得倒退。
2. **非法 `articleMeta` 防御**：若收到 `NaN`、负数或非法枚举值，`isHeartbeat` 必须拒绝该畸形消息并返回结构化错误，不破坏既有会话数据。
3. **标题更新边界**：若新标题为空字符串，保留原有有效标题，不覆盖为空。

---

## 7. 验收标准清单（Acceptance Criteria）

- [ ] **AC-1（动态心跳落库）**：会话初始 `totalWords = 500`，后续心跳携带 `articleMeta`（`totalWords = 1800`、`contentMode = 'DYNAMIC'`、新标题）后，IndexedDB 中该会话记录同步更新为 `1800`、`DYNAMIC` 与新标题。
- [ ] **AC-2（乱序保护）**：先收到 `1800` 再收到 `900` 的乱序心跳，库内 `totalWords` 仍保持 `1800`，`contentMode` 保持 `'DYNAMIC'`。
- [ ] **AC-3（备份兼容）**：导入不含 `contentMode` 的旧版 V1 JSON 备份成功；导出含 `contentMode: 'DYNAMIC'` 的会话再导入后字段完整保留。
- [ ] **AC-4（工程门禁）**：`pnpm version:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全部 0 错误通过。

---

## 8. Agent 交付收口检查单（Delivery & Writeback Checklist）

- [ ] 已同步更新 `docs/knowledge/02-system-architecture.md`、`docs/knowledge/04-data-model-and-storage.md` 与 `docs/knowledge/00-AI-CHEATSHEET.md`。
- [ ] 已在 `docs/knowledge/dev-logs/REQ-013-dev-log.md` 写入带标准 YAML `exported_entrypoints` 头部的交接日志。
- [ ] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 状态更新为 `DONE`。
- [ ] 已按 `docs/standards/07-versioning-and-release.md` 在隔离 Worktree 内提交并运行 `pnpm version:suggest`，向用户呈报「合入 `main` 与版本号确认单」，仅在获批后合入 `main` 并清理 Worktree。
