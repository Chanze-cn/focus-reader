---
req_id: REQ-XXX
title: "[简明动宾短语描述本需求，例如：实现页面内轻量阅读进度条 HUD]"
milestone: M1           # M1 | M2 | M3 | M4 | M5
priority: P0            # P0 (核心必做) | P1 (重要增强) | P2 (体验优化)
status: DRAFT           # DRAFT | READY | IN_PROGRESS | BLOCKED | DONE
zone: ZONE-XXX          # 对应 docs/knowledge/05-multi-agent-topology.md 的模块写锁分区
depends_on: []          # 前置必须处于 DONE 的需求 ID 列表，例如 [REQ-001, REQ-002]
context_docs:           # Agent 开发前按三级渐进协议必读的文档路径
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/standards/02-directory-structure.md
  - docs/standards/03-coding-standards.md
  - docs/standards/04-ui-design-system.md
created_at: YYYY-MM-DD
updated_at: YYYY-MM-DD
---

# REQ-XXX：[需求标题]

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-XXX-<slug>.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）
- **解决什么问题**：说明用户场景或工程前置诉求。
- **本需求交付后的核心效果**：用 1~3 句话定义清晰的完成态价值。

---

## 2. 范围边界（Scope）
### 2.1 本期包含（In-Scope）
- 明确列举本次必须实现的功能点。

### 2.2 本期不包含（Out-of-Scope）
- 明确列举推迟到后续 `REQ` 的内容，防止 Agent 过度发散越界开发。

---

## 3. 核心功能与交互规格（Functional & UI Specifications）
按子模块详细描述业务逻辑、触发条件、状态流转与 UI 视觉交互要求（涉及界面时明确引用 `docs/standards/04-ui-design-system.md` 中的 Token 与布局约束）。

---

## 4. 技术契约与接口设计（Technical & Data Contracts）
- 列出关键模块导出的 TypeScript 函数签名、类接口、组件 Props、消息通信协议或数据库读写方法（必须与 `docs/knowledge/` 保持一致）。

---

## 5. 拟新增 / 修改文件清单（Target File Changes）
| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 新增 | `src/core/...` | ... |
| 修改 | `entrypoints/...` | ... |
| 新增测试 | `tests/core/...` | ... |

---

## 6. 边界条件与异常兜底（Edge Cases & Error Handling）
- 列举需要特别处理的边界场景（如空数据、极端数值、SPA 切页、DOM 缺失、MV3 Worker 重启等）及期望兜底行为。

---

## 7. 验收标准清单（Acceptance Criteria）
> Agent 完成开发后必须逐项实测核验，通过后勾选 `[x]`：

- [ ] **AC-1（功能）**：...
- [ ] **AC-2（交互/UI）**：...
- [ ] **AC-3（自动化测试）**：新增对应单元测试且覆盖核心正常/边界分支，`pnpm test` 100% 通过。
- [ ] **AC-4（工程门禁）**：`pnpm typecheck`、`pnpm lint`、`pnpm build` 均 0 错误通过。

---

## 8. Agent 交付收口检查单（Delivery & Writeback Checklist）
- [ ] 已核对代码中的数据结构与 `docs/knowledge/` 及 `00-AI-CHEATSHEET.md` 完全一致（如有新增契约/路径已同步更新知识库与速查表）。
- [ ] 已在 `docs/knowledge/dev-logs/REQ-XXX-dev-log.md` 写入带标准 YAML `exported_entrypoints` 头部的交接日志。
- [ ] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 中对应状态更新为 `DONE`（多 Agent 并行子任务模式下由主控/Librarian 统一更新总表）。
- [ ] 已按 `docs/standards/01-git-workflow.md` 使用独立 `git worktree`（未在主仓库根目录切换分支）完成规范提交（携带 `[REQ-XXX]`），变基追平最新 `main` 后通过 `--no-ff` 合并进主仓库 `main`、推送 `origin main` 并清理临时 worktree 与分支。
