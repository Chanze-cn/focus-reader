---
doc_id: PRM-01
title: 人类开发者日常派发提示词模板库
status: ACTIVE
last_updated: 2026-12-09
ai_consumption_tier: L1-PLAYBOOK
---

# 01. 人类开发者日常派发提示词模板库（User Command Templates）

本文档归档供人类开发者直接复制粘贴到任意 AI 编程工具（Antigravity、Claude Code、Cursor、Codex 等）的标准启动指令。

---

## `#CMD-AUTO-NEXT`：自动按顺序领取并开发下一个就绪需求（最常用）
> **适用时机**：串行推进项目，不想每次手动查现在该做第几个需求时（每次新开对话直接发这一句即可）。

```text
请先读取 AGENTS.md、docs/knowledge/00-AI-CHEATSHEET.md 与 docs/requirements/REQ-INDEX.md，自动找出当前第一个前置依赖全部为 DONE 且自身状态为 READY 的需求文档；严格按 AGENTS.md 的 6 阶段规范从 main 基线切出特性分支完成开发、测试门禁、知识库回写，并在提交后自动 --no-ff 合并回 main、清理临时分支并推送到 GitHub (origin main)。
```

---

## `#CMD-SINGLE-REQ`：指定执行某一个具体需求单
> **适用时机**：明确指定让当前 Agent 开发某一份 `REQ-xxx`。使用时替换 `{{REQ_FILE}}`。

```text
请先读取 AGENTS.md 与 docs/knowledge/00-AI-CHEATSHEET.md，然后严格按 AGENTS.md 的 6 阶段流程（从 main 基线切分支 -> 编码验证 -> 回写文档 -> 提交并自动 --no-ff 合回 main、清理临时分支及推送到 origin main）执行 docs/requirements/{{REQ_FILE}} 的开发任务。
```
*示例参数*：`REQ-001-project-scaffold.md`、`REQ-004-inpage-reading-hud.md`

---

## `#CMD-MULTI-AGENT-WAVE`：启动多 Agent 并行开发编排（主控 + 子 Agent 模式）
> **适用时机**：例如当 `REQ-003` 完成后，`REQ-004`、`REQ-005`、`REQ-007` 均已解锁，希望主控 Agent 调度多个子 Agent 并行加速开发并统一验收合并。

```text
请以主控编排者（Orchestrator）身份运行：
1. 先读取 AGENTS.md、docs/knowledge/00-AI-CHEATSHEET.md、docs/knowledge/05-multi-agent-topology.md 与 docs/prompts/02-multi-agent-subtask-templates.md；
2. 检查 docs/requirements/REQ-INDEX.md 中当前所有前置依赖已满足且互不冲突的 READY 需求（或我指定的并行列表：{{REQ_LIST}}）；
3. 严格按照 05-multi-agent-topology.md 的模块写锁边界与隔离工作区规则，套用 02-multi-agent-subtask-templates.md 中的 Builder 模板并行派发子 Agent 开发，再派发 Verifier 独立验收，最后由你统一汇总更新 REQ-INDEX.md、知识库速查表并完成合并提交。
```

---

## `#CMD-DRAFT-REQ`：提出新想法，按标准模板起草需求文档（不写代码）
> **适用时机**：后续想到新功能（如支持在线 PDF 阅读、导出周报卡片），希望先沉淀为标准可执行需求单。

```text
我想为 FocusReader 新增一个需求：
【{{NEW_IDEA_DESCRIPTION}}】

请先阅读 AGENTS.md、docs/knowledge/00-AI-CHEATSHEET.md 与 docs/requirements/REQ-TEMPLATE.md：
1. 评估该需求与现有架构、数据模型的关系（如有需要澄清的设计分歧，先向我提问确认）；
2. 确认无误后，在 docs/requirements/ 下按下一个递增编号创建标准需求文档（状态设为 READY），并同步登记到 docs/requirements/REQ-INDEX.md 与开发计划中。本次任务仅编写需求与必要的设计文档，暂不编写业务代码。
```

---

## `#CMD-VERIFY-ONLY`：让另一个独立 Agent 对刚写完的需求做交叉验收
> **适用时机**：Agent A 写完某个复杂需求（如 `REQ-003` 或 `REQ-007`）后，你想开个新窗口让 Agent B 充当严格质检官做二次把关。

```text
请读取 AGENTS.md、docs/knowledge/00-AI-CHEATSHEET.md 以及 docs/prompts/02-multi-agent-subtask-templates.md 中的 #TPL-VERIFIER 审查规范，对已开发的 docs/requirements/{{REQ_FILE}} 执行独立代码审计、测试门禁运行与验收标准逐项核查，并输出结构化审查报告。
```

---

## `#CMD-MILESTONE-RELEASE`：里程碑收官检查与打 Tag 发布
> **适用时机**：完成一个里程碑（如 M2 `REQ-001~005` 全部 `DONE`，或 M5 `REQ-008` `DONE`）准备打包发版时。

```text
请读取 AGENTS.md、docs/standards/01-git-workflow.md 与 docs/prompts/03-specialized-workflow-prompts.md 中的 #TPL-DRIFT-AUDIT：
1. 对照 docs/roadmap/DEVELOPMENT-PLAN.md 核验里程碑 {{MILESTONE_ID}} 下的所有 REQ 是否均已 DONE；
2. 执行一次知识库/速查表与代码的漂移巡检，确保 00-AI-CHEATSHEET.md 完全同步；
3. 运行完整门禁 `pnpm typecheck && pnpm lint && pnpm test && pnpm build`；
4. 更新 package.json 版本号至 {{TARGET_VERSION}}，完成规范提交并创建附注标签 `v{{TARGET_VERSION}}`。
```
