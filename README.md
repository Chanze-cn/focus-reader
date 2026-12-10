# FocusReader（清读）

[![CI](https://github.com/Chanze-cn/focus-reader/actions/workflows/ci.yml/badge.svg)](https://github.com/Chanze-cn/focus-reader/actions/workflows/ci.yml)
[![Latest Release](https://img.shields.io/github/v/release/Chanze-cn/focus-reader?label=Download%20Extension&color=0D9488)](https://github.com/Chanze-cn/focus-reader/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-0D9488.svg)](./LICENSE)
[![Manifest V3](https://img.shields.io/badge/Chromium-Manifest%20V3-0284C7.svg)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![Local First](https://img.shields.io/badge/Privacy-100%25%20Local--First-14B8A6.svg)](./docs/knowledge/02-system-architecture.md)

> **简洁清爽、纯本地运行的开源浏览器阅读注意力教练与提速训练插件（Chromium Manifest V3）**
> *A crisp, calm, 100% local-first browser extension for reading attention tracking, dyslexia-friendly visual assistance, and progressive WPM speed training.*

`FocusReader（清读）` 专为希望在日常网页阅读与知识学习中**量化注意力状态、改善阅读障碍（如慢读、跨行串行、长难句卡顿、频繁回读）并循序渐进提升有效阅读速度（EWPM）**而设计。所有数据 100% 存储于本地浏览器（IndexedDB），零云端上报、零隐私负担。

---

## 1. 快速下载与安装（CI 自动构建包）

本项目已配置 GitHub Actions 自动打包流水线（[`.github/workflows/ci.yml`](./.github/workflows/ci.yml)）：**每次推送到 `main` 分支**（或手动触发工作流），在通过类型检查、Lint、单元测试与生产构建后，都会自动打包最新 Chromium MV3 插件包并同步发布。

### 方式一：从 GitHub Releases 直接下载最新版（推荐，免登录）

- **一键直链下载**：[`focus-reader-chrome-mv3.zip`](https://github.com/Chanze-cn/focus-reader/releases/download/latest/focus-reader-chrome-mv3.zip)
- **查看发布说明与 SHA-256 校验**：[GitHub Releases (`latest`)](https://github.com/Chanze-cn/focus-reader/releases/latest)

**在 Chrome / Edge 中安装**：
1. 下载 `focus-reader-chrome-mv3.zip` 并解压到一个固定本地文件夹（不要删除该解压目录）。
2. 浏览器地址栏访问 `chrome://extensions`（Edge 访问 `edge://extensions`）。
3. 打开右上角 **「开发者模式（Developer mode）」**。
4. 点击 **「加载已解压的扩展程序（Load unpacked）」**，选择刚解压出来的文件夹即可使用。

### 方式二：从 GitHub Actions 下载指定提交的构建产物

如需回溯某个特定 `main` 提交的构建包，可进入 [GitHub Actions — CI](https://github.com/Chanze-cn/focus-reader/actions/workflows/ci.yml)，点开对应运行记录，在页面底部的 **Artifacts** 区域下载 `focus-reader-chrome-mv3-v<version>-<sha>`（默认保留 30 天，需登录 GitHub）。

---

## 2. 当前版本与核心功能

当前处于**未正式上线预发布阶段**，起始基线版本号为 `0.0.1`（遵循 [`docs/standards/07-versioning-and-release.md`](./docs/standards/07-versioning-and-release.md) 语义化版本与人工确认发版规范，变更记录见 [`CHANGELOG.md`](./CHANGELOG.md)），已完整实现全部核心能力（`REQ-001` ~ `REQ-011`）：

- **智能文章识别与精准预估**：自动识别网页长文/技术专栏（支持一键手动开启与域名黑白名单），精准统计中英混排字数（代码块智能降权）并基于个人基线预估读完耗时。
- **后台无感注意力四态引擎**：纯页面行为信号推断每秒状态 —— **专注阅读（`FOCUSED`）**、**快速扫读（`SKIMMING`）**、**卡顿挣扎（`STALLED`）**、**切出/走神（`DISTRACTED`）**，清晰对比「实际专注耗时 vs 页面总停留时长」。
- **清爽低干扰页面阅读 HUD**：Shadow DOM 绝对隔离的视口顶部 `3px` 状态色发丝进度条 + 右下角磨砂胶囊浮窗 + 读完温和滑出的 1~5 星理解度自评微卡片。
- **阅读障碍视觉减负与 Pacer 配速训练**：内置防串行 **Reading Ruler 段落聚焦高亮尺**、100% 可逆的 **防串行排版净化模式**，以及按个人基线 `+8%` 温和引导视线推进的 **Pacer 渐进配速训练器**。
- **全屏专注力复盘与成长看板**：横向四态专注时间轴色带、向上回读与卡顿段落热点诊断、注意力耐力疲劳临界点分析、长期 **WPM / 有效阅读速度（EWPM）** 与 **每千字回读率** 进步趋势图，支持 JSON/CSV 本地导入导出。

---

## 3. 提示词归档中心与一句话驱动开发

项目所有人类启动指令与多 Agent 协作模板均已归档在 **[`docs/prompts/`](./docs/prompts/INDEX.md)** 中，任何 Agent 进仓查阅 [`docs/prompts/INDEX.md`](./docs/prompts/INDEX.md) 即可匹配每一类研发工作对应的标准提示词模板：

### 最常用启动指令（`#CMD-AUTO-NEXT`：支持单窗口顺延或多窗口同时粘贴并发跑！）
```text
请先读取 AGENTS.md、docs/knowledge/00-AI-CHEATSHEET.md、docs/knowledge/05-multi-agent-topology.md 与 docs/requirements/REQ-INDEX.md：
1. 运行 `git worktree list` 与 `git branch --list "feat/REQ-*"` 检查当前在途并行任务，自动找出第一个「前置依赖全部为 DONE + 状态为 READY + 无活跃分支/worktree 占用 + 与在途任务无 zone 写锁冲突」的需求文档；
2. 严禁在主仓库根目录切换分支！必须严格按 AGENTS.md Phase 2 基于最新 main 创建（或复用宿主已分配的）独立 git worktree 隔离工作区进行开发、测试门禁验证与知识库回写；
3. 验证全绿提交后，按 Phase 6 在独立 worktree 内先 `git rebase main` 追平最新主干并复验，再 `--no-ff` 合并进主仓库 main、推送至 GitHub (origin main)，最后卸载清理临时 worktree 与已合并分支。
```

### 多 Agent 并行开发编排指令（`#CMD-MULTI-AGENT-WAVE`：适合 `REQ-003` 完成后三路并行）
```text
请以主控编排者（Orchestrator）身份运行：先读取 AGENTS.md、docs/knowledge/00-AI-CHEATSHEET.md、docs/knowledge/05-multi-agent-topology.md 与 docs/prompts/02-multi-agent-subtask-templates.md，检查 REQ-INDEX.md 中已解锁且互不冲突的 READY 需求，按模块写锁边界并行派发 Builder 子 Agent 开发、派发 Verifier 独立验收，最后统一汇总更新 REQ-INDEX.md 与速查表并完成提交。
```

*(更多指令如指定单需求 `#CMD-SINGLE-REQ`、新想法立项 `#CMD-DRAFT-REQ`、独立审查 `#TPL-VERIFIER`、Bug 修复 `#TPL-BUGFIX`、特殊站点适配 `#TPL-SITE-ADAPT`、UI 走查 `#TPL-UI-POLISH`、知识库漂移巡检 `#TPL-DRIFT-AUDIT` 均归档于 [`docs/prompts/`](./docs/prompts/INDEX.md))*

---

## 4. 项目文档体系全景导航

```text
focus-reader/
├── AGENTS.md                                      # AI Agent 最高执行宪章（6 阶段闭环协议与红线禁令）
├── CLAUDE.md                                      # Claude Code 兼容入口指引
└── docs/
    ├── prompts/                                   # 【零、提示词归档中心与多 Agent 模板库】
    │   ├── INDEX.md                               # 全局 11 类工作场景 -> 角色 -> 标准提示词路由总表
    │   ├── 01-user-command-templates.md           # 人类开发者日常一句话派发指令合集
    │   ├── 02-multi-agent-subtask-templates.md    # 多 Agent 四角色（规划/构建/验收/知识维护）子任务派发模板
    │   └── 03-specialized-workflow-prompts.md     # Bug 修复、站点适配、清爽 UI 走查与知识库漂移巡检模板
    │
    ├── standards/                                 # 【一、六大工程与设计标准规范】
    │   ├── 01-git-workflow.md                     # Git 分支策略、Conventional Commits 与版本号规范
    │   ├── 02-directory-structure.md              # WXT + React 目录结构、命名规范与单向分层依赖铁律
    │   ├── 03-coding-standards.md                 # TS Strict、React 19、MV3 Shadow DOM 隔离、性能与单测规范
    │   ├── 04-ui-design-system.md                 # “简洁清爽 + 阅读障碍友好” UI 设计系统与色彩/排版 Token
    │   ├── 05-knowledge-base-spec.md              # 项目知识库维护、ADR 机制与 Agent 读写回填协议
    │   └── 06-requirement-driven-dev.md           # 需求生命周期状态机与单句提示词派发标准
    │
    ├── knowledge/                                 # 【二、面向 AI 的三级渐进式项目知识库（SSOT）】
    │   ├── 00-AI-CHEATSHEET.md                    # [L0 必读] AI 一页式全局高密度速查表（命令/红线/公式/表索引/Token/文件路由）
    │   ├── INDEX.md                               # [L0 路由] 任务意图 -> 最小必读切片路由器与 Grep 锚点字典
    │   ├── 01-product-vision-and-glossary.md      # [L1 专题] 产品愿景与全局统一术语表（WPM / EWPM / 回读 / 卡顿定义）
    │   ├── 02-system-architecture.md              # [L1 专题] MV3 四端协同架构、同源存储收口与跨端消息总线字典
    │   ├── 03-attention-and-wpm-engine.md         # [L1 专题] 文章提取、中英计字、注意力四态状态机与配速算法数学模型
    │   ├── 04-data-model-and-storage.md           # [L1 专题] Dexie (IndexedDB) 表结构、chrome.storage 配置与备份 Schema
    │   ├── 05-multi-agent-topology.md             # [L1 编排] 多 Agent 三级加载、四角色权限矩阵与 7 大模块并行写锁地图
    │   ├── adr/                                   # [L2 深潜] 架构决策记录（ADR-000 模板、ADR-001 纯本地 WXT 技术选型）
    │   └── dev-logs/                              # [L2 交接] 带机器友好 YAML 导出接口头的 Agent 开发交接日志目录
    │
    ├── roadmap/                                   # 【三、整体开发计划】
    │   └── DEVELOPMENT-PLAN.md                    # M1 ~ M5 五阶段里程碑路线图、并行策略与风险化解方案
    │
    └── requirements/                              # 【四、可执行需求仓库】
        ├── REQ-INDEX.md                           # 需求状态总表、依赖拓扑图与即拷即用 Prompt 清单
        ├── REQ-TEMPLATE.md                        # 标准可执行需求文档模板
        ├── REQ-001-project-scaffold.md            # [M1] 工程脚手架、UI Token、存储层与消息总线基建
        ├── REQ-002-article-detector-and-parser.md # [M2] 智能文章识别、正文提取、中英混合计字与站点规则引擎
        ├── REQ-003-attention-tracking-engine.md   # [M2] 注意力四态引擎、回读与卡顿诊断及 5 秒心跳持久化
        ├── REQ-004-inpage-reading-hud.md          # [M2] 页面清爽 3px 进度条、胶囊 HUD 与读后理解度自评卡片
        ├── REQ-005-popup-and-site-rules.md        # [M2] 360px Popup 快捷控制台与当前站点黑白名单开关
        ├── REQ-006-reading-assist-and-pacer.md    # [M3] 视觉减负辅助（高亮尺、排版净化）与 Pacer 配速训练器
        ├── REQ-007-analytics-dashboard.md         # [M4] 全屏专注时间轴复盘、瓶颈诊断与长期 WPM/EWPM 成长看板
        └── REQ-008-settings-and-data-backup.md    # [M5] 个性化设置、黑白名单管理表与本地 JSON/CSV 导入导出
```

---

## 5. 本地开发与手动构建

使用 Node.js 22.13 或更新的 LTS 版本，以及 `package.json` 指定的 pnpm 版本。

```bash
# 安装依赖
pnpm install

# 启动开发热更新构建
pnpm dev

# 运行全套质量门禁（类型检查 + 代码规范 + 单元测试 + 生产打包）
pnpm typecheck && pnpm lint && pnpm test && pnpm build

# 打包 Chrome 扩展
pnpm zip
```

**在 Chrome / Edge 中加载插件**：
1. 浏览器地址栏访问 `chrome://extensions`（Edge 访问 `edge://extensions`）。
2. 打开右上角 **「开发者模式（Developer mode）」**。
3. 点击 **「加载已解压的扩展程序（Load unpacked）」**，选择本项目构建生成的 `.output/chrome-mv3` 文件夹即可体验。

---

## 6. 参与开源贡献与协议（Contributing & License）

- 欢迎提交 Issue 与 Pull Request！参与开发前请参阅 [`CONTRIBUTING.md`](./CONTRIBUTING.md) 与 [`AGENTS.md`](./AGENTS.md)。
- 本项目基于 **[MIT License](./LICENSE)** 开源发布。
