import type { ReactElement, Ref } from 'react';
import { MAX_PACER_WPM, MIN_PACER_WPM } from '@/core/pacer/pacer-engine';
import type { PacerMode } from './pacer-playback';

interface PacerControlsProps {
  targetWpm: number;
  mode: PacerMode;
  suspended: boolean;
  onAdjustWpm: (delta: number) => void;
  onTogglePause: () => void;
  onRestart: () => void;
}

export function PacerOverlay({ ref }: { ref: Ref<HTMLDivElement> }): ReactElement {
  return <div ref={ref} className="fr-pacer-highlight" aria-hidden="true" hidden />;
}

export function PacerControls({
  targetWpm,
  mode,
  suspended,
  onAdjustWpm,
  onTogglePause,
  onRestart,
}: PacerControlsProps): ReactElement {
  const canToggle = mode === 'playing' || mode === 'paused';

  return (
    <div className="fr-pacer-controls" role="group" aria-label="配速训练">
      <div className="fr-hud-actions">
        <button
          type="button"
          disabled={targetWpm <= MIN_PACER_WPM}
          aria-label="降低配速 20 字/分"
          onClick={() => onAdjustWpm(-20)}
        >
          −20
        </button>
        <output aria-label="目标配速">{targetWpm} 字/分</output>
        <button
          type="button"
          disabled={targetWpm >= MAX_PACER_WPM}
          aria-label="提高配速 20 字/分"
          onClick={() => onAdjustWpm(20)}
        >
          +20
        </button>
      </div>
      <div className="fr-hud-actions">
        {canToggle && (
          <button type="button" disabled={suspended} onClick={onTogglePause}>
            {mode === 'playing' ? '暂停配速' : '继续配速'}
          </button>
        )}
        <button type="button" disabled={suspended} onClick={onRestart}>
          {mode === 'review' ? '从此段继续' : '从当前段开始'}
        </button>
      </div>
    </div>
  );
}
