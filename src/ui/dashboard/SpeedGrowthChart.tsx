import type { ReactElement } from 'react';
import type { DateRange, ReadingTrendDay } from '@/core/analytics/reading-insights';
import { ATTENTION_COLORS } from './format-dashboard';
import { TrendChart } from './TrendChart';

interface SpeedGrowthChartProps {
  range: DateRange;
  trend: readonly ReadingTrendDay[];
  baselineWpm: number;
}

const SPEED_SERIES = [
  { name: '专注字速 WPM', color: ATTENTION_COLORS.SKIMMING, area: true },
  { name: '有效字速 EWPM', color: ATTENTION_COLORS.FOCUSED, area: true },
  { name: '7 日有效字速均线', color: 'var(--fr-accent-strong)', dashed: true },
];

export function SpeedGrowthChart({
  range,
  trend,
  baselineWpm,
}: SpeedGrowthChartProps): ReactElement {
  return (
    <TrendChart
      title="阅读速度趋势"
      unit="字/分"
      period={range}
      series={SPEED_SERIES}
      points={trend.map(({ dateKey, focusedWpm, effectiveWpm, averageEffectiveWpm }) => ({
        dateKey,
        values: [focusedWpm, effectiveWpm, averageEffectiveWpm],
      }))}
      reference={{ label: '当前基线', value: baselineWpm }}
      empty="阅读满 20 秒并覆盖 60 字后，速度样本会出现在这里。"
    />
  );
}
