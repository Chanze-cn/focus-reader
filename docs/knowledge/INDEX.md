---
doc_id: KB-00
title: FocusReader 面向 AI 的项目知识库总索引与检索路由器
status: ACTIVE
last_updated: 2026-12-09
ai_consumption_tier: L0-ROUTER
---

# FocusReader（清读）AI 知识库总索引与上下文路由器（AI-Native KB Router）

本知识库专为 **AI Agent 高效精准消费与多智能体协同** 构建，采用 **「L0 高密度速查表 -> L1 任务精准切片 -> L2 历史决策与交接深潜」** 三级渐进式架构。

---

## 1. 知识库分层文档全景（3-Tier Document Hierarchy）

| 层级 | 文档编号 | 文档路径 | Token 密度特征 | 适用 Agent 角色与职责 |
| :---: | :--- | :--- | :--- | :--- |
| **L0 必读** | **KB-CS** | [`00-AI-CHEATSHEET.md`](./00-AI-CHEATSHEET.md) | 极高密度（<=200行纯表/卡片） | **所有 Agent 会话启动必读**：命令、8 大红线、核心公式、表索引、Token、文件定位路由 |
| **L1 专题** | **KB-01** | [`01-product-vision-and-glossary.md`](./01-product-vision-and-glossary.md) | 术语字典表 + 用户闭环图 | 需求规划、命名对齐、指标口径核查（`WordUnit / WPM / EWPM / focusRate`） |
| **L1 专题** | **KB-02** | [`02-system-architecture.md`](./02-system-architecture.md) | 架构拓扑图 + 消息协议表 | MV3 跨端通信、同源 IndexedDB 收口、Content Script SPA 切页生命周期实现 |
| **L1 专题** | **KB-03** | [`03-attention-and-wpm-engine.md`](./03-attention-and-wpm-engine.md) | 状态转移图 + 精确数学公式 | `src/core/` 正文识别、中英计字、四态注意力引擎、回读/卡顿诊断与 Pacer 算法编码 |
| **L1 专题** | **KB-04** | [`04-data-model-and-storage.md`](./04-data-model-and-storage.md) | TypeScript 接口契约代码块 | `src/storage/` Dexie 表定义、游程切片合并、`chrome.storage` 设置与 JSON/CSV 备份 |
| **L1 编排** | **KB-05** | [`05-multi-agent-topology.md`](./05-multi-agent-topology.md) | 权限矩阵 + 模块写锁地图 | 多 Agent 并行开发（Subagents/Swarm）的角色权限隔离、7 大代码 `ZONE` 写锁防冲突 |
| **L2 深潜** | **ADR-*** | [`adr/ADR-001-local-first-wxt-stack.md`](./adr/ADR-001-local-first-wxt-stack.md) | 背景-权衡-决策记录 | 理解历史重大技术选型背景，或起草新架构变更（模板：[`ADR-000`](./adr/ADR-000-template.md)） |
| **L2 交接** | **LOG-*** | [`dev-logs/README.md`](./dev-logs/README.md) | YAML 导出接口头 + 变更摘要 | 下游 Agent 快速提取上游已交付模块的导出入口（`exported_entrypoints`） |

---

## 2. AI 任务意图 -> 最小必读文档切片路由表（Intent-to-Context Router）

> 当 Agent 接收具体任务时，除了先读 `00-AI-CHEATSHEET.md`，只需按下方意图加载 **最小必需文档集**，保持上下文纯净：

| 当前任务意图 | 推荐使用的提示词模板 | 最小必读知识库与规范组合（按顺序） |
| :--- | :--- | :--- |
| **编写/修改正文提取与字数统计算法** | `#TPL-BUILDER` / `#TPL-SITE-ADAPT` | `00-AI-CHEATSHEET` -> `KB-03` (§1-2) -> `STD-03` |
| **编写/调优注意力状态机、回读卡顿、WPM** | `#TPL-BUILDER` / `#TPL-BUGFIX` | `00-AI-CHEATSHEET` -> `KB-03` (§3-6) -> `KB-04` (§1) |
| **开发页面内 HUD、高亮尺、排版净化、Pacer** | `#TPL-BUILDER` / `#TPL-UI-POLISH` | `00-AI-CHEATSHEET` -> `STD-04` (§1-5.2) -> `STD-03` (§3.1-3.2) -> `KB-03` (§6.3) |
| **开发 Popup 或全屏专注看板图表** | `#TPL-BUILDER` / `#TPL-UI-POLISH` | `00-AI-CHEATSHEET` -> `STD-04` (§2-5.4) -> `KB-04` (§1-2) -> `KB-02` (§3) |
| **开发数据库仓储、设置存储或备份导入导出** | `#TPL-BUILDER` | `00-AI-CHEATSHEET` -> `KB-04` (全文) -> `KB-02` (§1 同源存储铁律) |
| **调度多子 Agent 并行开发多个 REQ** | `#CMD-MULTI-AGENT-WAVE` | `00-AI-CHEATSHEET` -> `KB-05` (全文) -> `docs/prompts/02-multi-agent-subtask-templates.md` |
| **审查验收某个 REQ 或做知识库漂移巡检** | `#TPL-VERIFIER` / `#TPL-DRIFT-AUDIT` | `00-AI-CHEATSHEET` -> 目标 `REQ-xxx.md` -> 对应 `dev-logs/REQ-xxx-dev-log.md` |

---

## 3. 机器友好检索锚点速查（Grep Anchor Dictionary）

知识库中内置了确定性 HTML 注释锚点，Agent 可使用 `grep` 毫秒级精准定位特定速查卡片：
- `<!-- @ai-card: commands -->` -> `00-AI-CHEATSHEET.md` 工程门禁命令与提交 scope
- `<!-- @ai-card: iron-laws -->` -> `00-AI-CHEATSHEET.md` 八大架构红线铁律
- `<!-- @ai-card: formulas -->` -> `00-AI-CHEATSHEET.md` 13 项核心公式与状态转移阈值
- `<!-- @ai-card: storage -->` -> `00-AI-CHEATSHEET.md` Dexie 四表索引与 `chrome.storage` 键名
- `<!-- @ai-card: messaging -->` -> `00-AI-CHEATSHEET.md` 跨端消息总线枚举
- `<!-- @ai-card: ui-tokens -->` -> `00-AI-CHEATSHEET.md` 清爽薄荷青设计系统 Token
- `<!-- @ai-card: file-router -->` -> `00-AI-CHEATSHEET.md` 业务概念到源码/测试文件精确映射
- `<!-- @ai-anchor: prompt-router -->` -> `docs/prompts/INDEX.md` 全局工作场景提示词路由表
- `<!-- @ai-anchor: multi-agent-topology -->` -> `05-multi-agent-topology.md` 多 Agent 写锁与并行波次
