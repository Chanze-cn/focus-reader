---
doc_id: PRM-00
title: FocusReader 提示词归档中心与工作场景路由总表
status: ACTIVE
last_updated: 2026-12-09
ai_consumption_tier: L0-ROUTER
---

# 提示词归档中心与工作场景路由总表（Prompt Playbook & Routing Matrix）

<!-- @ai-anchor: prompt-router -->

本目录（`docs/prompts/`）是项目所有 **人类派发提示词** 与 **多 Agent 协同任务提示词模板** 的唯一归档中心。
**设计目的**：无论人类开发者，还是刚进入仓库的主控 Agent（Orchestrator / Lead Agent），只需查阅下表，就能确定**「当前这项工作应该使用哪套标准提示词模板」**。

---

## 1. 全局工作场景 -> 提示词模板路由速查表（Master Routing Matrix）

| 工作场景分类 | 触发主体 | 适用工作任务 | 目标执行角色 | 标准模板所在位置与锚点 |
| :--- | :--- | :--- | :--- | :--- |
| **W-01 自动认领并 Worktree 隔离开发** | 人类 -> 单/多并发会话 | 自动避开在途任务，建独立 Worktree 走完开发全流程 | `Builder`（全栈执行） | [`01-user-command-templates.md`](./01-user-command-templates.md) `#CMD-AUTO-NEXT` |
| **W-02 指定单需求 Worktree 开发** | 人类 -> 单/多并发会话 | 明确指定某份 `REQ-xxx`，使用独立 Worktree 隔离交付 | `Builder`（全栈执行） | [`01-user-command-templates.md`](./01-user-command-templates.md) `#CMD-SINGLE-REQ` |
| **W-03 主控多 Agent 并行编排** | 人类 -> 主控 Agent | 主控创建多个 Worktree 调度多子 Agent 并行开发验收 | `Orchestrator` -> 多 `Builder` + `Verifier` | [`01-user-command-templates.md`](./01-user-command-templates.md) `#CMD-MULTI-AGENT-WAVE` |
| **W-04 新想法转标准需求单** | 人类 -> 规划 Agent | 提出新特性想法，按模板生成 `REQ-xxx`（不写代码） | `Architect / Planner` | [`01-user-command-templates.md`](./01-user-command-templates.md) `#CMD-DRAFT-REQ` |
| **W-05 独立代码审查与验收** | 人类 / 主控 -> 审查 Agent | 对已完成的 `REQ-xxx` 进行只读规范审计与 AC 核验 | `Verifier / Reviewer` | [`02-multi-agent-subtask-templates.md`](./02-multi-agent-subtask-templates.md) `#TPL-VERIFIER` |
| **W-06 子 Agent 模块实现派发** | 主控 Agent -> 子 Agent | 主控将某个 `REQ` 或隔离模块派发给后台编码子 Agent | `Builder Worker` | [`02-multi-agent-subtask-templates.md`](./02-multi-agent-subtask-templates.md) `#TPL-BUILDER` |
| **W-07 知识库与速查表同步** | 主控 Agent -> 文档 Agent | 代码合并后更新知识库、`00-AI-CHEATSHEET` 与索引 | `Librarian` | [`02-multi-agent-subtask-templates.md`](./02-multi-agent-subtask-templates.md) `#TPL-LIBRARIAN` |
| **W-08 Bug 排查与回归修复** | 人类 -> 修复 Agent | 针对线上问题或测试报错定位根因、补单测并修复 | `Debugger / Builder` | [`03-specialized-workflow-prompts.md`](./03-specialized-workflow-prompts.md) `#TPL-BUGFIX` |
| **W-09 特定网站正文提取适配** | 人类 -> 算法 Agent | 某特殊排版网站（如某专栏/文档站）未识别或计字不准 | `Detector Specialist` | [`03-specialized-workflow-prompts.md`](./03-specialized-workflow-prompts.md) `#TPL-SITE-ADAPT` |
| **W-10 UI 清爽风格走查与微调** | 人类 -> UI Agent | 调整 HUD、高亮尺、看板视觉细节并严格对齐 `STD-04` | `UI Specialist` | [`03-specialized-workflow-prompts.md`](./03-specialized-workflow-prompts.md) `#TPL-UI-POLISH` |
| **W-11 知识库-代码漂移巡检** | 人类 / 定时 -> 巡检 Agent | 全量比对 `src/types`、`db.ts` 与知识库/速查表是否脱节 | `Librarian / Auditor` | [`03-specialized-workflow-prompts.md`](./03-specialized-workflow-prompts.md) `#TPL-DRIFT-AUDIT` |

---

## 2. 目录文件清单

1. **[`01-user-command-templates.md`](./01-user-command-templates.md)**：**人类开发者指令手册** —— 你日常在聊天框直接复制发给 AI 的所有标准一句话/短指令合集。
2. **[`02-multi-agent-subtask-templates.md`](./02-multi-agent-subtask-templates.md)**：**多 Agent 角色分工与子任务派发模板库** —— 当主控 Agent 使用 Subagent / Swarm / Workflow 机制拆解并委派任务给子 Agent 时，必须复用的标准角色 Prompt 与结构化汇报格式。
3. **[`03-specialized-workflow-prompts.md`](./03-specialized-workflow-prompts.md)**：**专项维护、调试与巡检提示词库** —— 覆盖 Bug 修复、特殊网站适配、注意力阈值调优、UI 走查与知识库防腐化巡检。

---

## 3. 提示词使用与演进规则

1. **变量占位符约定**：所有提示词模板中的动态参数统一使用双花括号 `{{VARIABLE_NAME}}` 标记（例如 `{{REQ_ID}}`、`{{TARGET_BRANCH}}`、`{{BUG_DESCRIPTION}}`）。
2. **新增模板沉淀原则**：当项目演进出新的高频研发工作流（如未来自动化 E2E 浏览器验证或插件商店发版检查），必须将成熟提示词补充到本目录并在上方路由表注册编号（`W-12`...）。
