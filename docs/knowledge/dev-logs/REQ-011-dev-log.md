---
req_id: REQ-011
zone: "ZONE-CONTRACT, ZONE-UI-INPAGE, ZONE-UI-DASHBOARD"
completed_at: 2026-12-10
verification_passed: true
exported_entrypoints:
  - "src/ui/primitives/SegmentedControl.tsx#SegmentedControl"
  - "src/ui/primitives/Select.tsx#Select"
  - "src/ui/primitives/Slider.tsx#Slider"
  - "src/ui/primitives/ConfirmDialog.tsx#ConfirmDialog"
  - "src/ui/primitives/AlertBanner.tsx#AlertBanner"
  - "src/ui/primitives/Switch.tsx#Switch"
  - "src/ui/dashboard/ThemeControl.tsx#ThemeControl"
  - "src/ui/dashboard/settings/BackupFileField.tsx#BackupFileField"
cheatsheet_needs_update: false
---

# REQ-011 开发交付日志

## 实现与下游接口

- 新增 5 个通用清爽原子组件：`SegmentedControl`（`radiogroup` 键盘切换与紧凑/标准尺寸）、`Select`（主题适配自定义下拉面板、方向键与外部点击关闭）、`Slider`（薄荷青填充轨道、实时预览与松手/失焦单次提交）、`ConfirmDialog`（基于 `<dialog>` 的温和琥珀警示确认框，默认聚焦取消按钮防误触）、`AlertBanner`（`success` / `warning` / `info` 语义反馈条），并升级 `Switch` 为 `translate-x` 平滑过渡。
- 看板顶栏与设置页主题切换升级为 `ThemeControl`（顶栏紧凑图标分段胶囊、设置页 4 张微缩色卡预览）；历史页完成度与 Pacer 筛选改用 `SegmentedControl`，站点筛选改用自定义 `Select`；专注日历格子升级为可点击与方向键导航的按钮，与右侧每日注意力时长柱状图和底部明细双向联动。
- 设置页 5 项连续范围参数升级为 `Slider` 滑块，实时排版预览卡片同步叠加可交互高亮尺聚焦窗与遮罩；备份页接入 `BackupFileField` 拖拽/点击上传区，3 处高危确认及详情页删除记录均改用 `ConfirmDialog`，状态与报错统一改用 `AlertBanner`。
- 页面内 Shadow DOM HUD 抽屉移除裸 `<input type="checkbox">` 与裸 `<select>`，替换为迷你 `Switch`、三格停靠 `SegmentedControl`、`Lucide` 轻量图标及定制主题适配 `range` 滑块。全仓 `src/ui/` 与 `entrypoints/` 零裸原生 `<select>`、`<input type="checkbox">` 与 `window.confirm()`。
- `package.json` 版本号升级至 `1.0.0`，验证构建产物 `.output/chrome-mv3/manifest.json` 同步产出 `"version": "1.0.0"`。

## 验收

- `pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build` 全部 0 错误通过，26 个测试文件共 240 项单测 100% 通过（新增 `tests/ui/primitives/primitives.test.tsx` 及 `tests/ui/dashboard/App.test.tsx` 专注日历联动测试）。
