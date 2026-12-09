# Agent 开发沉淀与结构化交接日志目录（AI-Readable Development Logs）

每当一个 `REQ-xxx` 完成编码并通过全部质量门禁后，执行开发的 Builder Agent 必须在本目录下创建对应的开发日志文件：`REQ-xxx-dev-log.md`。

> **面向多 Agent 交接优化**：文件顶部 **必须包含标准 YAML Frontmatter**，方便后续下游 Agent 仅读取前 25 行即可提取可复用的导出模块入口（`exported_entrypoints`），无需遍历扫描整个源码目录。

## 标准书写模板

```markdown
---
req_id: REQ-xxx
zone: ZONE-XXX                   # 对应 05-multi-agent-topology.md 中的归属分区
completed_at: YYYY-MM-DD
verification_passed: true
exported_entrypoints:            # 供下游 REQ 直接导入复用的核心模块与符号
  - "src/core/...#<ExportedSymbol>"
  - "src/storage/...#<ExportedFunction>"
cheatsheet_needs_update: false   # 若引入了新契约且在并行子任务中暂未改速查表，置为 true 提醒主控/Librarian 同步
---

# REQ-xxx 开发交付日志

## 1. 核心变更文件清单
- 新增：`src/...` — 职责简述
- 修改：`src/...` — 改动简述

## 2. 关键实现细节与边界兜底
- 简述本需求实现中的核心技术决策或特殊 DOM / MV3 边界处理。

## 3. 门禁与测试验证实录
- `pnpm typecheck`：0 error
- `pnpm lint`：0 error
- `pnpm test`：新增 X 个用例，总计 Y 个用例 100% 通过
- `pnpm build`：`.output/chrome-mv3` 产物正常

## 4. 下游 Agent 交接提示（Handoff Notes）
- 明确说明后续 REQ 调用本模块时的推荐方式与注意事项。
```
