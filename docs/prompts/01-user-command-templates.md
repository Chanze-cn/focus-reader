---
doc_id: PRM-01
title: 人类开发者日常派发提示词模板库（Worktree 并行隔离版）
status: ACTIVE
last_updated: 2026-12-09
ai_consumption_tier: L1-PLAYBOOK
---

# 01. 人类开发者日常派发提示词模板库（Worktree-First User Commands）

本文档归档供人类开发者直接复制粘贴到任意 AI 编程工具（Antigravity、Claude Code、Cursor、Codex 等）的标准启动指令。
**所有开发指令均内置 `git worktree` 物理隔离约束** —— 你可以随时同时打开多个会话窗口并发粘贴运行，主仓库目录永远停留在 `main` 分支互不干扰！

---

## `#CMD-AUTO-NEXT`：自动防撞车认领并启用独立 Worktree 开发（最常用 · 支持多窗口同时粘贴并发！）
> **适用时机**：无论是单窗口推进，还是**同时开 2~3 个对话窗口并行跑无依赖任务**，直接往每个窗口粘贴这一句即可。Agent 会自动检查 `git worktree list` 跳过其他窗口正在做的需求与同分区冲突需求，创建独立 Worktree 开发并在验收后变基合入 `main`、推送 GitHub 及清理临时 Worktree。

```text
请先读取 AGENTS.md、docs/knowledge/00-AI-CHEATSHEET.md、docs/knowledge/05-multi-agent-topology.md 与 docs/requirements/REQ-INDEX.md：
1. 运行 `git worktree list` 与 `git branch --list "feat/REQ-*"` 检查当前在途并行任务，自动找出第一个「前置依赖全部为 DONE + 状态为 READY + 无活跃分支/worktree 占用 + 与在途任务无 zone 写锁冲突」的需求文档；
2. 严禁在主仓库根目录切换分支！必须严格按 AGENTS.md Phase 2 基于最新 main 创建（或复用宿主已分配的）独立 git worktree 隔离工作区进行开发、测试门禁验证与知识库回写；
3. 验证全绿提交后，按 Phase 6 在独立 worktree 内先 `git rebase main` 追平最新主干并复验，再 `--no-ff` 合并进主仓库 main、推送至 GitHub (origin main)，最后卸载清理临时 worktree 与已合并分支。
```

---

## `#CMD-SINGLE-REQ`：指定执行某一个具体需求单（强制 Worktree 隔离）
> **适用时机**：明确指定让当前窗口开发某一份 `REQ-xxx`（同时不影响其他正在并行工作的窗口）。使用时替换 `{{REQ_FILE}}`。

```text
请先读取 AGENTS.md 与 docs/knowledge/00-AI-CHEATSHEET.md，严格按 AGENTS.md 的 6 阶段规范执行 docs/requirements/{{REQ_FILE}} 的开发任务：
- 严禁在主仓库根目录切换分支（当前可能有其他需求正在并行执行）！必须基于最新 main 创建（或复用宿主工具分配的）独立 git worktree（如 `.worktrees/REQ-xxx-...`）完成全部编码、四道门禁验证与文档回写；
- 提交后先在独立 worktree 内 `git rebase main` 消解并行差异并复测，再 `--no-ff` 合入主仓库 main、推送 `origin main`，并清理临时 worktree 与特性分支。
```
*示例参数*：`REQ-006-reading-assist-and-pacer.md`、`REQ-007-analytics-dashboard.md`、`REQ-008-settings-and-data-backup.md`

---

## `#CMD-MULTI-AGENT-WAVE`：启动单窗口主控 + 多子 Agent 并行波次编排
> **适用时机**：希望由 1 个主控 Agent（Orchestrator）在后台自动为多个互不冲突的需求分别创建独立 Worktree，派发多个子 Agent 并行开发、交叉验收并统一合并推送。

```text
请以主控编排者（Orchestrator）身份运行：
1. 先读取 AGENTS.md、docs/knowledge/00-AI-CHEATSHEET.md、docs/knowledge/05-multi-agent-topology.md 与 docs/prompts/02-multi-agent-subtask-templates.md；
2. 检查 docs/requirements/REQ-INDEX.md 及 `git worktree list`，找出当前所有前置依赖已满足、尚未被占用且 zone 互不冲突的 READY 需求（或我指定的并行列表：{{REQ_LIST}}）；
3. 保持主仓库根目录始终停留在 main 分支！为每个目标需求基于最新 main 创建独立的 `.worktrees/REQ-00X-<slug>` 工作树，套用 `#TPL-BUILDER` 模板并行派发子 Agent 在各自独立 Worktree 内开发提交，再派发 `#TPL-VERIFIER` 独立验收；
4. 全部通过后，由你依次在主仓库将各分支变基追平、`--no-ff` 合入 main，统一更新 REQ-INDEX.md 与 00-AI-CHEATSHEET.md，清理所有临时 worktrees 与分支并推送到 `origin main`。
```

---

## `#CMD-DRAFT-REQ`：提出新想法，按标准模板起草需求文档（不写业务代码）
> **适用时机**：后续想到新功能（如在线 PDF 阅读、导出周报卡片），希望先沉淀为带 `zone` 分区标记的标准可执行需求单。

```text
我想为 FocusReader 新增一个需求：
【{{NEW_IDEA_DESCRIPTION}}】

请先阅读 AGENTS.md、docs/knowledge/00-AI-CHEATSHEET.md、docs/knowledge/05-multi-agent-topology.md 与 docs/requirements/REQ-TEMPLATE.md：
1. 评估该需求与现有架构、数据模型及写锁分区（ZONE-*）的关系（如有需要澄清的设计分歧，先向我提问确认）；
2. 确认无误后，使用独立 git worktree（如 `.worktrees/docs-req-xxx`，严禁切换主目录分支）在 docs/requirements/ 下按下一个递增编号创建标准需求文档（状态设为 READY），同步登记到 REQ-INDEX.md 与开发计划中，合入 main、推送远端并清理临时 worktree。本次任务仅编写需求文档，暂不编写业务代码。
```

---

## `#CMD-VERIFY-ONLY`：让另一个独立 Agent 对某个需求做交叉质检验收
> **适用时机**：对刚合入 `main` 或处于某个 Worktree 中的复杂需求做只读交叉审查。

```text
请读取 AGENTS.md、docs/knowledge/00-AI-CHEATSHEET.md 以及 docs/prompts/02-multi-agent-subtask-templates.md 中的 #TPL-VERIFIER 审查规范，对已开发的 docs/requirements/{{REQ_FILE}} 执行独立代码审计、测试门禁运行与验收标准逐项核查（只读审查，严禁切换主仓库分支），并输出结构化审查报告。
```

---

## `#CMD-MILESTONE-RELEASE`：里程碑收官漂移巡检与打 Tag 发布
> **适用时机**：完成一个里程碑（如 `v0.3.0` 或 `v1.0.0`）准备打包发版时。

```text
请读取 AGENTS.md、docs/standards/01-git-workflow.md 与 docs/prompts/03-specialized-workflow-prompts.md 中的 #TPL-DRIFT-AUDIT：
1. 对照 docs/roadmap/DEVELOPMENT-PLAN.md 核验里程碑 {{MILESTONE_ID}} 下的所有 REQ 是否均已 DONE 且无未合流的残留 git worktrees；
2. 使用独立 git worktree（`.worktrees/release-v{{TARGET_VERSION}}`）执行一次知识库/速查表与代码的漂移巡检，更新 package.json 版本号至 {{TARGET_VERSION}}，运行完整门禁 `pnpm typecheck && pnpm lint && pnpm test && pnpm build`；
3. `--no-ff` 合入主仓库 main，清理临时 worktree，创建附注标签 `v{{TARGET_VERSION}}` 并推送代码与标签至 GitHub（`git push origin main --tags`）。
```
