import type { ReactElement, ReactNode } from 'react';
import { ExternalLink, Pause, Play, RefreshCw, Star, ScanLine, Type, Gauge } from 'lucide-react';
import type { InPageAssistState, LiveSessionSnapshot } from '@/types/domain';
import type { InPageAssistPatch } from '@/types/messaging';
import { SegmentedControl } from '@/ui/primitives/SegmentedControl';
import { HUD_POSITIONS, type HudPosition } from '@/types/storage';
import { formatDuration, formatEstimatedDuration, formatWordCount } from '@/utils/format';

const ASSIST_OPTIONS = [
  ['rulerEnabled', '高亮尺', ScanLine],
  ['cleanTypographyEnabled', '排版净化', Type],
  ['pacerEnabled', 'Pacer', Gauge],
] as const;

const DOCK_LABELS: Record<HudPosition, string> = {
  'bottom-right': '右下',
  'top-right': '右上',
  'bottom-left': '左下',
};

interface HudDetailsProps {
  snapshot: LiveSessionSnapshot;
  assist: InPageAssistState;
  position: HudPosition;
  showTopProgressBar: boolean;
  onToggleTracking: () => void;
  onAssistChange: (patch: InPageAssistPatch) => void;
  assistOptions: ReactNode;
  onDockChange: (position: HudPosition) => void;
  onProgressBarToggle: () => void;
  onOpenRating: () => void;
  onRescan: () => void;
  onOpenDashboard: () => void;
}

export function HudDetails({
  snapshot,
  assist,
  position,
  showTopProgressBar,
  onToggleTracking,
  onAssistChange,
  assistOptions,
  onDockChange,
  onProgressBarToggle,
  onOpenRating,
  onRescan,
  onOpenDashboard,
}: HudDetailsProps): ReactElement {
  const TrackingIcon = snapshot.status === 'PAUSED' ? Play : Pause;
  return (
    <>
      <div className="fr-hud-overview">
        <span className="fr-hud-overview-main">
          <strong>{formatWordCount(snapshot.totalWords)} 字</strong>
          {snapshot.contentMode === 'DYNAMIC' && (
            <span className="fr-hud-dynamic-badge">动态内容</span>
          )}
        </span>
        <span className="fr-hud-overview-meta">
          <span>{formatEstimatedDuration(snapshot.estimatedDurationMs)}</span>
          {snapshot.contentMode === 'DYNAMIC' && (
            <button
              type="button"
              className="fr-hud-rescan"
              aria-label="重新扫描正文"
              onClick={onRescan}
            >
              <RefreshCw size={11} aria-hidden="true" />
              重扫
            </button>
          )}
        </span>
      </div>
      <dl className="fr-hud-times">
        <div>
          <dt>实际专注阅读</dt>
          <dd>{formatDuration(snapshot.focusedMs)}</dd>
        </div>
        <div>
          <dt>页面停留</dt>
          <dd>{formatDuration(snapshot.tabVisibleMs)}</dd>
        </div>
      </dl>
      <div className="fr-hud-metrics">
        <span>专注率 {Math.round(snapshot.focusRate * 100)}%</span>
        <span>回读 {formatWordCount(snapshot.regressionCount)} 次</span>
        <span>
          {snapshot.currentWpm === null
            ? '测速中…'
            : `${formatWordCount(snapshot.currentWpm)} 字/分`}
        </span>
      </div>

      <div className="fr-hud-actions">
        <button className="fr-hud-track-action" type="button" onClick={onToggleTracking}>
          <TrackingIcon size={13} aria-hidden="true" />
          {snapshot.status === 'PAUSED' ? '继续统计' : '暂停统计'}
        </button>
        <button type="button" onClick={onOpenRating}>
          <Star size={13} aria-hidden="true" />
          {snapshot.comprehensionScore === null ? '理解度自评' : '修改理解度'}
        </button>
      </div>
      <div className="fr-hud-actions" role="group" aria-label="阅读辅助偏好">
        {ASSIST_OPTIONS.map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            aria-pressed={assist[key]}
            onClick={() => onAssistChange({ [key]: !assist[key] })}
          >
            <Icon size={13} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      {assistOptions}
      <div className="fr-hud-options">
        <button
          type="button"
          className="fr-mini-switch"
          role="switch"
          aria-checked={showTopProgressBar}
          onClick={onProgressBarToggle}
        >
          <span aria-hidden="true" />
          顶部进度条
        </button>
        <SegmentedControl
          label="停靠位置"
          value={position}
          options={HUD_POSITIONS.map((value) => ({ value, label: DOCK_LABELS[value] }))}
          onChange={onDockChange}
        />
      </div>
      <button className="fr-hud-dashboard" type="button" onClick={onOpenDashboard}>
        在看板中查看详情 <ExternalLink size={12} aria-hidden="true" />
      </button>
    </>
  );
}
