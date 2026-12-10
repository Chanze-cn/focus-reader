---
doc_id: KB-02
title: 系统架构与跨端消息通信规范
status: ACTIVE
last_updated: 2026-12-10
related_reqs: [REQ-001, REQ-003, REQ-004, REQ-005, REQ-006, REQ-007, REQ-008, REQ-009, REQ-010, REQ-013]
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
        SessionStore[("chrome.storage.session\n活跃标签页与会话 ID")]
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
    Router <--> SessionStore
    Dash <-->|"直连读取聚合统计 & 导入导出 (同源 Extension Origin)"| Repo
    Popup <-->|"监听配置变更"| CStore
```

### 为什么存储写入统一收敛到 Background + 同源视图层？
> **关键架构约束（解决 IndexedDB 同源隔离陷阱）**：
> 在浏览器中，**Content Script 直接访问 `window.indexedDB` 时，打开的是宿主网站域名（如 `https://zhihu.com`）下的 IndexedDB**，插件的 Dashboard 页面无法跨源读取，且用户清理网站缓存即丢失！
> 因此：**Content Script 严禁直接实例化 Dexie 操作 IndexedDB**。Content Script 采集到的会话启动、每 5 秒增量切片心跳（`SESSION_HEARTBEAT`）与诊断事件，**必须通过 `chrome.runtime.sendMessage` 发送给 Background Service Worker**，由运行在 `chrome-extension://<extension-id>` 同源上下文下的 Background 统一写入插件专属 IndexedDB；Popup 与 Dashboard 同属 `chrome-extension://` 源，可直接通过 `src/storage/` 读取同一份 IndexedDB。

---

## 2. Content Script 生命周期与 SPA 路由适配

`entrypoints/content.tsx` 通过 WXT `createShadowRootUi` 将 `ReadingHudRoot` 挂载到 `fr-reading-ui`。在 `cssInjectionMode: 'ui'` 下，`shadow-ui.css` 只进入 Shadow DOM。HUD 在文章会话处于 `ACTIVE` 或 `PAUSED` 时渲染。全屏时隐藏 HUD，打印时隐藏 Shadow 容器。上下文失效时，WXT 移除容器并卸载 React。

`src/messaging/content-handlers.ts#registerContentTracking` 将 `resolveTriggerPolicy` 与 `detectAndExtractArticle` 接入页面生命周期。检测成功后创建 `SessionController`，以 1 秒 Tick 更新快照并通过消息总线持久化。HUD 通过 `onControllerChange` 切换会话，再由 `subscribeSnapshot` 更新数据。

`src/messaging/inpage-controls.ts#createInPageControls` 为 HUD、内容端消息和下游辅助组件提供同一份设置与 `InPageAssistState`。设置变更通过 `subscribeSettings` 推送。辅助开关和胶囊折叠状态在 SPA 切页或页面退出时重置为默认值。

`ReadingHudRoot` 订阅共享开关，在同一 Shadow DOM 中挂载高亮尺与 Pacer。排版净化启用时由 `applyCleanTypography` 对正文容器应用作用域 CSS。正文切换或会话结束会卸载辅助层，移除作用域样式并清理 Pacer 计时器、监听器和观察器。

现代知识网站（如掘金、知乎、Medium、Notion、GitHub Docs、语雀）大量采用单页应用（SPA，`pushState` / `replaceState`）切页。Content Script 必须支持无刷新切页生命周期管理：

1. **初始触发时机**：`runAt: 'document_idle'`。先通过 `rule-matcher.ts` 检查当前 URL 是否命中黑名单：
   - **`BLOCK`** 禁用当前页的阅读监控，也拦截手动开启。**`MANUAL_WAIT`** 等待 Popup 的手动开启消息。
   - 策略为 **`FORCE_ALLOW`** 或 **`AUTO`** 时，延迟 `600ms` 等待正文渲染后运行检测器。白名单或显式手动开启时传入 `forceManual: true`。
   - 若初始正文未加载完，启动最多 8 秒的 `MutationObserver`，每 500ms 至多重测一次。检测成功、超时、切页或上下文销毁时断开观察器。
2. **SPA URL 变更监听**。监听 WXT 的 `wxt:locationchange` 与 Chromium Navigation API 的 `currententrychange`，以生效后的 pathname 和 search 比较页面地址，忽略 `#hash`。
   - 确认切换后立即发送携带 `finalHeartbeat` 的 `SESSION_END`，断开旧段落观察器并检测新页面。
3. **标签页关闭与隐藏**。标签隐藏时进入 `DISTRACTED` 并立即发心跳，恢复可见时写回离开时长。`pagehide` 直接提交未确认增量，往返缓存恢复时重新检测。
4. **暂停与恢复**。暂停时结算并同步已采集数据，停用段落观察和采样。恢复时重新采样，注意力切片保留暂停间隔。
5. **站点策略即时生效**。内容端响应 `SITE_RULE_UPDATED`，也订阅本地规则变更。有效策略切换为 `BLOCK` 时，提交最终心跳、结束会话并隐藏 HUD。允许自动触发且当前无会话时按新策略重新检测。仍允许监控时，现有活跃或暂停会话继续保留。

---

## 3. 跨端消息总线协议（Typed Message Protocol）

所有跨端通信统一定义在 `src/types/messaging.ts`，采用判别联合类型（Discriminated Unions），每条消息格式为 `{ type: MessageType, payload: ... }`，统一返回 `{ ok: true, data: T } | { ok: false, error: string }`。

`src/messaging/bus.ts` 提供 `sendToBackground` 和 `sendToTab`。`entrypoints/background.ts` 在 Service Worker 启动时同步注册 `registerBackgroundHandlers`。会话路由由 `src/messaging/tracking-handlers.ts` 处理，写入会话、合并切片、更新诊断和重算日汇总共用一个 IndexedDB 事务。

### 3.1 Content Script -> Background 消息字典

Background 在收到有效的启动或心跳后将发信标签与活跃会话 ID 关联。关闭标签时，`chrome.tabs.onRemoved` 从最后一次落库快照结算仍开放的会话，并清除对应映射。按串行队列协调同一后台中的消息、关页和清理。结算事务只处理仍开放的会话，迟到的 `SESSION_END` 不会重复写入已完成的会话或更新基线。

`chrome.runtime.onStartup`、`onInstalled` 和看板入口均触发恢复扫描。Background 向仓储传入仍打开的标签页所关联的会话 ID，回收满 30 分钟未收到心跳的其余开放会话。看板初次挂载前等待该请求返回；遇到后台暂时不可用仍可加载本地看板。

| `type` 枚举值 | 触发时机 | `payload` 核心字段 | Background 处理职责 |
| :--- | :--- | :--- | :--- |
| `PING` | 检查后台通信是否可用 | `{}` | 返回 `{ pong: true }`。 |
| `SESSION_START` | 自动识别或手动开启 | `SessionStartPayload` 含会话 ID、文章元数据、触发策略、开始时间与基线快照 | 幂等创建 `ACTIVE` 会话，返回会话基线与用户设置，设置进度角标。 |
| `SESSION_HEARTBEAT` | 活跃期间每 5 秒、注意力变化、暂停/恢复或可见性变化 | `SessionHeartbeatPayload` 含累计计数、状态、切片和诊断增量，可选 `sessionStart`、`pacerTargetWpm` 与变动时附带的 `articleMeta` | 幂等更新会话、切片、诊断和当日汇总。单调合并动态 `totalWords`/字数与非空新 `title`，`contentMode` 仅升不降。训练达标时同步标记 Pacer 使用情况。服务工作线程缺少会话行时可由启动元数据及累计计数补建。 |
| `SESSION_SUBMIT_RATING` | 提交或修改 1–5 星理解度 | `SessionRatingPayload` 含 `sessionId`、`comprehensionScore` 和可选的 `heartbeat` | 在同一事务中刷新计数与未确认增量、保存评分、重算日汇总，返回 `{ effectiveWpm }`。已结束会话的基线样本资格变化时重算基线。 |
| `SESSION_END` | SPA 切页、主动结束或 `pagehide` | `{ sessionId, finalHeartbeat?: Omit<SessionHeartbeatPayload, 'sessionId'> }` | 刷入最后一批增量，关闭角标。仅当 `elapsedMs < 5000 && readWords < 20` 时清理会话，其余置为 `COMPLETED` 并按资格更新基线。 |
| `OPEN_DASHBOARD` | 用户从 Popup 或页面 HUD 打开看板 | `{ route?: string, sessionId?: string }` | 串行查找并复用当前扩展的 `dashboard.html` 标签页。显式提供参数时更新查询字符串，无参数时聚焦现有看板。返回 `{ tabId }`。 |
| `UPDATE_HUD_SETTINGS` | 页面提交 HUD 或高亮尺偏好 | `{ position?: HudPosition, showTopProgressBar?: boolean, rulerHeightPx?: number }` | 从发送方 HTTP(S) 地址确定站点。在设置写锁内合并站点停靠角落、全局进度条开关及全局高亮尺高度。高度接受 24–96 的有限数值，校验后四舍五入。 |

看板入口在渲染应用前向 Background 发送一次 `RECONCILE_STALE_SESSIONS`，负载为 `{}`，成功时返回 `{ ok: true, data: null }`。确认删除仍开放的超期记录前再次请求后台结算。后台检查会话与已打开标签页的关联，已结算的记录可删除。

### 3.2 Popup -> Content Script（或 Background）控制指令字典

| `type` 枚举值 | 发送目标 | `payload` 核心字段 | 接收端行为 |
| :--- | :--- | :--- | :--- |
| `GET_ACTIVE_TAB_STATUS` | Content Script 或 Background 转发 | `{}` | 刷新可见页面的 3 秒窗口失焦豁免，返回文章识别结果、`LiveSessionSnapshot` 和辅助工具状态。 |
| `MANUAL_TOGGLE_TRACKING` | Content Script | `{ action: 'START' \| 'PAUSE' \| 'RESUME' \| 'STOP' }` | 启动、暂停、恢复或结束当前页追踪。有效策略为 `BLOCK` 时保持禁用。 |
| `SITE_RULE_UPDATED` | Content Script | `{}` | 重新读取已保存规则，按当前 URL 重新应用有效策略并返回 `ActiveTabStatus`。 |
| `UPDATE_INPAGE_ASSIST` | Content Script | `InPageAssistPatch` 含高亮尺、排版净化、Pacer、目标速度及胶囊折叠状态的可选更新 | 更新页面内共享状态并返回 `InPageAssistState`。HUD、视觉辅助层与 Pacer 即时应用同一状态。 |
| `GET_TODAY_SUMMARY` | Background | `{}` | 返回 `{ dateKey, totalFocusedMs, totalReadWords, avgFocusRate, avgEffectiveWpm }`。优先读取当日汇总行。有效 WPM 取当日非空样本的算术平均值并取整，无有效速度样本时返回 `null`。 |

`src/hooks/use-popup-controller.ts#usePopupController` 在 Popup 打开时每 1000ms 查询激活标签页的快照与今日简报，关闭时清理定时器和订阅。Popup 徽章和覆盖进度条随快照更新注意力状态，手动暂停时显示「已暂停」和静谧灰。系统页面跳过内容端消息，未连接的 HTTP(S) 标签页提供刷新操作。用户切换站点策略时先保存本地规则，再通知当前标签页。其他已打开页面通过存储变更通知应用规则。

看板识别 `overview`、`sessions`、`training` 和 `settings` 四个 `route` 值，`range` 支持 `7`、`30`、`90` 和 `all`，默认 30 天。HUD 或 Popup 通过 `OPEN_DASHBOARD` 传入 `sessionId` 后直接定位单篇复盘。看板补评复用 `SESSION_SUBMIT_RATING`，沿用同一事务重算有效字速和日汇总。会话历史、训练诊断和 `SettingsAndBackupTab` 按需加载。Popup 的全局设置按钮通过 `OPEN_DASHBOARD` 打开 `dashboard.html?tab=settings`。看板顶栏与设置页共用偏好订阅，文章页通过 `chrome.storage.onChanged` 实时同步主题、阅读估算和辅助样式。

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
