import type { ReactElement, ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import type { InPageAssistState, LiveSessionSnapshot } from '@/types/domain';
import type { InPageAssistPatch } from '@/types/messaging';
import { HUD_POSITIONS, type HudPosition } from '@/types/storage';
import { formatDuration, formatEstimatedDuration, formatWordCount } from '@/utils/format';

const ASSIST_OPTIONS = [
  ['rulerEnabled', '高亮尺'],
  ['cleanTypographyEnabled', '排版净化'],
  ['pacerEnabled', 'Pacer'],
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
  onOpenDashboard,
}: HudDetailsProps): ReactElement {
  return (
    <>
      <div className="fr-hud-overview">
        <strong>{formatWordCount(snapshot.totalWords)} 字</strong>
        <span>{formatEstimatedDuration(snapshot.estimatedDurationMs)}</span>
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
        <button type="button" onClick={onToggleTracking}>
          {snapshot.status === 'PAUSED' ? '继续统计' : '暂停统计'}
        </button>
        <button type="button" onClick={onOpenRating}>
          {snapshot.comprehensionScore === null ? '理解度自评' : '修改理解度'}
        </button>
      </div>
      <div className="fr-hud-actions" role="group" aria-label="阅读辅助偏好">
        {ASSIST_OPTIONS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={assist[key]}
            onClick={() => onAssistChange({ [key]: !assist[key] })}
          >
            {label}
          </button>
        ))}
      </div>
      {assistOptions}
      <div className="fr-hud-options">
        <label>
          <input type="checkbox" checked={showTopProgressBar} onChange={onProgressBarToggle} />
          顶部进度条
        </label>
        <select
          aria-label="停靠位置"
          value={position}
          onChange={(event) => {
            const next = HUD_POSITIONS.find((option) => option === event.currentTarget.value);
            if (next) onDockChange(next);
          }}
        >
          {HUD_POSITIONS.map((option) => (
            <option key={option} value={option}>
              {DOCK_LABELS[option]}
            </option>
          ))}
        </select>
      </div>
      <button className="fr-hud-dashboard" type="button" onClick={onOpenDashboard}>
        在看板中查看详情 <ExternalLink size={12} aria-hidden="true" />
      </button>
    </>
  );
}
