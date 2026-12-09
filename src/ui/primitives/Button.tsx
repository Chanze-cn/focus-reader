import type { ComponentPropsWithRef, ReactElement } from 'react';
import { cn } from '@/utils/cn';

type ButtonProps = ComponentPropsWithRef<'button'> & { variant?: 'primary' | 'secondary' };

export function Button({
  variant = 'primary',
  type = 'button',
  className,
  ...props
}: ButtonProps): ReactElement {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-md border px-4 py-2 text-sm font-medium disabled:cursor-default disabled:opacity-60',
        variant === 'primary'
          ? 'border-transparent bg-fr-accent text-fr-accent-ink hover:bg-fr-accent/90'
          : 'border-fr-border bg-fr-surface text-fr-primary hover:bg-fr-subtle',
        className,
      )}
      {...props}
    />
  );
}
