---
adr_id: ADR-001
title: 采用 WXT + React 19 + Tailwind + Dexie 纯本地浏览器插件架构
status: ACCEPTED
date: 2026-12-09
related_reqs: [REQ-001, REQ-003, REQ-007, REQ-008]
---

# ADR-001: 采用 WXT + React 19 + Tailwind + Dexie 纯本地浏览器插件架构

## 1. 背景与问题上下文（Context）
`FocusReader` 需要在用户浏览网页文章时无感监控页面滚动/停留/失焦信号，注入清爽低干扰的进度条、高亮尺与配速引导器，同时提供包含单篇专注时间轴、回读诊断与长期阅读速度曲线的完整数据看板。我们需要确定：
1. 是否依赖远程后端服务与摄像头眼动追踪？
2. 采用哪套浏览器扩展工程框架与本地时序存储引擎？

## 2. 备选方案对比（Considered Options）
- **架构形态**：
  - *方案 A（纯本地 MV3 插件 + 内置全屏 Dashboard Tab + IndexedDB）*：零服务器部署维护成本，阅读网址与行为数据 100% 留存本地，隐私安全性极高，支持 JSON/CSV 备份迁移。
  - *方案 B（插件 + 云端同步后端）*：支持跨设备自动同步，但需额外部署数据库与鉴权服务，增加长期维护负担与隐私顾虑。
- **注意力检测技术**：
  - *方案 A（纯页面行为信号分析）*：综合视口可见段落字数停留比、滚动速度、回滚事件、键鼠微活动与 Tab 可见性推断四态，零摄像头权限、极低 CPU/电量消耗。
  - *方案 B（WebGazer 摄像头眼动追踪）*：持续调用摄像头耗电高、发热明显且环境光敏感，不适合日常全天候无感阅读训练。
- **插件工程框架**：
  - *方案 A（WXT）*：基于 Vite 的新一代浏览器插件主流标准框架，原生内置 `createShadowRootUi`、SPA `wxt:locationchange`、HMR 热更新与 MV3 类型支持，维护活跃度显著优于停滞的 Plasmo/CRXJS。
  - *方案 B（原生 Vite 手写多入口配置）*：需自行处理 Content Script CSS 注入隔离、Service Worker 热重载与 Manifest 生成，样板代码重。

## 3. 最终决策（Decision）
1. 采用 **纯本地 Local-First Chromium MV3 插件架构**，内置独立 `dashboard.html` 全屏分析看板页。
2. 采用 **纯页面行为信号推断四态注意力模型**（`FOCUSED / SKIMMING / STALLED / DISTRACTED`）。
3. 工程技术栈锁定为 **`WXT + React 19 + TypeScript (Strict) + Tailwind CSS + Dexie.js (IndexedDB) + Vitest`**。
4. 所有 IndexedDB 读写统一收敛于同源 `chrome-extension://` 上下文（Background Service Worker 与 Dashboard），Content Script 通过强类型消息总线每 5 秒增量同步心跳。

## 4. 影响与后果（Consequences）
- **正面收益**：开箱即用、零隐私负担、宿主网页零样式污染、核心算法层（`src/core/`）可脱离浏览器在 Vitest 下毫秒级运行完备单测。
- **注意事项**：由于无云端自动备份，必须在 `REQ-008` 提供可靠的本地 JSON 完整备份导入/导出与定期备份温馨提醒。
