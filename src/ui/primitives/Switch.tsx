import type { ComponentPropsWithRef, ReactElement } from 'react';
import { cn } from '@/utils/cn';

interface SwitchProps extends Omit<ComponentPropsWithRef<'button'>, 'onClick' | 'children'> {
  checked: boolean;
  label: string;
  onCheckedChange: (checked: boolean) => void;
}

export function Switch({
  checked,
  label,
  onCheckedChange,
  className,
  ...props
}: SwitchProps): ReactElement {
  return (
    <button
      {...props}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md text-sm disabled:cursor-default disabled:opacity-60',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex h-5 w-9 items-center rounded-full border border-fr-border p-0.5',
          checked ? 'justify-end bg-fr-accent' : 'justify-start bg-fr-subtle',
        )}
      >
        <span
          className={cn('size-3.5 rounded-full', checked ? 'bg-fr-accent-ink' : 'bg-fr-secondary')}
        />
      </span>
      {label}
    </button>
  );
}
