import { useLayoutEffect } from 'react';
import type { UserSettings } from '@/types/storage';

export function useExtensionTheme(theme: UserSettings['theme']): void {
  useLayoutEffect(() => {
    if (theme !== 'system') {
      document.documentElement.dataset.theme = theme;
      return;
    }
    const preference = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = (): void => {
      document.documentElement.dataset.theme = preference.matches ? 'dark' : 'light';
    };
    apply();
    preference.addEventListener('change', apply);
    return () => preference.removeEventListener('change', apply);
  }, [theme]);
}
