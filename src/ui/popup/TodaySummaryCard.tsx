import type { ReactElement } from 'react';
import { calculateWpmChangePercent } from '@/core/tracker/wpm-calculator';
import type { MessageResult } from '@/types/messaging';
import type { TodaySummary } from '@/types/storage';
import { Badge } from '@/ui/primitives/Badge';
import { Card } from '@/ui/primitives/Card';
import { ProgressBar } from '@/ui/primitives/ProgressBar';
import { formatWordCount } from '@/utils/format';

const minuteFormatter = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });

interface TodaySummaryCardProps {
  result: MessageResult<TodaySummary> | null;
  goalMinutes: number;
  baselineWpm: number;
}

export function TodaySummaryCard({
  result,
  goalMinutes,
  baselineWpm,
}: TodaySummaryCardProps): ReactElement {
  const summary = result?.ok ? result.data : null;
  const goalMs = goalMinutes * 60_000;
  const wpm = summary?.avgEffectiveWpm ?? null;
  const changePercent = wpm === null ? null : calculateWpmChangePercent(wpm, baselineWpm);
  const changeLabel =
    changePercent === null ? null : `${changePercent > 0 ? '+' : ''}${changePercent}%`;

  return (
    <Card aria-labelledby="fr-popup-today-title" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id="fr-popup-today-title" className="text-sm font-semibold">
          今日训练简报
        </h2>
        {summary && (
          <span className="text-xs text-fr-secondary tabular-nums">
            专注率 {Math.round(summary.avgFocusRate * 100)}%
          </span>
        )}
      </div>
      {summary ? (
        <>
          <div className="space-y-1">
            <div className="flex justify-between gap-2 text-xs text-fr-secondary tabular-nums">
              <span>专注目标</span>
              <span>
                {minuteFormatter.format(Math.floor(summary.totalFocusedMs / 6_000) / 10)} /{' '}
                {minuteFormatter.format(goalMinutes)} 分钟
              </span>
            </div>
            <ProgressBar
              label="今日专注目标"
              max={goalMs}
              value={Math.min(summary.totalFocusedMs, goalMs)}
              className="h-1"
            />
          </div>
          <dl className="grid grid-cols-[1fr_1.35fr] gap-2 tabular-nums">
            <div>
              <dt className="text-xs text-fr-secondary">已读字数</dt>
              <dd className="text-base leading-tight font-semibold">
                {formatWordCount(summary.totalReadWords)} 字
              </dd>
            </div>
            <div>
              <dt className="text-xs text-fr-secondary">平均有效字速</dt>
              <dd className="flex flex-wrap items-center gap-2 text-base leading-tight font-semibold">
                <span>{wpm === null ? '暂无记录' : `${formatWordCount(wpm)} 字/分`}</span>
                {changeLabel && (
                  <Badge
                    tone={changePercent && changePercent > 0 ? 'focused' : 'neutral'}
                    title={`相比个人基线 ${changeLabel}`}
                  >
                    {changeLabel}
                  </Badge>
                )}
              </dd>
            </div>
          </dl>
        </>
      ) : (
        <p role="status" className="text-sm text-fr-secondary">
          {result ? '暂时无法读取今日阅读数据。' : '正在读取今日阅读数据…'}
        </p>
      )}
    </Card>
  );
}
