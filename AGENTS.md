# AGENTS.md — FocusReader（清读）AI Agent 最高开发宪章

> **适用对象**：所有参与本仓库开发、测试、重构与文档维护的 AI Coding Agents（包括但不限于 Antigravity、Claude Code、Cursor、Codex、Windsurf 等）及人类开发者。
> **核心原则**：**规范先行（Spec-First） · 面向 AI 速查检索（AI-Native KB） · 多 Agent 写锁隔离 · 验收闭环（Verified Delivery）**。

---

## 0. AI 极速启动与提示词路由卡（AI Quick-Boot Card）

**任何 Agent 进入本仓库执行任务时，必须首先建立以下三项全局定位**：
1. **全局高密度速查表（必读 L0 上下文）**：[`docs/knowledge/00-AI-CHEATSHEET.md`](./docs/knowledge/00-AI-CHEATSHEET.md) —— 1 页浓缩全仓命令、8 大红线、全部核心算法公式阈值、4 张数据库表索引、消息字典、清爽 UI Token 与「业务概念 -> 源码路径 -> 单测路径」精确映射表。
2. **工作场景 -> 标准提示词模板路由总表**：[`docs/prompts/INDEX.md`](./docs/prompts/INDEX.md) —— 归档了所有工作流（单需求开发、多 Agent 并行编排、子 Agent 角色派发、独立审查验收、新需求起草、Bug 修复、站点正文适配、UI 清爽走查、知识库漂移巡检）对应的标准提示词模板。**主控 Agent 向子 Agent 派发任务时必须套用其中的角色模板**。
3. **多 Agent 并行拓扑与模块写锁边界**：[`docs/knowledge/05-multi-agent-topology.md`](./docs/knowledge/05-multi-agent-topology.md) —— 定义三级渐进式上下文加载协议、四大角色读写权限矩阵及 7 大代码分区（`ZONE-*`），确保多 Agent 并行开发零合并冲突。

---

## 1. 项目定位与技术栈速览

- **项目名称**：`FocusReader`（中文名：**清读**）
- **产品形态**：纯本地浏览器插件（Chromium Manifest V3，含页面内轻量 HUD 浮条、视觉阅读辅助层、Popup 快捷面板、内置全屏数据看板 Tab 页）
- **核心目标**：为希望提升阅读专注力、改善阅读障碍（如慢读、串行、频繁回读、注意力易分散）的用户，提供**后台无感注意力监测、阅读进度与耗时对比、回读与卡顿诊断、视觉减负辅助、循序渐进配速训练（Pacer）以及长期阅读效率（WPM / 有效 WPM）成长看板**。
- **核心技术栈**：
  - 插件框架：`WXT`（基于 Vite 的现代浏览器扩展框架，Manifest V3）
  - UI 框架：`React 19` + `TypeScript 5.x (Strict)` + `Tailwind CSS`
  - 图表与图标：`Recharts`（或轻量 SVG 图表组件）+ `Lucide React`
  - 本地存储：`Dexie.js`（IndexedDB 封装，存储阅读会话、时间轴切片与统计数据）+ `chrome.storage.local`（存储轻量配置与站点规则）
  - 测试框架：`Vitest` + `@testing-library/react` + `fake-indexeddb`
  - 包管理器：`pnpm`

---

## 2. 一句话驱动开发协议（Standard Agent Execution SOP）

当用户向你发送类似以下指令时：
> **「请遵循 `AGENTS.md` 规范，读取并执行 `docs/requirements/REQ-xxx-*.md` 的开发任务。」**

你 **必须严格按顺序执行以下 6 个阶段**，不得跳步：

### Phase 1：三级渐进式上下文装载与并行防撞车校验（Context & Parallel Lock Check）
1. **加载 L0 全局速查表**：先读 [`docs/knowledge/00-AI-CHEATSHEET.md`](./docs/knowledge/00-AI-CHEATSHEET.md) 建立全局契约与代码路径锚点。
2. **并行占锁扫描（防多会话撞车）**：执行 `git worktree list` 与 `git branch --list "feat/REQ-*"`，查看当前有哪些需求正在被其他并行会话开发：
   - 若用户让你“自动认领下一个 READY 需求”，在 `REQ-INDEX.md` 中挑选 `depends_on` 全部为 `DONE` 且 `status: READY` 的需求时，**必须自动跳过已存在活跃 worktree / `feat/REQ-*` 分支的需求**，且**跳过与在途活跃任务存在相同写锁分区（`zone`）重叠的需求**！
   - 若用户指定了某个具体 `REQ-xxx`，校验其 `depends_on` 均已 `DONE` 且无其他 worktree 正在重复改同一个 `REQ-xxx`。
3. **加载 L1 目标需求契约与 L2 上游交接日志**：完整阅读目标 `docs/requirements/REQ-xxx-*.md` 及其 `context_docs` 列出的规范与知识库文档；按需读取上游 `docs/knowledge/dev-logs/REQ-*-dev-log.md` 前 25 行 YAML `exported_entrypoints`。

### Phase 2：创建隔离 Git Worktree 工作树（严禁在主目录切换分支！）
> **核心铁律**：可能有多个会话/Agent 正在同时并行开发其他需求，因此**主仓库根目录（`<MAIN_REPO>`，即 `git worktree list` 第一行路径）必须永远停留在 `main` 分支，严禁在主仓库根目录执行 `git checkout/switch` 切换分支！**

1. **创建或校验独立 Worktree（始终以 `main` 为唯一基线，严禁从其他 `feat/*` 套娃切出）**：
   - **情况 A（当前 `pwd -P` 位于主仓库根目录 `<MAIN_REPO>`）**：在 `.worktrees/` 下新建物理隔离工作树，此后所有文件读写、依赖安装与测试构建**一律在该 Worktree 目录内执行**：
     ```bash
     git worktree add -b feat/REQ-xxx-<short-slug> .worktrees/REQ-xxx-<short-slug> main
     cd .worktrees/REQ-xxx-<short-slug>
     pnpm install --frozen-lockfile --prefer-offline
     ```
   - **情况 B（宿主工具如 Codex Worktree / Antigravity 已自动将你置于外部独立 Worktree，即 `pwd -P != <MAIN_REPO>`）**：直接在当前隔离 Worktree 内以 `main` 为基线切出特性分支：
     ```bash
     git checkout -B feat/REQ-xxx-<short-slug> main
     pnpm install --frozen-lockfile --prefer-offline
     ```
2. **在当前隔离 Worktree 内**将目标 `REQ-xxx-*.md`（及单任务模式下的 `REQ-INDEX.md`）状态更新为 `IN_PROGRESS`（严禁去污染主目录 `<MAIN_REPO>` 的未提交工作区）。

### Phase 3：契约驱动实现（Spec-Driven Implementation）
1. **目录与分层铁律**：严格遵守 `docs/standards/02-directory-structure.md`。核心算法与状态机必须放在 `src/core/` 纯 TypeScript 层，禁止与 React 组件耦合。
2. **代码与插件安全铁律**：严格遵守 `docs/standards/03-coding-standards.md`。页面注入 UI 必须使用 Shadow DOM 隔离样式；滚动与键鼠信号采集必须使用 `{ passive: true }` 与节流采样。显式快捷键可按 `STD-03` §3.2 阻止匹配按键的默认行为。
3. **UI 清爽简洁铁律**：所有界面元素严格遵循 `docs/standards/04-ui-design-system.md` 定义的色彩 Token、圆角、留白与 `tabular-nums` 等宽数字排版，禁止擅自引入高饱和刺眼配色或繁杂阴影。
4. **数据模型单一事实源**：数据库表结构、枚举值、消息通信协议必须严格对齐 `docs/knowledge/03-attention-and-wpm-engine.md` 与 `docs/knowledge/04-data-model-and-storage.md`。禁止私自发明与知识库冲突的字段名。

### Phase 4：自动化验证与验收门禁（Quality & Acceptance Gate）
在宣告开发完成前，必须执行并通过以下全部检查：
1. 类型检查：`pnpm typecheck`（0 error）
2. 代码规范：`pnpm lint`（0 error）
3. 单元测试：`pnpm test`（所有历史测试与本需求新增测试 100% 通过）
4. 构建验证：`pnpm build`（成功产出 `.output/chrome-mv3` 扩展包）
5. 逐条核对目标 `REQ-xxx` 文档中的 **验收标准（Acceptance Criteria）**，将已验证通过的条目勾选为 `[x]`。

### Phase 5：知识库、速查表回写与状态收口（Knowledge Writeback & `DONE`）
按照 `docs/standards/05-knowledge-base-spec.md` 完成文档同步：
1. 若本需求新增/变更了架构模块、导出路径、数据字段或阈值常量，同步更新 `docs/knowledge/` 下对应专题文档，**并同步更新 [`docs/knowledge/00-AI-CHEATSHEET.md`](./docs/knowledge/00-AI-CHEATSHEET.md) 速查表**（重大架构变更需在 `docs/knowledge/adr/` 新增 ADR）。
2. 在 `docs/knowledge/dev-logs/` 下创建带机器可读 YAML 头（`exported_entrypoints`）的开发记录 `REQ-xxx-dev-log.md`。
3. 将 `REQ-xxx-*.md` 与 `docs/requirements/REQ-INDEX.md` 的状态更新为 `DONE`（注：若处于多 Agent 并行 Builder 子任务模式，遵照 `05-multi-agent-topology.md` 由主控或 Librarian 统一更新 `REQ-INDEX.md`）。

### Phase 6：Worktree 内提交、发起合入与版本号确认，获批后再合入 `main` 并清理
严格按照 `docs/standards/01-git-workflow.md` 第 1.1 节与 `docs/standards/07-versioning-and-release.md`（及 `.agents/skills/version-and-release/SKILL.md`）执行**人工确认制收口**：
1. **在当前隔离 Worktree 内提交开发变更并生成版本号建议（严禁未经确认直接合入 `main` 或推送！）**：
   ```bash
   git add .
   git commit -m "feat(<scope>): <subject> [REQ-xxx]"
   pnpm version:suggest
   ```
   向用户呈报「合入 `main` 与版本号确认单」（包含改动摘要、门禁结果、当前版本、建议版本号及备选方案），**停下等待用户明确确认**：(a) 是否合入 `main` 并推送；(b) 采用哪个目标版本号（以及是否打 Tag）。
2. **仅在收到用户明确确认后**，按确认结果执行版本升级（若变更版本号）、变基追平并合入主目录 `main` 推送 GitHub：
   ```bash
   # 若用户确认升级版本号：
   pnpm version:bump <confirmed-version>
   git add package.json CHANGELOG.md
   git commit -m "chore(release): bump version to v<confirmed-version>"

   # 追平最新 main 并复验
   git rebase main
   pnpm version:check && pnpm typecheck && pnpm test

   # 合入主仓库根目录 <MAIN_REPO> 的 main 并推送至 GitHub
   git -C "<MAIN_REPO>" merge --no-ff feat/REQ-xxx-<short-slug> -m "merge(main): integrate feat/REQ-xxx-<short-slug> [REQ-xxx]"
   # 若用户确认打 Tag：git -C "<MAIN_REPO>" tag -a v<confirmed-version> -m "Release v<confirmed-version>"
   git -C "<MAIN_REPO>" push origin main
   ```
3. **卸载清理临时 Worktree 与已合并分支**：
   - 若为自建 `.worktrees/REQ-xxx-<short-slug>`：`cd "<MAIN_REPO>" && git worktree remove .worktrees/REQ-xxx-<short-slug> && git branch -d feat/REQ-xxx-<short-slug> && git worktree prune`
   - 若为宿主工具外部托管 Worktree（如 `.codex/worktrees/...`）：`git checkout --detach && git -C "<MAIN_REPO>" branch -d feat/REQ-xxx-<short-slug>`

---

## 3. 仓库文档全局导航地图

### 3.1 开发标准规范（`docs/standards/`）
| 编号 | 文档路径 | 核心内容 | 何时必读 |
| :--- | :--- | :--- | :--- |
| S-01 | `docs/standards/01-git-workflow.md` | 分支策略、Conventional Commits、版本号规范 | 每次创建分支与提交代码前 |
| S-02 | `docs/standards/02-directory-structure.md` | 目录树标准、文件命名规范、单向依赖架构铁律 | 新增任何目录或文件前 |
| S-03 | `docs/standards/03-coding-standards.md` | TS 严格模式、React 19、MV3 隔离/性能/安全、单测标准 | 编写任何业务代码与测试时 |
| S-04 | `docs/standards/04-ui-design-system.md` | 简洁清爽 + 阅读障碍友好设计系统（色彩、字体、间距、组件规范） | 编写 HUD、Popup、看板、辅助层 UI 时 |
| S-05 | `docs/standards/05-knowledge-base-spec.md` | 知识库目录结构、ADR 规范、Agent 读写回填协议 | 查阅设计或完成开发回写文档时 |
| S-06 | `docs/standards/06-requirement-driven-dev.md` | 需求文档生命周期、一句话提示词模板、拆分原则 | 新增/修改需求单或派发 Agent 任务时 |
| S-07 | `docs/standards/07-versioning-and-release.md` | SemVer 2.0.0 + MV3 版本规范、预发布 `0.x.y` 策略、合入与版本人工确认门禁 | 每次准备合入 `main` 或调整版本号前 |

### 3.2 面向 AI 的项目知识库（`docs/knowledge/`）
| 编号 | 加载层级 | 文档路径 | 核心内容 |
| :--- | :---: | :--- | :--- |
| **KB-CS** | **L0 必读** | `docs/knowledge/00-AI-CHEATSHEET.md` | **AI 一页式全局高密度速查表**（命令、红线、公式阈值、表索引、Token、源码路由表） |
| K-00 | L0 路由 | `docs/knowledge/INDEX.md` | 面向 AI 的任务意图检索路由总表与锚点字典 |
| K-01 | L1 专题 | `docs/knowledge/01-product-vision-and-glossary.md` | 产品愿景、核心场景与统一领域术语表（WPM / EWPM / 回读 / 卡顿等） |
| K-02 | L1 专题 | `docs/knowledge/02-system-architecture.md` | MV3 四端协同架构图、同源存储收口、消息总线协议、SPA 生命周期 |
| K-03 | L1 专题 | `docs/knowledge/03-attention-and-wpm-engine.md` | 正文识别、中英混合计字、注意力四态状态机、回读诊断与配速算法公式 |
| K-04 | L1 专题 | `docs/knowledge/04-data-model-and-storage.md` | IndexedDB（Dexie）表结构定义、`chrome.storage` Schema、导入导出格式 |
| K-05 | L1 编排 | `docs/knowledge/05-multi-agent-topology.md` | **多 Agent 协同规范**：三级上下文加载、四角色权限矩阵、7 大模块并行写锁地图 |

### 3.3 提示词归档中心、开发计划与需求仓库
- **提示词归档与路由总表**：`docs/prompts/INDEX.md`（含 `01-人类派发指令`、`02-多Agent角色子任务模板`、`03-专项调试与巡检模板`）
- **开发总路线图**：`docs/roadmap/DEVELOPMENT-PLAN.md`
- **需求总索引表**：`docs/requirements/REQ-INDEX.md`
- **需求标准模板**：`docs/requirements/REQ-TEMPLATE.md`

---

## 4. 红线禁令（Hard Prohibitions）

1. **禁止跳过文档盲写代码**：未阅读目标 `REQ` 及其 `context_docs` 前，严禁直接生成业务代码。
2. **禁止污染宿主页面**：Content Script 严禁向宿主页面注入全局未隔离的 CSS reset（如全局 `*`、`body` 不可逆样式修改）；所有插件浮层必须在 Shadow DOM 内渲染。
3. **禁止隐私越界**：所有阅读行为与统计数据 100% 存储于用户本地浏览器，严禁任何未经声明的外部网络上报；默认不保存网页完整正文原文（仅保存标题、URL、域名、字数与段落级统计特征）。
4. **禁止伪造验收状态**：若某项测试失败或环境受限无法验证，必须如实报告并将状态保持在 `IN_PROGRESS` 或标记 `BLOCKED`，严禁直接勾选 `[x]` 并标记 `DONE`。
5. **禁止在主目录切分支、禁止分支套娃、禁止未经用户确认合入 `main`**：严禁在主仓库根目录（`<MAIN_REPO>`）执行 `git checkout/switch` 切换分支（所有开发一律使用独立 `git worktree`）；严禁从非 `main` 分支套娃切出新分支；验证通过后必须先向用户提出**合入建议与版本号建议**，仅在获得用户明确确认后再变基合入 `<MAIN_REPO>` 的 `main`、推送 `origin main` 并清理临时 worktree 与分支。
