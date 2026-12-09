---
doc_id: KB-00
title: FocusReader 项目知识库总索引
status: ACTIVE
last_updated: 2026-12-09
---

# FocusReader（清读）项目知识库总索引（Knowledge Base Index）

本目录是 `FocusReader` 项目的 **单一事实源（Single Source of Truth, SSOT）**。所有业务术语、系统通信协议、注意力与阅读速度核心算法、本地数据库 Schema 以及重大技术决策均在此定义与演进。

---

## 1. 核心领域与架构文档

| 文档编号 | 文档路径 | 核心职责 | 关联需求 |
| :--- | :--- | :--- | :--- |
| **KB-01** | [`01-product-vision-and-glossary.md`](./01-product-vision-and-glossary.md) | 产品愿景、目标人群痛点（阅读障碍/慢读/易分心）与全局统一术语表（代码命名基准） | 全局所有 REQ |
| **KB-02** | [`02-system-architecture.md`](./02-system-architecture.md) | Chromium MV3 四端协同架构、Shadow DOM 隔离机制、SPA 路由处理与跨端消息总线协议 | REQ-001 ~ REQ-008 |
| **KB-03** | [`03-attention-and-wpm-engine.md`](./03-attention-and-wpm-engine.md) | 文章自动识别、中英混合计字、注意力四态状态机、回读/卡顿诊断与 Pacer 配速算法公式 | REQ-002, REQ-003, REQ-004, REQ-006, REQ-007 |
| **KB-04** | [`04-data-model-and-storage.md`](./04-data-model-and-storage.md) | Dexie.js (IndexedDB) 表结构定义、`chrome.storage.local` 配置模型与 JSON/CSV 备份格式 | REQ-001, REQ-003, REQ-005, REQ-007, REQ-008 |

---

## 2. 架构决策记录（ADR）

| ADR 编号 | 文档路径 | 状态 | 决策主题 |
| :--- | :--- | :--- | :--- |
| **ADR-000** | [`adr/ADR-000-template.md`](./adr/ADR-000-template.md) | TEMPLATE | 新架构决策记录标准模板 |
| **ADR-001** | [`adr/ADR-001-local-first-wxt-stack.md`](./adr/ADR-001-local-first-wxt-stack.md) | ACCEPTED | 采用 WXT + React 19 + Tailwind + Dexie 纯本地浏览器插件架构 |

---

## 3. Agent 开发沉淀日志（Dev Logs）

- 目录入口：[`dev-logs/README.md`](./dev-logs/README.md)
- 每当一个 `REQ-xxx` 完成开发并通过验收，执行该任务的 Agent 必须在此目录下生成 `REQ-xxx-dev-log.md`，为后续接力 Agent 提供模块交接上下文。
