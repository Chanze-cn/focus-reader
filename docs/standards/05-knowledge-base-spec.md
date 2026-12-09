---
doc_id: STD-05
title: 项目知识库建设与维护规范
status: ACTIVE
last_updated: 2026-12-09
---

# 05. 项目知识库建设与维护规范（Knowledge Base Specification）

本规范定义了 `docs/knowledge/` 作为项目 **单一事实源（Single Source of Truth, SSOT）** 的组织结构、元数据标准、架构决策记录（ADR）机制，以及 AI Agent 开发前后的读写同步协议。

---

## 1. 知识库的核心使命

在多轮 AI Agent 接力开发中，最大的工程风险是**上下文失忆与契约漂移**（例如 Agent A 在任务 1 定义了 `focusRate`，Agent B 在任务 2 自己发明了 `attentionRatio`）。
`docs/knowledge/` 的作用就是将**核心领域术语、跨端架构协议、核心计算公式、数据库表结构以及历史技术决策**固化为唯一权威文档。代码实现必须服从知识库；若需调整设计，必须先（或同步）更新知识库。

---

## 2. 知识库目录拓扑与职责划分

```text
docs/knowledge/
├── INDEX.md                              # 知识库总目录、文档状态与快速检索表
├── 01-product-vision-and-glossary.md     # 产品愿景、目标用户画像与统一领域术语表（Ubiquitous Language）
├── 02-system-architecture.md             # MV3 扩展四端架构、模块交互时序与跨端通信消息字典
├── 03-attention-and-wpm-engine.md        # 正文提取规则、中英字数算法、四态注意力状态机、回读诊断与配速公式
├── 04-data-model-and-storage.md          # Dexie (IndexedDB) 表结构、`chrome.storage` 配置结构、备份 JSON Schema
├── adr/                                  # 架构决策记录（Architecture Decision Records）
│   ├── ADR-000-template.md               # ADR 标准书写模板
│   └── ADR-001-local-first-wxt-stack.md  # 已生效的重大架构选型记录
└── dev-logs/                             # 每次 REQ 交付后的 Agent 开发沉淀日志
    ├── README.md                         # 开发日志规范说明
    └── REQ-xxx-dev-log.md                # 按需求编号归档的实施摘要与踩坑备忘
```

---

## 3. 知识库文档元数据标准（YAML Frontmatter）

所有知识库正式文档顶部必须包含标准 YAML 元数据头：

```yaml
---
doc_id: KB-03
title: 注意力状态机与阅读速度算法规范
status: ACTIVE          # DRAFT | ACTIVE | DEPRECATED
last_updated: 2026-12-09
related_reqs: [REQ-002, REQ-003, REQ-006, REQ-007]
---
```

---

## 4. 架构决策记录规范（ADR Mechanism）

当开发过程中遇到以下情况之一时，必须在 `docs/knowledge/adr/` 下新建 `ADR-00X-<slug>.md`（复制 `ADR-000-template.md`）：
1. 引入或替换核心第三方依赖库（例如更改正文解析库、图表库或存储方案）。
2. 修改注意力判定的核心数学模型或状态迁移阈值，对历史统计口径产生影响。
3. 修改 IndexedDB 数据库 Schema（涉及 Dexie `version(n)` 升级迁移）。
4. 为解决特定浏览器限制（如 MV3 Service Worker 休眠、特定站点 CSP 限制）采用非直观的技术绕行方案。

**ADR 不可变原则**：已生效（`ACCEPTED`）的旧 ADR 若被新方案推翻，不删除原文件，而是将其 `status` 改为 `SUPERSEDED BY ADR-00Y`，保留完整的架构演进历史。

---

## 5. AI Agent 知识库读写协议（Read-Before-Code & Writeback-Before-Done）

### 5.1 开发前必读（Read-Before-Code）
- Agent 启动任何 `REQ-xxx` 时，必须读取该需求 `context_docs` 中指定的知识库章节。
- 涉及任何数据字段命名、状态枚举、WPM 公式计算时，必须直接引用 `01-product-vision-and-glossary.md`、`03-attention-and-wpm-engine.md` 与 `04-data-model-and-storage.md` 中的精确定义。

### 5.2 交付前必写（Writeback-Before-Done）
每个 `REQ-xxx` 在标记为 `DONE` 之前，Agent 必须执行以下回写检查：
1. **事实一致性核查**：检查本次编写的 TypeScript 接口（`src/types/*`）与 `04-data-model-and-storage.md`、`02-system-architecture.md` 是否 100% 一致；如有补充字段，立即同步更新知识库文档及其 `last_updated` 日期。
2. **新增开发日志**：在 `docs/knowledge/dev-logs/REQ-xxx-dev-log.md` 中用精炼的结构记录：
   - **交付日期与关联需求**：`REQ-xxx`
   - **新增/修改的核心模块路径**
   - **关键实现说明与边界处理**（例如某个特殊 DOM 边界是如何处理的）
   - **测试验证摘要**（单测用例数、构建产物校验结果）
   - **给后续需求的交接提示（Handoff Notes）**：后续 Agent 在调用本模块导出的 API 时需要注意什么。
