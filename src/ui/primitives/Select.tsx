import { useEffect, useId, useRef, useState, type ReactElement } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/utils/cn';

export function Select<Value extends string>({
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled,
  className,
}: {
  label: string;
  value: Value;
  options: readonly { value: Value; label: string }[];
  onChange: (value: Value) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}): ReactElement {
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const [active, setActive] = useState<number | null>(null);
  const [above, setAbove] = useState(false);
  const selected = options.findIndex((option) => option.value === value);
  const index = Math.min(active ?? 0, options.length - 1);
  const open = active !== null && !disabled && index >= 0;
  function expand(): void {
    const rect = root.current?.getBoundingClientRect();
    setAbove(
      !!rect &&
        window.innerHeight - rect.bottom < 244 &&
        rect.top > window.innerHeight - rect.bottom,
    );
    setActive(Math.max(0, selected));
  }
  function choose(i: number): void {
    const option = options[i];
    if (option) onChange(option.value);
    setActive(null);
  }
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent): void => {
      if (!event.composedPath().includes(root.current!)) setActive(null);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  useEffect(() => {
    if (open) document.getElementById(id + '-' + index)?.scrollIntoView?.({ block: 'nearest' });
  }, [id, index, open]);
  return (
    <div ref={root} className={cn('relative min-w-0 max-w-full space-y-1.5', className)}>
      <span id={id + '-label'} className="block text-sm font-medium">
        {label}
      </span>
      <button
        type="button"
        role="combobox"
        aria-labelledby={id + '-label'}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? id + '-' + index : undefined}
        disabled={disabled}
        onBlur={() => setActive(null)}
        onClick={() => (open ? setActive(null) : expand())}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) expand();
            else
              setActive(
                Math.max(
                  0,
                  Math.min(options.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)),
                ),
              );
          } else if (open && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            choose(index);
          } else if (open && event.key === 'Escape') {
            event.preventDefault();
            setActive(null);
          }
        }}
        className="flex min-h-10 w-full items-center justify-between gap-3 rounded-md border border-fr-border bg-fr-surface px-3 text-sm"
      >
        <span className="truncate">{options[selected]?.label ?? placeholder}</span>
        <ChevronDown size={15} className="shrink-0" aria-hidden="true" />
      </button>
      {open && (
        <ul
          id={id}
          role="listbox"
          aria-labelledby={id + '-label'}
          className={cn(
            'absolute z-20 max-h-60 w-full overflow-y-auto overscroll-contain rounded-md border border-fr-border bg-fr-surface p-1',
            above ? 'bottom-full mb-1' : 'top-full mt-1',
          )}
        >
          {options.map((option, i) => (
            <li
              key={option.value}
              id={id + '-' + i}
              role="option"
              aria-selected={option.value === value}
              title={option.label}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(i)}
              className={cn(
                'flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-sm hover:bg-fr-subtle',
                index === i && 'bg-fr-focused-soft',
              )}
            >
              <span className="truncate">{option.label}</span>
              {option.value === value && <Check size={14} aria-hidden="true" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
