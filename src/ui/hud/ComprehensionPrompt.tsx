import { useEffect, useState, type ReactElement } from 'react';
import { Star } from 'lucide-react';
import { calculateWpmChangePercent } from '@/core/tracker/wpm-calculator';
import type { ComprehensionScore } from '@/types/domain';
import { formatWordCount } from '@/utils/format';

const FEEDBACK_DURATION_MS = 2_500;
const RATINGS: ReadonlyArray<readonly [ComprehensionScore, string]> = [
  [1, '吃力'],
  [2, '略懂'],
  [3, '一半'],
  [4, '大意'],
  [5, '透彻'],
];

interface RatingFeedback {
  effectiveWpm: number | null;
}

interface ComprehensionPromptProps {
  automatic: boolean;
  score: ComprehensionScore | null;
  baselineWpm: number;
  onRate: (score: ComprehensionScore) => Promise<RatingFeedback | null>;
  onDismiss: () => void;
}

export function ComprehensionPrompt({
  automatic,
  score,
  baselineWpm,
  onRate,
  onDismiss,
}: ComprehensionPromptProps): ReactElement {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [feedback, setFeedback] = useState<RatingFeedback | null>(null);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(onDismiss, FEEDBACK_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [feedback, onDismiss]);

  async function rate(nextScore: ComprehensionScore): Promise<void> {
    setPending(true);
    setFailed(false);
    const result = await onRate(nextScore);
    setPending(false);
    if (result) setFeedback(result);
    else setFailed(true);
  }

  if (feedback) {
    const { effectiveWpm } = feedback;
    const change = effectiveWpm === null ? 0 : calculateWpmChangePercent(effectiveWpm, baselineWpm);
    return (
      <section className="fr-hud-panel fr-hud-prompt" role="status">
        <h2>已记录理解度</h2>
        {effectiveWpm === null ? (
          <p>阅读样本充足后将显示有效阅读速度。</p>
        ) : (
          <p>
            有效阅读速度 EWPM <strong>{formatWordCount(effectiveWpm)} 字/分</strong>
            <small>
              比个人基线 {change > 0 ? '+' : ''}
              {change}%
            </small>
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="fr-hud-panel fr-hud-prompt" aria-label="理解度自评">
      <h2>{automatic ? '读完啦！这篇内容理解了多少？' : '这篇内容理解了多少？'}</h2>
      <div className="fr-hud-ratings" role="group" aria-label="理解度评分">
        {RATINGS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-label={`${value} 星 ${label}`}
            aria-pressed={score === value}
            disabled={pending}
            onClick={() => void rate(value)}
          >
            <span>
              <Star size={12} aria-hidden="true" />
              {value}
            </span>
            {label}
          </button>
        ))}
      </div>
      {pending && <p role="status">正在保存…</p>}
      {failed && <p role="alert">暂时无法保存，请重新选择评分。</p>}
      <button className="fr-hud-dismiss" type="button" onClick={onDismiss} disabled={pending}>
        {score === null ? '跳过' : '关闭'}
      </button>
    </section>
  );
}
