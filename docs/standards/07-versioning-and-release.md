---
doc_id: STD-07
title: 版本号管理与发版确认规范（SemVer 2.0.0 + MV3 + 人工合入审批）
status: ACTIVE
last_updated: 2026-12-10
---

# 07. 版本号管理与发版确认规范（Versioning & Release Policy）

本规范以 **Semantic Versioning 2.0.0 (SemVer)**、**Conventional Commits 1.0.0**、**Keep a Changelog 1.1.0** 及 **Chromium Manifest V3 版本字段约束**为权威基准，定义 `FocusReader（清读）` 的版本号演进规则、预发布阶段策略、合入 `main` 前的人工确认门禁以及配套自动化脚本。

> **最高原则**：
> 1. **禁止未经用户确认直接合入 `main` 或推送 `origin main`** —— 每次开发验证完成后，Agent 只能**提出合入建议与版本号建议**，必须等待用户明确确认后才执行合入与发版。
> 2. **禁止未经用户确认擅自修改版本号** —— 版本号是否升级、升到哪一个具体版本，一律由用户最终拍板。
> 3. **未正式上线前严格处于 `0.x.y` 预发布序列** —— 当前基线版本为 `0.0.1`，在用户明确宣布正式上线前，**绝不自动建议升级到 `1.0.0`**。

---

## 1. 权威标准与 Chromium MV3 约束

### 1.1 SemVer 2.0.0 格式定义

项目采用标准三段式语义化版本号：`MAJOR.MINOR.PATCH`（如 `0.0.1`、`0.2.0`、`1.0.0`）：

- **`MAJOR`（主版本号）**：发生不兼容的重大架构/数据格式/用户行为变更（且已正式发布 `>= 1.0.0`）。
- **`MINOR`（次版本号）**：向下兼容的新功能新增（在 `0.x.y` 阶段也可承载较大的能力演进或内部破坏性调整）。
- **`PATCH`（修订号）**：向下兼容的缺陷修复、性能优化、文档更新、工程/CI 调整。

### 1.2 Chromium Manifest V3 版本字段硬性约束

由于 WXT 会将 `package.json` 的 `version` 字段直接写入扩展包的 `manifest.json`，版本号还必须同时满足 Chrome Web Store / Chromium MV3 规范：

1. 只能包含 **1 到 4 段由点号分隔的非负整数**（本项目统一使用 3 段 `MAJOR.MINOR.PATCH`）。
2. 每一段数值范围必须为 **`0` ~ `65535`**。
3. **禁止前导零**（如 `0.01.0` 非法，`0.1.0` 合法），且不能全为 `0`（`0.0.0` 非法）。
4. **禁止在 `package.json` 的 `version` 中使用 SemVer 预发布后缀**（如 `0.1.0-alpha.1` 会导致 Chromium `manifest.json` 加载失败！如需展示预发布标签，应通过 `wxt.config.ts` 的 `manifest.version_name` 表达，而 `version` 仍保持纯数字三段式）。

> 运行 `pnpm version:check` 可自动校验 `package.json` 版本号是否同时满足 SemVer 2.0.0 与 Chromium MV3 约束；该校验已纳入 GitHub Actions CI 门禁。

---

## 2. 生命周期阶段与版本递增规则

### 2.1 预发布阶段（`0.x.y` — 当前阶段）

项目尚未正式公开发布上线，当前起始版本为 **`0.0.1`**。按照 SemVer 2.0.0 第 4 条（`0.y.z` 用于初始开发阶段）：

| 变更类型（基于 Conventional Commits） | 建议递增级别 | 示例 | 说明 |
| :--- | :---: | :--- | :--- |
| 破坏性变更（`BREAKING CHANGE` 或 `<type>!:`） | `PATCH` | `0.0.1 -> 0.0.2` | `0.x.y` 阶段默认统一按 `PATCH` 小版本迭代推进（如需里程碑升版可手动改选 `MINOR`，绝不自动升 `1.0.0`） |
| 新增用户可见功能（`feat`） | `PATCH` | `0.0.1 -> 0.0.2` | 默认推荐 `PATCH` 小版本迭代；仅在用户明确指定阶段性里程碑时升 `MINOR` |
| 缺陷修复 / 性能优化（`fix` / `perf`） | `PATCH` | `0.0.1 -> 0.0.2` | 适合常规修复与体验微调 |
| 仅文档 / 测试 / 重构 / 构建 / CI（`docs` / `test` / `refactor` / `chore` / `ci` / `build` / `style`） | `KEEP`（保持不变）或 `PATCH` | `0.0.1 -> 0.0.1`（或 `0.0.2`） | 默认建议**保持当前版本号**；若需要产出新的独立识别包，用户可选择 `PATCH` |
| 首次正式上线（GA） | **仅人工指定** | `0.x.y -> 1.0.0` | 脚本与 Agent **永不自动建议**升级 `1.0.0`，必须由用户明确指示 |

### 2.2 正式上线后阶段（`>= 1.0.0`）

当用户明确确认发布 `1.0.0` 正式版后，自动切换到标准 SemVer 2.0.0 规则：

| 变更类型（基于 Conventional Commits） | 建议递增级别 | 示例 |
| :--- | :---: | :--- |
| 破坏性变更（`BREAKING CHANGE` 或 `<type>!:`） | `MAJOR` | `1.2.3 -> 2.0.0` |
| 向下兼容的新功能（`feat`） | `MINOR` | `1.2.3 -> 1.3.0` |
| 缺陷修复 / 性能优化（`fix` / `perf`） | `PATCH` | `1.2.3 -> 1.2.4` |
| 仅文档 / 测试 / 重构 / CI / 杂项 | `KEEP`（默认）或 `PATCH` | `1.2.3 -> 1.2.3` |

### 2.3 Git Tag 与单一事实源（SSOT）

- **版本号唯一事实源**：根目录 `package.json` 的 `version` 字段（WXT 构建与 `pnpm zip` 自动继承该值）。
- **变更日志**：根目录 `CHANGELOG.md`（遵循 Keep a Changelog 1.1.0 格式，按 `Added / Changed / Fixed / Security / Docs & CI` 分类）。
- **发版标签规范**：当用户确认合入 `main` 且升级了版本号（或明确要求打 Tag）时，在 `main` 上创建附注标签 `v<MAJOR>.<MINOR>.<PATCH>`（如 `v0.0.1`、`v0.1.0`），并推送到远端。
- **CI 滚动包标签 `latest`**：`.github/workflows/ci.yml` 在每次 `main` 推送后自动打包 `focus-reader-chrome-mv3.zip` 并更新滚动 Release `latest`，不会与语义化版本标签 `vX.Y.Z` 冲突。

---

## 3. 合入 `main` 与版本号人工确认门禁（Human-in-the-Loop Gate）

为避免未经确认的改动直接触发 `main` 分支 CI 打包发布，**所有 AI Agent 在隔离 Worktree 完成开发与门禁自检后，必须严格遵循以下两段式审批流程**：

### 阶段 A：提出建议并等待确认（严禁跳过）

1. 在隔离 Worktree 内完成代码实现、知识库回写，并通过全套门禁：
   ```bash
   pnpm version:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build
   ```
2. 在隔离 Worktree 内提交开发变更（`git commit`），但**不执行 merge、不执行 push `main`**。
3. 运行版本号建议脚本：
   ```bash
   pnpm version:suggest
   ```
4. 向用户输出结构化的 **「合入 `main` 与版本号确认单」**，至少包含：
   - **当前分支 / Worktree 与改动摘要**；
   - **验证门禁结果**（`version:check` / `typecheck` / `lint` / `test` / `build`）；
   - **当前版本号** 与 **建议目标版本号**（附计算依据与提交类型统计）；
   - **备选版本号方案**（例如：保持当前版本 / 升 `PATCH` / 升 `MINOR` / 自定义版本）；
   - **明确询问用户**：
     1. 是否同意合入 `main` 并推送到 GitHub（触发 CI 自动打包）？
     2. 确认采用哪个版本号，以及是否同时打 Git Tag `vX.Y.Z`？

### 阶段 B：收到用户明确确认后执行收口

仅当用户明确回复同意合入并指定版本号后，Agent 才执行：

1. 若用户确认变更版本号，在隔离 Worktree 内运行：
   ```bash
   pnpm version:bump <confirmed-version>
   git add package.json CHANGELOG.md
   git commit -m "chore(release): bump version to v<confirmed-version>"
   ```
2. 在隔离 Worktree 内变基追平最新 `main` 并复验：
   ```bash
   git rebase main
   pnpm version:check && pnpm typecheck && pnpm test
   ```
3. 合入主仓库根目录 `<MAIN_REPO>` 的 `main`（并按用户确认创建附注 Tag）：
   ```bash
   git -C "<MAIN_REPO>" merge --no-ff <branch-name> -m "merge(main): integrate <branch-name>"
   # 如用户确认打 Tag：
   git -C "<MAIN_REPO>" tag -a v<confirmed-version> -m "Release v<confirmed-version>"
   git -C "<MAIN_REPO>" push origin main
   # 如已打 Tag：
   git -C "<MAIN_REPO>" push origin v<confirmed-version>
   ```
4. 清理临时 Worktree 与已合并分支。

---

## 4. 版本号管理脚本与 Agent Skill 速查

| 命令 / 资产 | 路径 | 用途 |
| :--- | :--- | :--- |
| `pnpm version:check` | `scripts/version.mjs` | 校验 `package.json` 版本是否合法（SemVer 2.0.0 + MV3 约束） |
| `pnpm version:suggest` | `scripts/version.mjs` | 分析相对 `main`（或最近 Tag）的提交，生成版本号建议、备选项与草稿 Changelog |
| `pnpm version:bump <ver>` | `scripts/version.mjs` | 校验并更新 `package.json` 与 `CHANGELOG.md`（支持 `--dry-run`、`--no-changelog`） |
| `version-and-release` Skill | `.agents/skills/version-and-release/SKILL.md` | 供 AI Agent 自动加载的标准合入审批与版本发布执行手册 |
