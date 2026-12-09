# FocusReader（清读）

> **简洁清爽、纯本地运行的浏览器阅读注意力教练与提速训练插件（Chromium Manifest V3）**

`FocusReader（清读）` 专为希望在日常网页阅读与知识学习中**量化注意力状态、改善阅读障碍（如慢读、跨行串行、长难句卡顿、频繁回读）并循序渐进提升有效阅读速度（EWPM）**而设计。所有数据 100% 存储于本地浏览器（IndexedDB），零云端上报、零隐私负担。

---

## 1. 核心特性概览

- **智能文章识别与精准预估**：自动识别网页长文/技术专栏（支持一键手动开启与域名黑白名单），精准统计中英混排字数（代码块智能降权）并基于个人基线预估读完耗时。
- **后台无感注意力四态引擎**：纯页面行为信号推断每秒状态 —— **专注阅读（`FOCUSED`）**、**快速扫读（`SKIMMING`）**、**卡顿挣扎（`STALLED`）**、**切出/走神（`DISTRACTED`）**，清晰对比「实际专注耗时 vs 页面总停留时长」。
- **清爽低干扰页面阅读 HUD**：Shadow DOM 绝对隔离的视口顶部 `3px` 状态色发丝进度条 + 右下角磨砂胶囊浮窗 + 读完温和滑出的 1~5 星理解度自评微卡片。
- **阅读障碍视觉减负与 Pacer 配速训练**：内置防串行 **Reading Ruler 段落聚焦高亮尺**、100% 可逆的 **防串行排版净化模式**，以及按个人基线 `+8%` 温和引导视线推进的 **Pacer 渐进配速训练器**。
- **全屏专注力复盘与成长看板**：横向四态专注时间轴色带、向上回读与卡顿段落热点诊断、注意力耐力疲劳临界点分析、长期 **WPM / 有效阅读速度（EWPM）** 与 **每千字回读率** 进步趋势图，支持 JSON/CSV 本地导入导出。

---

## 2. 一句话驱动任何 AI Agent 执行开发

本仓库已建立完整的 **规范先行（Spec-First）工程体系**。无论你使用 **Antigravity、Claude Code、Cursor、Codex 还是 Windsurf**，只需打开本项目根目录，直接复制以下一句话发送给 Agent 即可启动自动化开发：

### 方式一：让 Agent 自动按拓扑顺序领取下一个待开发需求（推荐）
```text
请阅读 AGENTS.md 与 docs/requirements/REQ-INDEX.md，找出当前第一个前置依赖已完成且状态为 READY 的需求文档，严格按 AGENTS.md 的 6 阶段规范完成开发、测试验证、知识库回写与 Git 提交。
```

### 方式二：指定执行某一份具体需求文档
```text
请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-001-project-scaffold.md 的开发任务。
```

### 方式三：有新想法时，让 Agent 先按标准模板写需求单
```text
我想新增一个需求：【在此描述你的新想法】。请先阅读 AGENTS.md 与 docs/requirements/REQ-TEMPLATE.md，帮我在 docs/requirements/ 下创建对应的标准需求文档并登记到 REQ-INDEX.md（暂不写业务代码），有不确定的细节先向我确认。
```

---

## 3. 项目文档体系全景导航

```text
focus-reader/
├── AGENTS.md                                      # AI Agent 最高执行宪章（6 阶段闭环协议与红线禁令）
├── CLAUDE.md                                      # Claude Code 兼容入口指引
└── docs/
    ├── standards/                                 # 【一、六大工程与设计标准规范】
    │   ├── 01-git-workflow.md                     # Git 分支策略、Conventional Commits 与版本号规范
    │   ├── 02-directory-structure.md              # WXT + React 目录结构、命名规范与单向分层依赖铁律
    │   ├── 03-coding-standards.md                 # TS Strict、React 19、MV3 Shadow DOM 隔离、性能与单测规范
    │   ├── 04-ui-design-system.md                 # “简洁清爽 + 阅读障碍友好” UI 设计系统与色彩/排版 Token
    │   ├── 05-knowledge-base-spec.md              # 项目知识库维护、ADR 机制与 Agent 读写回填协议
    │   └── 06-requirement-driven-dev.md           # 需求生命周期状态机与单句提示词派发标准
    │
    ├── knowledge/                                 # 【二、项目知识库（单一事实源 SSOT）】
    │   ├── INDEX.md                               # 知识库总索引
    │   ├── 01-product-vision-and-glossary.md      # 产品愿景与全局统一术语表（WPM / EWPM / 回读 / 卡顿定义）
    │   ├── 02-system-architecture.md              # MV3 四端协同架构、同源存储收口与跨端消息总线字典
    │   ├── 03-attention-and-wpm-engine.md         # 文章提取、中英计字、注意力四态状态机与配速算法数学模型
    │   ├── 04-data-model-and-storage.md           # Dexie (IndexedDB) 表结构、chrome.storage 配置与备份 Schema
    │   ├── adr/                                   # 架构决策记录（ADR-000 模板、ADR-001 纯本地 WXT 技术选型）
    │   └── dev-logs/                              # 每次 REQ 交付后的 Agent 开发交接日志目录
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

## 4. 本地开发与浏览器加载说明（完成 `REQ-001` 后适用）

```bash
# 安装依赖
pnpm install

# 启动开发热更新构建
pnpm dev

# 运行全套质量门禁（类型检查 + 代码规范 + 单元测试 + 生产打包）
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

**在 Chrome / Edge 中加载插件**：
1. 浏览器地址栏访问 `chrome://extensions`（Edge 访问 `edge://extensions`）。
2. 打开右上角 **「开发者模式（Developer mode）」**。
3. 点击 **「加载已解压的扩展程序（Load unpacked）」**，选择本项目构建生成的 `.output/chrome-mv3` 文件夹即可体验。
