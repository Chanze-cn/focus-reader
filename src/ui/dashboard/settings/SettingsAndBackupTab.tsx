import type { ReactElement } from 'react';
import type { UserSettings } from '@/types/storage';
import { DataBackupSection } from './DataBackupSection';
import { PreferencesSection } from './PreferencesSection';
import { SiteRulesSection } from './SiteRulesSection';

export function SettingsAndBackupTab({
  settings,
  ready,
}: {
  settings: Readonly<UserSettings>;
  ready: boolean;
}): ReactElement {
  return (
    <div className="space-y-6 text-left">
      <PreferencesSection settings={settings} ready={ready} />
      <SiteRulesSection />
      <DataBackupSection />
    </div>
  );
}
