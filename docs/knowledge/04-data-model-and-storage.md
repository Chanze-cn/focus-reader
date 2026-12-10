---
doc_id: KB-04
title: 本地数据模型与持久化存储规范
status: ACTIVE
last_updated: 2026-12-10
related_reqs: [REQ-001, REQ-002, REQ-003, REQ-004, REQ-005, REQ-006, REQ-007, REQ-008, REQ-009, REQ-010, REQ-013]
---

# 04. 本地数据模型与持久化存储规范（Data Model & Storage Schema）

本规范定义 `FocusReader` 的全部持久化表结构与配置数据结构。
- **高频时序与会话历史数据**：存储于插件同源 `IndexedDB`（数据库名：`FocusReaderDB`，基于 `Dexie.js` 封装于 `src/storage/db.ts`）。
- **用户偏好设置与网站黑白名单规则**：存储于 `chrome.storage.local`（封装于 `src/storage/settings-store.ts`），以便 Content Script、Popup、Background、Dashboard 四端零延迟直接读取并借助 `chrome.storage.onChanged` 实时同步。

---

## 1. IndexedDB (`Dexie.js`) 表结构规范（Schema Version 1）

### 1.1 Dexie 索引声明（`src/storage/db.ts`）

```typescript
db.version(1).stores({
  sessions: 'id, url, domain, status, startedAt, dateKey, isPacerUsed',
  attentionSlices: '++id, sessionId, [sessionId+startOffsetMs], state',
  diagnosticEvents: '++id, sessionId, type, [sessionId+type]',
  dailyStats: 'dateKey',
});
```

`src/storage/db.ts` 导出 `FocusReaderDB` 和 `db`。实体契约位于 `src/types/storage.ts`，其中 `isPacerUsed` 以布尔值保存。按 Pacer 筛选时先用日期等可索引字段缩小结果，再过滤 `isPacerUsed`。[Dexie 可索引类型](https://dexie.org/docs/Indexable-Type)

---

### 1.2 表 1：`sessions`（单次阅读会话主表）

```typescript
export type SessionStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED';
export type TriggerMode = 'AUTO' | 'MANUAL' | 'WHITELIST';

export interface ReadingSession {
  id: string;                        // UUID v4
  url: string;                       // 去除无意义 tracking query 后的规范化 URL
  title: string;                     // 页面文章标题
  domain: string;                    // 站点域名（如 'juejin.cn', 'medium.com'）
  dateKey: string;                   // 本地自然日 'YYYY-MM-DD'（用于按日高速聚合）
  startedAt: number;                 // 会话开始 Unix 毫秒时间戳
  endedAt: number | null;            // 会话结束时间戳（ACTIVE / PAUSED 时为最后一次落库的会话时间）
  status: SessionStatus;
  triggerMode: TriggerMode;

  // 文章字数与预估基线快照
  totalWords: number;                // 全文标准字数（WordUnits）
  cjkCharCount: number;              // 中文/CJK 字符数
  latinWordCount: number;            // 英文/拉丁单词数
  baselineWpmAtStart: number;        // 开始阅读时的个人基线 WPM 快照
  estimatedDurationMs: number;       // 预估专注读完耗时（毫秒）

  // 实际耗时与四态时长拆解
  elapsedMs: number;                 // 自然流逝总跨度
  tabVisibleMs: number;              // 页面处于前台可见的总停留时长
  focusedMs: number;                 // 专注阅读态累计毫秒
  skimmingMs: number;                // 快速扫读态累计毫秒
  stalledMs: number;                 // 卡顿停滞态累计毫秒
  distractedMs: number;              // 失焦/发呆分心态累计毫秒
  focusRate: number;                 // focusedMs / max(tabVisibleMs, 1)，保留 4 位小数 (0~1)

  // 阅读进度与速度指标
  readWords: number;                 // 已有效阅读覆盖字数
  focusedReadWords: number;          // 纯 FOCUSED 状态期间推进的字数
  progressRatio: number;             // 真实阅读覆盖率 (0~1)
  maxScrollRatio: number;            // 可见期间到达的正文最深滚动比例 (0~1)
  rawWpm: number | null;             // 原始阅读速度（未达最低有效门槛时为 null）
  focusedWpm: number | null;         // 专注阅读速度，样本不足时为 null
  comprehensionScore: 1 | 2 | 3 | 4 | 5 | null; // 读后理解度自评
  effectiveWpm: number | null;       // 折算理解度后的有效阅读速度 (EWPM)

  // 诊断与训练标记
  regressionCount: number;           // 向上回读总次数
  stallCount: number;                // 段落卡顿热点总次数
  tabSwitchCount: number;            // 阅读中途切出标签页次数
  isPacerUsed: boolean;              // 本次会话是否使用了 Pacer 配速训练
  pacerTargetWpm: number | null;     // 使用 Pacer 时的目标配速
  contentMode?: 'STATIC' | 'DYNAMIC'; // 内容模式（动态增容 >=50 字升级为 DYNAMIC；旧记录缺省视为 STATIC）
}
```

当会话在可见且活跃的页面内累计实际播放 Pacer 超过 15 秒时，后续心跳及最终心跳携带可选 `pacerTargetWpm`，取最近一次实际播放的目标速度。后台在同一事务内将 `isPacerUsed` 置为 `true`，更新 `pacerTargetWpm` 及 `dailyStats.pacerSessionCount`。没有配速字段的旧心跳沿用原训练标记。查询历史训练会话可按日期取样后读取 `isPacerUsed` 与 `pacerTargetWpm`。

---

### 1.3 表 2：`attentionSlices`（注意力时间轴游程切片表）

为避免每读 1 秒就写一行记录导致数据库膨胀，采用 **游程合并（Run-Length Encoding, RLE）**。连续区间的状态相同时延长最后一条切片的 `endOffsetMs` 并累加 `wordsReadDelta`。状态切换或出现时间间隔时新建切片。

`session-repo.appendOrMergeSlices` 在事务内按时间顺序追加。相邻同态区间合并，已覆盖的同态重试区间跳过，冲突重叠使整批回滚。

页面按批次保留未确认切片。后台提交后才确认，重试沿用原批次边界。暂停期间保留自然时间偏移，切片可在恢复后继续追加。

```typescript
export interface AttentionSlice {
  id?: number;                       // 自增主键
  sessionId: string;                 // 外键关联 ReadingSession.id
  startOffsetMs: number;             // 相对 session.startedAt 的起始偏移毫秒（从 0 开始）
  endOffsetMs: number;               // 相对 session.startedAt 的结束偏移毫秒
  state: 'FOCUSED' | 'SKIMMING' | 'STALLED' | 'DISTRACTED';
  wordsReadDelta: number;            // 该时间段内推进的已读字数
}
```

---

### 1.4 表 3：`diagnosticEvents`（阅读障碍与分心诊断明细表）

记录单篇阅读过程中每一次回读、长难段落卡顿或切出分心的具体时间点与位置，供全屏看板「单篇深度复盘」在时间轴上打点定位。

`appendDiagnosticEvents` 按同一会话内的类型、发生偏移和段落序号识别重复事件。卡顿和切出持续时间只在新值更大时更新。仅卡顿事件携带段落摘要。

```typescript
export type DiagnosticEventType = 'REGRESSION' | 'STALL' | 'TAB_SWITCH';

export interface DiagnosticEvent {
  id?: number;                       // 自增主键
  sessionId: string;                 // 外键关联 ReadingSession.id
  offsetMs: number;                  // 发生时刻相对 session.startedAt 的偏移毫秒
  type: DiagnosticEventType;
  paragraphIndex: number | null;     // 关联正文段落序号（TAB_SWITCH 可为离开时所在段落）
  paragraphPreview: string | null;   // 脱敏截断的段落前 48 字摘要（辅助用户回忆在哪句话卡住了）
  durationMs: number | null;         // 针对 STALL 卡顿持续时长，或 TAB_SWITCH 切出离开时长
}
```

---

### 1.5 表 4：`dailyStats`（按日预聚合指标表）

每次 `SESSION_HEARTBEAT` / `SESSION_END` / `SESSION_SUBMIT_RATING` 更新会话后，由 `stats-repo.ts` 同步重算当日（`dateKey`）汇总行，使全屏看板加载 90 天成长曲线与热力图达到 `< 15ms` 瞬开体验。

`recomputeDailyStat(dateKey)` 与会话、切片和诊断变更使用同一写入事务。汇总排除 `elapsedMs < 5000 && readWords < 20` 的瞬时会话，按 `progressRatio >= 0.85` 统计读完篇数。`avgFocusRate` 以当日累计可见时长加权。`avgEffectiveWpm` 保存有效速度样本的算术平均值并取整。当天没有有效会话时清理汇总行。

`getTodaySummary` 优先读取当日汇总行。旧行缺少 `avgEffectiveWpm` 时，在同一个只读事务内按该日期的会话计算均值。两种记录均使用 Dexie v1 的相同索引。

会话缺失时，后台用心跳附带的启动元数据和累计计数补建有效会话。过早的短读心跳保留在发送端等待重试。结束时清除满足闪退条件的会话及其明细。

活跃会话提交自评时可随 `SESSION_SUBMIT_RATING` 附带当前心跳。后台在一次写入事务中刷新会话计数和增量、保存 `comprehensionScore` 与 `effectiveWpm`、重算日汇总，并返回该次计算的 `effectiveWpm`。

```typescript
export interface DailyStat {
  dateKey: string;                   // 主键 'YYYY-MM-DD'
  sessionCount: number;              // 当日有效阅读篇数
  completedCount: number;            // 读完（progressRatio >= 0.85）的篇数
  totalReadWords: number;            // 当日累计有效阅读字数
  totalTabVisibleMs: number;         // 当日累计页面停留毫秒
  totalFocusedMs: number;            // 当日累计专注毫秒
  avgFocusRate: number;              // 当日加权平均专注率 (0~1)
  medianFocusedWpm: number | null;   // 当日有效会话专注 WPM 中位数
  medianEffectiveWpm: number | null; // 当日有效阅读速度 EWPM 中位数
  avgEffectiveWpm?: number | null;  // 当日有效阅读速度算术平均值。旧记录可缺省
  totalRegressions: number;          // 当日总回读次数
  regressionsPer1kWords: number;     // 每千字平均回读率（衡量阅读流畅度改善的核心指标！）
  pacerSessionCount: number;         // 当日使用 Pacer 训练的次数
}
```

> **亮点指标提示**：`regressionsPer1kWords`（每千字回读次数）是衡量阅读障碍与注意力分散是否在日常训练中好转的黄金归一化指标——随着视觉辅助与配速训练持续进行，该数值呈下降趋势即代表阅读流畅度显著提升！

---

### 1.6 看板查询与单篇复盘 `<!-- @ai-anchor: dashboard-queries -->`

| 入口 | 查询与一致性 |
| :--- | :--- |
| `analytics-repo.getOverviewReport` | 首屏按 `dailyStats.dateKey` 读取当前与上一周期预聚合记录，输出概览指标和字速趋势。日历与四态时长图按日期索引读取会话的四态时长。 |
| `analytics-repo.getDiagnosticsReport` | 在只读事务中读取范围内的日汇总、有效会话和其对应的注意力切片，交给纯计算层产出耐力与 Pacer 对比。 |
| `session-repo.listSessionPage` | 按 `startedAt` 倒序，每页 20 条，以 `(startedAt, id)` 为后续页游标。日期、域名、阅读覆盖率及 Pacer 筛选在仓储层执行。已有记录缺少 Pacer 标记时归入普通阅读。 |
| `session-repo.getSessionDetail` | 一个只读事务取主记录、按偏移排序的切片及诊断事件。看板订阅 IndexedDB 变更以刷新已打开的复盘。 |
| 补评和删除 | 补评由后台处理 `SESSION_SUBMIT_RATING`。已结算的历史会话可从看板确认删除。开放记录达到超期阈值时先经后台检查与结算，仍关联阅读标签页的会话保留。删除在同一个写事务内复核结算状态并同步更新主记录、切片、诊断和对应日汇总。 |

### 1.7 开放会话收口与标签页临时映射

后台将 `tabId → sessionId` 保存在 `chrome.storage.session` 的 `fr_active_reading_tab:<tabId>` 键中。该映射可跨同一浏览器会话内的 Worker 重启读取。缺少 `storage.session` 时使用进程内映射。正常会话结束时仅移除与其 ID 相同的条目，关页结算后移除该标签的条目。

`session-repo.ts#reconcileStaleActiveSessions(nowMs?, staleThresholdMs?, activeSessionIds?)` 筛选 `ACTIVE`、`PAUSED` 行，默认要求 `nowMs - (endedAt ?? startedAt) >= 30 * 60_000` 且 ID 不在活跃集合中。一个写事务内将合格行结算为 `COMPLETED` 且保留最后已知时间，删除同时满足 `elapsedMs < 5000` 与 `readWords < 20` 的短会话及其子记录，并按受影响的日期重算日汇总。结果包含 `completedIds`、`deletedIds`、`affectedDateKeys`。批次含合格基线样本时，提交后平滑更新基线一次。

## 2. `chrome.storage.local` 配置与站点规则模型

用户偏好和规则分别保存在 `fr_user_settings` 与 `fr_site_rules`。`fr_history_reset_at` 记录最近一次清空历史或覆盖还原的 Unix 毫秒时间。

`settings-store.ts` 将已保存的有效字段合并到默认配置，变更通知订阅者。插件同源视图与后台通过 Web Locks 串行更新配置和规则，普通网页预览可读取默认配置。

HUD 停靠偏好以当前站点的 `hostname` 为键保存在 `fr_user_settings.hudSitePositions`，缺省时使用 `hudDefaultPosition`。后台在设置写锁内合并单站点记录、全局进度条开关和高亮尺高度。通过 `UPDATE_HUD_SETTINGS` 提交的 `rulerHeightPx` 必须为 24–96 的有限数值，校验后取整。HUD 即时预览高度，滑块停止调整 300ms 后发送一次保存消息。内容端订阅设置变更，刷新或 SPA 切页后使用已保存的全局高度。

合格会话结束时，后台读取最近至多 10 个基线样本，在设置写锁内用 `adaptBaselineWpm` 平滑更新基线。用户关闭自适应时沿用其设置。基线更新携带采样所在的历史重置时间，避免先前排队的更新覆盖还原后的设置。

### 2.1 `UserSettings`（键名：`fr_user_settings`）

```typescript
export type HudPosition = 'bottom-right' | 'top-right' | 'bottom-left';

export interface UserSettings {
  schemaVersion: 1;
  theme: 'light' | 'warm-paper' | 'dark' | 'system'; // 默认 'light'

  // 阅读能力与目标基线
  baselineWpm: number;               // 默认 220
  autoAdaptBaseline: boolean;        // 默认 true（根据近期中位数自动平滑调整）
  dailyFocusGoalMinutes: number;     // 每日专注阅读目标分钟数，默认 30
  minArticleWords: number;           // 自动激活文章页的最低字数阈值，默认 300

  // 页面 HUD 偏好
  defaultTriggerMode: 'AUTO' | 'MANUAL_ONLY'; // 默认 'AUTO'
  showTopProgressBar: boolean;       // 默认 true
  hudDefaultPosition: HudPosition;   // 默认 'bottom-right'
  hudSitePositions: Readonly<Partial<Record<string, HudPosition>>>; // 默认 {}
  hudDefaultCollapsed: boolean;      // 默认 true（极简胶囊单行态）
  enablePostReadRatingPrompt: boolean; // 启用读后理解度自动提示，默认 true

  // 阅读障碍视觉减负与 Pacer 默认偏好
  rulerDefaultEnabled: boolean;      // 默认 false（按需开启或记忆开关）
  rulerHeightPx: number;             // 高亮尺聚焦带高度，默认 36 (范围 24~96)
  rulerDimOpacity: number;           // 非聚焦区柔和遮罩浓度，默认 0.08 (范围 0~0.35)
  cleanTypographyDefaultEnabled: boolean; // 默认 false
  cleanLineHeight: number;           // 净化模式行高，默认 1.8 (范围 1.5~2.2)
  cleanLetterSpacingEm: number;      // 净化模式字距，默认 0.025 (范围 0~0.08)
  pacerStepIncrementRatio: number;   // 配速训练相比基线默认提速比，默认 0.08 (+8%)
  pacerAutoScroll: boolean;          // Pacer 到达视口下沿时自动平滑滚屏，默认 true
}
```

### 2.2 `SiteRule`（键名：`fr_site_rules`）

支持按域名（如 `zhihu.com`）或路径前缀（如 `github.com/*/blob/*`）配置自动激活策略。

```typescript
export type SiteRulePolicy = 'FORCE_ALLOW' | 'BLOCK';

export interface SiteRule {
  id: string;                        // UUID 或规范化 pattern
  pattern: string;                   // 域名或 URL 前缀匹配模式，如 'docs.rs' 或 'mail.qq.com'
  policy: SiteRulePolicy;            // FORCE_ALLOW (白名单强制识别) | BLOCK (黑名单永不打扰)
  createdAt: number;
  note?: string;
}
```

`src/core/site-rules/rule-matcher.ts#resolveTriggerPolicy` 根据当前 HTTP(S) URL 计算策略：

| 规则形式 | 匹配行为 |
| :--- | :--- |
| `example.com` | 匹配该域名和以 `.example.com` 结尾的子域名。 |
| `example.com/docs` | 匹配 `/docs` 及 `/docs/` 下的路径。路径区分大小写，查询串和锚点不参与比较。 |
| `*.readthedocs.io`、`github.com/*/blob/*` | `*` 匹配任意长度文本，整个主机名与路径分别比较。前导 `*.` 规则仅匹配子域名。 |
| `https://docs.example:8443/guide` | 显式指定的协议和端口均须匹配。 |

同时命中时取去除首尾空白后最长的 `pattern`。等长时 `BLOCK` 优先，相同策略保留首个命中。未命中时 `MANUAL_ONLY` 返回 `MANUAL_WAIT`，`AUTO` 返回 `AUTO`。

Popup 用 `settings-store.ts#setSiteHostPolicy` 更新当前主机名的纯域名规则。传入 `null` 即移除该规则并使用常规匹配。等价的大小写、末尾点号和根路径写法合并为一条。上级域名、显式协议、端口和路径等规则继续参与匹配。其他规则生效时，Popup 显示该规则。`subscribeSiteRules` 将已保存规则的变更推送给设置页、Popup 和内容端。设置页使用 `isValidSiteRulePattern` 按照同一匹配语法校验输入，通过 `upsertSiteRule` 或 `removeSiteRule` 按规则 ID 保存。

---

## 3. 本地数据导入导出备份协议（Backup JSON Schema v1）

为保障纯本地架构的数据安全与跨电脑迁移，`backup-service.ts` 导出的标准 JSON 结构如下：

```typescript
export interface FocusReaderBackupPayloadV1 {
  app: 'focus-reader';
  backupSchemaVersion: 1;
  exportedAt: string;                // ISO 8601 时间字符串
  userSettings: UserSettings;
  siteRules: SiteRule[];
  data: {
    sessions: ReadingSession[];
    attentionSlices: AttentionSlice[];
    diagnosticEvents: DiagnosticEvent[];
    dailyStats: DailyStat[];
  };
}
```
| 操作 | 接口 | 数据处理 |
| :--- | :--- | :--- |
| 导出 JSON | `exportFullBackupJson` | 同一个只读事务导出四张表，并在设置写锁内读取偏好和规则。文件名为 `focus-reader-backup-YYYY-MM-DD.json`。 |
| 校验与预览 | `parseAndValidateBackupJson` | Zod 校验根对象、内嵌字段、各表主键唯一性及子记录外键。预览包含导出时间、会话篇数、日期跨度和规则条数。V1 旧记录可缺省 Pacer 字段、`contentMode` 或日表平均有效字速。 |
| 增量合并 | `importBackupPayload(payload, 'MERGE')` | 按会话 ID 去重。优先保留结束时间较新、有效阅读时长较长的版本，时间和时长相同时优先保留完成状态。替换会话时同步替换其切片和诊断，并重新分配明细主键。通过 `rebuildAllDailyStats` 从全量会话重算日表。按 ID 补充尚未存在的规则。已有偏好的设备保留本机配置，新设备从备份恢复偏好。 |
| 全量覆盖 | `importBackupPayload(payload, 'REPLACE')` | 二次确认后，以备份替换四张表、偏好和规则，保留备份提供的主键及日汇总。 |
| 清空历史 | `clearReadingHistory` | 二次确认后清空四张表，保留阅读偏好和站点规则。 |
| 导出 CSV | `exportSessionsCsv` / `exportDailyStatsCsv` | 使用 UTF-8 BOM 和 CRLF。含引号、逗号或换行的字段按 RFC 4180 转义。对表格软件可能当作公式处理的文本添加纯文本前缀。 |

导入或清空在同一个 Dexie 写事务内修改四张表。设置写锁串行化配置修改与导入，配置在数据库操作成功后写入。配置写入失败会中止 Dexie 事务。若 IndexedDB 随后提交失败，服务会恢复之前的配置。

清空和覆盖会更新 `fr_history_reset_at`。已打开文章页结束当前会话。后台在同一写事务内核对开始时间，丢弃重置前会话的迟到消息。历史文章可继续在看板复盘和补评。
