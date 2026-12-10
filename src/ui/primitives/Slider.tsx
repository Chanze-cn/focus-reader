import { useRef, type CSSProperties, type ReactElement } from 'react';

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  formatValue,
  disabled,
  onValueChange,
  onValueCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  formatValue?: (value: number) => string;
  disabled?: boolean;
  onValueChange: (value: number) => void;
  onValueCommit?: (value: number) => void;
}): ReactElement {
  const pending = useRef<number | null>(null);
  const format = formatValue ?? ((n: number) => `${n}${unit}`);
  const fill = max > min ? ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100 : 0;

  // 拖动中只回调预览；松手、键盘抬起或失焦时才提交一次，避免高频写存储。
  function commit(): void {
    const next = pending.current;
    if (next === null) return;
    pending.current = null;
    onValueCommit?.(next);
  }

  return (
    <label className="grid gap-1.5 text-sm">
      <span className="flex justify-between gap-2 font-medium">
        {label}
        <span aria-hidden="true" className="text-fr-accent tabular-nums">
          {format(value)}
        </span>
      </span>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={format(value)}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        className="fr-slider w-full"
        style={{ '--fr-slider-fill': `${fill}%` } as CSSProperties}
        onChange={(event) => {
          const next = event.currentTarget.valueAsNumber;
          pending.current = next;
          onValueChange(next);
        }}
        onPointerUp={commit}
        onPointerCancel={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      <span
        aria-hidden="true"
        className="flex justify-between text-xs text-fr-secondary tabular-nums"
      >
        <span>{format(min)}</span>
        <span>{format(max)}</span>
      </span>
    </label>
  );
}
