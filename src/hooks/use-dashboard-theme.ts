import { useEffect, useState } from 'react';
import {
  DEFAULT_USER_SETTINGS,
  getSettings,
  subscribeSettings,
  updateSettings,
} from '@/storage/settings-store';
import type { UserSettings } from '@/types/storage';
import { useExtensionTheme } from './use-extension-theme';

type Theme = UserSettings['theme'];

export interface DashboardTheme extends Pick<
  UserSettings,
  'theme' | 'baselineWpm' | 'pacerStepIncrementRatio'
> {
  pending: boolean;
  error: string;
  selectTheme: (value: Theme) => Promise<void>;
}

export function useDashboardTheme(): DashboardTheme {
  const [settings, setSettings] = useState(DEFAULT_USER_SETTINGS);
  const { theme, baselineWpm, pacerStepIncrementRatio } = settings;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let useInitial = true;
    const unsubscribe = subscribeSettings((settings) => {
      useInitial = false;
      setSettings(settings);
    });
    void getSettings().then(
      (settings) => {
        if (useInitial) setSettings(settings);
      },
      () => {
        if (useInitial) setError('暂时无法读取已保存的主题。');
      },
    );
    return () => {
      useInitial = false;
      unsubscribe();
    };
  }, []);

  useExtensionTheme(theme);

  async function selectTheme(value: Theme): Promise<void> {
    setSettings((current) => ({ ...current, theme: value }));
    setError('');
    if (!globalThis.chrome?.storage?.local) return;

    setPending(true);
    try {
      await updateSettings({ theme: value });
    } catch {
      setError('主题已应用于当前页面，暂时无法保存。');
    } finally {
      setPending(false);
    }
  }

  return { theme, baselineWpm, pacerStepIncrementRatio, pending, error, selectTheme };
}
