import { useId, type ButtonHTMLAttributes, type ReactElement, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Minus } from 'lucide-react';
import type { AttentionState, LiveSessionSnapshot } from '@/types/domain';
import { formatDuration, formatWordCount } from '@/utils/format';

const STATE_LABELS: Record<AttentionState, string> = {
  FOCUSED: '专注中',
  SKIMMING: '扫读中',
  STALLED: '卡顿提醒',
  DISTRACTED: '暂离中',
};

interface FloatingCapsuleProps {
  snapshot: LiveSessionSnapshot;
  collapsed: boolean;
  minimized: boolean;
  topDocked: boolean;
  onMinimize: () => void;
  summaryActions: ButtonHTMLAttributes<HTMLButtonElement>;
  details: ReactNode;
}

export function FloatingCapsule({
  snapshot,
  collapsed,
  minimized,
  topDocked,
  onMinimize,
  summaryActions,
  details,
}: FloatingCapsuleProps): ReactElement {
  const detailsId = useId();
  const percent = Math.round(snapshot.progressRatio * 100);
  const status = snapshot.status === 'PAUSED' ? '已暂停' : STATE_LABELS[snapshot.currentState];
  const Chevron = collapsed === topDocked ? ChevronDown : ChevronUp;

  return (
    <div className="fr-hud-stack">
      <div className={minimized ? 'fr-hud-minimized' : 'fr-hud-capsule'}>
        <button
          type="button"
          className={minimized ? 'fr-hud-ring' : 'fr-hud-summary'}
          aria-label={minimized ? `恢复阅读胶囊，进度 ${percent}%` : undefined}
          aria-expanded={minimized ? undefined : !collapsed}
          aria-controls={!collapsed ? detailsId : undefined}
          {...summaryActions}
        >
          {minimized ? (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" className="fr-hud-ring-track" />
              <circle
                cx="12"
                cy="12"
                r="9"
                pathLength="100"
                strokeDasharray="100"
                strokeDashoffset={100 - percent}
                transform="rotate(-90 12 12)"
                className="fr-hud-ring-fill"
              />
            </svg>
          ) : (
            <>
              <span className="fr-hud-state">
                <i aria-hidden="true" />
                {status}
              </span>
              <span className="fr-hud-percent">{percent}%</span>
              <span className="fr-hud-remaining">
                <span className="fr-hud-estimate-prefix">预计</span>剩{' '}
                {formatDuration(snapshot.remainingEstimatedMs)}
              </span>
              <span className="fr-hud-speed">
                {snapshot.currentWpm === null
                  ? '测速中…'
                  : `${formatWordCount(snapshot.currentWpm)} 字/分`}
              </span>
              <Chevron size={14} aria-hidden="true" />
            </>
          )}
        </button>
        {!minimized && (
          <button
            type="button"
            className="fr-hud-minimize"
            aria-label="最小化阅读胶囊"
            onClick={onMinimize}
          >
            <Minus size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      {!collapsed && (
        <section className="fr-hud-panel fr-hud-details" id={detailsId} aria-label="阅读详情">
          {details}
        </section>
      )}
    </div>
  );
}
