import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_USER_SETTINGS,
  getSettings,
  getSiteRules,
  removeSiteRule,
  setSiteHostPolicy,
  subscribeSettings,
  subscribeSiteRules,
  updateHudSettings,
  updateSettings,
  upsertSiteRule,
} from '@/storage/settings-store';
import type { SiteRule } from '@/types/storage';

const SETTINGS_KEY = 'fr_user_settings';
const SITE_RULES_KEY = 'fr_site_rules';

describe('settings store', () => {
  it('should merge known persisted settings with defaults and ignore invalid values', async () => {
    const defaults = await getSettings();
    expect(defaults).toEqual(DEFAULT_USER_SETTINGS);
    expect(defaults).not.toBe(DEFAULT_USER_SETTINGS);
    await chrome.storage.local.set({
      [SETTINGS_KEY]: {
        theme: 'warm-paper',
        baselineWpm: 250,
        rulerHeightPx: 200,
        removedKey: true,
      },
    });
    await expect(getSettings()).resolves.toEqual({
      ...DEFAULT_USER_SETTINGS,
      theme: 'warm-paper',
      baselineWpm: 250,
    });
  });

  it('should serialize updates and notify subscribed views until they unsubscribe', async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSettings(listener);
    await Promise.all([
      updateSettings({ baselineWpm: 275 }),
      updateSettings({ theme: 'dark', autoAdaptBaseline: false, rulerDimOpacity: 0 }),
    ]);
    const expected = {
      ...DEFAULT_USER_SETTINGS,
      baselineWpm: 275,
      theme: 'dark',
      autoAdaptBaseline: false,
      rulerDimOpacity: 0,
    };
    await expect(getSettings()).resolves.toEqual(expected);
    await expect(chrome.storage.local.get(SETTINGS_KEY)).resolves.toEqual({
      [SETTINGS_KEY]: expected,
    });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenLastCalledWith(expected);

    await chrome.storage.local.remove(SETTINGS_KEY);
    expect(listener).toHaveBeenLastCalledWith(DEFAULT_USER_SETTINGS);
    unsubscribe();
    await updateSettings({ theme: 'system' });
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('should preserve settings when a write fails and allow a subsequent write', async () => {
    vi.mocked(chrome.storage.local.set).mockRejectedValueOnce(new Error('Write failed'));
    await expect(updateSettings({ theme: 'dark' })).rejects.toThrow('Write failed');
    await expect(getSettings()).resolves.toEqual(DEFAULT_USER_SETTINGS);
    await expect(updateSettings({ theme: 'warm-paper' })).resolves.toMatchObject({
      theme: 'warm-paper',
    });
  });

  it('should persist independent site positions alongside other settings updates', async () => {
    await Promise.all([
      updateHudSettings('first.example', { position: 'bottom-left' }),
      updateSettings({ theme: 'dark' }),
      updateHudSettings('second.example', { position: 'top-right', showTopProgressBar: false }),
    ]);
    await expect(getSettings()).resolves.toMatchObject({
      theme: 'dark',
      showTopProgressBar: false,
      hudDefaultPosition: 'bottom-right',
      hudSitePositions: { 'first.example': 'bottom-left', 'second.example': 'top-right' },
    });
  });

  it('should provide default reads when the extension APIs are absent', async () => {
    vi.stubGlobal('chrome', undefined);
    await expect(getSettings()).resolves.toEqual(DEFAULT_USER_SETTINGS);
    await expect(getSiteRules()).resolves.toEqual([]);
    await expect(updateSettings({ theme: 'dark' })).rejects.toThrow('storage is unavailable');
  });
});

describe('site rules store', () => {
  it('should preserve concurrent inserts and replace or remove rules by ID', async () => {
    const first: SiteRule = {
      id: 'docs',
      pattern: 'docs.example.com',
      policy: 'BLOCK',
      createdAt: 1,
    };
    const second: SiteRule = {
      id: 'reader',
      pattern: 'example.com/reader/*',
      policy: 'FORCE_ALLOW',
      createdAt: 2,
    };
    const enabled: SiteRule = { ...first, policy: 'FORCE_ALLOW' };
    await Promise.all([upsertSiteRule(first), upsertSiteRule(second)]);
    await upsertSiteRule(enabled);
    await expect(getSiteRules()).resolves.toEqual([enabled, second]);
    await removeSiteRule(first.id);
    await expect(getSiteRules()).resolves.toEqual([second]);
  });

  it('should skip corrupt rows while keeping valid local rules', async () => {
    const rule: SiteRule = {
      id: 'docs',
      pattern: 'docs.example.com',
      policy: 'BLOCK',
      createdAt: 1,
    };
    await chrome.storage.local.set({
      [SITE_RULES_KEY]: [null, { ...rule, policy: 'UNKNOWN' }, rule],
    });
    await expect(getSiteRules()).resolves.toEqual([rule]);
    await expect(upsertSiteRule({ ...rule, pattern: ' ' })).rejects.toThrow('Invalid site rule');
  });

  it('should update equivalent host rules together and preserve inherited and path rules', async () => {
    const hostRule: SiteRule = {
      id: 'original',
      pattern: 'Docs.Example.COM./',
      policy: 'BLOCK',
      createdAt: 1,
      note: '旧规则',
    };
    const pathRule: SiteRule = { ...hostRule, id: 'guide', pattern: 'docs.example.com/guide' };
    const parentRule: SiteRule = { ...hostRule, id: 'parent', pattern: 'example.com' };
    await Promise.all([
      upsertSiteRule(hostRule),
      upsertSiteRule({ ...hostRule, id: 'duplicate', pattern: 'docs.example.com' }),
      upsertSiteRule(pathRule),
      upsertSiteRule(parentRule),
    ]);

    const notify = vi.fn();
    const unsubscribe = subscribeSiteRules(notify);
    await Promise.all([
      setSiteHostPolicy('docs.example.com', 'FORCE_ALLOW'),
      setSiteHostPolicy('other.example.com', 'BLOCK'),
    ]);
    const updated = await getSiteRules();
    expect(updated).toEqual([
      pathRule,
      parentRule,
      { ...hostRule, pattern: 'docs.example.com', policy: 'FORCE_ALLOW' },
      expect.objectContaining({ pattern: 'other.example.com', policy: 'BLOCK' }),
    ]);
    expect(notify).toHaveBeenLastCalledWith(updated);
    unsubscribe();
    await setSiteHostPolicy('docs.example.com.', null);
    await expect(getSiteRules()).resolves.toEqual([pathRule, parentRule, updated[3]]);
    expect(notify).toHaveBeenCalledTimes(2);
  });
});
