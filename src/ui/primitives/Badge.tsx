import type { ComponentPropsWithRef, ReactElement } from 'react';
import { cn } from '@/utils/cn';

const TONES = {
  neutral: 'bg-fr-subtle',
  focused: 'bg-fr-focused-soft',
  skimming: 'bg-fr-skimming-soft',
  stalled: 'bg-fr-stalled-soft',
  distracted: 'bg-fr-distracted-soft',
};

type BadgeProps = ComponentPropsWithRef<'span'> & { tone?: keyof typeof TONES };

export function Badge({ tone = 'neutral', className, ...props }: BadgeProps): ReactElement {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs text-fr-primary',
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}
