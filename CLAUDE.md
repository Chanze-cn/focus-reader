# CLAUDE.md

本项目的最高开发宪章、架构约束、文档导航与单句需求驱动执行流程统一维护在根目录 [`AGENTS.md`](./AGENTS.md) 中。

在执行任何代码阅读、需求开发、重构或缺陷修复任务前，**请首先完整读取并严格遵守 [`AGENTS.md`](./AGENTS.md) 中的全部条款**。

## 快捷执行指引

当收到形如「执行 `REQ-xxx`」或「按文档开发 `docs/requirements/REQ-xxx-*.md`」的指令时：
1. 先读 `AGENTS.md` 第 2 节「一句话驱动开发协议（Standard Agent Execution SOP）」。
2. 打开 `docs/requirements/REQ-INDEX.md` 校验前置依赖。
3. 读取对应 `REQ-xxx-*.md` 及其 `context_docs` 列出的规范与知识库文档。
4. 完成编码、`pnpm typecheck && pnpm lint && pnpm test && pnpm build` 验证、知识库回写（`docs/knowledge/dev-logs/`）与状态更新，并按 `docs/standards/01-git-workflow.md` 提交代码。
