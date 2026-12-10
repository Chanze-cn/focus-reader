import { useEffect, useId, useRef, type ReactElement } from 'react';
import { Button } from './Button';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = '取消',
  tone = 'warning',
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'neutral' | 'warning';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}): ReactElement | null {
  const ref = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const previous = document.activeElement;
    dialog.showModal();
    cancel.current?.focus();
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [open]);
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      aria-describedby={id + '-detail'}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={(event) => {
        if (event.target === ref.current && !busy) onCancel();
      }}
      className="fixed inset-0 m-auto w-[min(26rem,calc(100%-2rem))] rounded-xl border border-fr-border bg-fr-surface p-0 text-fr-primary backdrop:bg-black/30"
    >
      <div className="space-y-4 p-6">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        <p id={id + '-detail'} className="text-sm text-fr-secondary">
          {description}
        </p>
        <div className="flex justify-end gap-2">
          <Button ref={cancel} disabled={busy} variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            disabled={busy}
            variant="secondary"
            className={tone === 'warning' ? 'border-fr-stalled bg-fr-stalled-soft' : undefined}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
