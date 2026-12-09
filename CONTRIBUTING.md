# Contributing to FocusReader（清读）

感谢你关注并参与 `FocusReader` 开源项目！本项目采用 **Spec-First（规范先行）** 与 **AI-Native（面向 AI 与人类协同）** 的工程管理体系。

---

## 1. 快速了解项目架构与规范

在提交代码或需求之前，建议按顺序快速阅读：
1. **[`AGENTS.md`](./AGENTS.md)**：项目最高研发宪章与 6 阶段交付标准。
2. **[`docs/knowledge/00-AI-CHEATSHEET.md`](./docs/knowledge/00-AI-CHEATSHEET.md)**：1 页掌握所有工程命令、8 大架构红线、核心算法阈值、IndexedDB 表结构与清爽 UI Token。
3. **[`docs/standards/01-git-workflow.md`](./docs/standards/01-git-workflow.md)**：分支策略（始终以 `main` 为基线切出特性分支）与 Conventional Commits 提交规范。
4. **[`docs/standards/04-ui-design-system.md`](./docs/standards/04-ui-design-system.md)**：「简洁清爽 · 阅读障碍友好」视觉与排版规范。

---

## 2. 本地开发环境要求

- **Node.js**：`>= 22.13.0`
- **包管理器**：`pnpm`（遵循 `package.json` 中的 `packageManager` 版本）

```bash
# 1. 克隆仓库并安装依赖
git clone https://github.com/Chanze-cn/focus-reader.git
cd focus-reader
pnpm install

# 2. 启动开发模式
pnpm dev

# 3. 提交前必须通过的四道质量门禁
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

---

## 3. 提交 Pull Request 流程

1. 确保从最新的 `main` 分支切出你的功能或修复分支（例如 `feat/your-feature` 或 `fix/issue-description`）。
2. 保持 `src/core/` 纯领域逻辑零 React 依赖，并为核心逻辑补充对应的 Vitest 单元测试。
3. 确保所有页面注入组件严格运行在 Shadow DOM 内，不污染宿主网页，且严格遵循纯本地零隐私上报红线。
4. 本地运行 `pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全部通过后提交 PR。

---

## 4. 开源协议（License）

提交代码即表示你同意所贡献的代码遵循本项目的 [MIT License](./LICENSE) 进行开源分发。
