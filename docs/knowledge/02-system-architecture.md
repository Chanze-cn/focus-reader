---
doc_id: KB-02
title: 系统架构与跨端消息通信规范
status: ACTIVE
last_updated: 2026-12-09
related_reqs: [REQ-001, REQ-003, REQ-004, REQ-005, REQ-006, REQ-007, REQ-008]
---

# 02. 系统架构与跨端消息通信规范（System Architecture & Messaging Protocol）

---

## 1. Chromium Manifest V3 四端协同架构

`FocusReader` 纯本地运行于浏览器内部，由四个运行时上下文协同工作：

```mermaid
flowchart TB
    subgraph HostPage["宿主网页 (Web Article Tab)"]
        DOM["网页原始正文 DOM"]
        CS["Content Script 控制器\n(ArticleDetector + AttentionTracker)"]
        Shadow["Shadow DOM 隔离容器 (fr-reading-ui)\n(TopProgressBar + FloatingCapsule + ReadingRuler + Pacer + RatingCard)"]
        DOM -->|只读提取 & IntersectionObserver| CS
        CS <-->|React Props / Local Store| Shadow
    end

    subgraph ExtensionBg["Background Service Worker (MV3)"]
        Router["Message Router & Tab Coordinator"]
        Badge["Extension Icon Badge Updater"]
        Repo["Storage Repositories"]
        Router --> Repo
        Router --> Badge
    end

    subgraph LocalStorage["浏览器本地存储层"]
        IDB[("IndexedDB (Dexie.js)\nsessions / attentionSlices /\ndiagnosticEvents / dailyStats")]
        CStore[("chrome.storage.local\nuserSettings / siteRules")]
    end

    subgraph ExtensionViews["插件独立视图页"]
        Popup["Popup 快捷控制台\n(360px 实时概览 & 站点开关)"]
        Dash["Full-Screen Dashboard Tab\n(看板总览 / 单篇时间轴诊断 / 提速训练 / 备份设置)"]
    end

    CS <-->|"Typed Message Bus (每 5s 心跳同步 / 状态指令)"| Router
    Popup <-->|"查询当前激活 Tab 状态 / 发送开关指令"| Router
    Popup <-->|"主动控制当前页辅助工具"| CS
    Repo <--> IDB
    Repo <--> CStore
    Dash <-->|"直连读取聚合统计 & 导入导出 (同源 Extension Origin)"| Repo
    Popup <-->|"监听配置变更"| CStore
```

### 为什么存储写入统一收敛到 Background + 同源视图层？
> **关键架构约束（解决 IndexedDB 同源隔离陷阱）**：
> 在浏览器中，**Content Script 直接访问 `window.indexedDB` 时，打开的是宿主网站域名（如 `https://zhihu.com`）下的 IndexedDB**，插件的 Dashboard 页面无法跨源读取，且用户清理网站缓存即丢失！
> 因此：**Content Script 严禁直接实例化 Dexie 操作 IndexedDB**。Content Script 采集到的会话启动、每 5 秒增量切片心跳（`SESSION_HEARTBEAT`）与诊断事件，**必须通过 `chrome.runtime.sendMessage` 发送给 Background Service Worker**，由运行在 `chrome-extension://<extension-id>` 同源上下文下的 Background 统一写入插件专属 IndexedDB；Popup 与 Dashboard 同属 `chrome-extension://` 源，可直接通过 `src/storage/` 读取同一份 IndexedDB。

---

## 2. Content Script 生命周期与 SPA 路由适配

`REQ-001` 在 `entrypoints/content.tsx` 通过 `createShadowRootUi` 挂载空容器 `fr-reading-ui`，由 WXT 在上下文失效时卸载。`shadow-ui.css` 经 `cssInjectionMode: 'ui'` 进入 Shadow DOM，容器默认空置隐藏。

`REQ-002` 提供 `resolveTriggerPolicy` 与 `detectAndExtractArticle`。两者由 `REQ-003` 接入下述页面生命周期，使用 `isArticle` 判定是否启动会话。

现代知识网站（如掘金、知乎、Medium、Notion、GitHub Docs、语雀）大量采用单页应用（SPA，`pushState` / `replaceState`）切页。Content Script 必须支持无刷新切页生命周期管理：

1. **初始触发时机**：`runAt: 'document_idle'`。先通过 `rule-matcher.ts` 检查当前 URL 是否命中黑名单：
   - 策略为 **`BLOCK`** 或 **`MANUAL_WAIT`** 时等待 Popup 的手动开启消息。
   - 策略为 **`FORCE_ALLOW`** 或 **`AUTO`** 时，延迟 `600ms` 等待正文渲染后运行检测器。白名单或显式手动开启时传入 `forceManual: true`。
   - 若初始正文未加载完，启动一个最长 `8 秒` 的轻量 `MutationObserver` 二次检测兜底，超时仍非文章页则自动断开观察器进入静默待命。
2. **SPA URL 变更监听**：监听 WXT 的 `wxt:locationchange` 事件（或拦截 URL pathname + search 显著变更，忽略页内 `#hash` 锚点跳转）：
   - 当检测到真实页面切换时，携带 `finalHeartbeat` 发送旧会话的 `SESSION_END`，销毁旧段落 `IntersectionObserver`，重置状态机，并对新页面重新执行文章检测流程。
3. **标签页关闭与隐藏兜底**：监听 `visibilitychange`（变为 `hidden` 时立即发送一次心跳并将状态切入 `DISTRACTED`）与 `pagehide`（立即发送最终增量数据 `SESSION_END`）。

---

## 3. 跨端消息总线协议（Typed Message Protocol）

所有跨端通信统一定义在 `src/types/messaging.ts`，采用判别联合类型（Discriminated Unions），每条消息格式为 `{ type: MessageType, payload: ... }`，统一返回 `{ ok: true, data: T } | { ok: false, error: string }`。

`src/messaging/bus.ts` 提供 `sendToBackground` 和 `sendToTab`。`entrypoints/background.ts` 在 Service Worker 启动时同步注册 `registerBackgroundHandlers`。M1 支持 `PING`、`OPEN_DASHBOARD` 和 `GET_TODAY_SUMMARY`，会话与页面控制路由按后续需求接入。

### 3.1 Content Script -> Background 消息字典

| `type` 枚举值 | 触发时机 | `payload` 核心字段 | Background 处理职责 |
| :--- | :--- | :--- | :--- |
| `PING` | 检查后台通信是否可用 | `{}` | 返回 `{ pong: true }`。 |
| `SESSION_START` | 识别为文章页（或手动开启）并提取字数后 | `{ sessionId, url, title, domain, totalWords, cjkCharCount, latinWordCount, estimatedDurationMs, triggerMode, isPacerUsed }` | 在 IndexedDB `sessions` 表创建 `ACTIVE` 会话记录，返回当前用户最新 `baselineWpm` 与个人配置；更新插件图标角标。 |
| `SESSION_HEARTBEAT` | 会话活跃期间每 **5 秒** 一次，或状态切换/页面隐藏时 | `{ sessionId, counters: { elapsedMs, tabVisibleMs, focusedMs, skimmingMs, stalledMs, distractedMs, readWords, progressRatio, maxScrollRatio, regressionCount, stallCount }, newSlices: AttentionSliceInput[], newDiagnostics: DiagnosticEventInput[] }` | 幂等更新 `sessions` 表最新累计指标，批量追加/合并 `attentionSlices` 与 `diagnosticEvents`，同步更新 `dailyStats` 当日汇总。 |
| `SESSION_SUBMIT_RATING` | 用户点击读后 1~5 星理解度自评 | `{ sessionId, comprehensionScore: 1\|2\|3\|4\|5 }` | 计算最终 `effectiveWpm` 写入 `sessions` 表，并触发 `baselineWpm` 滑动更新重算。 |
| `SESSION_END` | SPA 切页、主动结束或 `pagehide` | `{ sessionId, finalHeartbeat?: ... }` | 刷入最后一批缓冲切片，将会话 `status` 置为 `COMPLETED`（若有效阅读满 15 秒）或清理无效瞬时闪退空记录（`< 5 秒` 且 `readWords < 20`）。 |
| `OPEN_DASHBOARD` | 用户从 Popup 或页面 HUD 打开看板 | `{ route?: string, sessionId?: string }` | 串行查找并复用当前扩展的 `dashboard.html` 标签页。显式提供参数时更新查询字符串，无参数时聚焦现有看板。返回 `{ tabId }`。 |

### 3.2 Popup -> Content Script（或 Background）控制指令字典

| `type` 枚举值 | 发送目标 | `payload` 核心字段 | 接收端行为 |
| :--- | :--- | :--- | :--- |
| `GET_ACTIVE_TAB_STATUS` | Content Script | `{}` | 返回当前页面检测状态（是否为文章页、当前实时 `SessionSnapshot`、辅助工具开关状态）。 |
| `MANUAL_TOGGLE_TRACKING` | Content Script | `{ action: 'START' \| 'PAUSE' \| 'RESUME' \| 'STOP' }` | 在未自动识别的网页强制启动阅读追踪，或暂停/恢复当前追踪。 |
| `UPDATE_INPAGE_ASSIST` | Content Script | `{ rulerEnabled?: boolean, cleanTypographyEnabled?: boolean, pacerEnabled?: boolean, pacerTargetWpm?: number, hudCollapsed?: boolean }` | 实时切换当前页面 Shadow DOM 内的高亮尺、排版净化、Pacer 配速器开关与目标速度。 |
| `GET_TODAY_SUMMARY` | Background | `{}` | 返回 `{ dateKey, totalFocusedMs, totalReadWords, avgFocusRate, avgEffectiveWpm }`。有效 WPM 取当日非空样本的算术平均值并取整，无有效速度样本时返回 `null`。 |

看板骨架识别 `overview`、`sessions`、`training` 和 `settings` 四个 `route` 值。`sessions` 用于进入单篇复盘导航，具体会话详情由 `REQ-007` 接入。

---

## 4. Manifest V3 权限最小化清单（`wxt.config.ts`）

```typescript
// wxt.config.ts 核心 manifest 权限约束
manifest: {
  name: 'FocusReader 清读 - 阅读注意力与提速训练',
  permissions: ['storage', 'activeTab', 'tabs'],
  // Content script 默认匹配 http/https 页面做轻量本地 DOM 检测，不请求任何外部服务器权限
}
```
- **不申请** `webRequest`、`cookies`、`history`、`bookmarks`、`notifications` 等高侵入权限，保持清爽纯净。
