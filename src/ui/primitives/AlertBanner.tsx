import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { cn } from '@/utils/cn';

export function AlertBanner({
  tone,
  children,
  className,
}: {
  tone: 'success' | 'warning' | 'error' | 'info';
  children: ReactNode;
  className?: string;
}): ReactElement {
  const warning = tone === 'warning' || tone === 'error';
  const Icon = warning ? AlertCircle : tone === 'success' ? CheckCircle2 : Info;
  return (
    <div
      role={warning ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2 rounded-md px-3 py-2 text-sm text-fr-primary tabular-nums',
        warning
          ? 'bg-fr-stalled-soft'
          : tone === 'success'
            ? 'bg-fr-focused-soft'
            : 'bg-fr-skimming-soft',
        className,
      )}
    >
      <Icon size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
      {children}
    </div>
  );
}
