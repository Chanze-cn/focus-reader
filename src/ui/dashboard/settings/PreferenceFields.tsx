import { useId, useState, type ReactElement } from 'react';
import { cn } from '@/utils/cn';

export const SETTINGS_INPUT =
  'min-h-10 w-full rounded-md border border-fr-border bg-fr-surface px-3 py-2 text-sm text-fr-primary';

interface NumberPreferenceProps {
  label: string;
  value: number;
  minimum: number;
  maximum?: number;
  step?: number;
  unit?: string;
  onSave: (value: number) => Promise<void>;
  onPreview?: (value: number | null) => void;
}

export function NumberPreference({
  label,
  value,
  minimum,
  maximum,
  step = 1,
  unit,
  onSave,
  onPreview,
}: NumberPreferenceProps): ReactElement {
  const id = useId();
  const [draft, setDraft] = useState<string>();
  const [invalid, setInvalid] = useState(false);

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          className={cn(SETTINGS_INPUT, 'tabular-nums', invalid && 'border-fr-stalled')}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-error` : unit ? `${id}-unit` : undefined}
          type="number"
          min={minimum}
          max={maximum}
          step={step}
          required
          value={draft ?? value}
          onChange={({ currentTarget: input }) => {
            setDraft(input.value);
            setInvalid(false);
            onPreview?.(input.validity.valid ? input.valueAsNumber : null);
          }}
          onKeyUp={({ key, currentTarget }) => {
            if (key === 'Enter') currentTarget.blur();
          }}
          onBlur={({ currentTarget: input }) => {
            const next = input.valueAsNumber;
            const submitted = input.value;
            onPreview?.(null);
            if (!input.validity.valid) {
              setDraft(undefined);
              setInvalid(true);
              return;
            }
            if (next === value) setDraft(undefined);
            else {
              void onSave(next).finally(() => {
                setDraft((current) => (current === submitted ? undefined : current));
              });
            }
          }}
        />
        {unit && (
          <span id={`${id}-unit`} className="shrink-0 text-sm text-fr-secondary">
            {unit}
          </span>
        )}
      </div>
      {invalid && (
        <p id={`${id}-error`} role="alert" className="text-sm text-fr-secondary">
          {maximum === undefined
            ? `请输入不小于 ${minimum} 的有效数值。`
            : `请输入 ${minimum} 到 ${maximum} 之间的有效数值。`}
        </p>
      )}
    </div>
  );
}

export function SelectPreference<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: Value;
  options: readonly { value: Value; label: string }[];
  onChange: (value: Value) => void;
}): ReactElement {
  return (
    <label className="block space-y-1.5 text-sm font-medium">
      <span className="block">{label}</span>
      <select
        className={SETTINGS_INPUT}
        value={value}
        onChange={({ currentTarget }) => {
          const selected = options.find(({ value }) => value === currentTarget.value);
          if (selected) onChange(selected.value);
        }}
      >
        {options.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
