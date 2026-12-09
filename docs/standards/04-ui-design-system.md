---
doc_id: STD-04
title: UI 风格与阅读友好设计规范
status: ACTIVE
last_updated: 2026-12-09
---

# 04. UI 风格与阅读友好设计规范（UI Design System: Crisp, Calm & Reading-Friendly）

本规范确立 `FocusReader` 的整体视觉语言与交互标准。设计核心定调为：**「简洁清爽 · 呼吸留白 · 温和无压 · 阅读障碍友好」**。任何开发 Agent 在编写页面 HUD、阅读辅助层、Popup 及全屏看板时，必须严格复用本规范定义的 Token 与准则。

---

## 1. 四大核心设计原则

1. **极简克制，隐于阅读之后（Invisible Until Needed）**
   - 页面内嵌组件（HUD 进度条与胶囊）默认追求极低视觉存在感，不遮挡正文、不抢夺注意力；仅在用户扫视或悬停时呈现清晰数据。
2. **清爽呼吸感（Crisp & Airy Whitespace）**
   - 摒弃厚重阴影、花哨渐变与高密度表格堆砌。采用**纯净浅底色 + 1px 柔和细边框 + 充足内边距**（Bento 卡片式布局），营造清爽干净的现代工具质感。
3. **非惩罚性温和色彩反馈（Calm & Non-Judgmental Feedback）**
   - 用户使用本工具是为了训练阅读能力而非承受焦虑。**严禁使用刺眼的正红色（`#FF0000`）或闪烁警报**来标记“分心”或“回读”；统一使用清爽青绿表达专注、柔和琥珀色提示卡顿/回读、静谧灰蓝表达暂停/切出。
4. **阅读障碍友好排版（Dyslexia & Slow-Reading Friendly）**
   - 增大行高与字间距减少“串行”与“字词拥挤感（Visual Crowding）”；严禁两端对齐（`justify`）；所有动态跳动的数字强制启用等宽数字（`tabular-nums`），彻底消除数字变化引发的文字水平抖动。

---

## 2. 色彩系统（Color Tokens）

所有颜色必须通过 `src/ui/styles/tokens.css` 中的 CSS 变量定义，并映射至 Tailwind 配置中，同时支持 **清爽浅色（默认）**、**护眼暖纸色（阅读看板可选）** 与 **静谧深色（跟随系统或手动切换）**。

### 2.1 基础表面与文本色（Surface & Ink）

| Token 变量名 | 清爽浅色 (Light - 默认) | 护眼暖纸 (Warm Paper) | 静谧深色 (Dark) | 用途说明 |
| :--- | :--- | :--- | :--- | :--- |
| `--fr-bg-app` | `#F8FAFC` (Slate 50) | `#F7F4EE` | `#0B1120` | 看板/Popup 全局底层背景 |
| `--fr-bg-surface` | `#FFFFFF` (Pure White) | `#FCFBF8` | `#111827` | 卡片、浮窗主容器表面 |
| `--fr-bg-subtle` | `#F1F5F9` (Slate 100) | `#EFECE4` | `#1E293B` | 次级区块、进度槽底色、Hover 态 |
| `--fr-border-default` | `#E2E8F0` (Slate 200) | `#E5E0D5` | `#1F2937` | 1px 卡片清爽细分割线 |
| `--fr-text-primary` | `#0F172A` (Slate 900) | `#1C1917` | `#F1F5F9` | 主标题、核心指标大数字 |
| `--fr-text-secondary` | `#475569` (Slate 600) | `#57534E` | `#94A3B8` | 正文说明、次要标签 |
| `--fr-text-muted` | `#94A3B8` (Slate 400) | `#A8A29E` | `#64748B` | 辅助占位、禁用态、坐标轴刻度 |

### 2.2 品牌色与注意力四态语义色（Brand & Attention Semantics）

| 语义状态 | Token 变量名 | 色值 (Light / Dark 通用主色) | 浅底柔和背景色 (Soft Badge) | 视觉传达含义 |
| :--- | :--- | :--- | :--- | :--- |
| **品牌主色 / 专注态 (FOCUSED)** | `--fr-state-focused` | `#0D9488` (Teal 600) / `#14B8A6` | `#CCFBF1` (Teal 100) | 平稳推进阅读，清爽沉静的薄荷青 |
| **快速扫读态 (SKIMMING)** | `--fr-state-skimming` | `#0284C7` (Sky 600) / `#38BDF8` | `#E0F2FE` (Sky 100) | 浏览大纲或快速跳读，轻盈天蓝 |
| **停滞 / 回读卡顿 (STALLED)** | `--fr-state-stalled` | `#D97706` (Amber 600) / `#F59E0B` | `#FEF3C7` (Amber 100) | 遇到长难句卡顿或反复回读，温和琥珀提示 |
| **分心 / 失焦暂停 (DISTRACTED)** | `--fr-state-distracted` | `#94A3B8` (Slate 400) / `#64748B` | `#F1F5F9` (Slate 100) | 切出标签页或长时间离开，中性留白灰 |
| **配速引导高亮 (PACER)** | `--fr-accent-pacer` | `rgba(20, 184, 166, 0.14)` | — | Pacer 当前引导行柔和底色，绝不刺眼遮字 |

---

## 3. 字体与阅读障碍友好排版规范（Typography）

### 3.1 字体栈（Font Stack）
- **无衬线 UI 与清晰阅读字体**：
  ```css
  --fr-font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'HarmonyOS Sans SC', 'Microsoft YaHei', sans-serif;
  --fr-font-mono: 'JetBrains Mono', 'SF Mono', Consolas, monospace;
  ```
- 无衬线字体笔画粗细均匀、缺少易混淆的衬线装饰钩，对中英文阅读障碍群体辨识度最高。

### 3.2 防串行与防跳动排版铁律
1. **强制等宽数字（Mandatory Tabular Numbers）**：
   - 所有涉及倒计时、阅读时长、阅读进度百分比、WPM 数值的元素，**必须**添加 Tailwind 类 `tabular-nums`（即 `font-variant-numeric: tabular-nums;`）。
2. **舒适行宽与间距（针对「排版净化模式」及看板文本）**：
   - 单行最佳字符宽度：`60ch ~ 70ch`（最大不超过 `760px`），避免眼球大幅度横向扫视导致换行找错行（串行）。
   - 正文行高（Line Height）：中文/混排固定在 `1.75 ~ 1.9`；段落间距（Paragraph Gap）不小于 `1.2em`。
   - 字间距（Letter Spacing）：正文保持 `0.02em ~ 0.03em` 微宽松字距。
   - 对齐方式：**一律左对齐（`text-left`）**，严禁对任何多行文本使用 `text-justify`。

---

## 4. 间距、圆角、阴影与微动效标准

- **间距基准**：严格遵循 `4px` 网格体系（Popup 卡片内边距 `16px / p-4`；Dashboard 卡片内边距 `20px~24px / p-5 ~ p-6`，卡片间距 `16px~20px / gap-4 ~ gap-5`）。
- **圆角体系**：
  - 小控件 / 标签徽章：`6px` (`rounded-md`) 或胶囊形 `9999px` (`rounded-full`)
  - 标准卡片 / 弹窗面板：`12px` (`rounded-xl`)
  - 页面悬浮 HUD 胶囊：`9999px` (`rounded-full`)
- **轻阴影与磨砂质感**：
  - 看板普通卡片：**不使用阴影**（`shadow-none`），仅靠 `1px solid var(--fr-border-default)` 区分层级，极致清爽。
  - 页面内悬浮 HUD 胶囊：使用半透明毛玻璃 `backdrop-filter: blur(10px)` + `rgba(255, 255, 255, 0.88)`（深色下 `rgba(17, 24, 39, 0.85)`）+ 极轻柔浮层阴影 `0 4px 20px -2px rgba(15, 23, 42, 0.08)`。
- **平滑克制微动效**：
  - 进度条增长、Switch 滑块位移与状态色切换统一使用 `transition: all 220ms cubic-bezier(0.16, 1, 0.3, 1)`（优先只对 `transform` / `background-color` 过渡）。
  - **禁止**在阅读过程中出现弹跳（bounce）、呼吸闪烁（pulse 仅限极低频柔和状态点，或默认静态圆点）等吸引余光注意力的动画。
  - 全面兼容系统 `@media (prefers-reduced-motion: reduce)`。

### 4.1 表单控件、弹出层与反馈组件红线规范（Form Controls & Feedback）

为保持浅色、护眼暖纸与静谧深色三套主题的高度视觉一致性，全端 UI 必须遵守以下控件选型与样式红线：
1. **禁止裸用浏览器原生表单弹窗与系统警告框**：
   - **禁用**裸原生 `<select>` 下拉框（操作系统原生灰白菜单与暖纸/深色主题严重割裂）。
   - **禁用**裸原生 `<input type="checkbox">`（统一使用带平滑滑块动效的 `Switch` 组件，HUD 抽屉内使用 Shadow DOM 迷你 Switch）。
   - **禁用**浏览器原生 `window.confirm()` / `window.alert()` 阻塞系统弹窗（高危二次确认统一使用清爽的 `ConfirmDialog` 模态框，遵循温和琥珀色警示，禁用刺眼正红）。
   - **禁用**裸原生 `<input type="file">` 灰按钮（统一采用可点击/可拖拽的虚线上传卡片并回显文件名）。
2. **枚举与范围参数选型准则**：
   - **主题切换**：看板顶栏采用紧凑图标分段胶囊（`Sun / BookOpen / Moon / Monitor`），设置页采用带底色/主色微缩预览的主题色卡。
   - **2~4 项固定短枚举**（如默认触发方式、HUD 停靠位置、黑白名单类型、阅读完成度、Pacer 筛选）：统一使用清爽 `SegmentedControl` 分段胶囊选择器，一键直达减少点击层级。
   - **动态/长列表选择**（如历史记录中的站点域名列表）：统一使用自定义 `Select` 弹出面板（`1px` 细边框 + `rounded-md` + `ChevronDown` + 键盘导航与主题 Token 全适配）。
   - **连续范围参数**（如高亮尺高度、遮罩浓度、排版行高、字距、Pacer 提速幅度）：统一使用 `Slider` 滑块组件（薄荷青轨道 + 等宽数值实时回显 + 预览区即时联动），而非仅提供枯燥的数字输入框。
3. **语义化状态反馈条（`AlertBanner`）**：
   - 成功、警告与异常反馈禁止只输出普通灰字；必须使用柔和浅底反馈条配轻量图标（成功用 `--fr-state-focused-soft`，警示/错误用 `--fr-state-stalled-soft`，信息提示用 `--fr-state-skimming-soft`）。

---

## 5. 四大核心界面形态视觉规范

### 5.1 页面内轻量阅读 HUD（In-Page Reading HUD）
由两部分组成，支持一键收起为极简圆点：
1. **顶部发丝级双层进度条（Top Hairline Progress Bar）**：
   - 贴合视口最顶部，高度仅 `3px`，不遮挡任何网页导航栏文字。
   - 主进度条颜色随当前注意力状态温和过渡（专注时为清爽薄荷青 `#14B8A6`，失焦/停滞时转为柔和灰/琥珀色）。
2. **右下角清爽胶囊浮窗（Floating Status Capsule）**：
   - 默认折叠态（单行高 `32px`，圆润胶囊）：`[● 专注中]  42% · 剩 3.5 分钟 · 230 字/分` + 快捷展开箭头。启用 Pacer 时增加配速或暂停状态，窄屏优先保留状态点、进度和 Pacer 状态。
   - 点击展开宽 `272px` 的快捷工具抽屉，可查看实际专注耗时与页面总停留，暂停本页统计并切换高亮尺、排版净化与 Pacer 开关（按钮配轻量 `Lucide` 图标，顶部进度条使用迷你 Switch，停靠位置使用三格分段按钮，高亮尺滑块定制清爽薄荷青轨道）。
   - 可收起为 `28×28px` 进度圆环。支持拖拽或在抽屉内切换停靠位置（右上 / 右下 / 左下），并记忆该站点偏好。

### 5.2 视觉减负辅助与 Pacer 引导层（Reading Assist & Pacer Overlay）
- **Reading Ruler（段落聚焦高亮尺）**：随鼠标或 Alt + 上下方向键移动的柔和横向聚焦带；聚焦带外区域仅施加极轻柔的 `6%~12%` 遮罩（可调透明度），聚焦带底部附 `1.5px` 薄荷青细辅助线，防止跨行阅读串行。
- **Pacer（循序渐进配速游标）**：采用平滑向下推进的当前段落/行柔和浅底色块（`rgba(20, 184, 166, 0.12)`）或左侧垂直进度游标，推进节奏均匀柔和，不遮挡文字对比度，播放和暂停可用空格键切换，回看时可从视口当前段继续。暂停和回看使用静态虚线轮廓。

### 5.3 插件 Popup 快捷面板
- 固定宽度 `360px`，高度自适应（`max-h-[540px]`）。
- 三段式清爽结构：
  1. **顶栏**：Logo +「清读 FocusReader」+ 当前站点自动监控状态开关 + 打开全屏看板图标按钮。
  2. **当前页实时卡片**：文章总字数、预估耗时、已专注时长 / 页面停留时长、当前专注率环形进度、实时 WPM，以及辅助工具快捷开关按钮组。
  3. **今日训练简报**：今日累计有效阅读字数、平均专注率、相比个人历史基线 WPM 的提升幅度（如 `+8% ↑`）。

### 5.4 全屏专注力与阅读成长看板（Full-Screen Dashboard）
- 页面容器：`max-w-6xl mx-auto px-6 py-8`，左侧或顶部简洁一级导航（`总览看板` · `单篇复盘与诊断` · `提速训练中心` · `站点规则与设置`）。
- 图表规范：
  - **单篇专注时间轴（Attention Timeline Bar）**：横向分段色带图，直观展示整篇阅读从第 0 分钟到结束，每一段是「专注（青）」「扫读（蓝）」「卡顿/回读（琥珀）」还是「分心切出（灰）」。
  - **阅读速度成长曲线（WPM & EWPM Trend）**：双折线平滑面积图（一条代表原始阅读速度 WPM，一条代表乘以理解度系数后的有效阅读速度 EWPM，叠加 7 日移动平均趋势线，直观看到长期进步）。
  - **专注日历与每日注意力时长**：日历热力格为可点击、可键盘聚焦按钮，选中后与右侧堆叠柱状图及底部当日明细联动展示。
