import type { ReactElement } from 'react';
import { Upload } from 'lucide-react';

export function BackupFileField({
  file,
  disabled,
  onFile,
}: {
  file?: File;
  disabled: boolean;
  onFile: (file: File) => void;
}): ReactElement {
  return (
    <label
      className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed border-fr-border bg-fr-subtle px-4 py-5 text-center text-sm hover:border-fr-accent focus-within:outline-2 focus-within:outline-fr-accent"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const next = event.dataTransfer.files[0];
        if (!disabled && next) onFile(next);
      }}
    >
      <Upload size={20} className="text-fr-accent" aria-hidden="true" />
      <span>选择 JSON 备份文件</span>
      <span className="max-w-full truncate text-xs text-fr-secondary tabular-nums">
        {file ? file.name + ' · ' + file.size.toLocaleString() + ' B' : '或将文件拖到这里'}
      </span>
      <input
        className="sr-only"
        type="file"
        accept=".json,application/json"
        disabled={disabled}
        aria-label="选择 JSON 备份文件"
        onChange={({ currentTarget }) => {
          const next = currentTarget.files?.[0];
          currentTarget.value = '';
          if (next) onFile(next);
        }}
      />
    </label>
  );
}
