import type { ComponentPropsWithRef, ReactElement } from 'react';
import { cn } from '@/utils/cn';

export function Card({ className, ...props }: ComponentPropsWithRef<'section'>): ReactElement {
  return (
    <section
      className={cn('rounded-xl border border-fr-border bg-fr-surface p-4', className)}
      {...props}
    />
  );
}
