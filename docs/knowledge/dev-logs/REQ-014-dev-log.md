---
req_id: REQ-014
zone: ZONE-UI-INPAGE + ZONE-UI-POPUP + ZONE-UI-DASHBOARD
completed_at: 2026-12-10
verification_passed: true
exported_entrypoints:
  - "src/types/messaging.ts#ManualTrackingAction"
  - "src/ui/hud/use-dynamic-word-toast.ts#useDynamicWordToast"
  - "src/ui/hud/ReadingHudRoot.tsx#ReadingHudRoot"
  - "src/ui/assist/pacer-playback.ts#mountPacerPlayback"
  - "src/hooks/use-pacer-playback.ts#usePacerPlayback"
  - "src/ui/popup/ActiveTabCard.tsx#ActiveTabCard"
  - "src/ui/dashboard/SessionsTab.tsx#SessionsTab"
  - "src/ui/dashboard/SessionReview.tsx#SessionReview"
cheatsheet_needs_update: false
---

# REQ-014 开发交付日志：动态对话页 HUD 提示、防打断自评、Pacer 动态续播与看板标识

## 1. 核心交付内容

1. **HUD 动态增容微提示与防打断自评**（`src/ui/hud/use-dynamic-word-toast.ts`、`ReadingHudRoot.tsx`、`FloatingCapsule.tsx`、`HudDetails.tsx`、`shadow-ui.css`）：
   - `DYNAMIC` 模式下禁用 85% / 滚底自动弹出理解度自评卡片，保留 HUD 详情抽屉的手动自评入口。
   - 新增 `useDynamicWordToast` Hook：在 `DYNAMIC` 模式新增 `>= 50` 字时于胶囊上方温和淡入 `+N 字` 柔底徽标（`--fr-bg-subtle` + `--fr-accent-strong` + `tabular-nums`），连续流式增容自动累加并刷新 `3000ms` 收起计时。
   - HUD 详情抽屉在 `DYNAMIC` 模式下展示「动态内容」微标签与「重扫」轻按钮，重扫失败时温和提示而不影响已有会话。
2. **Pacer 动态段落续播与 Shadow DOM 快捷键安全**（`src/ui/assist/pacer-playback.ts`、`src/hooks/use-pacer-playback.ts`、`src/ui/assist/reading-shortcuts.ts`）：
   - `mountPacerPlayback` 新增 `syncArticle()`，正文追加新段落时保持当前播放高亮不回跳；若此前已播完旧末尾（`finished`），按 `Space` 或续播将直接从首个新增段落继续。
   - `isReadingShortcut` 补充 1 层 `document.activeElement.shadowRoot?.activeElement` 可编辑态检查，避免嵌套 Shadow DOM 编辑器按键被误拦截。
3. **Popup 一键重扫与动态标识**（`src/types/messaging.ts`、`src/messaging/content-handlers.ts`、`src/hooks/use-popup-controller.ts`、`src/ui/popup/ActiveTabCard.tsx`）：
   - `ManualTrackingAction` 扩展 `'RESCAN'`，内容端立即执行正文重扫并同步 `SessionController`。
   - Popup 活跃卡片在 `DYNAMIC` 模式下展示「动态对话」Badge，并提供「重扫正文」快捷按钮。
4. **看板动态会话标识**（`src/ui/dashboard/SessionsTab.tsx`、`src/ui/dashboard/SessionReview.tsx`）：
   - 对 `contentMode === 'DYNAMIC'` 的历史会话在阅读历史列表与单篇复盘头部展示低调的「动态学习」标签。

## 2. 验证门禁结果

- `pnpm version:check`: PASS (`0.0.4`)
- `pnpm typecheck`: PASS (0 errors)
- `pnpm lint`: PASS (0 errors, 0 warnings)
- `pnpm test`: PASS (27 files, 263/263 tests passed)
- `pnpm build`: PASS (`.output/chrome-mv3` built successfully)
