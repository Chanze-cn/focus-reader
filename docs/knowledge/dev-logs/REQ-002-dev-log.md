---
req_id: REQ-002
zone: ZONE-DETECTOR
completed_at: 2026-12-09
verification_passed: true
exported_entrypoints:
  - "src/core/site-rules/rule-matcher.ts#resolveTriggerPolicy"
  - "src/core/site-rules/rule-matcher.ts#EffectiveTriggerPolicy"
  - "src/core/detector/article-detector.ts#detectAndExtractArticle"
  - "src/core/detector/article-detector.ts#ArticleDetectionResult"
  - "src/core/detector/content-extractor.ts#extractArticleContent"
  - "src/core/detector/word-counter.ts#countMixedWords"
  - "src/core/detector/word-counter.ts#WordCountResult"
  - "src/core/detector/word-counter.ts#estimateReadingDurationMs"
cheatsheet_needs_update: false
---

# REQ-002 开发交付日志

## 1. 核心变更

- 实现站点规则解析、正文容器评分、只读段落提取、混合计字与文章检测。
- 复用 REQ-001 的 `SiteRule`、`UserSettings` 和 `ParagraphMeta`。使用既有 Vitest 和 jsdom，并为两个核心目录分别设置 90% 行及分支覆盖率门槛。

## 2. 实现边界

- 容器评分使用清洗后可见的非链接文本。链接密度计入容器中的独立链接，文章总字数只累计提取出的段落。
- 引用和列表保留叶子块，代码按 `pre` 为单位折算。原始 CJK 和拉丁或数字计数保留原值，中英粘连示例实测为 10 个 CJK 字和 4 个拉丁或数字词。
- 通过自动或手动检测后均可使用同一 `ParagraphMeta[]`。它持有原始 DOM 引用，文本仅保留 48 个 Unicode 码点和可能的省略号。页面标题为空时取首个已提取的 `h1` 摘要。

## 3. 门禁与验收

| 检查 | 结果 |
| :--- | :--- |
| `pnpm typecheck` | 通过，0 错误 |
| `pnpm lint` | 通过，0 错误和警告 |
| `pnpm test` | 8 个测试文件、107 个用例全部通过，其中新增 88 个 |
| `pnpm build` | 生成 `.output/chrome-mv3`，确认 Manifest V3 及其入口文件存在 |
| `pnpm test:coverage` | 检测器行 100%、分支 94.73%，站点规则行 100%、分支 98.14% |

AC-1 验证混合计字、代码权重及嵌套块去重。AC-2 验证语义文章、`div` 和 `section` 排版，以及 URL、密度、登录表单、短文和手动模式。AC-3 验证域名、子域名、通配路径与冲突优先级。AC-4 由上表覆盖率及工程门禁验证。

## 4. REQ-003 接入

从 `getSettings()` 和 `getSiteRules()` 读取当前配置。自动检测时先解析站点策略，在 `AUTO` 或 `FORCE_ALLOW` 时调用检测器。

```typescript
const { policy } = resolveTriggerPolicy(url, rules, settings.defaultTriggerMode);
const article = policy === 'AUTO' || policy === 'FORCE_ALLOW'
  ? detectAndExtractArticle(document, url, {
      baselineWpm: settings.baselineWpm,
      minArticleWords: settings.minArticleWords,
      forceManual: policy === 'FORCE_ALLOW',
    })
  : null;
```

- 收到显式手动开启请求时使用 `forceManual: true`。以 `article?.isArticle` 决定是否启动会话，`rejectReason` 可用于解释休眠原因。
- 将段落引用交给 Content Script 内的可见性观察器。通过消息发送会话所需的标题、字数统计和预估时长。切页时重新检测并更新页面内的段落引用。
