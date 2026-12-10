---
doc_id: STD-01
title: Git 工作流与提交规范
status: ACTIVE
last_updated: 2026-12-09
---

# 01. Git 工作流与提交规范（Git Workflow & Commit Standards）

本规范定义了 `FocusReader` 项目的分支管理策略、提交信息格式、需求追溯机制以及版本发布准则。所有人类开发者与 AI Agent 均须严格遵循。

---

## 1. Worktree-First 并行分支管理与合流铁律（Worktree-Only Workflow）

为全面支持**多会话 / 多 Agent 并行开发无依赖任务**，本项目强制采用 **「主目录永驻 `main` + 全任务 `git worktree` 物理隔离」** 工作流。

- **`main`（主仓库根目录 `<MAIN_REPO>` 永久驻留分支）**：
  - 唯一稳定主干，也是所有新任务的唯一合法基线。
  - **最高禁令**：**严禁在主仓库根目录（`git worktree list` 第一行路径）执行 `git checkout <branch>` 或 `git switch <branch>` 切换分支**！主目录必须永远停留在干净的 `main`，否则会直接破坏其他正在并行运行的会话或子 Agent！
- **任务分支命名规范**：
  - `feat/REQ-<编号>-<简短英文描述>`（需求开发，如 `feat/REQ-006-reading-assist`）
  - `fix/REQ-<编号>-<问题简述>` 或 `fix/<问题简述>`（缺陷修复）
  - `refactor/<模块>-<简述>`（代码重构）
  - `docs/<简述>` 或 `chore/<简述>`（文档或工程配置维护）

### 1.1 四大 Worktree 并行操作铁律（Mandatory Worktree Rules）

1. **铁律一：并行任务认领防撞车（Worktree & Zone Lock Discovery）**
   - 当 Agent 自动认领下一个 `READY` 需求时，除检查 `REQ-INDEX.md` 中 `depends_on` 全部为 `DONE` 外，**必须先运行 `git worktree list` 与 `git branch --list "feat/REQ-*"`**：
     - 若某 `REQ-xxx` **已存在对应活跃分支或活跃 worktree**（说明另一个并行会话正在开发该需求），**必须自动跳过**，不得重复认领！
     - 若某 `REQ-xxx` 的代码写锁分区（YAML 头中的 `zone`）与当前任何正在运行的活跃 `feat/REQ-*` 存在重叠冲突（详见 `05-multi-agent-topology.md`），也必须跳过或告知用户等待该同分区任务合流后再启动。

2. **铁律二：全任务 Worktree 物理隔离创建（以 `main` 为唯一基线，严禁分支套娃）**
   - 先通过 `MAIN_REPO=$(git worktree list --porcelain | head -n 1 | sed 's/^worktree //')` 识别主仓库根目录，并判断当前会话所在目录 `pwd -P`：
   - **模式 A（当前位于主仓库根目录 `<MAIN_REPO>` —— 如普通终端 / Cursor / Claude Code / Antigravity 默认会话）**：
     **严禁在主目录切分支**！统一在 `<MAIN_REPO>/.worktrees/`（已被 `.gitignore` 忽略）下以最新 `main` 为基线创建独立 Worktree，并进入该目录完成后续全部工作：
     ```bash
     # 1. 在主目录确保获取最新 main 基线（不切换主目录分支）
     git fetch origin main || true

     # 2. 基于 main 创建独立物理隔离的 Worktree 与新分支（严禁基于其他 feat/* 套娃创建！）
     git worktree add -b feat/REQ-xxx-<short-slug> .worktrees/REQ-xxx-<short-slug> main

     # 3. 进入该隔离 Worktree 并通过 pnpm 内容寻址缓存秒级硬链接依赖（互不干扰 .wxt / .output 构建产物）
     cd .worktrees/REQ-xxx-<short-slug>
     pnpm install --frozen-lockfile --prefer-offline
     ```
   - **模式 B（宿主工具已自动分配外部独立 Worktree —— 如 Codex Worktree / Antigravity `Workspace: "share"`，即 `pwd -P` 不等于 `<MAIN_REPO>`）**：
     无需套娃再建子 worktree，直接在当前外部隔离 worktree 内确保以最新 `main` 为唯一基线切出目标分支：
     ```bash
     git checkout -B feat/REQ-xxx-<short-slug> main
     pnpm install --frozen-lockfile --prefer-offline
     ```

3. **铁律三：人工确认制合流、版本号确认、清理 Worktree 与推送 GitHub（Suggest -> Confirm -> Rebase -> Merge -> Push -> Cleanup）**
   - 在你的隔离 Worktree 内完成全部代码开发、全套门禁验证（`pnpm version:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build`）与知识库回写后，**严禁未经用户确认直接合入 `main` 或推送远端**！必须按以下两段式执行：
     ```bash
     # Step 1. 在当前隔离 Worktree 内提交全部变更，并运行版本号建议脚本
     git add .
     git commit -m "feat(<scope>): <subject> [REQ-xxx]"
     pnpm version:suggest
     # -> 向用户呈报改动摘要、门禁结果与版本号建议（详见 STD-07），等待用户明确确认！

     # Step 2. 仅在收到用户明确确认后，执行版本号更新（若变更）并变基追平最新 main
     pnpm version:bump <confirmed-version>    # 如用户确认保持原版本则跳过
     git add package.json CHANGELOG.md
     git commit -m "chore(release): bump version to v<confirmed-version>"
     git rebase main
     pnpm version:check && pnpm typecheck && pnpm test

     # Step 3. 向主仓库根目录 <MAIN_REPO> 的 main 执行 --no-ff 合并并推送至 GitHub
     git -C "<MAIN_REPO>" merge --no-ff feat/REQ-xxx-<short-slug> -m "merge(main): integrate feat/REQ-xxx-<short-slug> [REQ-xxx]"
     # 如用户确认打 Tag：git -C "<MAIN_REPO>" tag -a v<confirmed-version> -m "Release v<confirmed-version>"
     git -C "<MAIN_REPO>" push origin main

     # Step 4. 释放并清理临时 Worktree 与已合并分支
     # - 若属于模式 A（自建的 .worktrees/REQ-xxx-<short-slug>）：
     cd "<MAIN_REPO>"
     git worktree remove .worktrees/REQ-xxx-<short-slug>
     git branch -d feat/REQ-xxx-<short-slug>
     git worktree prune
     # - 若属于模式 B（宿主工具托管的外部 Worktree，当前 cwd 在其中不可自删目录）：
     git checkout --detach
     git -C "<MAIN_REPO>" branch -d feat/REQ-xxx-<short-slug>
     ```

4. **铁律四：主控 Orchestrator 多子 Agent 编排模式**
   - 当主控 Agent 一次调度多个子 Agent 并行执行时，为每个 Builder 分配各自独立的 `.worktrees/REQ-00X-<slug>`；子 Agent 完成 Step 1（各自 Worktree 内测试通过并 `commit`）后交由 Verifier 审查，最后由主控统一按顺序执行 `rebase main` -> `--no-ff merge` -> `worktree remove` -> `branch -d` -> `push origin main`。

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
| `merge` | 特性分支完成验收后通过 `--no-ff` 合并入 `main` | `merge(main): integrate feat/REQ-003-attention-tracker [REQ-003]` |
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

项目版本号严格遵循 `MAJOR.MINOR.PATCH`（SemVer 2.0.0）并满足 Chromium MV3 扩展版本约束，**完整细则以 [`docs/standards/07-versioning-and-release.md`](./07-versioning-and-release.md)（`STD-07`）为单一事实源**：

- **当前未正式上线阶段（`0.x.y`）**：起始基线版本为 **`0.0.1`**，任何时候均不自动升级到 `1.0.0`，须经用户明确确认后方可执行 `pnpm version:bump <version>`。
- **配套工具**：`pnpm version:check`（校验合法性）、`pnpm version:suggest`（基于提交记录给出版本号建议）、`pnpm version:bump <ver>`（更新 `package.json` 与 `CHANGELOG.md`）。
- **发版标签**：用户确认发版后使用附注标签：`git tag -a v0.0.1 -m "Release v0.0.1"`。
