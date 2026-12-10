import { useEffect, useRef, useState } from 'react';
import { sendToBackground, sendToTab } from '@/messaging/bus';
import {
  DEFAULT_USER_SETTINGS,
  getSettings,
  getSiteRules,
  setSiteHostPolicy,
  subscribeSettings,
  subscribeSiteRules,
} from '@/storage/settings-store';
import type {
  ActiveTabStatus,
  InPageAssistPatch,
  MessageResult,
  OpenDashboardPayload,
  TabRequest,
} from '@/types/messaging';
import type { SiteRule, SiteRulePolicy, TodaySummary, UserSettings } from '@/types/storage';
import { useExtensionTheme } from './use-extension-theme';

const REFRESH_INTERVAL_MS = 1_000;

interface WebTab {
  id: number;
  url: string;
  hostname: string;
}

type TabTarget = { kind: 'loading' | 'unsupported' | 'unavailable' } | { kind: 'web'; tab: WebTab };

export type PopupPage =
  | Exclude<TabTarget, { kind: 'web' }>
  | { kind: 'needs-reload' | 'disconnected'; tab: WebTab }
  | { kind: 'ready'; tab: WebTab; status: ActiveTabStatus };

type TrackingAction = TabRequest<'MANUAL_TOGGLE_TRACKING'>['payload']['action'];
type PopupTask = () => Promise<string | void>;
type TabTask = (tab: WebTab) => Promise<string | void>;

interface PopupController {
  page: PopupPage;
  summary: MessageResult<TodaySummary> | null;
  settings: Readonly<UserSettings>;
  rules: SiteRule[] | null;
  preferencesError: string;
  pending: boolean;
  error: string;
  openDashboard: (payload?: OpenDashboardPayload) => Promise<void>;
  toggleTracking: (action: TrackingAction) => Promise<void>;
  updateAssist: (patch: InPageAssistPatch) => Promise<void>;
  changePolicy: (policy: SiteRulePolicy | null) => Promise<void>;
  reloadTab: () => Promise<void>;
}

async function queryTabTarget(): Promise<TabTarget> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) return { kind: 'unavailable' };
    if (tab.pendingUrl && tab.pendingUrl !== tab.url) return { kind: 'loading' };
    if (!tab.url || !URL.canParse(tab.url)) return { kind: 'unsupported' };
    const url = new URL(tab.url);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return { kind: 'unsupported' };
    url.hash = '';
    return { kind: 'web', tab: { id: tab.id, url: url.href, hostname: url.hostname } };
  } catch {
    return { kind: 'unavailable' };
  }
}

async function readPopupPage(): Promise<PopupPage> {
  const target = await queryTabTarget();
  if (target.kind !== 'web') return target;
  const { tab } = target;
  const result = await sendToTab(tab.id, { type: 'GET_ACTIVE_TAB_STATUS', payload: {} });
  if (result.ok) return { kind: 'ready', tab, status: result.data };
  return {
    kind: result.error.includes('Receiving end does not exist') ? 'needs-reload' : 'disconnected',
    tab,
  };
}

export function usePopupController(): PopupController {
  const [page, setPage] = useState<PopupPage>({ kind: 'loading' });
  const [summary, setSummary] = useState<MessageResult<TodaySummary> | null>(null);
  const [settings, setSettings] = useState<Readonly<UserSettings>>(DEFAULT_USER_SETTINGS);
  const [rules, setRules] = useState<SiteRule[] | null>(null);
  const [preferencesError, setPreferencesError] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const actionRunning = useRef(false);
  const revision = useRef(0);
  useExtensionTheme(settings.theme);

  useEffect(() => {
    let active = true;
    let polling = false;
    let settingsChanged = false;
    let rulesChanged = false;

    const unsubscribeSettings = subscribeSettings((next) => {
      settingsChanged = true;
      setSettings(next);
    });
    const unsubscribeRules = subscribeSiteRules((next) => {
      rulesChanged = true;
      setRules(next);
    });
    void getSettings().then(
      (next) => {
        if (active && !settingsChanged) setSettings(next);
      },
      () => {
        if (active && !settingsChanged) setPreferencesError('暂时无法读取阅读设置。');
      },
    );
    void getSiteRules().then(
      (next) => {
        if (active && !rulesChanged) setRules(next);
      },
      () => {
        if (active && !rulesChanged) setPreferencesError('暂时无法读取站点规则。');
      },
    );

    async function poll(): Promise<void> {
      if (polling || actionRunning.current) return;
      polling = true;
      const request = revision.current;
      await Promise.all([
        readPopupPage().then((next) => {
          if (active && request === revision.current) setPage(next);
        }),
        sendToBackground({ type: 'GET_TODAY_SUMMARY', payload: {} }).then((next) => {
          if (active) setSummary(next);
        }),
      ]);
      polling = false;
    }

    void poll();
    const timer = window.setInterval(() => void poll(), REFRESH_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
      unsubscribeSettings();
      unsubscribeRules();
    };
  }, []);

  async function perform(task: PopupTask, fallback: string): Promise<void> {
    if (actionRunning.current) return;
    actionRunning.current = true;
    revision.current += 1;
    setPending(true);
    setError('');
    try {
      const feedback = await task();
      if (feedback) setError(feedback);
    } catch {
      setError(fallback);
    } finally {
      actionRunning.current = false;
      setPending(false);
    }
  }

  function onCurrentTab(task: TabTask, fallback: string): Promise<void> {
    return perform(async () => {
      if (!('tab' in page)) return;
      const target = await queryTabTarget();
      try {
        if (
          target.kind !== 'web' ||
          target.tab.id !== page.tab.id ||
          target.tab.url !== page.tab.url
        )
          return '当前页面已切换，请重试。';
        return await task(target.tab);
      } finally {
        setPage(await readPopupPage());
      }
    }, fallback);
  }

  return {
    page,
    summary,
    settings,
    rules,
    preferencesError,
    pending,
    error,
    openDashboard(payload = {}) {
      return perform(async () => {
        const result = await sendToBackground({ type: 'OPEN_DASHBOARD', payload });
        if (!result.ok) return '暂时无法打开数据看板，请重试。';
      }, '暂时无法打开数据看板，请重试。');
    },
    toggleTracking(action) {
      return onCurrentTab(async ({ id }) => {
        const result = await sendToTab(id, { type: 'MANUAL_TOGGLE_TRACKING', payload: { action } });
        if (!result.ok) return '暂时无法控制阅读监控，请重试。';
        if (action === 'START' && !result.data.snapshot) return '暂未识别到足够的可读正文。';
        if (action === 'RESCAN' && !result.data.snapshot) return '暂未识别到可更新的正文内容。';
      }, '暂时无法控制阅读监控，请重试。');
    },
    updateAssist(patch) {
      return onCurrentTab(async ({ id }) => {
        const result = await sendToTab(id, { type: 'UPDATE_INPAGE_ASSIST', payload: patch });
        if (!result.ok) return '暂时无法切换阅读辅助，请重试。';
      }, '暂时无法切换阅读辅助，请重试。');
    },
    changePolicy(policy) {
      return onCurrentTab(async ({ id, hostname }) => {
        await setSiteHostPolicy(hostname, policy);
        // Storage also notifies the other open pages and covers an interrupted Popup request.
        await sendToTab(id, { type: 'SITE_RULE_UPDATED', payload: {} });
      }, '暂时无法保存站点规则，请重试。');
    },
    reloadTab() {
      return onCurrentTab(({ id }) => chrome.tabs.reload(id), '暂时无法刷新当前页，请重试。');
    },
  };
}
