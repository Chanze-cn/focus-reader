# CLAUDE.md

本项目的最高开发宪章、Worktree 并行隔离规范、AI 速查表与提示词路由统一维护在根目录 [`AGENTS.md`](./AGENTS.md) 中。

## AI 极速启动四条核心铁律（每次任务开始前必读）

1. **读宪章**：完整读取 [`AGENTS.md`](./AGENTS.md)（掌握 6 阶段开发闭环与红线禁令）。
2. **读全局速查表（L0 Context）**：读取 [`docs/knowledge/00-AI-CHEATSHEET.md`](./docs/knowledge/00-AI-CHEATSHEET.md)（1 页掌握命令、核心算法阈值、IndexedDB 表索引、清爽 UI Token 与源码路径映射）。
3. **强制 Worktree 物理隔离（严禁在主目录切分支！）**：
   - 随时可能有其他会话/Agent 正在并行开发其他需求，主仓库根目录必须**永远停留在 `main` 分支**。
   - 开发任何需求、修 Bug 或调优时，必须按 `AGENTS.md` Phase 2 使用独立 `git worktree`（`.worktrees/<slug>` 或宿主工具自带隔离 worktree，始终以 `main` 为唯一基线），并在验证通过后 `rebase main` -> `--no-ff` 合入主目录 `main` -> `push origin main` -> 清理临时 worktree 与分支。
4. **查提示词与多 Agent 路由**：
   - 查看当前工作流对应的标准提示词模板：[`docs/prompts/INDEX.md`](./docs/prompts/INDEX.md)。
   - 查看多 Agent 并行写锁分区（`ZONE-*`）：[`docs/knowledge/05-multi-agent-topology.md`](./docs/knowledge/05-multi-agent-topology.md)。
