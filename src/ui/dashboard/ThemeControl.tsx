import type { ReactElement } from 'react';
import { BookOpen, Monitor, Moon, Sun } from 'lucide-react';
import type { UserSettings } from '@/types/storage';
import { SegmentedControl } from '@/ui/primitives/SegmentedControl';

const themes = [
  { value: 'light', label: '清爽浅色', icon: Sun },
  { value: 'warm-paper', label: '护眼暖纸', icon: BookOpen },
  { value: 'dark', label: '静谧深色', icon: Moon },
  { value: 'system', label: '跟随系统', icon: Monitor },
] as const;

export function ThemeControl({
  value,
  onChange,
  compact = false,
  disabled,
}: {
  value: UserSettings['theme'];
  onChange: (theme: UserSettings['theme']) => void;
  compact?: boolean;
  disabled?: boolean;
}): ReactElement {
  return (
    <SegmentedControl
      label={compact ? '主题' : '外观主题'}
      value={value}
      onChange={onChange}
      disabled={disabled}
      size={compact ? 'sm' : 'md'}
      className={compact ? 'fr-theme-icons' : 'fr-theme-cards sm:col-span-2'}
      options={themes.map(({ icon: Icon, value, label }) => ({
        value,
        label,
        icon: compact ? (
          <Icon size={16} aria-hidden="true" />
        ) : (
          <span className="fr-theme-sample" data-theme={value} aria-hidden="true">
            <Icon size={14} />
            <i />
          </span>
        ),
      }))}
    />
  );
}
