---
doc_id: KB-03
title: 注意力四态状态机、中英计字与阅读提速算法规范
status: ACTIVE
last_updated: 2026-12-10
related_reqs: [REQ-002, REQ-003, REQ-004, REQ-006, REQ-007, REQ-009, REQ-010, REQ-012]
---

# 03. 注意力四态状态机、中英计字与阅读提速算法规范（Core Algorithms Spec）

本文档定义 `src/core/` 纯领域引擎层的全部算法细节、状态转移方程与默认阈值常量。所有实现代码与单元测试用例必须严格对齐本规范。

---

## 1. 智能文章页面识别与正文提取（Article Detection & Extraction）

### 1.1 页面快速排除规则（Fast Reject）
入口为 `src/core/detector/article-detector.ts#detectAndExtractArticle(doc, url, options)`。

1. 无效 URL 及非 HTTP(S) 协议返回 `UNSUPPORTED_PROTOCOL`。
2. 自动模式在 DOM 扫描前排除搜索、登录、邮箱和视频 URL，返回 `EXCLUDED_URL`。内置规则覆盖顶层 `/search`、`/login`、`/signin`，以及 `baidu.com/s`、`mail.google.com`、`youtube.com/watch` 等视频路由和 `bilibili.com/video`。
3. 清洗后没有正文容器时返回 `NO_CONTAINER`。自动模式下，全屏或铺满视口的 `<canvas>` 页面也须有至少 3 个有效文本块。
4. 显式手动开启或 `FORCE_ALLOW` 调用时传入 `forceManual: true`。HTTP(S) 页面有至少 30 个折算字即可通过，跳过内置 URL 排除、自动字数、密度与段落数门槛。

### 1.2 正文容器定位与评分启发式算法
1. `src/core/detector/content-extractor.ts#extractArticleContent` 按顺序比较含可读文本块的正文语义容器（`article`、`[role="article"]`、`.post-content`、`.article-content`、`.markdown-body`）、主区域（`main`、`[role="main"]`）、以及一般块级祖先容器。
2. 清洗时跳过导航、表单、侧栏、评论、可编辑输入控件（`textarea`、`input`、`[contenteditable]`、`[role="textbox"]`）等干扰子树及通过 `hidden`、`aria-hidden`、`display: none`、`visibility: hidden/collapse` 或 `content-visibility: hidden` 隐藏的元素。`body`、`main`、`article` 及对应 `role` 的语义根跳过类名噪声判定。普通容器按词元检查 ID 与类名，并跳过 `has-`、`with-`、`no-`、`layout-`、`page-` 布局修饰词。选取同优先级下得分最高的候选，得分为 `纯文本长度 × (1 - linkDensity)`。当最佳容器为 `ARTICLE_SELECTOR` 且其所属 `<main>` / `[role="main"]`（或共同祖先）下存在 `>= 2` 个独立、低链接密度（`< 0.45`）的实质正文 `ARTICLE_SELECTOR` 块时，自动聚合到它们的最近公共容器（多轮 AI 对话流聚合）。密度以清洗后的整个容器计算，分子为链接文字的字符串长度，分母为容器文本的字符串长度，两者均去除空白。
3. 自动模式要求 `totalWords >= minArticleWords`（默认 300）、`linkDensity < 0.45`、且至少有 3 个折算字数大于 0 的文本块。密度不达标返回 `HIGH_LINK_DENSITY`，字数或文本块数不达标返回 `INSUFFICIENT_WORDS`。

### 1.3 段落分块映射（Paragraph Block Indexing）
共享 `ParagraphMeta` 接口位于 `src/types/domain.ts`。

按文档流提取可读叶子块（`p, li, blockquote, h1, h2, h3, h4, pre`，以及承载正文文本的 `div`、`section`）。一个 `pre` 对应一个块。嵌套列表和引用保留内层可读块，避免重复计字。所有结果引用宿主原有 DOM。摘要合并空白后保留前 48 个 Unicode 码点，超出时加 `…`。

```typescript
export interface ParagraphMeta {
  index: number;           // 从 0 递增的段落序号
  element: HTMLElement;    // 对应 DOM 引用（仅驻留 Content Script 内存，不序列化）
  wordCount: number;       // 本段落折算标准字数（WordUnits）
  isCodeBlock: boolean;    // 是否为 <pre> 代码块
  expectedReadMs: number;  // 基于当前 baselineWpm 预估读完本段的毫秒数（保底 2500ms）
  previewText: string;     // 段落前 48 个字符脱敏摘要（仅在发生卡顿诊断事件时用于本地复盘展示）
}
```

---

## 2. 中英混合精准计字算法（Mixed CJK & Latin Word Counter）

为兼顾中文技术博客、英文文档与中英混排技术文章，避免按空格分词把整段中文算成 1 个词：

1. **代码块降权处理**：
   - 普通正文段落按 `1.0` 权重计字。
   - `<pre>` 独立代码块内的字符不适合按自然语言逐字精读计速，统一按实际词元数的 **`0.35` 权重系数**（`CODE_BLOCK_WORD_WEIGHT = 0.35`，且单块上限折算 `120 WordUnits`）计入阅读字数，防止大段配置代码导致 WPM 虚高或虚低。
2. **自然语言双轨分词规则**：
   - **CJK 字符计数（`cjkCharCount`）**：使用 Unicode 属性正则 `/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu` 统计所有中日韩文字符（自动忽略中文标点符号）。每个 CJK 字符记为 `1 WordUnit`。
   - **拉丁/数字单词计数（`latinWordCount`）**：将文本中的 CJK 字符替换为空格后，使用 `/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu` 匹配连续单词、技术标识符和数字串。`IndexedDB` 与 `use-active-session` 各计 1 词，`v1.0` 按句点分成 2 词。
   - **总标准字数**：`countMixedWords` 同时返回原始总数与折算总数。普通段落的折算总数等于原始总数，`pre` 取 `min(round(rawTotalWords * 0.35), 120)`。文章的 `totalWords` 为所选段落折算字数之和。
3. **预估阅读时长计算**：
   $$\text{estimatedDurationMs} = \frac{\text{totalWords}}{\text{baselineWpm}} \times 60000$$

   `estimateReadingDurationMs` 在字数或基线为非正数或非有限数时返回 0。段落级 `expectedReadMs` 最低为 2500ms。

---

## 3. 视口活跃阅读区与进度覆盖模型（Active Reading Zone & Progress）

单纯用 `scrollY / scrollHeight` 会把“一口气把滚动条拉到底”误判为“读完了 100%”。因此我们区分 **`maxScrollRatio`（正文最深滚动比例）** 与 **`progressRatio`（真实阅读覆盖进度）**：

1. **活跃阅读视口带（Active Reading Viewport Band）与内部滚动容器**：
   - 定义可视区域高度的 **`10% ~ 80%`** 区间为核心视线阅读区。
   - `SignalCollector` 在初始化、`resize` 或 `updateParagraphs()` 时通过 `resolveScrollContainer(rootElement, doc)` 向上查找最近可滚动祖先（`overflowY` 为 `auto|scroll|overlay` 且 `scrollHeight > clientHeight + 16`），否则回退到 `window`。命中内部滚动容器时，`scroll` 监听、`scrollTop`、`clientHeight`、`IntersectionObserver` 的 `root` 与视口中心坐标（`rect.top + clientHeight * 0.45`）均以该容器为准。
   - `SignalCollector` 将视口高度的 10% 和 20% 换算为上下负像素边距，用 `IntersectionObserver` 和阈值 `[0, 0.25, 0.5, 0.75, 1]` 追踪 `visibleParagraphs`。
2. **段落已读判定（Paragraph Read Qualification）与动态增量合并**：
   - 当某段落处于活跃视口带且当前系统状态为 `FOCUSED` 或 `SKIMMING` 时，按可见、未读且字数为正的段落字数权重分配本次推进时长。全部可见段落均已读时，推进字数为 0。
   - `ReadingProgress` 以段落 DOM 引用（`WeakMap<HTMLElement, ParagraphTrackState>`）维护已读身份。累计有效暴露时长达到 `0.25 × expectedReadMs` 时一次性计入待读字数；`syncParagraphs` 在动态增容时对已读段增幅 `< 20` 字或 `< 25%` 保持已读不重计，对流式显著增长（`>= 20` 字且 `>= 25%`）仅把增量字数作为待读余量。
   - `SessionController.syncArticle` 对同会话总字数保持单调不减（防虚拟列表卸载旧段回退），当净增 `>= 50` 字时标记 `isDynamicContent = true`；内容端在 8 秒快探后转入低开销 `1500ms` 延迟唤醒观察器，并在会话活跃期间以 `1200ms` 防抖 / `4000ms` 流式保底（净增 `>= 30` 字）同步正文。
   - 真实阅读覆盖进度为 `progressRatio = clamp(readWords / totalWords, 0, 1)`。
3. **正文滚动深度**：命中内部滚动容器时按 `deepestScrollY / (container.scrollHeight - container.clientHeight)` 计算并钳位至 `[0, 1]`；`window` 模式下按可见期间最深滚动位置除以 `正文底边的文档坐标 - 视口高度`，正文脱离文档、正文高度不超过视口或底边已在首屏内时回退为整页可滚动高度，不可滚动时取 0。

---

## 4. 注意力四态状态机（1-Second Tick 4-State Attention Machine）

`SessionController` 在活跃期间每隔 **`TICK_INTERVAL_MS = 1000`（1 秒）** 调用纯函数 `evaluateAttentionTick(signals, context) -> AttentionState`。生命周期边界按实际经过时间结算最后一段区间。暂停时间计入自然跨度 `elapsedMs`，暂停期间四态时长、可见时长和覆盖进度停止累计。

### 4.1 输入信号向量（`TickSignals`）
- `isTabVisible: boolean`（`document.visibilityState === 'visible'`）
- `isWindowFocused: boolean`（`document.hasFocus()`）
- `unfocusedDurationMs: number`（窗口连续失去焦点毫秒数）
- `idleDurationMs: number`（距离最后一次 `scroll / wheel / mousemove / keydown / touchstart / selectionchange` 的静默毫秒数）
- `hasMicroActivity: boolean`（已收到至少一次被动交互，且最近一次交互至今不超过 `MICRO_ACTIVITY_WINDOW_MS = 10_000`）
- `recent3sScrollPx: number`（过去 3 秒内的净滚动像素位移）
- `recent3sEstimatedTransientWpm: number`（以主导段位置估算跨越字数，主导段取距活跃视口中心最近的可见段落）
- `currentViewportExpectedReadMs: number`（当前视口内所有可见未读完段落的合计预期阅读耗时）
- `currentAnchorParagraphDwellMs: number`（视线停留在同一主导段落组未向下推进的持续毫秒数）
- `isEditingInput?: boolean`（焦点处于 `input`/`textarea`/`select`/`contenteditable`/`[role="textbox"]` 且支持穿透一层 Shadow DOM `activeElement`，或近 `2000ms` 内发生过可编辑区输入）
- `context.recentRegressionCount: number`（过去 15 秒内有效回读次数）

### 4.2 四态判定优先级与状态转移规则（按优先级从高到低匹配）

```mermaid
stateDiagram-v2
    [*] --> FOCUSED: 文章激活且窗口可见聚焦
    FOCUSED --> DISTRACTED: Tab 隐藏 / 窗口失焦 > 3s / 完全无操作超过动态静默阈值
    FOCUSED --> SKIMMING: 连续 3s 视口扫过字速 > 3.2 × baselineWpm
    FOCUSED --> STALLED: 同一段落停留 > 2.5 × 预期耗时(且 >= 20s) 或 连续回读徘徊
    SKIMMING --> FOCUSED: 滚动速度回落至正常阅读区间
    SKIMMING --> DISTRACTED: Tab 隐藏或失焦超时
    STALLED --> FOCUSED: 恢复向下正常推进新段落
    STALLED --> DISTRACTED: 完全无任何键鼠微活动超时离开
    DISTRACTED --> FOCUSED: 重新切回聚焦并产生阅读滚动/交互
```

1. **优先级 1：`DISTRACTED`（失焦 / 走神离开 / 输入态豁免）**
   满足以下任一条件即刻判定为 `DISTRACTED`：
   - `isEditingInput === true`（用户正在输入框或富文本编辑器撰写内容，重置 `anchorDwellMs = 0`，不累加专注/卡顿/已读字数，避免写 Prompt 污染 WPM 或触发误卡顿）；
   - `!isTabVisible`（切换到了其他浏览器标签页或最小化浏览器）；
   - `!isWindowFocused && unfocusedDurationMs >= 3000`（切去其他桌面软件超过 3 秒宽限期，保留 3 秒宽限是为了兼容用户偶尔点一下旁边的笔记窗口或查词弹窗）；
   - **超时发呆静默**：`idleDurationMs > Math.clamp(currentViewportExpectedReadMs * 1.8, 30_000, 75_000)`（即屏幕完全无滚动、无鼠标移动、无选词按键的时间，已经超过读完当前整屏文字所需时间的 1.8 倍，上下限约束在 30 秒 ~ 75 秒之间）。

   `SessionController.touchPopupInspection(graceMs = 3_000)` 在标签可见且宽限尚未到期期间暂时豁免窗口失焦条件。切换标签仍立即进入失焦态。

2. **优先级 2：`SKIMMING`（快速扫读 / 跳读）**
   - 在非 `DISTRACTED` 前提下，过去 3 秒滑动窗口内视口快速向下滚动，折算瞬时跨字速度 `recent3sEstimatedTransientWpm > Math.max(baselineWpm * 3.2, 650)`。
   - 含义：用户正在快速浏览标题找重点，并非逐句精读（计入 `skimmingMs`，但不污染扎实精读的 `focusedWpm`）。

3. **优先级 3：`STALLED`（阅读卡顿 / 停滞挣扎）**
   - 在非 `DISTRACTED` 且有键鼠微活动（`hasMicroActivity`）的前提下，满足任一：
     - 当前视口主导段落持续停留未向下推进时长 `currentAnchorParagraphDwellMs > Math.max(anchorExpectedReadMs * 2.5, 20_000)`；
     - 15 秒滑动窗口内发生 `>= 2` 次向上回读事件（反复回看前文）。
   - 含义：用户并未离开电脑走神，而是在当前段落遇到了理解阻力、串行或注意力难以集中推进。

4. **优先级 4：`FOCUSED`（专注阅读）**
   - 除上述三种异常态外的正常阅读推进与合理屏内静读过程，全部归入 `FOCUSED`。

---

## 5. 阅读障碍与分心诊断算法（Regression & Stall Diagnostics）

### 5.1 向上回读检测（Upward Regression Detector）
- 以每轮连续上滚前最后采样的滚动位置和段落作为回读起点。会话覆盖指标单独累计最深滚动比例 `maxScrollRatio`。
- 当检测到用户向上滚动满足：
  1. 单次连续上滚距离 `upwardDeltaPx >= 140`（过滤触控板微小抖动），且跨越了至少 `1` 个完整段落（当前视口中心段落序号 `<= previousParagraphIndex - 1`）；
  2. 在回退后的前文位置停留至少 `1500ms`。若 2 秒内直接滚回 `scrollY < 100` 页首，视为导航；
  3. 距离上一次记录 `REGRESSION` 事件已超过 `3000ms` 冷却时间（Debounce）。
- 则记录一次 `DiagnosticEvent(type: 'REGRESSION')`，`regressionCount += 1`。

### 5.2 段落卡顿热点识别（Paragraph Stall Hotspot）
- 当某个具体段落累计作为主导段的停留时间超过 `max(2.5 × expectedReadMs, 20_000ms)`，且当前状态为 `STALLED` 时，记录一次 `DiagnosticEvent(type: 'STALL', paragraphIndex, paragraphPreview, durationMs)`。同一会话中的同一段落沿用事件偏移，后续卡顿累加到该事件。

### 5.3 标签切出记录

活跃会话收到隐藏事件时记下 `TAB_SWITCH` 的离开偏移。重回可见、暂停或结束时补充持续时间。隐藏期间定时器受到节流时，仍按两个生命周期边界之间的实际时间结算。

---

## 6. 阅读速度（WPM / EWPM）与渐进配速（Pacer）公式

### 6.1 WPM 与有效阅读速度 EWPM 计算
仅当会话满足最低有效样本门槛（`activeReadingMs >= 20_000` 且 `readWords >= 60`）时，才计算并纳入个人速度趋势（防止打开页面看两眼就关掉产生极端噪声数据）：

- **原始阅读速度（`rawWpm`）**：
  $$\text{rawWpm} = \text{round}\left(\frac{\text{readWords}}{\text{activeReadingMs} / 60000}\right)$$
- **专注阅读速度（`focusedWpm`）**还要求 `focusedMs >= 15_000` 且 `focusedReadWords >= 40`。未达专注门槛时，`focusedWpm` 和 `effectiveWpm` 均为 `null`。
  $$\text{focusedWpm} = \operatorname{clamp}\left(\operatorname{round}\left(\frac{\text{focusedReadWords} \times 60000}{\text{focusedMs}}\right),40,1200\right)$$
- **读后理解度折算系数（`COMPREHENSION_FACTORS`）**：
  - `5 星（完全读懂）` -> `1.00`
  - `4 星（掌握大意）` -> `0.95`
  - `3 星（半懂需消化）` -> `0.80`
  - `2 星（理解吃力）` -> `0.60`
  - `1 星（几乎没进脑子）` -> `0.40`
  - `null（未打分跳过）` -> `1.00`（展示时标注“未评理解度”）
- **有效阅读速度（`effectiveWpm` / `ewpm`）**：
  $$\text{effectiveWpm} = \text{round}(\text{focusedWpm} \times \text{comprehensionFactor})$$

### 6.2 个人基线速度动态更新（Sliding Baseline Update）
- 取最近 **10 篇** 已完成且通过原始与专注门槛的（若评了理解度，另要求 `comprehensionScore >= 3`）会话的 `focusedWpm` **中位数（Median）** 作为推荐新基线：
  $$\text{newBaselineWpm} = \text{round}(0.7 \times \text{oldBaselineWpm} + 0.3 \times \text{recentMedianFocusedWpm})$$
  指数平滑更新，保证预估阅读时间稳健不剧烈跳变。
- 个人基线变化时，`SessionController.updateDisplayBaseline` 更新已打开页面的预估耗时和以基线估计的剩余时间。会话开始时保存的基线快照继续用于历史复盘、四态判定和本篇 Pacer 推荐。

### 6.3 循序渐进 Pacer 配速引导调度算法

| 项目 | 调度规则 |
| :--- | :--- |
| 推荐目标 | `round(baselineWpm * (1 + pacerStepIncrementRatio))`。默认 `+8%`，以本篇开始时的基线为准。HUD 可按 `20` 字/分增减，目标限于 `80–800`。 |
| 段落切分 | `<=45` 字的正文块整段高亮。长段根据可用内容高度与行高估算虚拟行数，按行均分字数并保持段落字数总和。 |
| 驻留时长 | 每步 `(segmentWords / targetWpm) * 60000`。段尾另加 `250ms`，段尾有句末标点时另加 `400ms`。`PacerProgress` 保留已走过的进度，供暂停、调速及重排后继续。 |
| 跟随视口 | 从当前视口 `10%` 处寻找正文起始段。引导行进入视口 `75%` 以下时，`pacerAutoScroll` 可将其带回视口 `30%`。减少动态效果模式下采用即时定位。 |
| 回看暂停 | 连续向上滚动至少 `140px` 时暂停。自动滚动期间出现反向滚轮操作时停止跟随，累计反向滚动量达到该门槛时进入回看状态。通过「从此段继续」或空格按当前视口重新取段。结束后按空格也从当前视口重新取段。 |
| 训练记录 | 实际播放累计时间严格超过 `15000ms` 才记为训练。暂停、回看、背景标签页、全屏和打印期间停止计时。目标速度与训练标记经现有心跳写入会话。 |

`Alt+P` 切换 Pacer，启用时空格暂停、继续或从当前段重启。高亮尺启用时 `Alt+ArrowUp` / `Alt+ArrowDown` 每次移动 `8px`。显式快捷键命中后才阻止默认行为。输入法组合态、可编辑控件、Shadow DOM 输入框和按钮、链接保留原生行为。信号采集监听器仍使用 `{ passive: true }`。

### 6.4 HUD 理解度自评触发与反馈

- 在允许自动自评、会话活跃、当前处于非失焦状态且 HUD 可见时，`progressRatio >= 0.85` 或 `maxScrollRatio >= 1 && focusedMs >= 30_000` 会为未评分会话触发一次提示。跳过后仍可从详情抽屉手动评分或修改。
- `SessionController.submitRating` 将当前计数和未确认增量附在评分消息中。HUD 在后台确认后用 `effectiveWpmAtRating` 显示当次落库数值。与当前个人基线的差异为 `round((effectiveWpm - baselineWpm) / baselineWpm * 100)`。反馈保留 2500ms，样本尚未达标时提示继续阅读。

---

## 7. 看板聚合与诊断 `<!-- @ai-anchor: dashboard-insights -->`

| 指标 | 计算口径 |
| :--- | :--- |
| 区间与环比 | 以本地 `dateKey` 为准，包含当天。7、30、90 天各与紧邻的等长区间比较。上期值为 0 或缺少样本时不计算变化率。 |
| 概览 WPM / EWPM | 趋势取每日 `medianFocusedWpm` 与 `medianEffectiveWpm`。概览和环比取各自区间内非空 `medianEffectiveWpm` 的中位数。偶数天取中间两值的均值，无样本返回 `null`。缺少上期样本时与当前个人基线比较。 |
| 7 日有效字速均线 | 取含当天的最近 7 个自然日 EWPM 日中位数的算术平均值，跳过缺少速度样本的日期。查询保留筛选起点前 6 天的统计样本。 |
| 累计专注与回读 | 专注率使用区间累计专注时长除以累计页面停留时长。每千字回读使用区间累计回读次数除以区间累计已读字数再乘 1000。 |
| 耐力四桶 | 用切片分别与 `[0, 3)`、`[3, 8)`、`[8, 15)` 和 `[15, +∞)` 分钟求交。每桶先计算各会话的专注时长占已观测时长，再取均值。分心发生率为该桶内出现过 `DISTRACTED` 的会话占比。 |
| 注意力下降时点 | 相邻两桶各有至少 3 篇样本，后一桶分心发生率上升至少 15 个百分点时，取第一个满足条件的桶起点。 |
| Pacer 会话对比 | 按 `isPacerUsed` 分组。专注率和回读率以组内累计量计算，EWPM 取有样本会话的均值。按配置推荐基线递增配速，限制在 80–800 字/分。 |

`src/core/analytics/reading-insights.ts` 提供趋势、耐力和训练聚合。单篇时间轴由 `buildSessionTimeline` 使用真实会话跨度计算比例，暂停区间留白，回读、卡顿、切出事件按发生偏移定位。
