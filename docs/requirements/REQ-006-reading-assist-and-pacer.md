---
req_id: REQ-006
title: 实现阅读障碍视觉减负辅助（高亮尺、可逆排版净化）与循序渐进 Pacer 配速训练器
milestone: M3
priority: P1
status: READY
zone: ZONE-UI-INPAGE
depends_on: [REQ-004]
context_docs:
  - AGENTS.md
  - docs/knowledge/00-AI-CHEATSHEET.md
  - docs/standards/02-directory-structure.md
  - docs/standards/03-coding-standards.md
  - docs/standards/04-ui-design-system.md
  - docs/knowledge/01-product-vision-and-glossary.md
  - docs/knowledge/03-attention-and-wpm-engine.md
  - docs/knowledge/04-data-model-and-storage.md
created_at: 2026-12-09
updated_at: 2026-12-09
---

# REQ-006：实现阅读障碍视觉减负辅助（高亮尺、可逆排版净化）与循序渐进 Pacer 配速训练器

> **一句话交给 AI Agent 执行的提示词**：
> `请阅读项目根目录的 AGENTS.md，并严格按其流程读取和执行 docs/requirements/REQ-006-reading-assist-and-pacer.md 的开发任务。`

---

## 1. 需求背景与目标（Background & Goal）
- **背景**：对于存在阅读障碍（如容易跨行串行、字词拥挤产生视觉疲劳、视线容易无意识往回跳读）以及看文章偏慢的用户，仅做“后台被动记录”还不够，更需要在日常网页阅读中提供**低侵入、随时可开关的视觉辅助与主动配速引导训练工具**，帮助视线稳定向前移动，循序渐进提升阅读速度。
- **目标**：实现 `src/core/pacer/pacer-engine.ts` 纯算法调度器以及三大页面内辅助组件（**Reading Ruler 段落聚焦高亮尺**、**防串行可逆排版净化模式**、**Pacer 渐进配速引导层**），并无缝集成到 `REQ-004` HUD 展开抽屉与 `REQ-005` Popup 快捷开关中。

---

## 2. 范围边界（Scope）
### 2.1 本期包含（In-Scope）
1. **Reading Ruler 段落聚焦高亮尺（`src/ui/assist/ReadingRuler.tsx`）**：
   - 渲染于 Shadow DOM 全屏 `pointer-events: none` 覆盖层。
   - 跟随鼠标 Y 坐标（或用户按上下方向键微调位置）呈现一条高度可调（默认 `36px`，可在 `24~96px` 调节）的水平清晰透明阅读窗；窗外上下区域施加极柔和的半透明遮罩（默认浓度 `8%`，绝不压暗到看不清上下文），阅读窗下边缘带 `1.5px` 清爽薄荷青导引细线（`#14B8A6`），有效防止换行串行。
2. **防串行可逆排版净化模式（`src/ui/assist/clean-typography.ts`）**：
   - 仅针对 `REQ-002` 识别出的正文根容器（`articleResult.rootElement`）生效，绝不破坏网站顶部导航栏与页面整体框架。
   - 开启时注入带作用域前缀的样式规则 `[data-fr-clean-typography="active"]`：
     - 正文段落行高统一优化为 `UserSettings.cleanLineHeight`（默认 `1.8`）；
     - 字间距优化为 `UserSettings.cleanLetterSpacingEm`（默认 `0.025em`）；
     - 段落间距不小于 `1.2em`；
     - 强制取消两端对齐（`text-align: left !important`），消除阅读障碍大敌“不均匀字词河流空白”；
   - **100% 无痕可逆**：关闭开关时立即移除属性与对应 `<style id="fr-clean-typography-style">`，宿主页面 100% 恢复原貌。
3. **Pacer 循序渐进配速引导引擎与视觉层（`src/core/pacer/pacer-engine.ts` + `src/ui/assist/PacerOverlay.tsx`）**：
   - **目标配速设定**：开启时默认取 `recommendedTargetWpm = Math.round(baselineWpm * (1 + pacerStepIncrementRatio))`（默认比个人基线快 `+8%`，温和无压迫感）；在 HUD 提供简洁 `-20 / +20 WPM` 快捷微调与 `暂停/继续`、`从当前视口段落重新开始` 按钮。
   - **分段/虚拟行推进调度**：
     - 对较短段落（`<= 45 字`）按整段高亮推进；对长段落根据元素视觉高度与行高自动拆分为虚拟视觉行块计算每步驻留时间 `stepDurationMs = (segmentWords / targetWpm) * 60000 + punctuationPauseBonusMs`。
     - 视觉呈现：在当前引导段落/行位置通过 Shadow DOM 绝对定位绘制圆润柔和浅青色高亮底衬框（`rgba(20, 184, 166, 0.12)` + 左侧 `3px` 薄荷青垂直呼吸游标），随网页滚动实时同步坐标，绝不改动宿主正文 DOM 节点结构！
     - **平滑自动滚屏联动**：当引导游标推进至视口高度 `75%` 以下且 `pacerAutoScroll === true` 时，自动触发温和的平滑向下滚动将游标带回视口舒适阅读区（`30%` 处）。
     - **快捷键与交互礼仪**：当焦点不在网页 `<input>/<textarea>/[contenteditable]` 内时，支持 `Alt+P` 开关 Pacer、启用 Pacer 期间按 `Space`（或 HUD 暂停钮）暂停/恢复配速推进；若用户主动大幅手动向上滚屏回看，Pacer 自动暂停等待用户点击“从此段继续”，绝不跟用户抢夺滚动条！
   - **训练会话标记**：一旦本篇会话开启并运行 Pacer 超过 15 秒，自动标记当前会话 `isPacerUsed = true` 并记录 `pacerTargetWpm`，供全屏看板统计配速训练对提速的长期贡献。

### 2.2 本期不包含（Out-of-Scope）
- RSVP（Rapid Serial Visual Presentation 单字闪现阅读器弹窗），因脱离原文排版不利于技术文章图表代码对照，保持在原网页排版上的自然视线引导。

---

## 3. 技术契约与接口设计（Technical & Data Contracts）

```typescript
// src/core/pacer/pacer-engine.ts
export interface PacerSegment {
  paragraphIndex: number;
  subLineIndex: number;
  totalSubLines: number;
  wordCount: number;
  hasTerminalPunctuation: boolean;
  durationMs: number;
}

export function buildPacerSchedule(
  paragraphs: ParagraphMeta[],
  targetWpm: number,
  getLineCount?: (el: HTMLElement) => number,
): PacerSegment[];

export function calculateRecommendedPacerWpm(baselineWpm: number, incrementRatio?: number): number;
```

---

## 4. 拟新增 / 修改文件清单（Target File Changes）
| 操作类型 | 文件路径 | 职责说明 |
| :--- | :--- | :--- |
| 新增 | `src/core/pacer/pacer-engine.ts` | Pacer 目标速度推荐、长段虚拟行切分与每步驻留时长纯函数引擎 |
| 新增 | `src/ui/assist/ReadingRuler.tsx` | Shadow DOM 内防串行段落聚焦高亮尺组件 |
| 新增 | `src/ui/assist/clean-typography.ts` | 针对正文容器的可逆防串行排版净化控制器 |
| 新增 | `src/ui/assist/PacerOverlay.tsx` | Pacer 柔和推进高亮框、控制微工具条与自动平滑滚屏联动组件 |
| 修改 | `src/ui/hud/FloatingCapsule.tsx` & `ReadingHudRoot.tsx` | 在 HUD 抽屉中接通三大辅助工具开关与 Pacer 实时调速控件 |
| 修改 | `src/core/tracker/session-controller.ts` | 记录 `isPacerUsed` 与 `pacerTargetWpm` 到会话心跳 |
| 新增测试 | `tests/core/pacer/pacer-engine.test.ts` | 测试 `+8%` 推荐配速、长短段落时间切分、标点停顿补偿与调速重算 |
| 新增测试 | `tests/ui/assist/clean-typography.test.ts` | 验证开启后样式注入与关闭后 DOM 100% 无痕还原 |

---

## 5. 边界条件与异常兜底（Edge Cases & Error Handling）
1. **输入框快捷键冲突防护**：全局键盘快捷键监听必须首先判断 `isEditableTarget(event.target)`（涵盖 `INPUT`, `TEXTAREA`, `SELECT`, `isContentEditable` 及 Shadow DOM 内部输入控件），在输入框打字时绝不拦截任何按键。
2. **窗口缩放重排（Resize）**：当浏览器窗口宽度改变导致段落行数与坐标变化时，`PacerOverlay` 通过 `ResizeObserver` / `requestAnimationFrame` 动态刷新当前目标段落的高亮框位置。

---

## 6. 验收标准清单（Acceptance Criteria）
- [ ] **AC-1（高亮尺体验）**：开启 Reading Ruler 后光标平滑引导、完全 `pointer-events: none` 不阻挡用户正常点击链接或划词复制文字。
- [ ] **AC-2（排版净化无痕可逆）**：开启排版净化后正文行距、字距明显舒展且左对齐；关闭后宿主 DOM 属性与 `<style>` 节点彻底清理干净。
- [ ] **AC-3（Pacer 渐进配速流畅与礼貌）**：Pacer 按 `baselineWpm * 1.08` 默认速度平滑推进，支持实时加减速、暂停继续；用户手动上滚回看时自动礼貌暂停不抢滚动条，且会话正确落盘 `isPacerUsed = true`。
- [ ] **AC-4（测试与门禁）**：`pacer-engine` 单测覆盖率 >= 90%，`pnpm typecheck && pnpm lint && pnpm test && pnpm build` 0 错误通过。

---

## 7. Agent 交付收口检查单（Delivery & Writeback Checklist）
- [ ] 已确认 Pacer 与辅助层完全遵循 `STD-04` 温和清爽薄荷青视觉规范，无闪烁刺眼动效。
- [ ] 已在 `docs/knowledge/dev-logs/REQ-006-dev-log.md` 写入本次开发交接日志。
- [ ] 已将本文档顶部 `status` 及 `docs/requirements/REQ-INDEX.md` 中对应状态更新为 `DONE`。
- [ ] 已按 `docs/standards/01-git-workflow.md` 从 `main` 基线切分支完成规范提交（携带 `[REQ-006]`），并通过 `--no-ff` 合并回 `main`、删除临时特性分支，确认最终停留在干净的 `main` 分支。
