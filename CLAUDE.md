# CLAUDE.md

本项目的最高开发宪章、多 Agent 协同规范、AI 速查表与提示词路由统一维护在根目录 [`AGENTS.md`](./AGENTS.md) 中。

## AI 极速启动三步锚点（每次任务开始前必读）

1. **读宪章**：完整读取 [`AGENTS.md`](./AGENTS.md)（掌握 6 阶段开发闭环与红线禁令）。
2. **读全局速查表（L0 Context）**：读取 [`docs/knowledge/00-AI-CHEATSHEET.md`](./docs/knowledge/00-AI-CHEATSHEET.md)（1 页掌握所有命令、核心算法阈值、IndexedDB 表索引、清爽 UI Token 与「业务概念 -> 源码路径」映射表）。
3. **查提示词与多 Agent 路由**：
   - 需要知道当前工作使用哪个标准提示词模板（或需要派生子 Agent 协作）：查阅 [`docs/prompts/INDEX.md`](./docs/prompts/INDEX.md)。
   - 处于多 Agent 并行编排模式：严格遵守 [`docs/knowledge/05-multi-agent-topology.md`](./docs/knowledge/05-multi-agent-topology.md) 的模块独占写锁边界（`ZONE-*`）。
