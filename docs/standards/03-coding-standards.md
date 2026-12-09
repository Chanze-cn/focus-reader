---
doc_id: STD-03
title: 代码质量、MV3 插件开发与测试规范
status: ACTIVE
last_updated: 2026-12-09
---

# 03. 代码质量、MV3 插件开发与测试规范（Coding & Testing Standards）

本规范约束 `FocusReader` 的 TypeScript 编码规范、React 组件规范、Chromium Manifest V3 浏览器插件专属性能与隔离铁律，以及自动化测试标准。

---

## 1. TypeScript 严格编码规范

1. **开启最高等级严格编译选项（`tsconfig.json`）**：
   - `"strict": true`
   - `"noUncheckedIndexedAccess": true`
   - `"noImplicitOverride": true`
   - `"exactOptionalPropertyTypes": false`（保持与第三方 UI 库友好兼容）
2. **零 `any` 原则**：
   - 严禁使用显式或隐式 `any`。对于未知外部输入（如 `chrome.runtime.onMessage` 接收负载、JSON 导入文件），必须先标记为 `unknown`，并通过类型守卫或 `zod` Schema 校验后再收窄类型。
3. **显式函数契约**：
   - 所有导出的函数（`export function ...`）必须显式声明参数类型与返回值类型，防止复杂类型推导漂移并提升 AI Agent 跨文件理解精度。
4. **使用联合字面量类型替代 TypeScript `enum`**：
   - 统一使用 `as const` 对象 + 字面量联合类型，保证序列化透明且零运行时开销：
   ```typescript
   export const ATTENTION_STATES = ['FOCUSED', 'SKIMMING', 'STALLED', 'DISTRACTED'] as const;
   export type AttentionState = (typeof ATTENTION_STATES)[number];
   ```
5. **路径别名规范**：
   - 跨目录引用 `src/` 下模块统一使用 `@/` 路径别名（如 `import { db } from '@/storage/db'`）；同目录内部私有辅助文件可使用 `./` 相对路径；严禁出现 `../../../` 超过两层的深层相对引用。

---

## 2. React 19 与状态管理规范

1. **函数式组件与职责单一**：
   - 单个 `.tsx` 组件文件不超过 **250 行**；超过时必须拆分子组件或将非渲染逻辑抽离为 `src/hooks/use-*.ts`。
2. **渲染层与业务计算解耦**：
   - 组件内部只负责状态绑定与视图映射，所有的 WPM 换算、时间轴聚合、趋势百分比计算必须在 `src/core/` 或 `src/storage/repositories/` 中完成。
3. **样式类名组合规范**：
   - 统一使用 `src/utils/cn.ts`（封装 `clsx` + `tailwind-merge`）拼接动态 Tailwind 类名，禁止手写冗长的字符串模板拼接。
4. **无障碍与键盘友好（Accessibility）**：
   - 所有交互按钮必须包含明确的 `aria-label` 或可见文本；支持快捷键开关（如快速唤起/隐藏高亮尺或暂停追踪，且不得劫持宿主网页输入框内的正常打字事件）。

---

## 3. Chromium Manifest V3 插件工程铁律

### 3.1 Shadow DOM 绝对样式隔离（In-Page UI Isolation）
- Content Script 注入宿主页面的所有浮动 UI（顶部阅读进度细条、右下角胶囊 HUD、读后理解度自评卡片、Reading Ruler 高亮尺、Pacer 引导游标）**必须**通过 WXT 提供的 `createShadowRootUi(ctx, { name: 'focus-reader-ui', position: 'overlay', ... })` 挂载在独立 Shadow Root 内。
- **严禁**向宿主页面 `document.head` 注入 Tailwind Preflight / 全局 Reset CSS。
- **唯一例外（可逆排版净化模式）**：仅当用户主动开启「防串行排版净化」辅助开关时，允许向识别出的正文容器添加带专属前缀的 `data-fr-clean-typography="active"` 属性及对应作用域样式，且关闭开关时必须 **100% 无痕还原**宿主页面原始 DOM 与样式。

### 3.2 宿主页面性能预算（Zero-Jank & <1% CPU Budget）
- **被动信号采集**：用于采集 `scroll`、`wheel`、`mousemove`、`touchmove`、`keydown` 信号的监听器必须显式设置 `{ passive: true }`。
- **显式快捷键处理**：监听器可为 `{ passive: false }`。仅在快捷键匹配且通过焦点、输入法状态检查时调用 `preventDefault()`。普通方向键、编辑控件和宿主已处理的事件继续走原生行为。
- **高频信号节流采样**：
  - 滚动与鼠标活动监听器仅更新轻量内存时间戳/坐标缓存，**严禁**在 `scroll` 回调内直接调用 `getBoundingClientRect()` 遍历全页 DOM 或写入存储。
  - 段落可见性检测优先使用浏览器原生 `IntersectionObserver`；注意力状态机以 **1000ms（1 秒）固定心跳 Tick** 进行离散状态评估。
- **SPA 路由与销毁清理**：
  - 使用 WXT `ContentScriptContext`（`ctx.addEventListener` / `ctx.setInterval` / `ctx.onInvalidated`），确保插件热更新或 SPA 页面路由跳转时，所有定时器与 Observer 自动彻底销毁，零内存泄漏。

### 3.3 MV3 Background Service Worker 瞬态容错
- MV3 的 Background Service Worker 会在空闲约 30 秒后被浏览器挂起回收。
- **严禁**将唯一活跃会话状态仅保存在 `background.ts` 的全局变量中。
- Content Script 采集的注意力切片采用 **内存缓冲 + 每 5 秒增量刷盘**（以及 `visibilitychange: hidden` / `pagehide` 立即刷盘）策略，经消息总线或直接持久化至本地存储，确保浏览器崩溃或标签页突然关闭时数据丢失不超过 5 秒。

### 3.4 隐私与安全边界
- **最小权限原则（Least Privilege）**：`wxt.config.ts` 中仅申请必需权限（`storage`, `tabs`, `activeTab` 及用于自动识别文章的内容脚本匹配），不申请无关敏感权限（如 `cookies`、`history`、`webRequest`）。
- **零外部联网**：运行时不发起任何第三方统计或云端请求。
- **安全渲染**：严禁使用 `dangerouslySetInnerHTML` 渲染从宿主网页提取的标题或文本摘要，防止恶意网页通过标题注入 XSS 攻击插件看板页。

---

## 4. 错误处理与日志规范

1. **统一日志前缀**：封装 `src/utils/logger.ts`，所有控制台输出统一带 `[FocusReader:<Module>]` 前缀；生产构建（`import.meta.env.PROD`）默认静默 `debug/info` 级别日志，仅保留 `warn/error`。
2. **优雅降级（Graceful Degradation）**：若在特殊网页（如 Canvas 渲染文档、Shadow DOM 封闭站点、无正文的应用页）解析正文失败，插件应静默进入休眠态，绝不能向宿主页面抛出未捕获异常影响用户正常浏览。

---

## 5. 自动化测试规范（Vitest Testing Standards）

1. **测试覆盖率硬指标**：
   - `src/core/**`（正文计字、注意力四态状态机、回读/卡顿检测、WPM/EWPM 计算、配速算法、站点规则匹配）：行覆盖率与分支覆盖率 **>= 85%**。
   - `src/storage/**`（基于 `fake-indexeddb` 测试会话读写、聚合查询、JSON 导入导出幂等性）：行覆盖率 **>= 80%**。
2. **测试编写范式**：
   - 采用 `describe` -> `it('should <expected behavior> when <condition>')` 语义化结构。
   - 涉及时间流逝与心跳 Tick 的状态机测试，必须使用 `vi.useFakeTimers()` 与 `vi.advanceTimersByTime()`，禁止在单测中使用真实 `setTimeout` 等待导致测试缓慢或不稳定。
