---
doc_id: STD-06
title: 需求驱动 Agent 开发规范与提示词标准
status: ACTIVE
last_updated: 2026-12-09
---

# 06. 需求驱动 Agent 开发规范（Requirement-Driven Agent Execution Spec）

本规范定义了 `docs/requirements/` 需求仓库的组织方式、需求文档编写标准、需求状态流转机，以及用户使用**「一句话提示词」**将任意需求交给任意 AI Agent 直接执行开发的标准用法。

---

## 1. 设计目标：让每一份需求文档都是“自包含可执行契约”

传统模糊需求（如“加一个注意力统计功能”）交给不同 Agent 时会产生巨大偏差。本项目的每一份 `REQ-xxx-*.md` 均遵循 **`REQ-TEMPLATE.md` 标准模板**，具备以下四大特征：
1. **上下文显式声明**：在 YAML 头中精准列出执行该需求必须先读的规范与知识库路径（`context_docs`），Agent 无需盲目全库搜索。
2. **前置依赖防呆**：通过 `depends_on` 明确拓扑顺序，防止 Agent 在地基未建好时强行写上层业务。
3. **输入/输出契约精确到文件与接口**：明确列出需新建或修改的目录文件、输入输出数据结构、交互状态与异常边界。
4. **可量化验收门禁**：每条验收标准（Acceptance Criteria）均可被单元测试或确定性手工步骤验证。

---

## 2. 需求生命周期状态机（Requirement Lifecycle）

所有需求单在 `REQ-INDEX.md` 及各自 Frontmatter 中维护统一的 `status` 字段：

```mermaid
stateDiagram-v2
    [*] --> DRAFT: 构思起草中（要素尚未补全）
    DRAFT --> READY: 契约、依赖与验收标准已完备，随时可派发 Agent
    READY --> IN_PROGRESS: Agent 开始执行并锁定状态
    IN_PROGRESS --> DONE: 通过全部单测/构建/AC 验收并完成知识库回写
    IN_PROGRESS --> BLOCKED: 前置缺失或遇到外部阻塞需人工决策
    BLOCKED --> IN_PROGRESS: 阻塞解除后恢复开发
```

- **`DRAFT`**：草稿态，Agent **不可**直接执行开发，仅可协助补全需求设计。
- **`READY`**：就绪态，所有要素齐全，用户可随时用一句话指令交给任何 Agent 开发。
- **`IN_PROGRESS`**：开发中，Agent 接手任务后的第一步就是将状态改为 `IN_PROGRESS`。
- **`BLOCKED`**：阻塞态，Agent 必须在文档底部或开发日志写明阻塞原因与需要用户确认的问题。
- **`DONE`**：已完成态，代码、测试、知识库回写与 Git 提交均已闭环。

---

## 3. 标准提示词归档中心（Centralized Prompt Playbook）

项目所有面向人类派发与多 Agent 协作的标准提示词模板均已统一归档在 **[`docs/prompts/`](../prompts/INDEX.md)** 目录中，任何 Agent 进入项目均可按任务类型自动匹配模板：

- **提示词工作场景路由总表**：[`docs/prompts/INDEX.md`](../prompts/INDEX.md)（定义了 `W-01` ~ `W-11` 共 11 类工作场景与对应模板映射）
- **人类日常派发指令库**：[`docs/prompts/01-user-command-templates.md`](../prompts/01-user-command-templates.md)
  - `#CMD-AUTO-NEXT`：自动按顺序领取并开发下一个 `READY` 需求（最常用）
  - `#CMD-SINGLE-REQ`：指定执行某一个具体 `REQ-xxx`
  - `#CMD-MULTI-AGENT-WAVE`：启动多 Agent 并行波次编排（Orchestrator + 子 Agents）
  - `#CMD-DRAFT-REQ`：提出新想法，按标准模板生成需求单（不写代码）
  - `#CMD-VERIFY-ONLY`：独立 Agent 交叉质量审计与验收
  - `#CMD-MILESTONE-RELEASE`：里程碑收官漂移巡检与打 Tag 发版
- **多 Agent 四角色子任务派发模板**：[`docs/prompts/02-multi-agent-subtask-templates.md`](../prompts/02-multi-agent-subtask-templates.md)（`#TPL-ARCHITECT` / `#TPL-BUILDER` / `#TPL-VERIFIER` / `#TPL-LIBRARIAN`）
- **专项调试与巡检提示词库**：[`docs/prompts/03-specialized-workflow-prompts.md`](../prompts/03-specialized-workflow-prompts.md)（`#TPL-BUGFIX` / `#TPL-SITE-ADAPT` / `#TPL-UI-POLISH` / `#TPL-DRIFT-AUDIT`）

---

## 4. 新增或拆分需求文档的黄金准则

1. **单一职责与适度粒度**：
   - 每个 `REQ-xxx` 应当聚焦于一个高内聚的功能闭环，理想代码改动规模在 **300 ~ 1200 行**之间，确保单个 AI Agent 在一次会话上下文窗口内能够高质量从头做到尾并跑通测试。
   - 若某个特性既涉及底层新算法、又涉及数据库迁移、还涉及 4 个复杂看板页面，应拆分为两个串联的 `REQ`。
2. **编号规则**：
   - 采用三位递增数字 `REQ-001`、`REQ-002` ... `REQ-099`，文件名格式严格为 `REQ-<三位编号>-<kebab-case-英文短名>.md`。
   - 严禁修改已归档需求单的编号。
3. **模板完整性**：
   - 所有新增需求必须完整保留 `REQ-TEMPLATE.md` 的 **8 个标准章节**（背景目标、范围边界、核心功能与交互规格、技术与数据契约、拟变更文件清单、异常与边界场景、验收标准 AC、交付回写检查单），无对应内容的小节写“无”，不得随意删减验收与回写清单。
