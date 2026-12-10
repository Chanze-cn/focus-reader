---
name: version-and-release
description: >-
  Manage semantic versioning, pre-launch 0.x.y version suggestions, changelog updates,
  and human-in-the-loop merge-to-main approval for FocusReader. Use whenever finishing
  a feature/fix branch in an isolated worktree, preparing to merge into main, bumping
  or checking the extension version, or releasing a new package.
---

# FocusReader 版本管理与合入 `main` 人工确认手册

本 Skill 规范 AI Agent 在完成隔离 Worktree 开发后，如何计算建议版本号、向用户发起**合入 `main` 与版本号双确认**，以及在收到用户明确批准后执行发版收口。

完整规范请参阅：[`docs/standards/07-versioning-and-release.md`](../../../docs/standards/07-versioning-and-release.md)（`STD-07`）。

---

## 铁律（Hard Rules）

1. **禁止擅自合入 `main` 或推送 `origin main`**：开发与门禁通过后，只能提出建议并停下等待用户确认；未经用户明确同意，严禁执行 `merge main` 或 `push origin main`。
2. **禁止擅自修改版本号**：版本号由用户最终拍板，仅在用户确认目标版本号后再运行 `pnpm version:bump <version>`。
3. **未正式上线前严守 `0.x.y` 且默认小版本迭代**：只要当前主版本号为 `0`，绝不自动建议升级到 `1.0.0`；功能新增与修复均默认推荐 `PATCH` 小版本迭代（如 `0.0.3 -> 0.0.4`），仅在用户明确指定里程碑版本时才升 `MINOR`。
4. **必须符合 Chromium MV3 约束**：`package.json` 的 `version` 必须为纯数字三段式 `MAJOR.MINOR.PATCH`（每段 `0..65535`，无前导零，无 `-alpha` 后缀，不能为 `0.0.0`）。

---

## 阶段 A：门禁验证与发起人工确认（默认终点）

在当前隔离 Worktree 内完成开发与知识库回写后，依次执行：

1. **运行全套门禁**：
   ```bash
   pnpm version:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build
   ```
2. **在隔离 Worktree 内提交开发变更**（仅本地提交，不合 `main`、不推远端）：
   ```bash
   git add .
   git commit -m "<type>(<scope>): <subject>"
   ```
3. **运行版本号建议脚本**：
   ```bash
   pnpm version:suggest
   ```
4. **向用户呈报「合入 `main` 与版本号确认单」并停止等待回复**：
   - 列出当前分支名、Worktree 路径与核心改动摘要；
   - 列出全套门禁验证结果；
   - 列出 `pnpm version:suggest` 给出的**当前版本**、**建议目标版本与理由**，以及**备选版本方案**（保持不变 / `PATCH` / `MINOR` / 自定义）；
   - 明确询问用户两件事：
     1. 是否同意合入 `main` 并推送至 GitHub（将自动触发 CI 打包并更新 `latest` Release）？
     2. 确认本次采用哪个版本号，以及是否同时打 Git Tag `vX.Y.Z`？

---

## 阶段 B：收到用户明确确认后执行发版收口

仅在用户明确回复同意后执行以下步骤：

1. **按用户确认的版本号更新文件**（如用户选择保持原版本号则跳过此步）：
   ```bash
   pnpm version:bump <confirmed-version> --dry-run   # 先预览确认
   pnpm version:bump <confirmed-version>             # 写入 package.json 与 CHANGELOG.md
   git add package.json CHANGELOG.md
   git commit -m "chore(release): bump version to v<confirmed-version>"
   ```
2. **在隔离 Worktree 内变基追平最新 `main` 并复验**：
   ```bash
   git rebase main
   pnpm version:check && pnpm typecheck && pnpm test
   ```
3. **合入主仓库根目录 `<MAIN_REPO>` 的 `main` 并推送 GitHub**：
   ```bash
   git -C "<MAIN_REPO>" merge --no-ff <branch-name> -m "merge(main): integrate <branch-name>"
   # 若用户确认打语义化版本 Tag：
   git -C "<MAIN_REPO>" tag -a v<confirmed-version> -m "Release v<confirmed-version>"
   git -C "<MAIN_REPO>" push origin main
   # 若已打 Tag：
   git -C "<MAIN_REPO>" push origin v<confirmed-version>
   ```
4. **清理临时 Worktree 与已合并分支**：
   ```bash
   git -C "<MAIN_REPO>" worktree remove .worktrees/<worktree-dir>
   git -C "<MAIN_REPO>" branch -d <branch-name>
   git -C "<MAIN_REPO>" worktree prune
   ```
