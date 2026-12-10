import { useId, type ButtonHTMLAttributes, type ReactElement, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Minus } from 'lucide-react';
import type { LiveSessionSnapshot } from '@/types/domain';
import type { PacerMode } from '@/ui/assist/pacer-playback';
import { READING_STATE_LABELS } from '@/ui/reading-state';
import { formatDuration, formatWordCount } from '@/utils/format';

interface FloatingCapsuleProps {
  snapshot: LiveSessionSnapshot;
  collapsed: boolean;
  minimized: boolean;
  topDocked: boolean;
  dynamicWordToast?: number | null;
  pacerMode?: PacerMode;
  pacerTargetWpm: number;
  onMinimize: () => void;
  summaryActions: ButtonHTMLAttributes<HTMLButtonElement>;
  details: ReactNode;
}

export function FloatingCapsule({
  snapshot,
  collapsed,
  minimized,
  topDocked,
  dynamicWordToast,
  pacerMode,
  pacerTargetWpm,
  onMinimize,
  summaryActions,
  details,
}: FloatingCapsuleProps): ReactElement {
  const detailsId = useId();
  const percent = Math.round(snapshot.progressRatio * 100);
  const status =
    READING_STATE_LABELS[snapshot.status === 'PAUSED' ? 'PAUSED' : snapshot.currentState];
  const pacerLabels = {
    playing: 'Pacer ' + pacerTargetWpm,
    paused: 'Pacer 暂停',
    review: '回看暂停',
    finished: 'Pacer 已结束',
  };
  const Chevron = collapsed === topDocked ? ChevronDown : ChevronUp;

  return (
    <div className="fr-hud-stack">
      {dynamicWordToast && dynamicWordToast > 0 && !minimized && (
        <span className="fr-hud-word-toast" role="status">
          +{formatWordCount(dynamicWordToast)} 字
        </span>
      )}
      <div className={minimized ? 'fr-hud-minimized' : 'fr-hud-capsule'}>
        <button
          type="button"
          className={minimized ? 'fr-hud-ring' : 'fr-hud-summary'}
          aria-label={minimized ? `恢复阅读胶囊，进度 ${percent}%` : undefined}
          data-pacer={pacerMode}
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
              {pacerMode && <span className="fr-hud-pacer-label">{pacerLabels[pacerMode]}</span>}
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
