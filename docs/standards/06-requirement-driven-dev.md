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

## 3. 用户「一句话驱动任何 Agent」标准提示词库

无论你使用 **Antigravity、Claude Code、Cursor、Codex 还是 Windsurf**，只需将项目根目录 `/Users/zhengqingzhe/Documents/code/git/focus-reader` 作为工作区打开，然后直接复制以下任一标准提示词发送给 Agent 即可：

### 场景 A：指定执行某一个具体需求（最常用）
> **提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-001-project-scaffold.md 的开发任务。`
*(只需把文件名替换为你想开发的 `REQ-002` ~ `REQ-008` 即可)*

### 场景 B：让 Agent 自动按顺序领取下一个待开发需求
> **提示词**：
> `请阅读 AGENTS.md 与 docs/requirements/REQ-INDEX.md，自动找出当前第一个前置依赖已完成且状态为 READY 的需求文档，严格按规范完成开发、测试验证、知识库回写与 Git 提交。`

### 场景 C：提出新想法，让 Agent 先按模板写标准需求单（不直接写代码）
> **提示词**：
> `我想新增一个需求：【在这里描述你的新想法】。请先阅读 AGENTS.md 与 docs/requirements/REQ-TEMPLATE.md，帮我在 docs/requirements/ 下创建对应的标准需求文档并登记到 REQ-INDEX.md（暂不写业务代码），有不确定的细节先向我确认。`

### 场景 D：对已完成需求进行体验微调或修 Bug
> **提示词**：
> `请阅读 AGENTS.md 及 docs/requirements/REQ-004-inpage-reading-hud.md 与对应的 dev-log，针对以下问题进行优化修复并补齐单测与文档回写：【描述具体问题】。`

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
