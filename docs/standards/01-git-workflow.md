---
doc_id: STD-01
title: Git 工作流与提交规范
status: ACTIVE
last_updated: 2026-12-09
---

# 01. Git 工作流与提交规范（Git Workflow & Commit Standards）

本规范定义了 `FocusReader` 项目的分支管理策略、提交信息格式、需求追溯机制以及版本发布准则。所有人类开发者与 AI Agent 均须严格遵循。

---

## 1. 分支管理策略（Trunk-Based Feature Workflow）

采用轻量级主干开发 + 需求特性分支模型，保持分支拓扑清晰线性：

- **`main`**：主干稳定分支。任何时刻在 `main` 分支执行 `pnpm test` 与 `pnpm build` 必须 100% 通过。
- **`feat/REQ-<编号>-<简短英文描述>`**：需求功能开发分支。
  - 示例：`feat/REQ-002-article-detector`、`feat/REQ-004-inpage-hud`
- **`fix/REQ-<编号>-<问题简述>`** 或 **`fix/<问题简述>`**：缺陷修复分支。
  - 示例：`fix/REQ-003-scroll-idle-timer`、`fix/spa-url-change-reset`
- **`refactor/<模块>-<简述>`**：不改变外部行为的代码重构分支。
  - 示例：`refactor/tracker-signal-sampler`
- **`docs/<简述>`**：纯规范、知识库或需求文档变更分支。
  - 示例：`docs/add-req-009-pdf-support`

### 分支合并原则
1. 特性分支开发完成并通过全部质量门禁（`typecheck` / `lint` / `test` / `build`）后合并回 `main`。
2. 推荐使用 `--no-ff` 或 Squash Merge（按单个 `REQ` 聚合为清晰提交），合并后及时清理本地已合并特性分支。

---

## 2. Git 提交信息规范（Conventional Commits + REQ 追溯）

所有 Git Commit Message 必须遵循 **Conventional Commits 1.0.0** 扩展格式，并携带需求编号以便双向追溯：

```text
<type>(<scope>): <subject> [REQ-xxx]

[optional body]

[optional footer]
```

> 若本次提交属于不关联具体需求单的通用文档维护或工程杂项，可省略末尾的 `[REQ-xxx]`。

### 2.1 `<type>` 允许类型枚举

| Type | 含义说明 | 示例 |
| :--- | :--- | :--- |
| `feat` | 新增产品功能或实现需求特性 | `feat(hud): add collapsible reading progress capsule [REQ-004]` |
| `fix` | 修复线上或测试发现的 Bug | `fix(tracker): pause active timer when window loses focus [REQ-003]` |
| `docs` | 仅修改文档（标准规范、知识库、需求文档、注释） | `docs(knowledge): update EWPM formula boundary conditions` |
| `style` | 不影响代码运行逻辑的格式调整（空格、分号、格式化） | `style(ui): format dashboard chart components` |
| `refactor` | 既不新增功能也不修复 Bug 的代码结构优化 | `refactor(detector): extract CJK word tokenizer utility` |
| `perf` | 性能优化（降低 CPU/内存占用、减少重渲染） | `perf(tracker): throttle scroll listener to 200ms window` |
| `test` | 新增或修正单元测试 / 集成测试 | `test(tracker): add regression detection edge-case specs [REQ-003]` |
| `build` | 构建配置、WXT 配置、外部依赖升级 | `build(deps): initialize WXT with React 19 and Tailwind [REQ-001]` |
| `chore` | 辅助工具、脚本、配置文件变更 | `chore(lint): configure eslint and prettier rules [REQ-001]` |
| `revert` | 回滚历史提交 | `revert: feat(pacer): experimental auto-scroll mode` |

### 2.2 `<scope>` 模块作用域枚举

必须从以下标准作用域中选择，保持日志可检索性：

- `scaffold`：工程脚手架与基础设施
- `detector`：文章页面识别、正文抽取与字数统计引擎
- `tracker`：行为信号采集、注意力状态机、回读与卡顿诊断
- `hud`：页面内嵌轻量阅读进度条与读后理解度自评卡片
- `assist`：视觉减负辅助（Reading Ruler 高亮尺、防串行排版净化）
- `pacer`：循序渐进配速训练引擎与引导层
- `popup`：浏览器右上角插件弹窗与站点黑白名单快捷开关
- `dashboard`：内置全屏专注力与阅读能力成长看板
- `storage`：IndexedDB（Dexie）、`chrome.storage` 与备份导入导出
- `messaging`：MV3 跨端消息通信协议
- `ui`：通用基础 UI 组件与设计系统 Token
- `docs`：规范、知识库与需求文档

### 2.3 `<subject>` 书写准则

1. 使用**英文祈使句**（如 `add` / `implement` / `fix` / `update`）或**简明中文动宾短语**（同一仓库推荐统一英文或统一中文，建议英文 subject + 中文详细 body，便于自动化 changelog 生成）。
2. 首字母小写，结尾**不加句号**，总长度控制在 **72 字符以内**。
3. **Body 正文（推荐填写）**：当一次提交完成整个 `REQ-xxx` 时，在 Body 中用 3~5 行列出核心交付点与测试通过情况。

#### 标准提交完整示例

```text
feat(tracker): implement 4-state attention state machine and WPM engine [REQ-003]

- Add passive scroll, viewport dwell, mouse/key, and visibility signal collectors
- Implement FOCUSED / SKIMMING / STALLED / DISTRACTED state transitions
- Add upward scroll regression counter and paragraph stall hotspot detector
- Achieve 94% unit test coverage on src/core/tracker

Refs: REQ-003
```

---

## 3. 提交粒度与质量门禁（Commit Hygiene & Gates）

1. **原子性提交（Atomic Commits）**：
   - 每个 Commit 应当是一个逻辑自洽、可独立通过编译与测试的最小单元。
   - 严禁将不相关的重构、格式化与新功能混杂在同一个 Commit 中。
2. **提交前强制自检清单（Pre-Commit Gate）**：
   - [ ] `pnpm typecheck` 通过（无 TypeScript 编译错误）
   - [ ] `pnpm lint` 通过（无 ESLint 错误与未使用的变量）
   - [ ] `pnpm test` 通过（全部单元测试绿色）
   - [ ] 未遗留 `console.log` 调试垃圾代码、硬编码测试数据或临时文件
   - [ ] 若完成了 `REQ-xxx`，已同步提交 `REQ-INDEX.md`、`REQ-xxx` 状态更新及 `dev-logs` 记录

---

## 4. 语义化版本规范（Semantic Versioning）

项目版本号严格遵循 `MAJOR.MINOR.PATCH`（SemVer 2.0.0），并与 `package.json` 及 WXT `manifest` 版本保持一致：

- **`0.1.0`**：M1 + M2 MVP 核心闭环完成（文章识别 + 注意力追踪 + 页面进度条 HUD + 基础 Popup）。
- **`0.2.0`**：M3 阅读辅助与配速训练上线（Reading Ruler + 排版净化 + Pacer 配速器）。
- **`0.3.0`**：M4 全屏分析看板与阅读问题诊断报告上线。
- **`1.0.0`**：M5 全量功能稳定、导入导出完备、经过真实日常阅读验证的正式版。
- 发布里程碑版本时使用附注标签：`git tag -a v0.1.0 -m "Release v0.1.0: MVP Attention Tracking & HUD"`。
