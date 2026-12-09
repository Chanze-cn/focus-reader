---
doc_id: STD-05
title: 面向 AI 的项目知识库建设与多 Agent 维护规范
status: ACTIVE
last_updated: 2026-12-09
---

# 05. 面向 AI 的项目知识库建设与多 Agent 维护规范（AI-Native Knowledge Base Spec）

本规范定义了 `docs/knowledge/` 作为项目 **单一事实源（SSOT）** 的面向 AI 构建准则（AI-First Authoring Rules）、三级渐进加载结构、高密度速查表维护预算，以及多 Agent 协作下的读写回填协议。

---

## 1. 为什么知识库必须“面向 AI 构建”（AI-Native Design Principles）

传统面向人类阅读的冗长散文式文档在多 Agent 开发中会导致**高昂的 Token 消耗、关键约束被淹没在长段落中间（Lost-in-the-Middle）以及并发改写冲突**。因此本知识库强制执行以下 **5 大面向 AI 编写准则**：

1. **结构化表格与公式优先于散文（Tables & Contracts Over Prose）**：
   - 凡是状态转移条件、阈值常量、枚举字典、权限边界，一律写成 Markdown 表格、TypeScript 接口代码块或 Mermaid 状态图，拒绝模棱两可的形容词（如“停留较长时间后视为卡顿” ❌ -> `> max(2.5 * expectedReadMs, 20000ms)` ✅）。
2. **一页式高密度速查表锚点（Single-Page L0 Cheat Sheet Budget）**：
   - `docs/knowledge/00-AI-CHEATSHEET.md` 是所有 Agent 启动首读的全局记忆卡，严格执行 **总行数 `<= 200 行` 预算控制**，确保任何 Agent 仅花 `< 2,000 tokens` 即可装载全仓 90% 的高频契约与文件定位表。
3. **确定性检索锚点（Deterministic Grep Anchors）**：
   - 核心速查区块统一附带 `<!-- @ai-card: <slug> -->` 或 `<!-- @ai-anchor: <slug> -->` 标记，支持 Agent 脚本化精准切片读取。
4. **概念到文件路径双向绑定（Concept-to-Code Path Binding）**：
   - 速查表第 7 节必须始终维护准确的「业务概念 -> 源码路径 -> 单测路径 -> 详版文档」映射，杜绝 Agent 在仓库里盲目全局搜索猜测代码放哪。
5. **多 Agent 写锁防冲突设计（Lock-Aware Documentation）**：
   - 明确划分模块独占写区（`ZONE-*`），并在每个 `dev-log` 顶部强制附带机器可解析的 YAML 导出接口元数据（`exported_entrypoints`），让下游 Agent 秒级完成接口对接。

---

## 2. 知识库目录拓扑与分级（L0 / L1 / L2）

```text
docs/knowledge/
├── 00-AI-CHEATSHEET.md                   # [L0 必读] AI 全局高密度一页速查表（<=200行）
├── INDEX.md                              # [L0 路由] 任务意图 -> 最小必读切片路由器与锚点字典
├── 01-product-vision-and-glossary.md     # [L1 专题] 产品愿景与全局统一领域术语表
├── 02-system-architecture.md             # [L1 专题] MV3 四端架构、同源存储收口与消息字典
├── 03-attention-and-wpm-engine.md        # [L1 专题] 正文识别、中英计字、注意力四态机与配速数学模型
├── 04-data-model-and-storage.md          # [L1 专题] Dexie 表结构、chrome.storage 配置与备份 Schema
├── 05-multi-agent-topology.md            # [L1 编排] 多 Agent 三级加载、角色权限矩阵与 7 大模块并行写锁地图
├── adr/                                  # [L2 深潜] 架构决策记录（ADR-000 模板、ADR-001 纯本地 WXT 选型）
└── dev-logs/                             # [L2 交接] 带机器友好 YAML 头的需求交付交接日志
```

---

## 3. 架构决策记录规范（ADR Mechanism）

遇到以下任一变更时，必须在 `docs/knowledge/adr/` 下新建 `ADR-00X-<slug>.md`：
1. 引入或替换核心第三方库；
2. 修改注意力四态判定的核心公式或阈值，影响历史统计口径；
3. 升级 IndexedDB Schema 版本（`db.version(n)`）；
4. 为绕过特定浏览器/MV3 限制采用特殊技术方案。

已生效（`ACCEPTED`）的旧 ADR 被新方案替代时，保留原文件并将其 `status` 改为 `SUPERSEDED BY ADR-00Y`。

---

## 4. AI Agent 读写回填闭环协议（Read-Before-Code & Sync-Before-Done）

1. **开发前三级按需装载**：先读 `00-AI-CHEATSHEET.md`（L0），再读目标 `REQ` 指定的 `context_docs`（L1），如需调用上游刚写好的模块则读对应 `dev-logs/REQ-xxx-dev-log.md` 的前 25 行 YAML 头（L2）。
2. **交付前双向同步（含速查表同步铁律！）**：
   - 若新增/修改了公共类型、表字段、消息枚举、核心阈值或新增了核心入口文件，**必须同步更新对应 `KB-01~04` 及 `00-AI-CHEATSHEET.md`**（同时确保 `00-AI-CHEATSHEET.md` 仍精简在 200 行以内）。
   - 在 `docs/knowledge/dev-logs/REQ-xxx-dev-log.md` 写入带标准 YAML 元数据头的交接日志。
   - 多轮迭代后可随时套用 [`docs/prompts/03-specialized-workflow-prompts.md`](../prompts/03-specialized-workflow-prompts.md) 中的 `#TPL-DRIFT-AUDIT` 提示词触发自动化漂移巡检。
