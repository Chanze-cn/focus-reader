---
req_id: REQ-014
title: "适配动态对话页的 HUD 提示、防打断自评、Pacer 动态续播与看板标识"
milestone: M7
priority: P1
status: READY
zone: ZONE-UI-INPAGE + ZONE-UI-POPUP + ZONE-UI-DASHBOARD
depends_on: [REQ-013]
context_docs:
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/standards/02-directory-structure.md
  - docs/standards/03-coding-standards.md
  - docs/standards/04-ui-design-system.md
created_at: 2026-12-10
updated_at: 2026-12-10
---

# REQ-014：适配动态对话页的 HUD 提示、防打断自评、Pacer 动态续播与看板标识

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-014-dynamic-ux-hud-pacer-dashboard.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）

- **解决什么问题**：
  在 `REQ-012` 与 `REQ-013` 打通底层动态追踪与数据持久化后，页面交互层仍有四处明显体验痛点：
  1. **读完第一轮就被弹窗打断**：在 Gemini 等对话页刚看完第一轮回复（进度短暂达到 85%），理解度自评卡片就会自动滑出，打断用户继续追问。
  2. **内容激增缺乏清晰反馈**：AI 新生成 1000 字导致进度条从 `90%` 回落到 `45%` 时，若无温和提示，用户可能误以为插件进度出 Bug。
  3. **Pacer 配速器停留在旧段落**：`usePacerPlayback` 目前基于初始 `controller.article.paragraphs` 构建调度表，AI 追加新回复后 Pacer 停在旧末尾无法继续引导阅读。
  4. **复杂动态页缺少一键重扫与会话区分**：Popup 缺少手动触发重扫正文的快捷入口，看板也无法直观区分「动态对话学习」与「静态文章阅读」记录。

- **本需求交付后的核心效果**：
  让清读在 AI 对话和动态文档上的交互体验与静态博客同样克制、清爽、顺滑：不打断追问、进度变化有温和解释、Pacer 自动续播新段落、Popup 可一键重扫、看板清晰呈现动态学习记录。

---

## 2. 范围边界（Scope）

### 2.1 本期包含（In-Scope）
- **HUD 动态增容微提示与防打断自评**（`src/ui/hud/ReadingHudRoot.tsx`、`src/ui/hud/FloatingCapsule.tsx`、`src/ui/hud/HudDetails.tsx`）：
  - 当 `snapshot.contentMode === 'DYNAMIC'` 且检测到 `totalWords` 新增 `>= 50` 字时，在胶囊 HUD 旁温和淡入一个持续 `3000ms` 的柔底小徽标（如 `+620 字`），严格遵循 `STD-04` 薄荷青低饱和配色，不抢夺视线；
  - 当 `snapshot.contentMode === 'DYNAMIC'` 时，**禁用读后 85% 自动弹出理解度自评卡片**（防止每轮对话被打断），但保留 HUD 详情抽屉中的「手动理解度自评」按钮，方便整场学习结束时随时自评；
  - HUD 详情抽屉在 `DYNAMIC` 模式下展示柔和的「动态内容」微标签与「重新扫描正文」轻量图标按钮。
- **Pacer 动态段落续播与排版净化同步**（`src/hooks/use-pacer-playback.ts`、`src/ui/assist/clean-typography.ts`）：
  - 当 `SessionController` 通知正文段落列表增长时，若 Pacer 处于开启状态，平滑将新增段落追加到 Pacer 调度序列末尾，**不重置当前已播放位置与暂停状态**；
  - 若此前 Pacer 已播完旧末尾（`completed`）且新段落到达，允许用户按 `Space` 或点击继续直接从首个新增段落续播；
  - `useCleanTypography` 在 `rootElement` 变化时自动清理旧节点标记并同步到最新正文根容器（保持 100% 可逆）。
- **Popup 快捷重扫与动态状态展示**（`src/ui/popup/*`、`src/messaging/content-handlers.ts`、`src/types/messaging.ts`）：
  - 扩展 `MANUAL_TOGGLE_TRACKING`（支持 `action: 'RESCAN'`）或提供轻量重扫指令：用户在 Popup 点击「重扫正文」时立即触发当前页正文增量重扫并返回最新状态；
  - Popup 在当前页为 `DYNAMIC` 模式时，显示极简「动态对话」Badge（遵循 `STD-04` 柔和边框风格）。
- **看板动态会话标识**（`src/ui/dashboard/SessionsTab.tsx`、`src/ui/dashboard/SessionDetailPanel.tsx`）：
  - 对 `contentMode === 'DYNAMIC'` 的历史会话在列表与详情头展示低调的「动态学习」标签，帮助用户区分 AI 对话/动态流学习与传统文章精读。

### 2.2 本期不包含（Out-of-Scope）
- 看板新增复杂多维度图表或单独的“AI 对话专区”导航页（保持看板简洁聚焦）。
- 改变 `STD-04` 既有的三套主题色板与圆角/无阴影视觉规范。

---

## 3. 核心功能与交互规格（Functional & UI Specifications）

1. **视觉克制原则（`STD-04`）**：
   - `+N 字` 微提示使用柔和背景 `--fr-bg-muted` + 薄荷青文字 `--fr-accent-primary` + `tabular-nums`，禁止使用高饱和红色/闪烁动画；
   - 新增按钮与徽标一律复用 `src/ui/primitives/*` 组件风格，禁用原生浏览器弹窗。
2. **输入态快捷键安全**：
   - 复核 `Alt+P`、`Space`、`Alt+↑/↓` 在 Shadow DOM 嵌套输入框（如 Gemini 编辑器）中的行为，确保当焦点位于任何可编辑元素时绝不拦截用户按键。

---

## 4. 技术契约与接口设计（Technical & Data Contracts）

```ts
// src/types/messaging.ts
// 扩展 MANUAL_TOGGLE_TRACKING 的 action 枚举：
export type ManualTrackingAction = 'START' | 'PAUSE' | 'RESUME' | 'STOP' | 'RESCAN';
```

---

## 5. 拟新增 / 修改文件清单（Target File Changes）

| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 修改 | `src/types/messaging.ts` | `MANUAL_TOGGLE_TRACKING` 新增 `'RESCAN'` 动作 |
| 修改 | `src/messaging/content-handlers.ts` | 响应 `'RESCAN'` 立即执行正文重扫并同步控制器 |
| 修改 | `src/ui/hud/ReadingHudRoot.tsx` | `DYNAMIC` 模式禁用自动自评弹窗、维护 `+N 字` 瞬态微提示 |
| 修改 | `src/ui/hud/FloatingCapsule.tsx` | 渲染温和的 `+N 字` 微提示 |
| 修改 | `src/ui/hud/HudDetails.tsx` | 展示动态内容标签与重扫操作 |
| 修改 | `src/hooks/use-pacer-playback.ts` | 监听段落增量更新并平滑追加 Pacer 调度项 |
| 修改 | `src/ui/popup/*` | 展示「动态对话」轻标签并增加「重扫正文」快捷按钮 |
| 修改 | `src/ui/dashboard/SessionsTab.tsx` / `SessionDetailPanel.tsx` | 为 `contentMode === 'DYNAMIC'` 会话展示低调的「动态学习」标签 |
| 新增/修改测试 | `tests/ui/hud/ReadingHudRoot.test.tsx` | 覆盖 `DYNAMIC` 不自动弹自评、`+N 字` 微提示、Pacer 增量续播 |
| 新增/修改测试 | `tests/ui/popup/App.test.tsx` | 覆盖 Popup 重扫正文指令与动态标识渲染 |
| 新增/修改测试 | `tests/ui/dashboard/App.test.tsx` | 覆盖看板动态学习会话标签展示 |

---

## 6. 边界条件与异常兜底（Edge Cases & Error Handling）

1. **短时间多次流式增容**：连续触发增量更新时，`+N 字` 提示合并累加最近窗口的增量并刷新 `3000ms` 淡出计时，避免频繁闪烁。
2. **Pacer 正在播放时增容**：追加新段落时绝不可中断当前正在移动的高亮引导行或重置当前段进度。
3. **重扫失败兜底**：点击「重扫正文」若当前页面已无正文内容，保持已有会话状态不变并给出温和文字反馈，不崩溃不丢数据。

---

## 7. 验收标准清单（Acceptance Criteria）

- [ ] **AC-1（防打断自评）**：在 `contentMode === 'DYNAMIC'` 会话中，进度达到 90% 时不自动弹出理解度自评卡片；用户点击 HUD 详情中的「自评」按钮仍可正常评分。
- [ ] **AC-2（动态增容提示）**：会话中 `totalWords` 新增 `>= 50` 字时，胶囊 HUD 温和展示 `+N 字` 并在 `3000ms` 后自动收起。
- [ ] **AC-3（Pacer 续播）**：Pacer 播放至旧末尾或播放中途，正文追加新段落后调度列表自动包含新段落且当前高亮不跳回开头。
- [ ] **AC-4（Popup 与看板）**：Popup 支持一键触发 `RESCAN` 并展示动态对话标签；看板正确标识动态学习会话。
- [ ] **AC-5（工程门禁）**：`pnpm version:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全部 0 错误通过。

---

## 8. Agent 交付收口检查单（Delivery & Writeback Checklist）

- [ ] 已同步更新 `docs/knowledge/00-AI-CHEATSHEET.md`（若新增消息动作或 UI 规格）。
- [ ] 已在 `docs/knowledge/dev-logs/REQ-014-dev-log.md` 写入带标准 YAML `exported_entrypoints` 头部的交接日志。
- [ ] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 状态更新为 `DONE`。
- [ ] 已按 `docs/standards/07-versioning-and-release.md` 在隔离 Worktree 内提交并运行 `pnpm version:suggest`，向用户呈报「合入 `main` 与版本号确认单」，仅在获批后合入 `main` 并清理 Worktree。
