import { useRef, type ReactElement, type ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface SegmentedOption<Value extends string> {
  value: Value;
  label: string;
  icon?: ReactNode;
  ariaLabel?: string;
}

export function SegmentedControl<Value extends string>({
  label,
  value,
  options,
  onChange,
  size = 'md',
  disabled,
  className,
}: {
  label: string;
  value: Value;
  options: readonly SegmentedOption<Value>[];
  onChange: (value: Value) => void;
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}): ReactElement {
  const group = useRef<HTMLDivElement>(null);
  return (
    <div className={cn('min-w-0 space-y-1.5', className)}>
      <span className="fr-segment-label block text-sm font-medium">{label}</span>
      <div
        ref={group}
        role="radiogroup"
        aria-label={label}
        className="fr-segments inline-flex max-w-full flex-wrap gap-0.5 rounded-xl bg-fr-subtle p-1"
      >
        {options.map((option, index) => (
          <button
            type="button"
            key={option.value}
            role="radio"
            aria-label={option.ariaLabel ?? option.label}
            title={option.ariaLabel ?? option.label}
            aria-checked={option.value === value}
            tabIndex={option.value === value ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => {
              const offset = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
              if (!offset) return;
              event.preventDefault();
              const next = (index + options.length + offset) % options.length;
              group.current?.querySelectorAll('button')[next]?.focus();
              onChange(options[next]!.value);
            }}
            className={cn(
              'fr-segment inline-flex items-center justify-center gap-1.5 rounded-lg text-sm font-medium text-fr-secondary hover:text-fr-primary aria-checked:bg-fr-surface aria-checked:text-fr-accent disabled:opacity-60',
              size === 'sm' ? 'min-h-8 px-2' : 'min-h-9 px-2.5',
            )}
          >
            {option.icon}
            <span className="fr-segment-text">{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
