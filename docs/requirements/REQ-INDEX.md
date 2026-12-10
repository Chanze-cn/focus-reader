# FocusReader（清读）可执行需求总索引表（REQ-INDEX）

本表汇总项目全部标准化需求文档及其当前执行状态、前置依赖与 **可直接复制给任何 AI Agent 的一句话开发提示词**。

---

## 1. 需求依赖拓扑图（Execution Dependency Graph）

```mermaid
flowchart LR
    R1["REQ-001\n工程脚手架与存储/通信基建"] --> R2["REQ-002\n文章识别、正文提取与中英计字"]
    R2 --> R3["REQ-003\n注意力四态引擎、回读诊断与心跳持久化"]
    R3 --> R4["REQ-004\n页面清爽阅读进度条 HUD 与理解度自评"]
    R3 --> R5["REQ-005\nPopup 快捷控制台与站点黑白名单"]
    R4 --> R6["REQ-006\n阅读障碍辅助(高亮尺/净化)与 Pacer 配速训练"]
    R3 --> R7["REQ-007\n全屏专注力复盘、诊断与长期提速看板"]
    R5 --> R8["REQ-008\n个性化设置、站点规则管理与数据导入导出"]
    R7 --> R8
    R8 --> R9["REQ-009\n核心引擎与 MV3 会话生命周期加固"]
    R9 --> R10["REQ-010\n页面/Popup/看板交互行为与口径精修"]
    R10 --> R11["REQ-011\n全端 UI 组件清爽升级与收口"]
    R11 --> R12["REQ-012\n动态增容/AI对话正文聚合、内部滚动与输入态保护"]
    R12 --> R13["REQ-013\n动态元数据心跳同步与持久化协议"]
    R13 --> R14["REQ-014\n动态对话页 HUD/Pacer/自评与看板适配"]
```

> **并行开发提示**：当 `REQ-003` 完成后，`REQ-004`、`REQ-005`、`REQ-007` 互不阻塞，既可以按编号串行交给单个 Agent 稳步推进，也可以开启分支交给多个 Agent 并行开发！

---

## 2. 需求状态总览看板

| 需求编号 | 里程碑 | 优先级 | 当前状态 | 前置依赖 | 需求文档链接与核心目标 |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **REQ-001** | M1 | P0 | `DONE` | 无 | [`REQ-001-project-scaffold.md`](./REQ-001-project-scaffold.md)<br>WXT + React 19 + TS + Tailwind + Dexie 脚手架、设计 Token、数据库与消息总线基建 |
| **REQ-002** | M2 | P0 | `DONE` | `REQ-001` | [`REQ-002-article-detector-and-parser.md`](./REQ-002-article-detector-and-parser.md)<br>智能文章页检测、正文段落提取、中英混合计字（代码块降权）、预估耗时与站点规则匹配 |
| **REQ-003** | M2 | P0 | `DONE` | `REQ-002` | [`REQ-003-attention-tracking-engine.md`](./REQ-003-attention-tracking-engine.md)<br>行为信号被动采集、视口段落覆盖进度、注意力四态状态机、回读/卡顿诊断与 5s 心跳存储闭环 |
| **REQ-004** | M2 | P0 | `DONE` | `REQ-003` | [`REQ-004-inpage-reading-hud.md`](./REQ-004-inpage-reading-hud.md)<br>Shadow DOM 隔离的顶部 3px 状态进度条、清爽胶囊 HUD 浮窗与读后 1-5 星理解度自评微卡片 |
| **REQ-005** | M2 | P0 | `DONE` | `REQ-003` | [`REQ-005-popup-and-site-rules.md`](./REQ-005-popup-and-site-rules.md)<br>360px Popup 快捷面板（本页实时数据、手动开启/暂停、站点黑白名单快捷开关、今日简报） |
| **REQ-006** | M3 | P1 | `DONE` | `REQ-004` | [`REQ-006-reading-assist-and-pacer.md`](./REQ-006-reading-assist-and-pacer.md)<br>视觉减负辅助（Reading Ruler 高亮尺、防串行可逆排版净化）与循序渐进 Pacer 配速引导训练器 |
| **REQ-007** | M4 | P0 | `DONE` | `REQ-003` | [`REQ-007-analytics-dashboard.md`](./REQ-007-analytics-dashboard.md)<br>内置全屏分析看板（总览指标、单篇专注时间轴色带、回读/卡顿热点诊断、WPM/EWPM 成长曲线） |
| **REQ-008** | M5 | P1 | `DONE` | `REQ-005`, `REQ-007` | [`REQ-008-settings-and-data-backup.md`](./REQ-008-settings-and-data-backup.md)<br>个性化阅读基线与主题设置、站点黑白名单完整管理页、本地 JSON 备份导入导出与 CSV 导出 |
| **REQ-009** | M6 | P0 | `DONE` | `REQ-008` | [`REQ-009-core-engine-and-lifecycle-hardening.md`](./REQ-009-core-engine-and-lifecycle-hardening.md)<br>正文提取防误杀、进度分母修正、MV3 关页/僵尸会话收口、纯扫读防污染、10s 微活动窗与正文级滚动深度 |
| **REQ-010** | M6 | P1 | `DONE` | `REQ-009` | [`REQ-010-inpage-popup-dashboard-ux-polish.md`](./REQ-010-inpage-popup-dashboard-ux-polish.md)<br>Pacer/高亮尺快捷键防滚屏、Pacer 折叠态与回看恢复、高亮尺持久化、Popup 四态同步与看板周期 EWPM |
| **REQ-011** | M6 | P1 | `DONE` | `REQ-010` | [`REQ-011-ui-components-and-visual-polish.md`](./REQ-011-ui-components-and-visual-polish.md)<br>全端替换裸原生 select/checkbox/file/confirm、主题图标与色卡切换、Slider 滑块与高亮尺预览、日历联动与全端收口 |
| **REQ-012** | M7 | P0 | `READY` | `REQ-011` | [`REQ-012-dynamic-content-and-scroll-engine.md`](./REQ-012-dynamic-content-and-scroll-engine.md)<br>AI 对话多 `<article>` 正文聚合、内部滚动容器追踪、流式防抖增量段落合并、延迟自动唤醒与输入态保护 |
| **REQ-013** | M7 | P0 | `READY` | `REQ-012` | [`REQ-013-dynamic-session-metadata-sync.md`](./REQ-013-dynamic-session-metadata-sync.md)<br>心跳增量同步动态 `totalWords` / `title` / `contentMode`、后台单调防乱序更新与备份 Schema 向后兼容 |
| **REQ-014** | M7 | P1 | `READY` | `REQ-013` | [`REQ-014-dynamic-ux-hud-pacer-dashboard.md`](./REQ-014-dynamic-ux-hud-pacer-dashboard.md)<br>动态对话页 HUD `+N 字` 温和微提示、禁用 85% 自动自评打断、Pacer 动态续播、Popup 一键重扫与看板标识 |

---

## 3. 一句话驱动 Agent 开发快捷指令清单（完整提示词库见 [`docs/prompts/INDEX.md`](../prompts/INDEX.md)）

- **通用自动防撞车顺延指令（`#CMD-AUTO-NEXT`，支持单会话顺延或多会话同时粘贴并发，自动启用独立 Worktree）**：
  ```text
  请先读取 AGENTS.md、docs/knowledge/00-AI-CHEATSHEET.md、docs/knowledge/05-multi-agent-topology.md 与 docs/requirements/REQ-INDEX.md：
  1. 运行 `git worktree list` 与 `git branch --list "feat/REQ-*"` 检查当前在途并行任务，自动找出第一个「前置依赖全部为 DONE + 状态为 READY + 无活跃分支/worktree 占用 + 与在途任务无 zone 写锁冲突」的需求文档；
  2. 严禁在主仓库根目录切换分支！必须严格按 AGENTS.md Phase 2 基于最新 main 创建（或复用宿主已分配的）独立 git worktree 隔离工作区进行开发、测试门禁验证与知识库回写；
  3. 验证全绿提交后，按 Phase 6 与 STD-07 在独立 worktree 内运行 `pnpm version:suggest`，向我呈报「合入 main 与版本号确认单」并等待我明确确认，获批后再执行版本升级、变基追平、合并进 main、推送至 GitHub 并清理临时 worktree 与分支。
  ```
- **多 Agent 并行编排、子任务派发、独立审查、Bug 修复与知识库巡检模板**：统一查阅 [`docs/prompts/INDEX.md`](../prompts/INDEX.md)。

- **指定单需求指令模板**：
  - 执行 `REQ-001`：`请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-001-project-scaffold.md 的开发任务。`
  - 执行 `REQ-002`：`请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-002-article-detector-and-parser.md 的开发任务。`
  - 执行 `REQ-003`：`请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-003-attention-tracking-engine.md 的开发任务。`
  - 执行 `REQ-004`：`请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-004-inpage-reading-hud.md 的开发任务。`
  - 执行 `REQ-005`：`请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-005-popup-and-site-rules.md 的开发任务。`
  - 执行 `REQ-006`：`请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-006-reading-assist-and-pacer.md 的开发任务。`
  - 执行 `REQ-007`：`请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-007-analytics-dashboard.md 的开发任务。`
  - 执行 `REQ-008`：`请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-008-settings-and-data-backup.md 的开发任务。`
  - 执行 `REQ-009`：`请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-009-core-engine-and-lifecycle-hardening.md 的开发任务。`
  - 执行 `REQ-010`：`请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-010-inpage-popup-dashboard-ux-polish.md 的开发任务。`
  - 执行 `REQ-011`：`请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-011-ui-components-and-visual-polish.md 的开发任务。`
  - 执行 `REQ-012`：`请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-012-dynamic-content-and-scroll-engine.md 的开发任务。`
  - 执行 `REQ-013`：`请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-013-dynamic-session-metadata-sync.md 的开发任务。`
  - 执行 `REQ-014`：`请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-014-dynamic-ux-hud-pacer-dashboard.md 的开发任务。`
