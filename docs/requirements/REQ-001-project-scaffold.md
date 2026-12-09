---
req_id: REQ-001
title: 初始化 WXT + React 工程脚手架、设计系统 Token、本地存储层与跨端消息总线
milestone: M1
priority: P0
status: READY
zone: "ZONE-CONTRACT, ZONE-STORAGE-BUS"
depends_on: []
context_docs:
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/standards/01-git-workflow.md
  - docs/standards/02-directory-structure.md
  - docs/standards/03-coding-standards.md
  - docs/standards/04-ui-design-system.md
  - docs/knowledge/01-product-vision-and-glossary.md
  - docs/knowledge/02-system-architecture.md
  - docs/knowledge/04-data-model-and-storage.md
created_at: 2026-12-09
updated_at: 2026-12-09
---

# REQ-001：初始化 WXT + React 工程脚手架、设计系统 Token、本地存储层与跨端消息总线

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-001-project-scaffold.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）
- **背景**：项目已完成全部架构规范、UI 设计系统与知识库建模，需要搭建稳固、严格遵循目录与类型规范的工程底座。
- **目标**：使用 `pnpm` 初始化 `WXT + React 19 + TypeScript (Strict) + Tailwind CSS + Dexie.js + Vitest` 完整工程；一次性将全局领域类型（`src/types/*`）、IndexedDB Schema v1 与仓储接口骨架（`src/storage/*`）、`chrome.storage` 用户配置管理、跨端强类型消息总线（`src/messaging/*`）、清爽风 UI Token 与基础原子组件、以及四端入口（`background` / `content` / `popup` / `dashboard`）打通并跑通自动化测试与 MV3 生产构建。

---

## 2. 范围边界（Scope）
### 2.1 本期包含（In-Scope）
1. `package.json`、`wxt.config.ts`、`tsconfig.json`、`vitest.config.ts`、`eslint.config.js`、`.prettierrc` 完整配置及标准脚本（`dev`, `build`, `zip`, `typecheck`, `lint`, `test`）。
2. 生成简洁清爽的薄荷青主题插件矢量/PNG 图标（`public/icon/16.png, 32.png, 48.png, 128.png`）。
3. 严格对齐 `KB-01 / KB-02 / KB-04` 编写 `src/types/domain.ts`、`src/types/storage.ts`、`src/types/messaging.ts`。
4. 实现 `src/storage/db.ts`（Dexie `FocusReaderDB` v1 四张表）及 `session-repo.ts`、`stats-repo.ts` 基础 CRUD 与按日重算逻辑；实现 `src/storage/settings-store.ts`（含 `DEFAULT_USER_SETTINGS` 与 `chrome.storage.local` 读写/订阅封装）。
5. 实现 `src/messaging/bus.ts` 与 `handlers.ts` 强类型消息收发基础框架（含 `PING` / `OPEN_DASHBOARD` / `GET_TODAY_SUMMARY` 基础路由）。
6. 实现 `src/ui/styles/tokens.css`、`tailwind.css`、`shadow-ui.css`（完整落地 `STD-04` 的 Light / Warm-Paper / Dark 三套色彩 Token 与 `tabular-nums` 工具类）及基础原子组件（`Button`, `Card`, `Switch`, `Badge`, `ProgressBar`）。
7. 四端入口最小闭环：
   - `entrypoints/background.ts` 注册消息路由；
   - `entrypoints/content.tsx` 验证 `createShadowRootUi` 正常挂载（默认空态不打扰页面）；
   - `entrypoints/popup/` 展示清爽品牌顶栏与“打开全屏数据看板”按钮；
   - `entrypoints/dashboard/` 搭建清爽导航骨架页并能成功调用 `OPEN_DASHBOARD` 从 Popup 打开。

### 2.2 本期不包含（Out-of-Scope）
- 具体文章正文检测与字数统计算法（由 `REQ-002` 实现）。
- 注意力四态状态机与滚动/视口信号采集（由 `REQ-003` 实现）。
- 完整页面 HUD 交互、辅助阅读工具与复杂看板图表（由 `REQ-004 ~ REQ-007` 实现）。

---

## 3. 核心功能与交互规格（Functional & UI Specifications）
1. **标准 npm 脚本约定（`package.json`）**：
   - `pnpm dev`：启动 WXT 开发构建
   - `pnpm build`：产出 `.output/chrome-mv3` 生产包
   - `pnpm typecheck`：运行 `wxt prepare && tsc --noEmit`
   - `pnpm lint`：运行 ESLint 检查 `src/`、`entrypoints/`、`tests/`
   - `pnpm test`：运行 `vitest run`
2. **设计系统落地要求**：
   - 严格使用 `docs/standards/04-ui-design-system.md` 第 2 节定义的全部 `--fr-*` CSS 变量。
   - Popup 宽度固定 `360px`，使用清爽 `#F8FAFC` 背景、`#FFFFFF` 卡片与 `1px solid #E2E8F0` 边框，点击“打开数据看板”按钮可打开或聚焦 `dashboard.html` 标签页。
   - Dashboard 页面支持切换并预览 `light` / `warm-paper` / `dark` 主题属性（`data-theme`）。

---

## 4. 技术契约与接口设计（Technical & Data Contracts）
1. **`src/storage/db.ts`**：必须 100% 匹配 `docs/knowledge/04-data-model-and-storage.md` 第 1 节定义的 4 张表名、主键及复合索引：
   - `sessions: 'id, url, domain, status, startedAt, dateKey, isPacerUsed'`
   - `attentionSlices: '++id, sessionId, [sessionId+startOffsetMs], state'`
   - `diagnosticEvents: '++id, sessionId, type, [sessionId+type]'`
   - `dailyStats: 'dateKey'`
2. **`src/storage/settings-store.ts`**：
   - 导出 `getSettings(): Promise<UserSettings>`、`updateSettings(patch: Partial<UserSettings>): Promise<UserSettings>`、`subscribeSettings(cb: (s: UserSettings) => void): () => void`。
   - 导出 `getSiteRules(): Promise<SiteRule[]>`、`upsertSiteRule(rule: SiteRule): Promise<void>`、`removeSiteRule(id: string): Promise<void>`。
3. **`src/messaging/bus.ts`**：
   - 导出 `sendToBackground<K extends BgMessageType>(msg: BgRequest<K>): Promise<MessageResult<BgResponse<K>>>`
   - 导出 `sendToTab<K extends TabMessageType>(tabId: number, msg: TabRequest<K>): Promise<MessageResult<TabResponse<K>>>`

---

## 5. 拟新增 / 修改文件清单（Target File Changes）
| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 新增 | `package.json`, `wxt.config.ts`, `tsconfig.json`, `vitest.config.ts`, `eslint.config.js`, `.prettierrc` | 工程配置与质量门禁脚本 |
| 新增 | `public/icon/*` | 清爽薄荷青插件多尺寸图标 |
| 新增 | `src/types/domain.ts`, `src/types/storage.ts`, `src/types/messaging.ts` | 全局单一事实源 TypeScript 类型定义 |
| 新增 | `src/utils/cn.ts`, `src/utils/logger.ts`, `src/utils/date.ts`, `src/utils/url.ts` | 通用基础工具库 |
| 新增 | `src/storage/db.ts`, `src/storage/repositories/session-repo.ts`, `src/storage/repositories/stats-repo.ts`, `src/storage/settings-store.ts` | 本地 IndexedDB 与配置持久化层 |
| 新增 | `src/messaging/bus.ts`, `src/messaging/handlers.ts` | MV3 跨端强类型通信层 |
| 新增 | `src/ui/styles/tokens.css`, `tailwind.css`, `shadow-ui.css` & `src/ui/primitives/*` | 清爽设计系统样式与基础 UI 原子组件 |
| 新增 | `entrypoints/background.ts`, `entrypoints/content.tsx`, `entrypoints/popup/*`, `entrypoints/dashboard/*` | WXT 四端入口最小可运行骨架 |
| 新增测试 | `tests/setup.ts`, `tests/storage/session-repo.test.ts`, `tests/storage/settings-store.test.ts`, `tests/utils/url.test.ts` | 存储层与工具函数单元测试（集成 `fake-indexeddb`） |

---

## 6. 边界条件与异常兜底（Edge Cases & Error Handling）
1. **无 `chrome.storage` 测试环境兼容**：在 Vitest 测试环境或普通网页独立预览 UI 时，`tests/setup.ts` 需提供完整的内存版 `chrome.storage.local` 与 `chrome.runtime` Mock。
2. **`OPEN_DASHBOARD` 防重复开多标签页**：调用 `OPEN_DASHBOARD` 时先通过 `chrome.tabs.query` 查找是否已有打开的 `dashboard.html` 标签页；若已存在则激活该 Tab 并更新路由参数，避免重复打开十几个看板标签页。
3. **URL 规范化（`normalizeArticleUrl`）**：自动剥离 `utm_*`, `spm`, `from`, `fbclid`, `gclid` 等营销追踪参数及页内 `#hash`，确保同一篇文章刷新或带分享参数打开时 URL 标识稳定一致。

---

## 7. 验收标准清单（Acceptance Criteria）
- [ ] **AC-1（目录与类型对齐）**：所有目录结构与命名严格符合 `STD-02`，`src/types/*` 与 `KB-01 ~ KB-04` 字段零偏差。
- [ ] **AC-2（存储层单测）**：基于 `fake-indexeddb` 验证 `session-repo` 的创建、切片游程追加、`dailyStats` 按日汇总计算，以及 `settings-store` 默认值合并与更新测试全部通过。
- [ ] **AC-3（UI 骨架与跨端跳转）**：构建出的 `.output/chrome-mv3` 包含完整的 `manifest.json`、Popup、Dashboard、Background 与 Content Script；设计 Token 包含浅色、暖纸色、深色三套清爽主题。
- [ ] **AC-4（工程门禁）**：`pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build` 全部 0 错误通过。

---

## 8. Agent 交付收口检查单（Delivery & Writeback Checklist）
- [ ] 已核对代码中的数据结构与 `docs/knowledge/04-data-model-and-storage.md` 完全一致。
- [ ] 已在 `docs/knowledge/dev-logs/REQ-001-dev-log.md` 写入本次开发交接日志。
- [ ] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 中对应状态更新为 `DONE`。
- [ ] 已按 `docs/standards/01-git-workflow.md` 完成规范化 Git Commit（携带 `[REQ-001]`）。
