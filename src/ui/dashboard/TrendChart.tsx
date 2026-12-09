import { useId, useState, type PointerEvent, type ReactElement } from 'react';
import { calendarDay, type DateRange } from '@/core/analytics/reading-insights';
import { Card } from '@/ui/primitives/Card';
import { formatDecimal, shortDate } from './format-dashboard';
import { traceSeries, type TrendPoint } from './trend-path';

interface Series {
  name: string;
  color: string;
  dashed?: boolean;
  area?: boolean;
}

interface TrendChartProps {
  title: string;
  period: DateRange;
  series: readonly Series[];
  points: readonly TrendPoint[];
  unit: string;
  empty: string;
  reference?: { label: string; value: number };
}

export function TrendChart({
  title,
  period,
  series,
  points,
  unit,
  empty,
  reference,
}: TrendChartProps): ReactElement {
  const heading = useId();
  const instructions = useId();
  const [selected, setSelected] = useState<number>();
  const samples = points.filter(({ values }) => values.some((value) => value !== null));
  const activeIndex = Math.min(selected ?? samples.length - 1, samples.length - 1);
  const active = samples[activeIndex];

  if (!active) {
    return (
      <Card aria-labelledby={heading} className="space-y-3 p-5 sm:p-6">
        <h2 id={heading} className="font-semibold">
          {title}
        </h2>
        <p className="text-sm text-fr-secondary">{empty}</p>
      </Card>
    );
  }

  const start = calendarDay(period.startDateKey ?? samples[0]!.dateKey);
  const end = calendarDay(period.endDateKey);
  const xAt = (dateKey: string): number =>
    start === end ? 50 : (100 * (calendarDay(dateKey) - start)) / (end - start);

  let highest = reference?.value ?? 0;
  for (const { values } of samples) {
    for (const value of values) highest = Math.max(highest, value ?? 0);
  }
  const interval = (highest || 1) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(interval));
  const step = Math.ceil(interval / magnitude) * magnitude;
  const ticks = [4, 3, 2, 1, 0].map((factor) => factor * step);
  const yAt = (value: number): number => 100 - (100 * value) / (4 * step);
  const activeX = xAt(active.dateKey);

  function selectAtPointer(event: PointerEvent<HTMLDivElement>): void {
    const plot = event.currentTarget.getBoundingClientRect();
    if (!plot.width) return;
    const x = (100 * (event.clientX - plot.left)) / plot.width;
    let closest = 0;
    let distance = Infinity;
    for (const [index, sample] of samples.entries()) {
      const nextDistance = Math.abs(xAt(sample.dateKey) - x);
      if (nextDistance >= distance) continue;
      closest = index;
      distance = nextDistance;
    }
    setSelected(closest);
  }

  return (
    <Card aria-labelledby={heading} className="min-w-0 space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h2 id={heading} className="font-semibold">
          {title}
        </h2>
        <span className="text-xs text-fr-secondary">{unit}</span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fr-secondary">
        {series.map(({ name, color, dashed }) => (
          <span key={name} className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="w-3 border-t-2"
              style={{ borderColor: color, borderTopStyle: dashed ? 'dashed' : 'solid' }}
            />
            {name}
          </span>
        ))}
        {reference && (
          <span className="inline-flex items-center gap-2 tabular-nums">
            <span aria-hidden="true" className="w-3 border-t-2 border-dashed border-fr-muted" />
            {reference.label} {formatDecimal(reference.value)}
          </span>
        )}
      </div>
      <div className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-2">
        <div
          className="flex h-44 flex-col justify-between text-right text-xs leading-none text-fr-secondary tabular-nums sm:h-52"
          aria-hidden="true"
        >
          {ticks.map((tick) => (
            <span key={tick}>{formatDecimal(tick)}</span>
          ))}
        </div>
        <div
          aria-label={title}
          aria-describedby={instructions}
          role="group"
          tabIndex={0}
          className="relative my-1 h-[10.5rem] min-w-0 rounded-sm sm:h-[12.5rem]"
          onPointerMove={selectAtPointer}
          onPointerDown={selectAtPointer}
          onKeyDown={(event) => {
            const index = {
              ArrowLeft: activeIndex - 1,
              ArrowRight: activeIndex + 1,
              Home: 0,
              End: samples.length - 1,
            }[event.key];
            if (index === undefined) return;
            event.preventDefault();
            setSelected(Math.max(0, Math.min(samples.length - 1, index)));
          }}
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="size-full overflow-visible"
            aria-hidden="true"
          >
            {ticks.map((tick) => (
              <path
                key={tick}
                d={`M0,${yAt(tick)} H100`}
                fill="none"
                stroke="var(--fr-border-default)"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {reference && (
              <path
                d={`M0,${yAt(reference.value)} H100`}
                fill="none"
                stroke="var(--fr-text-muted)"
                strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {series.map(({ name, color, area, dashed }, index) =>
              traceSeries(points, index, (dateKey, value) => ({
                x: xAt(dateKey),
                y: yAt(value),
              })).map((path, pathIndex) => (
                <g key={`${name}-${pathIndex}`}>
                  {area && <path d={path.area} fill={color} opacity={0.08} />}
                  <path
                    d={path.line}
                    fill="none"
                    stroke={color}
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeDasharray={dashed ? '5 4' : undefined}
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              )),
            )}
            <path
              d={`M${activeX},0 V100`}
              stroke="var(--fr-text-muted)"
              strokeDasharray="3 4"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {active.values.map((value, index) => {
            const item = series[index];
            return value === null || !item ? null : (
              <span
                key={item.name}
                aria-hidden="true"
                className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-fr-surface"
                style={{ left: `${activeX}%`, top: `${yAt(value)}%`, backgroundColor: item.color }}
              />
            );
          })}
        </div>
        <div
          className="col-start-2 flex justify-between gap-2 text-xs text-fr-secondary tabular-nums"
          aria-hidden="true"
        >
          <span>{shortDate(period.startDateKey ?? samples[0]!.dateKey)}</span>
          <span>{shortDate(period.endDateKey)}</span>
        </div>
      </div>
      <p id={instructions} className="sr-only">
        使用左右键选择日期。
      </p>
      <div
        className="flex flex-wrap gap-x-4 gap-y-1 border-t border-fr-border pt-3 text-xs text-fr-secondary tabular-nums"
        aria-live="polite"
      >
        <time className="font-medium text-fr-primary" dateTime={active.dateKey}>
          {active.dateKey}
        </time>
        {series.map(({ name }, index) => (
          <span key={name}>
            {name}{' '}
            <span className="text-fr-primary">{formatDecimal(active.values[index] ?? null)}</span>
          </span>
        ))}
      </div>
    </Card>
  );
}
