import {
  HUD_POSITIONS,
  THEMES,
  type HudSettingsPatch,
  type SiteRule,
  type SiteRulePolicy,
  type UserSettings,
} from '@/types/storage';
import { isRecord } from '@/utils/is-record';

const SETTINGS_KEY = 'fr_user_settings';
const SITE_RULES_KEY = 'fr_site_rules';

export const DEFAULT_USER_SETTINGS: Readonly<UserSettings> = {
  schemaVersion: 1,
  theme: 'light',
  baselineWpm: 220,
  autoAdaptBaseline: true,
  dailyFocusGoalMinutes: 30,
  minArticleWords: 300,
  defaultTriggerMode: 'AUTO',
  showTopProgressBar: true,
  hudDefaultPosition: 'bottom-right',
  hudSitePositions: {},
  hudDefaultCollapsed: true,
  enablePostReadRatingPrompt: true,
  rulerDefaultEnabled: false,
  rulerHeightPx: 36,
  rulerDimOpacity: 0.08,
  cleanTypographyDefaultEnabled: false,
  cleanLineHeight: 1.8,
  cleanLetterSpacingEm: 0.025,
  pacerStepIncrementRatio: 0.08,
  pacerAutoScroll: true,
};

const SETTING_CHOICES: Partial<Record<keyof UserSettings, readonly unknown[]>> = {
  schemaVersion: [1],
  theme: THEMES,
  defaultTriggerMode: ['AUTO', 'MANUAL_ONLY'],
  hudDefaultPosition: HUD_POSITIONS,
};
const SETTING_RANGES: Partial<Record<keyof UserSettings, readonly [number, number]>> = {
  baselineWpm: [1, Infinity],
  dailyFocusGoalMinutes: [1, Infinity],
  minArticleWords: [1, Infinity],
  rulerHeightPx: [24, 96],
  rulerDimOpacity: [0, 0.35],
  cleanLineHeight: [1.5, 2.2],
  cleanLetterSpacingEm: [0, 0.08],
  pacerStepIncrementRatio: [-0.1, 0.3],
};

let fallbackWriteQueue = Promise.resolve();

async function writeLocal<T>(
  write: (local: typeof chrome.storage.local) => Promise<T>,
): Promise<T> {
  const local = globalThis.chrome?.storage?.local;
  if (!local) throw new Error('Local extension storage is unavailable');
  if (globalThis.navigator?.locks) {
    return navigator.locks.request('focus-reader:storage-local', () => write(local));
  }
  const pending = fallbackWriteQueue.then(() => write(local));
  fallbackWriteQueue = pending.then(
    () => undefined,
    () => undefined,
  );
  return pending;
}

function isSettingValue(key: keyof UserSettings, value: unknown): boolean {
  if (key === 'hudSitePositions') {
    return (
      isRecord(value) &&
      Object.values(value).every((position) => HUD_POSITIONS.some((entry) => entry === position))
    );
  }
  const choices = SETTING_CHOICES[key];
  if (choices) return choices.includes(value);
  if (typeof DEFAULT_USER_SETTINGS[key] === 'boolean') return typeof value === 'boolean';
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  const range = SETTING_RANGES[key];
  return !range || (value >= range[0] && value <= range[1]);
}

function readSettingsPatch(value: unknown): Partial<UserSettings> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([key, setting]) =>
        Object.hasOwn(DEFAULT_USER_SETTINGS, key) &&
        isSettingValue(key as keyof UserSettings, setting),
    ),
  );
}

function mergeDefaults(value: unknown): UserSettings {
  return { ...DEFAULT_USER_SETTINGS, ...readSettingsPatch(value) };
}

export async function getSettings(): Promise<UserSettings> {
  const settings = await globalThis.chrome?.storage?.local?.get(SETTINGS_KEY);
  return mergeDefaults(settings?.[SETTINGS_KEY]);
}

export function updateSettings(patch: Partial<UserSettings>): Promise<UserSettings> {
  return writeLocal(async (local) => {
    const settings = { ...(await getSettings()), ...readSettingsPatch(patch) };
    await local.set({ [SETTINGS_KEY]: settings });
    return settings;
  });
}

export function updateHudSettings(hostname: string, patch: HudSettingsPatch): Promise<void> {
  return writeLocal(async (local) => {
    const settings = await getSettings();
    if (patch.position !== undefined) {
      settings.hudSitePositions = { ...settings.hudSitePositions, [hostname]: patch.position };
    }
    settings.showTopProgressBar = patch.showTopProgressBar ?? settings.showTopProgressBar;
    await local.set({ [SETTINGS_KEY]: settings });
  });
}

export function adaptBaselineWpm(calculate: (previous: number) => number): Promise<void> {
  return writeLocal(async (local) => {
    const settings = await getSettings();
    if (!settings.autoAdaptBaseline) return;
    const baselineWpm = calculate(settings.baselineWpm);
    if (baselineWpm !== settings.baselineWpm)
      await local.set({ [SETTINGS_KEY]: { ...settings, baselineWpm } });
  });
}

export function subscribeSettings(cb: (settings: UserSettings) => void): () => void {
  const event = globalThis.chrome?.storage?.onChanged;
  const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
    const change = changes[SETTINGS_KEY];
    if (area === 'local' && change) cb(mergeDefaults(change.newValue));
  };
  event?.addListener(onChange);
  return () => event?.removeListener(onChange);
}

function isSiteRule(value: unknown): value is SiteRule {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0 &&
    typeof value.pattern === 'string' &&
    value.pattern.trim().length > 0 &&
    (value.policy === 'BLOCK' || value.policy === 'FORCE_ALLOW') &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    (value.note === undefined || typeof value.note === 'string')
  );
}

function readSiteRules(rules: unknown): SiteRule[] {
  return Array.isArray(rules) ? rules.filter(isSiteRule) : [];
}

export async function getSiteRules(): Promise<SiteRule[]> {
  const stored = await globalThis.chrome?.storage?.local?.get(SITE_RULES_KEY);
  return readSiteRules(stored?.[SITE_RULES_KEY]);
}

export function subscribeSiteRules(cb: (rules: SiteRule[]) => void): () => void {
  const event = globalThis.chrome?.storage?.onChanged;
  const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
    const change = changes[SITE_RULES_KEY];
    if (area === 'local' && change) cb(readSiteRules(change.newValue));
  };
  event?.addListener(onChange);
  return () => event?.removeListener(onChange);
}

export function isSiteHostRule(rule: SiteRule, hostname: string): boolean {
  const pattern = rule.pattern.trim().toLowerCase().replace(/\/$/, '').replace(/\.$/, '');
  return pattern === hostname.toLowerCase().replace(/\.$/, '');
}

export function setSiteHostPolicy(hostname: string, policy: SiteRulePolicy | null): Promise<void> {
  const pattern = hostname.toLowerCase().replace(/\.$/, '');
  return writeLocal(async (local) => {
    const rules = await getSiteRules();
    const existing = rules.find((rule) => isSiteHostRule(rule, pattern));
    const updated = rules.filter((rule) => !isSiteHostRule(rule, pattern));
    if (policy !== null) {
      updated.push({
        id: existing?.id ?? crypto.randomUUID(),
        createdAt: existing?.createdAt ?? Date.now(),
        ...(existing?.note !== undefined && { note: existing.note }),
        pattern,
        policy,
      });
    }
    await local.set({ [SITE_RULES_KEY]: updated });
  });
}

export function upsertSiteRule(rule: SiteRule): Promise<void> {
  if (!isSiteRule(rule)) return Promise.reject(new TypeError('Invalid site rule'));
  return writeLocal(async (local) => {
    const rules = await getSiteRules();
    const index = rules.findIndex(({ id }) => id === rule.id);
    if (index < 0) rules.push(rule);
    else rules[index] = rule;
    await local.set({ [SITE_RULES_KEY]: rules });
  });
}

export function removeSiteRule(id: string): Promise<void> {
  return writeLocal(async (local) => {
    const rules = await getSiteRules();
    await local.set({ [SITE_RULES_KEY]: rules.filter((rule) => rule.id !== id) });
  });
}
