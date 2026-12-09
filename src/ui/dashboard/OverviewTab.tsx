import { useCallback, type ReactElement } from 'react';
import { BookOpen, Clock3, Gauge, RotateCcw, type LucideIcon } from 'lucide-react';
import { percentChange, type DashboardPeriod } from '@/core/analytics/reading-insights';
import { useDashboardQuery } from '@/hooks/use-dashboard-query';
import { getOverviewReport } from '@/storage/repositories/analytics-repo';
import { Card } from '@/ui/primitives/Card';
import { cn } from '@/utils/cn';
import { formatDuration, formatWordCount } from '@/utils/format';
import { DailyFocusChart } from './DailyFocusChart';
import { DashboardEmpty, DashboardPending } from './DashboardStatus';
import { formatDecimal, formatPercent } from './format-dashboard';
import { SpeedGrowthChart } from './SpeedGrowthChart';

interface MetricProps {
  icon: LucideIcon;
  label: string;
  value: string;
  supporting: string;
  delta: number | null;
  compare: boolean;
  comparisonLabel?: string;
  lowerIsBetter?: boolean;
}

function Metric({
  icon: Icon,
  label,
  value,
  supporting,
  delta,
  compare,
  comparisonLabel = '较上期',
  lowerIsBetter,
}: MetricProps): ReactElement {
  const improved = delta !== null && (lowerIsBetter ? delta < 0 : delta > 0);
  const change =
    delta === null ? '上期暂无可比数据' : `${delta > 0 ? '+' : ''}${delta}% ${comparisonLabel}`;
  return (
    <Card className="min-w-0 space-y-3 p-4 sm:p-5">
      <div className="flex items-center gap-2 text-sm font-medium text-fr-secondary">
        <Icon className="size-4 shrink-0 text-fr-accent" aria-hidden="true" />
        <h2>{label}</h2>
      </div>
      <p className="text-[clamp(1.25rem,2.15vw,1.875rem)] leading-tight font-semibold tracking-tight tabular-nums">
        {value}
      </p>
      <p className="text-xs text-fr-secondary tabular-nums">{supporting}</p>
      {compare && (
        <p
          className={cn(
            'text-xs font-medium tabular-nums',
            improved ? 'text-fr-accent' : 'text-fr-secondary',
          )}
        >
          {change}
        </p>
      )}
    </Card>
  );
}

export function OverviewTab({
  period,
  baselineWpm,
}: {
  period: DashboardPeriod;
  baselineWpm: number;
}): ReactElement {
  const query = useCallback(() => getOverviewReport(period), [period]);
  const result = useDashboardQuery(query);
  if (result.status !== 'ready') {
    return <DashboardPending retry={result.status === 'error' ? result.retry : undefined} />;
  }
  const { metrics, previousMetrics, trend } = result.data;
  if (!metrics.sessionCount) return <DashboardEmpty />;
  const compare = period.previous !== null;
  const previousSpeed = previousMetrics?.effectiveWpm ?? null;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 min-[375px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        <Metric
          icon={Clock3}
          label="累计专注时长"
          value={formatDuration(metrics.focusedMs)}
          supporting={`停留 ${formatDuration(metrics.tabVisibleMs)} · 专注率 ${formatPercent(metrics.focusRate)}`}
          delta={percentChange(metrics.focusedMs, previousMetrics?.focusedMs ?? null)}
          compare={compare}
        />
        <Metric
          icon={Gauge}
          label="当前有效阅读速度"
          value={
            metrics.effectiveWpm === null ? '—' : `${formatDecimal(metrics.effectiveWpm)} 字/分`
          }
          supporting="最近有样本日的 EWPM 中位数"
          delta={percentChange(metrics.effectiveWpm, previousSpeed ?? baselineWpm)}
          compare={metrics.effectiveWpm !== null}
          comparisonLabel={previousSpeed === null ? '较当前基线' : '较上期'}
        />
        <Metric
          icon={RotateCcw}
          label="每千字回读次数"
          value={formatDecimal(metrics.regressionsPer1kWords)}
          supporting="回读次数按已读字数折算"
          delta={percentChange(
            metrics.regressionsPer1kWords,
            previousMetrics?.regressionsPer1kWords ?? null,
          )}
          compare={compare}
          lowerIsBetter
        />
        <Metric
          icon={BookOpen}
          label="累计有效阅读字数"
          value={`${formatWordCount(metrics.readWords)} 字`}
          supporting={`读完 ${formatWordCount(metrics.completedCount)} 篇`}
          delta={percentChange(metrics.readWords, previousMetrics?.readWords ?? null)}
          compare={compare}
        />
      </div>
      <SpeedGrowthChart range={period.current} trend={trend} baselineWpm={baselineWpm} />
      <DailyFocusChart range={period.current} />
    </div>
  );
}
