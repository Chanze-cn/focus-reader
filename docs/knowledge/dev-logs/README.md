# Agent 开发沉淀日志目录（Development Logs）

每当一个 `REQ-xxx` 完成编码并通过全部质量门禁后，执行开发的 AI Agent 必须在本目录下创建对应的开发日志文件：`REQ-xxx-dev-log.md`。

## 标准书写模板

```markdown
# REQ-xxx 开发交付日志

- **需求编号与名称**：REQ-xxx - <标题>
- **完成日期**：YYYY-MM-DD
- **关联分支 / Commit**：feat/REQ-xxx-...

## 1. 核心变更文件清单
- 新增：`src/...` — 职责简述
- 修改：`src/...` — 改动简述

## 2. 关键实现细节与边界处理
- 简述本需求实现中的关键技术点或特殊边界兜底方案。

## 3. 测试与构建验证结果
- `pnpm typecheck`：通过
- `pnpm lint`：通过
- `pnpm test`：新增 X 个测试用例，总计 Y 个全部通过
- `pnpm build`：`.output/chrome-mv3` 产物正常

## 4. 后续需求交接提示（Handoff Notes）
- 提示后续开发其他 REQ 的 Agent 如何复用本模块导出的接口或需注意的约束。
```
