import { useCallback, type ReactElement } from 'react';
import type {
  AttentionStamina,
  DateRange,
  PacerComparison,
} from '@/core/analytics/reading-insights';
import { useDashboardQuery } from '@/hooks/use-dashboard-query';
import { getDiagnosticsReport } from '@/storage/repositories/analytics-repo';
import { Card } from '@/ui/primitives/Card';
import { DashboardEmpty, DashboardPending } from './DashboardStatus';
import { formatDecimal, formatPercent } from './format-dashboard';
import { TrendChart } from './TrendChart';

const REGRESSION_SERIES = [{ name: '每千字回读', color: 'var(--fr-state-stalled)', area: true }];

function StaminaCard({ stamina }: { stamina: AttentionStamina }): ReactElement {
  const { buckets, fatigueMinute } = stamina;
  return (
    <Card className="space-y-4 p-5 sm:p-6">
      <h2 className="font-semibold">注意力耐力曲线</h2>
      <div className="flex gap-4 text-xs text-fr-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-fr-focused" aria-hidden="true" />
          平均专注率
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-fr-distracted" aria-hidden="true" />
          分心发生率
        </span>
      </div>
      <ul className="grid gap-3 tabular-nums">
        {buckets.map(({ startMinute, endMinute, focusRate, distractedRate, sessionCount }) => (
          <li key={startMinute} className="space-y-1.5">
            <div className="flex flex-wrap justify-between gap-x-2 text-sm">
              <span className="font-medium">
                {Number.isFinite(endMinute)
                  ? `${startMinute}–${endMinute} 分钟`
                  : `${startMinute} 分钟以上`}
              </span>
              <span className="text-xs text-fr-secondary">{sessionCount} 篇</span>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_3rem] items-center gap-x-2 text-right text-xs text-fr-secondary">
              <div className="h-1.5 rounded-full bg-fr-subtle" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-fr-focused"
                  style={{ width: `${100 * (focusRate ?? 0)}%` }}
                />
              </div>
              <span aria-label={`平均专注率 ${formatPercent(focusRate)}`}>
                {formatPercent(focusRate)}
              </span>
              <div className="h-1.5 rounded-full bg-fr-subtle" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-fr-distracted"
                  style={{ width: `${100 * (distractedRate ?? 0)}%` }}
                />
              </div>
              <span aria-label={`分心发生率 ${formatPercent(distractedRate)}`}>
                {formatPercent(distractedRate)}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <p className="rounded-md bg-fr-subtle px-3 py-2 text-sm text-fr-secondary tabular-nums">
        {fatigueMinute === null
          ? '暂无明确的注意力下降时点。'
          : `${fatigueMinute} 分钟后分心会话占比明显上升。读长文时可以在这个时点短暂休息。`}
      </p>
    </Card>
  );
}

function signed(value: number | null, suffix = ''): string {
  if (value === null) return '—';
  const rounded = Math.round(value * 10) / 10 || 0;
  return `${rounded > 0 ? '+' : ''}${formatDecimal(rounded)}${suffix}`;
}

function PacerCard({ pacer }: { pacer: PacerComparison }): ReactElement {
  const { trained, regular, difference, recommendedTargetWpm } = pacer;
  const rows = [
    {
      label: '专注率',
      trained: formatPercent(trained.focusRate),
      regular: formatPercent(regular.focusRate),
      delta: difference.focusRate === null ? '—' : signed(difference.focusRate * 100, ' 个百分点'),
    },
    {
      label: '每千字回读',
      trained: formatDecimal(trained.regressionsPer1kWords),
      regular: formatDecimal(regular.regressionsPer1kWords),
      delta: signed(difference.regressionsPer1kWords),
    },
    {
      label: '有效字速',
      trained: formatDecimal(trained.effectiveWpm),
      regular: formatDecimal(regular.effectiveWpm),
      delta: signed(difference.effectiveWpm),
    },
  ];
  return (
    <Card className="min-w-0 space-y-4 p-5 sm:p-6">
      <h2 className="font-semibold">Pacer 训练对比</h2>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs text-fr-secondary tabular-nums sm:text-sm">
          <thead>
            <tr className="border-b border-fr-border">
              <th scope="col" className="py-2 pr-2 font-medium">
                指标
              </th>
              <th scope="col" className="px-1 py-2 font-medium whitespace-nowrap">
                训练 · {trained.sessionCount} 篇
              </th>
              <th scope="col" className="px-1 py-2 font-medium whitespace-nowrap">
                普通 · {regular.sessionCount} 篇
              </th>
              <th scope="col" className="py-2 pl-1 font-medium">
                差值
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-fr-border">
                <th scope="row" className="py-2.5 pr-2 font-medium text-fr-primary">
                  {row.label}
                </th>
                <td className="px-1 py-2.5">{row.trained}</td>
                <td className="px-1 py-2.5">{row.regular}</td>
                <td className="py-2.5 pl-1">{row.delta}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="rounded-md bg-fr-focused-soft px-3 py-2 text-sm text-fr-accent tabular-nums">
        建议训练配速 <strong>{recommendedTargetWpm} 字/分</strong>
      </p>
    </Card>
  );
}

interface DiagnosticsProps {
  range: DateRange;
  baselineWpm: number;
  pacerStepIncrementRatio: number;
}

export function DiagnosticsTab({
  range,
  baselineWpm,
  pacerStepIncrementRatio,
}: DiagnosticsProps): ReactElement {
  const query = useCallback(
    () => getDiagnosticsReport(range, { baselineWpm, pacerStepIncrementRatio }),
    [range, baselineWpm, pacerStepIncrementRatio],
  );
  const result = useDashboardQuery(query);
  if (result.status !== 'ready') {
    return <DashboardPending retry={result.status === 'error' ? result.retry : undefined} />;
  }
  const { sessionCount, trend, stamina, pacer } = result.data;
  if (!sessionCount) return <DashboardEmpty />;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <StaminaCard stamina={stamina} />
        <PacerCard pacer={pacer} />
      </div>
      <TrendChart
        title="回读流畅度趋势"
        unit="次/千字"
        period={range}
        series={REGRESSION_SERIES}
        points={trend.map(({ dateKey, regressionsPer1kWords }) => ({
          dateKey,
          values: [regressionsPer1kWords],
        }))}
        empty="有已读字数的会话会纳入回读趋势。"
      />
    </div>
  );
}
