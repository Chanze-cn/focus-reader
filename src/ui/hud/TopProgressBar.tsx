import type { ReactElement } from 'react';

interface TopProgressBarProps {
  progressRatio: number;
  maxScrollRatio: number;
}

export function TopProgressBar({
  progressRatio,
  maxScrollRatio,
}: TopProgressBarProps): ReactElement {
  return (
    <div
      className="fr-hud-progress"
      role="progressbar"
      aria-label="阅读进度"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progressRatio * 100)}
    >
      <div className="fr-hud-progress-scroll" style={{ transform: `scaleX(${maxScrollRatio})` }} />
      <div className="fr-hud-progress-read" style={{ transform: `scaleX(${progressRatio})` }} />
    </div>
  );
}
