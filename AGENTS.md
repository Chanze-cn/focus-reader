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

### Phase 1：三级渐进式上下文装载与前置校验（Context Loading）
1. **加载 L0 全局速查表**：先读 [`docs/knowledge/00-AI-CHEATSHEET.md`](./docs/knowledge/00-AI-CHEATSHEET.md) 建立全局契约与代码路径锚点。
2. **加载 L1 目标需求契约**：完整阅读目标需求文档 `docs/requirements/REQ-xxx-*.md`，检查顶部 YAML Frontmatter 中的：
   - `status`：确认不是 `DONE`（若已是 `DONE`，向用户确认是否需要重做或增量修改）。
   - `depends_on`：打开 `docs/requirements/REQ-INDEX.md`，确认所有前置依赖需求均已处于 `DONE` 状态。若前置未完成，**立即中止并明确告知用户需要先执行哪个 REQ**。
   - `context_docs`：**逐一完整阅读**该字段列出的规范文档（`docs/standards/*`）与知识库专题章节（`docs/knowledge/*`）。
3. **加载 L2 上游交接日志（按需）**：若依赖了前置 `REQ`，读取 `docs/knowledge/dev-logs/` 下对应上游日志顶部的 YAML `exported_entrypoints` 了解可复用 API。

### Phase 2：校验 `main` 基线、创建特性分支与锁定状态（Branch from `main` & `IN_PROGRESS`）
1. **强制校验 `main` 基线（严禁分支套娃）**：
   - 运行 `git branch --show-current` 与 `git status`。
   - 若当前不在 `main` 分支（例如停留在未合并的旧 `feat/*` 分支），**严禁直接基于旧特性分支拉取新分支**！若旧分支已完成且无冲突，须先确认或向用户报告合入 `main`；所有新需求分支**必须显式以 `main` 为唯一起始基线**：
     ```bash
     git checkout main
     git checkout -b feat/REQ-xxx-<short-slug> main
     ```
2. 将目标 `REQ-xxx-*.md` 中的 `status` 更新为 `IN_PROGRESS`，填写 `updated_at`。
3. 同步更新 `docs/requirements/REQ-INDEX.md` 中对应行的状态为 `IN_PROGRESS`（多 Agent 并行 Builder 子任务跳过总表修改，由主控统一维护）。

### Phase 3：契约驱动实现（Spec-Driven Implementation）
1. **目录与分层铁律**：严格遵守 `docs/standards/02-directory-structure.md`。核心算法与状态机必须放在 `src/core/` 纯 TypeScript 层，禁止与 React 组件耦合。
2. **代码与插件安全铁律**：严格遵守 `docs/standards/03-coding-standards.md`。页面注入 UI 必须使用 Shadow DOM 隔离样式；滚动/键鼠事件监听必须使用 `{ passive: true }` 与节流采样，禁止阻塞宿主网页主线程。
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

### Phase 6：规范化提交、合入 `main`、清理分支并推送 GitHub（Commit, Merge, Cleanup & Push）
严格按照 `docs/standards/01-git-workflow.md` 第 1.1 节执行完整收口，**不得将仓库遗留在 `feat/*` 分支上结束任务**：
1. **在特性分支提交**：
   ```bash
   git add .
   git commit -m "feat(<scope>): <subject> [REQ-xxx]"
   ```
2. **切回 `main` 并 `--no-ff` 合入主干**（单 Agent 标准模式必做；仅当处于多 Agent 并行 Builder 子任务时交由主控统一合并）：
   ```bash
   git checkout main
   git merge --no-ff feat/REQ-xxx-<short-slug> -m "merge(main): integrate feat/REQ-xxx-<short-slug> [REQ-xxx]"
   ```
3. **删除临时特性分支、推送到 GitHub 远端并校验归位**：
   ```bash
   git branch -d feat/REQ-xxx-<short-slug>
   git push origin main        # 同步推送至 GitHub 开源仓库（沙箱受限时申请网络权限推送）
   git branch --show-current   # 必须输出 main
   git status                  # 必须为 working tree clean
   ```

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
5. **禁止分支套娃与悬空不合 `main`**：严禁在非 `main` 分支（如上一个 `feat/REQ-*`）上继续拉新分支；单 Agent 开发完成并通过验证后，必须合并回 `main` 并删除临时 `feat/` 分支，严禁结束任务时将 `HEAD` 遗留在特性分支上。
