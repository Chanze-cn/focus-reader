import type { ComponentPropsWithRef, ReactElement } from 'react';
import type { AttentionState } from '@/types/domain';
import { cn } from '@/utils/cn';

interface ProgressBarProps extends ComponentPropsWithRef<'progress'> {
  label: string;
  value: number;
  state?: AttentionState;
}

export function ProgressBar({
  label,
  max = 100,
  value,
  state = 'FOCUSED',
  className,
  ...props
}: ProgressBarProps): ReactElement {
  return (
    <progress
      {...props}
      aria-label={label}
      className={cn('fr-progress block h-2 w-full rounded-full tabular-nums', className)}
      data-state={state}
      max={max}
      value={value}
    />
  );
}
