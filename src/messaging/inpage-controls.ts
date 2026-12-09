import { DEFAULT_USER_SETTINGS } from '@/storage/settings-store';
import type { InPageAssistState } from '@/types/domain';
import type { InPageAssistPatch } from '@/types/messaging';
import type { UserSettings } from '@/types/storage';

interface InPageControlsSnapshot {
  settings: Readonly<UserSettings>;
  assist: InPageAssistState;
}

export interface InPageControls {
  getSnapshot: () => InPageControlsSnapshot;
  subscribe: (listener: () => void) => () => void;
  setSettings: (settings: Readonly<UserSettings>) => void;
  updateAssist: (patch: InPageAssistPatch) => InPageAssistState;
  resetAssist: () => void;
}

export function createInPageControls(): InPageControls {
  const listeners = new Set<() => void>();
  let overrides: InPageAssistPatch = {};

  function snapshotFor(settings: Readonly<UserSettings>): InPageControlsSnapshot {
    return {
      settings,
      assist: {
        rulerEnabled: settings.rulerDefaultEnabled,
        cleanTypographyEnabled: settings.cleanTypographyDefaultEnabled,
        pacerEnabled: false,
        pacerTargetWpm: null,
        hudCollapsed: settings.hudDefaultCollapsed,
        ...overrides,
      },
    };
  }

  let snapshot = snapshotFor(DEFAULT_USER_SETTINGS);
  function setSettings(settings: Readonly<UserSettings>): void {
    snapshot = snapshotFor(settings);
    for (const listener of listeners) listener();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setSettings,
    updateAssist(patch) {
      overrides = { ...overrides, ...patch };
      setSettings(snapshot.settings);
      return snapshot.assist;
    },
    resetAssist() {
      overrides = {};
      setSettings(snapshot.settings);
    },
  };
}
