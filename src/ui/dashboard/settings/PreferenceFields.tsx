import { useId, useRef, useState, type ReactElement } from 'react';
import { Slider } from '@/ui/primitives/Slider';
import { AlertBanner } from '@/ui/primitives/AlertBanner';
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
}

export function NumberPreference({
  label,
  value,
  minimum,
  maximum,
  step = 1,
  unit,
  onSave,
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
          }}
          onKeyUp={({ key, currentTarget }) => {
            if (key === 'Enter') currentTarget.blur();
          }}
          onBlur={({ currentTarget: input }) => {
            const next = input.valueAsNumber;
            const submitted = input.value;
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
        <div id={`${id}-error`}>
          <AlertBanner tone="warning">
            {maximum === undefined
              ? `请输入不小于 ${minimum} 的有效数值。`
              : `请输入 ${minimum} 到 ${maximum} 之间的有效数值。`}
          </AlertBanner>
        </div>
      )}
    </div>
  );
}

export function RangePreference({
  label,
  value,
  minimum,
  maximum,
  step,
  unit,
  onSave,
  onPreview,
}: NumberPreferenceProps & {
  maximum: number;
  onPreview?: (value: number | null) => void;
}): ReactElement {
  const [draft, setDraft] = useState<number | null>(null);
  const revision = useRef(0);
  return (
    <Slider
      label={label}
      value={draft ?? value}
      min={minimum}
      max={maximum}
      step={step}
      unit={unit}
      onValueChange={(next) => {
        revision.current++;
        setDraft(next);
        onPreview?.(next);
      }}
      onValueCommit={(next) => {
        const submitted = revision.current;
        void onSave(next).finally(() => {
          if (revision.current === submitted) {
            setDraft(null);
            onPreview?.(null);
          }
        });
      }}
    />
  );
}
