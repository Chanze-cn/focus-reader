---
doc_id: PRM-03
title: 专项工程任务提示词库（Bug 修复、网站适配、UI 走查与漂移巡检）
status: ACTIVE
last_updated: 2026-12-09
ai_consumption_tier: L1-SPECIALIZED
---

# 03. 专项工程任务提示词库（Specialized Workflow Prompts）

本文档归档日常迭代、故障修复、特定网页正文提取适配、UI 清爽感打磨以及知识库防腐化巡检的标准提示词模板。

---

## 1. `#TPL-BUGFIX`：缺陷复现、测试先行与回归修复模板

> **核心原则**：先写一个能复现该 Bug 的失败单测（Red），再改代码让测试变绿（Green），防止同类问题复发。

```text
请以 FocusReader 修复工程师身份处理以下缺陷：
【问题现象】：{{BUG_SYMPTOM}}
【复现页面/步骤】：{{REPRO_STEPS}}

请按以下标准步骤执行（全程使用独立 git worktree，严禁在主仓库根目录切换分支以免干扰其他并行任务）：
1. 先读取 AGENTS.md 与 docs/knowledge/00-AI-CHEATSHEET.md，基于最新 main 创建独立工作树 `.worktrees/fix-<short-slug>`（`git worktree add -b fix/<short-slug> .worktrees/fix-<short-slug> main`），利用速查表快速定位责任模块；
2. 分析根因并确认修复方案不违反 MV3 架构红线（如 Shadow DOM 隔离、同源 IndexedDB 写入、passive 事件监听）；
3. 在隔离 worktree 的 tests/ 对应模块下先补充一条能够复现该边界缺陷的单元测试用例；
4. 实施最小化精准修复，运行 `pnpm typecheck && pnpm lint && pnpm test && pnpm build` 确保全绿；
5. 同步更新 docs/knowledge/（如涉及阈值变更），按 `fix(<scope>): <subject>` 提交，`git rebase main` 后 `--no-ff` 合入主仓库 main、推送 `origin main` 并卸载删除该临时 worktree 与分支。
```

---

## 2. `#TPL-SITE-ADAPT`：特定知识网站正文识别与计字适配模板

> **适用场景**：发现某个常看的技术文档站、专栏或博客（例如某内部 Wiki、特定排版博客）未被自动识别为文章，或把侧边目录/评论区误算进了字数。

```text
我在阅读以下网页（或 HTML 结构）时，FocusReader 的正文提取/计字表现不符合预期：
【目标站点域名/URL 示例】：{{TARGET_URL}}
【实际表现】：{{ACTUAL_BEHAVIOR}}（例如：未自动触发阅读条 / 字数多算了侧边栏 / 代码块占比异常）
【期望表现】：{{EXPECTED_BEHAVIOR}}

请读取 docs/knowledge/03-attention-and-wpm-engine.md（第 1、2 节）以及 src/core/detector/ 源码（严禁切换主仓库分支，请基于 main 创建独立工作树 `.worktrees/adapt-<site>` 执行）：
1. 诊断 `article-detector.ts` 与 `content-extractor.ts` 在该类 DOM 结构下的容器评分或噪声过滤盲区；
2. 优先采用**通用语义/结构启发式规则增强**（避免硬编码写死单一网站的脆弱 class，除非属于通用文档框架标识如 `.vp-doc` / `.theme-doc-markdown`）；
3. 将该类 DOM 结构脱敏抽象为一个新的 HTML Fixture 单元测试加入 `tests/core/detector/article-detector.test.ts`，验证全量门禁 100% 通过后提交、变基合入主仓库 main、推送远端并清理临时 worktree。
```

---

## 3. `#TPL-UI-POLISH`：简洁清爽 UI 风格走查与体验打磨模板

> **适用场景**：觉得某个组件不够清爽、间距局促、颜色突兀或数字跳动时使用。

```text
请读取 docs/standards/04-ui-design-system.md 全文，对以下界面模块进行「简洁清爽 + 阅读障碍友好」专项 UI 走查与优化：
【目标界面模块】：{{TARGET_UI_MODULE}}（例如：页面右下角 HUD 胶囊 / Reading Ruler 高亮尺 / 全屏看板单篇时间轴页）
【调整诉求】：{{UI_FEEDBACK}}

优化时必须使用独立 git worktree（`.worktrees/ui-<slug>`，严禁切换主目录分支），并严格核验以下 5 项视觉纪律：
1. 全部颜色均引用 `--fr-*` 设计系统 Token，兼容 Light / Warm-Paper / Dark 三套主题，零刺眼高饱和警报红；
2. 看板卡片保持纯净浅底 + 1px 柔和边框（无杂乱厚重阴影），留白呼吸感充足；
3. 所有动态变化的时长、百分比、WPM 数字均已应用 `tabular-nums` 等宽数字，零水平抖动；
4. 多行文本保持舒适行高、微宽字距且一律 `text-left` 左对齐（禁用 `text-justify`）；
5. 页面注入层 100% 隔离于 Shadow DOM 内且兼容 `prefers-reduced-motion`。
完成后运行 `pnpm typecheck && pnpm lint && pnpm test && pnpm build` 验证通过，规范提交后变基合入主仓库 main、推送 `origin main` 并清理临时 worktree。
```

---

## 4. `#TPL-DRIFT-AUDIT`：知识库、速查表与源码一致性巡检模板

> **适用场景**：经过多轮需求迭代或多 Agent 合并后，一键检查知识库是否与真实代码发生“文档漂移（Documentation Drift）”。

```text
请以 Librarian（知识库审计官）身份执行一次全仓「知识库 - 源码一致性漂移巡检」：
1. 对比 `src/types/domain.ts`、`src/types/storage.ts`、`src/types/messaging.ts`、`src/storage/db.ts` 与 `docs/knowledge/01~04`、`docs/knowledge/00-AI-CHEATSHEET.md`：
   - 检查是否存在代码里新增/改名了字段、表索引、消息类型或算法常量阈值，但知识库与速查表未更新的情况；
2. 对比 `src/` 实际目录结构与 `docs/standards/02-directory-structure.md`、`00-AI-CHEATSHEET.md` 中的文件路由映射表是否一致；
3. 对比 `docs/requirements/REQ-*.md` 内部状态与 `docs/requirements/REQ-INDEX.md` 总表状态是否一致；
4. 在独立 git worktree（`.worktrees/docs-drift-audit`，严禁切换主目录分支）内输出漂移差异清单并修复更新所有滞后的知识库与速查表条目（保持 `00-AI-CHEATSHEET.md` 总行数 <= 200 行高密度结构），按 `docs(knowledge): sync cheatsheet and KB with codebase` 提交后合入主仓库 main、推送远端并清理临时 worktree。
```
