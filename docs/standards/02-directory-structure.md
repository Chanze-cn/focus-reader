---
doc_id: STD-02
title: 项目目录架构与命名规范
status: ACTIVE
last_updated: 2026-12-09
---

# 02. 项目目录架构与命名规范（Directory Structure & Module Boundaries）

本规范定义了 `FocusReader` 基于 `WXT + React 19 + TypeScript + Tailwind CSS` 的标准目录结构、模块分层边界与文件命名准则。任何 Agent 在新增文件前必须核对本规范，严禁随意在根目录或跨层堆放文件。

---

## 1. 标准目录树全景

```text
focus-reader/
├── AGENTS.md                        # AI Agent 统一开发宪章与单句执行 SOP
├── CLAUDE.md                        # Claude Code 兼容入口
├── README.md                        # 项目介绍、快速上手与 Agent 派发指南
├── package.json                     # 依赖、脚本与版本元数据
├── pnpm-lock.yaml                   # 锁定依赖版本
├── wxt.config.ts                    # WXT 插件构建与 Manifest V3 权限配置
├── tsconfig.json                    # TypeScript 严格模式配置（路径别名 @/* -> ./src/*）
├── vitest.config.ts                 # Vitest 单元测试配置
├── eslint.config.js                 # ESLint Flat Config 规则
├── .prettierrc                      # Prettier 代码格式化配置
├── .editorconfig                    # 编辑器统一缩进配置
├── .gitignore                       # Git 忽略规则
│
├── public/                          # 静态资源（插件图标 icon-16/32/48/128.png）
│   └── icon/
│
├── entrypoints/                     # 【WXT 插件入口层 - 仅做胶水装配，禁放重业务逻辑】
│   ├── background.ts                # MV3 Service Worker（会话汇总、跨 Tab 协调、定时持久化）
│   ├── content.tsx                  # Content Script 入口（页面检测触发、挂载 Shadow DOM HUD/辅助层）
│   ├── popup/                       # 点击浏览器右上角图标弹出的快捷面板
│   │   ├── index.html
│   │   ├── main.tsx
│   │   └── App.tsx
│   └── dashboard/                   # 插件内置全屏数据看板与设置中心（chrome-extension://<id>/dashboard.html）
│       ├── index.html
│       ├── main.tsx
│       └── App.tsx
│
├── src/                             # 【核心源码目录（通过 @/* 别名引用）】
│   ├── types/                       # 全局共享 TypeScript 类型与枚举定义（严格对齐知识库）
│   │   ├── domain.ts                # 阅读会话、注意力状态、诊断事件、配速配置等核心领域类型
│   │   ├── storage.ts               # 数据库实体与用户设置类型
│   │   └── messaging.ts             # 跨端通信消息负载类型
│   │
│   ├── core/                        # 【纯领域引擎层 - 零 React 依赖，可独立在 Node/Vitest 纯函数测试】
│   │   ├── detector/                # 文章识别与正文解析模块
│   │   │   ├── article-detector.ts  # 判断当前网页是否为可阅读文章页
│   │   │   ├── content-extractor.ts # 提取正文段落 DOM 映射与清洗噪声节点
│   │   │   └── word-counter.ts      # 中英日韩（CJK）与拉丁混合文本精准字/词计数与预估耗时
│   │   ├── tracker/                 # 注意力追踪与诊断引擎模块
│   │   │   ├── signal-collector.ts  # 被动采集滚动、视口可见段落、键鼠微活动、Tab 可见性信号
│   │   │   ├── attention-machine.ts # 四态注意力状态机（FOCUSED / SKIMMING / STALLED / DISTRACTED）
│   │   │   ├── diagnostics.ts       # 阅读障碍诊断：向上回读（Regression）与段落卡顿（Stall）检测
│   │   │   └── wpm-calculator.ts    # 实时 WPM、有效阅读速度（EWPM）与滑动窗口平滑计算
│   │   ├── pacer/                   # 配速训练核心算法模块
│   │   │   └── pacer-engine.ts      # 基于段落字数与目标 WPM 的匀速推进调度与渐进提速推荐算法
│   │   └── site-rules/              # 网站自动监控策略匹配模块
│   │       └── rule-matcher.ts      # 域名/路径通配符黑白名单匹配与默认触发决策
│   │
│   ├── storage/                     # 【本地数据持久化层】
│   │   ├── db.ts                    # Dexie.js 实例定义与版本迁移（Schema 唯一入口）
│   │   ├── repositories/            # 数据访问仓储层（封装增删改查，隔离裸 Dexie 调用）
│   │   │   ├── session-repo.ts      # 阅读会话、注意力切片与诊断热点存取
│   │   │   └── stats-repo.ts        # 按日/按周聚合趋势、WPM 成长曲线查询
│   │   ├── settings-store.ts        # 基于 chrome.storage.local 的用户偏好与站点规则强类型封装
│   │   └── backup-service.ts        # 本地 JSON 完整备份导入/导出与 CSV 报表导出
│   │
│   ├── messaging/                   # 【MV3 跨端通信总线】
│   │   ├── bus.ts                   # 类型安全的 sendMessage / onMessage 包装器
│   │   └── handlers.ts              # Background 端消息路由分发器
│   │
│   ├── ui/                          # 【UI 组件层 - 遵循 04-ui-design-system.md】
│   │   ├── styles/
│   │   │   ├── tokens.css           # 全局设计系统 CSS 变量（色彩、圆角、阴影、排版）
│   │   │   ├── tailwind.css         # Popup / Dashboard 使用的 Tailwind 入口样式
│   │   │   └── shadow-ui.css        # Content Script Shadow DOM 专用隔离样式
│   │   ├── primitives/              # 通用无业务原子组件（Button, Switch, Badge, Card, ProgressBar, SegmentedControl, Select, Slider, ConfirmDialog, AlertBanner）
│   │   ├── hud/                     # 页面内嵌阅读进度条、胶囊浮窗、读后理解度自评卡片组件
│   │   ├── assist/                  # 页面视觉辅助组件（ReadingRuler 高亮尺、CleanTypography 净化控制器、PacerOverlay）
│   │   ├── popup/                   # Popup 面板业务组件
│   │   └── dashboard/               # 全屏看板业务视图与图表组件（Overview, SessionTimeline, SpeedGrowth, Diagnostics, Settings）
│   │
│   ├── hooks/                       # React 自定义 Hooks（连接 UI 与 storage/core/messaging）
│   └── utils/                       # 纯通用工具函数（cn 样式合并、时间格式化、防抖节流、URL 规范化）
│
├── tests/                           # 【自动化测试目录 - 结构镜像映射 src/】
│   ├── setup.ts                     # Vitest 全局初始化（fake-indexeddb、chrome API mock）
│   ├── core/
│   ├── storage/
│   └── ui/
│
└── docs/                            # 【项目文档中心】
    ├── standards/                   # 六大工程与设计规范（STD-01 ~ STD-06）
    ├── knowledge/                   # 项目知识库与单一事实源（架构、算法、数据模型、ADR、开发日志）
    ├── roadmap/                     # 项目分阶段开发路线图
    └── requirements/                # 标准化可执行需求单（REQ-INDEX、REQ-TEMPLATE、REQ-001 ~ REQ-008）
```

---

## 2. 模块分层与单向依赖铁律（Layered Dependency Rules）

为保证代码高内聚低耦合、核心算法 100% 可独立单测，严格执行以下单向依赖关系：

```mermaid
flowchart TD
    EP["entrypoints/* (WXT 胶水入口层)"] --> UI["src/ui/* & src/hooks/* (视图交互层)"]
    EP --> MSG["src/messaging/* (跨端通信层)"]
    UI --> MSG
    UI --> STORE["src/storage/* (本地持久化层)"]
    UI --> CORE["src/core/* (纯领域算法引擎层)"]
    MSG --> STORE
    MSG --> CORE
    STORE --> CORE
    STORE --> TYPES["src/types/* & src/utils/* (基础类型与工具层)"]
    CORE --> TYPES
```

### 架构红线约束
1. **`entrypoints/` 轻量化原则**：每个入口文件代码行数原则上不超过 **120 行**，仅负责生命周期挂载、上下文绑定与事件转发，具体状态机或渲染组件一律下沉至 `src/core/` 与 `src/ui/`。
2. **`src/core/` 纯洁性原则**：
   - **严禁**在 `src/core/` 中导入 `react`、`react-dom` 或 `src/ui/*`。
   - **严禁**在 `src/core/` 纯算法模块中直接调用 `Dexie` 数据库读写；数据持久化通过回调接口或由上层协调器调用 `src/storage/` 完成。
3. **存储访问收口原则**：UI 组件与 Background 处理器**严禁**直接操作裸 `db.table('...')` 或裸 `chrome.storage.local.get(...)`，必须统一通过 `src/storage/repositories/*` 与 `settings-store.ts` 访问。

---

## 3. 文件与标识符命名规范（Naming Conventions）

| 资产类别 | 命名风格 | 正例 | 反例 |
| :--- | :--- | :--- | :--- |
| 目录名称 | `kebab-case`（全小写短横线） | `src/core/site-rules/` | `src/core/siteRules/` |
| 普通 TS 逻辑/工具文件 | `kebab-case.ts` | `attention-machine.ts`, `word-counter.ts` | `AttentionMachine.ts` |
| React 组件文件 | `PascalCase.tsx` | `ReadingHud.tsx`, `SpeedTrendChart.tsx` | `reading-hud.tsx` |
| React 自定义 Hook 文件 | `use-<kebab-case>.ts` | `use-active-session.ts`, `use-settings.ts` | `useActiveSession.ts` |
| 单元测试文件 | `<原文件名>.test.ts(x)` | `attention-machine.test.ts` | `test_attention.ts` |
| TypeScript 接口 / 类型 | `PascalCase`（**不加** `I` 前缀） | `ReadingSession`, `AttentionSlice` | `IReadingSession` |
| 常量枚举 / 配置阈值 | `UPPER_SNAKE_CASE` | `DEFAULT_BASELINE_WPM`, `STALL_THRESHOLD_MS` | `defaultBaselineWpm` |
| 函数 / 变量 / 方法 | `camelCase` | `calculateEffectiveWpm`, `activeDurationMs` | ` calc_ewpm` |
| CSS 自定义变量 | `--fr-<category>-<name>` | `--fr-bg-surface`, `--fr-accent-focus` | `--bgColor` |

> **注**：所有注入宿主网页的 DOM 容器 ID、自定义属性或 CSS 变量统一以 **`fr-` / `--fr-`**（FocusReader 缩写）作为命名空间前缀，彻底杜绝与宿主网页命名冲突。
