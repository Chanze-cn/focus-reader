---
doc_id: KB-05
title: 面向 AI 与多 Agent 协同的知识检索、模块写锁与并行编排规范
status: ACTIVE
last_updated: 2026-12-10
ai_consumption_tier: L1-ORCHESTRATION
related_reqs: [REQ-001, REQ-002, REQ-003, REQ-004, REQ-005, REQ-006, REQ-007, REQ-008, REQ-009, REQ-010, REQ-011, REQ-012, REQ-013, REQ-014]
---

# 05. 面向 AI 与多 Agent 协同的编排规范（AI-Native & Multi-Agent Topology）

<!-- @ai-anchor: multi-agent-topology -->

本文档专为 **多 Agent 协同开发（Multi-Agent Orchestration / Subagents / Swarm）** 设计，解决多智能体并发工作时的三大核心痛点：**上下文窗口浪费**、**共享文件改写冲突（Merge Collisions）** 与 **跨 Agent 上下文失忆**。

---

## 1. AI 渐进式三级上下文加载协议（3-Tier Progressive Context Loading）

为最大化 Agent 注意力集中度并节省 Token，严禁任何 Agent 一上来无差别遍历读取 `docs/` 下全部 30+ 文件，必须按以下三级漏斗按需装载：

```mermaid
flowchart LR
    L0["Tier L0 (全局必读锚点 ~2k tokens)\n1. AGENTS.md\n2. docs/knowledge/00-AI-CHEATSHEET.md"] --> L1["Tier L1 (任务精准路由 ~3k tokens)\n目标 REQ-xxx.md 及其 context_docs\n或 00-AI-CHEATSHEET 第 7 节映射文档"]
    L1 --> L2["Tier L2 (按需深潜 On-Demand)\ndocs/knowledge/adr/ADR-*.md\ndocs/knowledge/dev-logs/REQ-*-dev-log.md"]
```

| 层级 | 包含文档 | 何时读取 | 设计目标 |
| :--- | :--- | :--- | :--- |
| **Tier L0** | `AGENTS.md` + `docs/knowledge/00-AI-CHEATSHEET.md` | **每次会话启动必读** | 10 秒内掌握命令、8 大架构铁律、核心公式阈值、表结构、Token 与代码路径字典 |
| **Tier L1** | 当前执行的 `REQ-xxx-*.md` + 关联的 `KB-0X` / `STD-0X` | 准备动手写某模块代码或审查前 | 获取该模块完整的 TypeScript 接口契约、边界条件与 AC 验收项 |
| **Tier L2** | `docs/knowledge/adr/*` + 上游 `dev-logs/REQ-*-dev-log.md` | 需要复用上游刚导出的类/Hook，或疑惑为何某架构这样设计时 | 获取上游交接细节（Handoff Notes）与历史技术选型脉络 |

---

## 2. 多 Agent 四大标准角色与权限矩阵（Role & Permission Matrix）

当采用多 Agent 协作时（对应提示词模板见 [`docs/prompts/02-multi-agent-subtask-templates.md`](../prompts/02-multi-agent-subtask-templates.md)），各角色对代码库的文件写权限严格隔离：

| 角色名称 | 标准提示词模板 | `src/types/*` (共享契约区) | `src/*` & `entrypoints/*` & `tests/*` | `dev-logs/REQ-xxx.md` | `REQ-INDEX.md` & `00-AI-CHEATSHEET.md` |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Orchestrator（主控编排官）** | `#CMD-MULTI-AGENT-WAVE` | 审批/协调变更 | 仅负责分支合并冲突消解 | 只读汇总 | **读写（最终状态收口）** |
| **Architect（规划架构师）** | `#TPL-ARCHITECT` | 只读（仅在文档提草案） | **禁止写入** | 只读 | 只读（可起草新 `REQ-xxx`） |
| **Builder（模块实现工）** | `#TPL-BUILDER` | **并行期只读冻结** | **仅限分配的独占 Zone 可写** | **读写（写本 REQ 日志）** | **并行期只读（禁改总表防冲突）** |
| **Verifier（独立验收官）** | `#TPL-VERIFIER` | 只读 | **只读（仅运行测试与构建检查）** | 只读 | 只读 |
| **Librarian（知识维护官）** | `#TPL-LIBRARIAN` / `#TPL-DRIFT-AUDIT` | 只读核对 | **禁止写入** | 只读核对 | **读写（同步总表与速查表）** |

> **单 Agent 模式说明**：若用户仅启动了 **1 个全栈 Agent** 串行执行 `#CMD-AUTO-NEXT` 或 `#CMD-SINGLE-REQ`，该 Agent 按顺序依次扮演 `Builder -> Verifier（自检）-> Librarian（回写）` 三个阶段即可。

---

## 3. 模块归属分区与并行波次写锁地图（Ownership Zones & Parallel Waves）

### 3.1 七大代码归属分区（Module Ownership Zones）

| 分区代号 | 管辖目录与文件路径 | 并行写锁规则 |
| :--- | :--- | :--- |
| **`ZONE-CONTRACT`** | `package.json`, `wxt.config.ts`, `tsconfig.json`, `src/types/**`, `src/ui/styles/tokens.css`, `src/ui/primitives/**` | **共享基建契约区**：在 `REQ-001` 一次性建好。后续处于并行开发波次时**全局冻结只读**；若某 Builder 必须新增公共类型，须报请 Orchestrator 先在主干提交契约补丁后再拉取。 |
| **`ZONE-DETECTOR`** | `src/core/detector/**`, `src/core/site-rules/**`, `tests/core/detector/**`, `tests/core/site-rules/**` | 归属 `REQ-002` 独占写。 |
| **`ZONE-TRACKER`** | `src/core/tracker/**`, `tests/core/tracker/**` | 归属 `REQ-003` 独占写（`REQ-006` 仅追加 `isPacerUsed` 字段接入）。 |
| **`ZONE-STORAGE-BUS`** | `src/storage/**`, `src/messaging/**`, `entrypoints/background.ts`, `tests/storage/**` | `REQ-001` 建底座，`REQ-003` 接心跳路由，`REQ-008` 独占写 `backup-service.ts`。 |
| **`ZONE-UI-INPAGE`** | `src/ui/hud/**`, `src/ui/assist/**`, `src/core/pacer/**`, `entrypoints/content.tsx`, `tests/ui/{hud,assist}/**`, `tests/core/pacer/**` | 页面注入专属区：归属 `REQ-004` -> `REQ-006` 串行推进（避免两个 Agent 同时改 `content.tsx`）。 |
| **`ZONE-UI-POPUP`** | `src/ui/popup/**`, `src/hooks/use-popup-controller.ts`, `entrypoints/popup/**`, `tests/ui/popup/**` | Popup 专属区：归属 `REQ-005` 独占写。 |
| **`ZONE-UI-DASHBOARD`** | `src/ui/dashboard/**`, `src/core/analytics/**`, `entrypoints/dashboard/**`, `tests/ui/dashboard/**`, `tests/core/analytics/**` | 全屏看板专属区：归属 `REQ-007` -> `REQ-008` 推进。 |

### 3.2 六大执行波次（Execution Waves — 支持 Wave 4 三路零冲突并行 + Wave 6 品质加固！）

```mermaid
flowchart TD
    W1["Wave 1 (单 Agent 基建)\nREQ-001 [ZONE-CONTRACT + ZONE-STORAGE-BUS]"] --> W2["Wave 2 (单 Agent 算法)\nREQ-002 [ZONE-DETECTOR]"]
    W2 --> W3["Wave 3 (单 Agent 核心追踪)\nREQ-003 [ZONE-TRACKER + ZONE-STORAGE-BUS]"]
    W3 --> W4A["Wave 4-A (并行 Worker 1: branch/worktree)\nREQ-004 -> REQ-006 [独占 ZONE-UI-INPAGE]"]
    W3 --> W4B["Wave 4-B (并行 Worker 2: branch/worktree)\nREQ-005 [独占 ZONE-UI-POPUP]"]
    W3 --> W4C["Wave 4-C (并行 Worker 3: branch/worktree)\nREQ-007 [独占 ZONE-UI-DASHBOARD]"]
    W4A --> W5["Wave 5 (设置与备份闭环)\nREQ-008 [ZONE-UI-DASHBOARD/settings + backup-service.ts]"]
    W4B --> W5
    W4C --> W5
    W5 --> W6A["Wave 6-A (引擎与生命周期加固)\nREQ-009 [ZONE-DETECTOR + ZONE-TRACKER + ZONE-STORAGE-BUS]"]
    W6A --> W6B["Wave 6-B (全端交互行为与口径精修)\nREQ-010 [ZONE-UI-INPAGE + ZONE-UI-POPUP + ZONE-UI-DASHBOARD]"]
    W6B --> W6C["Wave 6-C (全端 UI 组件清爽升级与收口)\nREQ-011 [ZONE-CONTRACT + ZONE-UI-INPAGE + ZONE-UI-DASHBOARD]"]
    W6C --> W7A["Wave 7-A (动态增容/AI对话引擎与内部滚动)\nREQ-012 [ZONE-DETECTOR + ZONE-TRACKER]"]
    W7A --> W7B["Wave 7-B (动态元数据心跳同步与持久化)\nREQ-013 [ZONE-CONTRACT + ZONE-STORAGE-BUS]"]
    W7B --> W7C["Wave 7-C (动态对话页 HUD/Pacer/Popup/看板适配)\nREQ-014 [ZONE-UI-INPAGE + ZONE-UI-POPUP + ZONE-UI-DASHBOARD]"]
```

- **两种并行开发模式的 Worktree 物理隔离操作准则**：
  1. **多独立会话并发模式（用户同时开启多个聊天窗口各跑一个任务）**：
     - 主仓库根目录 `<MAIN_REPO>` **永远保持在 `main` 分支，禁止任何会话在主目录 `git checkout` 切分支**。
     - 每个会话启动时必须检查 `git worktree list` 与 `git branch --list "feat/REQ-*"`，自动避开已有活跃 worktree 的需求及存在相同 `ZONE-*` 写锁重叠的需求。
     - 每个会话在独立的 `.worktrees/REQ-00X-<slug>`（或宿主 IDE 自带隔离 worktree）内独立编码、构建与测试；合入前先在自身 worktree 内执行 `git rebase main` 消解 `REQ-INDEX.md` 等相邻行差异并复跑测试，再向 `<MAIN_REPO>` 执行 `--no-ff` 合并、推送 `origin main` 并卸载临时 worktree。
  2. **主控 + 多子 Agent 编排模式（单个 Orchestrator 调度多个 Builder 子 Agent）**：
     - 主控为每个 Builder 分配独立的 `.worktrees/REQ-00X-<slug>`（均从 `main` 切出）；每个 Builder 仅写入自己的独占 `ZONE` 与 `docs/knowledge/dev-logs/REQ-00X-dev-log.md`（不改 `REQ-INDEX.md`），提交后由 Verifier 验收，最后由主控统一依次合入 `<MAIN_REPO>` 的 `main`、更新 `REQ-INDEX.md`、推送远端并清理全部临时 worktrees。

---

## 4. 机器友好的开发日志交接元数据（Structured Dev-Log Schema）

为方便下游 Agent 用极少 Token 快速提取上游交付接口，所有 `docs/knowledge/dev-logs/REQ-xxx-dev-log.md` 顶部必须附带标准 YAML 元数据头：

```yaml
---
req_id: REQ-003
zone: ZONE-TRACKER
completed_at: 2026-12-09
verification_passed: true
exported_entrypoints:
  - "src/core/tracker/session-controller.ts#SessionController"
  - "src/core/tracker/wpm-calculator.ts#calculateEffectiveWpm"
cheatsheet_needs_update: false
---
```
下游 Agent（如开发 `REQ-004` 的 Agent）只需读取 `REQ-003-dev-log.md` 前 25 行即可精准获知 `SessionController` 的导入路径与订阅方法，无需把整个 `src/core/tracker/` 全部源码塞进上下文！
