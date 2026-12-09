import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import {
  detectAndExtractArticle,
  type ArticleDetectionResult,
} from '@/core/detector/article-detector';
import { resolveTriggerPolicy } from '@/core/site-rules/rule-matcher';
import { SessionController } from '@/core/tracker/session-controller';
import { DEFAULT_USER_SETTINGS, getSettings, getSiteRules } from '@/storage/settings-store';
import type { TriggerMode } from '@/types/domain';
import type { ActiveTabStatus, MessageResult } from '@/types/messaging';
import type { UserSettings } from '@/types/storage';
import { isRecord } from '@/utils/is-record';
import { createLogger } from '@/utils/logger';
import { normalizeArticleUrl } from '@/utils/url';
import { sendToBackground } from './bus';

const INITIAL_DETECTION_MS = 600;
const DETECTION_WINDOW_MS = 8_000;
const MUTATION_PROBE_MS = 500;
const logger = createLogger('PageTracking');

function sessionId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

export function registerContentTracking(ctx: ContentScriptContext): () => SessionController | null {
  const pageKey = (): string => window.location.href.split('#', 1)[0] ?? '';
  let url = pageKey();
  let controller: SessionController | null = null;
  let settings: Readonly<UserSettings> = DEFAULT_USER_SETTINGS;
  let isArticle = false;
  let generation = 0;
  let probe: MutationObserver | undefined;
  let probeTimer: number | undefined;
  let probeTimeout: number | undefined;

  function cancelDetection(): void {
    generation += 1;
    window.clearTimeout(probeTimer);
    window.clearTimeout(probeTimeout);
    probeTimer = undefined;
    probeTimeout = undefined;
    probe?.disconnect();
    probe = undefined;
  }

  function startIfArticle(mode: TriggerMode): ArticleDetectionResult {
    const result = detectAndExtractArticle(document, url, {
      baselineWpm: settings.baselineWpm,
      minArticleWords: settings.minArticleWords,
      forceManual: mode !== 'AUTO',
    });
    isArticle = result.isArticle;
    if (!result.isArticle) return result;

    const safeUrl = new URL(url);
    safeUrl.username = safeUrl.password = '';
    controller = new SessionController({
      document,
      article: result,
      sessionId: sessionId(),
      url: normalizeArticleUrl(safeUrl.href),
      triggerMode: mode,
      baselineWpm: settings.baselineWpm,
      setInterval: (callback, delay) => ctx.setInterval(callback, delay),
      transport: {
        start: (payload) => sendToBackground({ type: 'SESSION_START', payload }),
        heartbeat: async (payload) =>
          (await sendToBackground({ type: 'SESSION_HEARTBEAT', payload })).ok,
        end: (payload) => sendToBackground({ type: 'SESSION_END', payload }),
        rate: async (sessionId, comprehensionScore) =>
          (
            await sendToBackground({
              type: 'SESSION_SUBMIT_RATING',
              payload: { sessionId, comprehensionScore },
            })
          ).ok,
      },
    });
    cancelDetection();
    return result;
  }

  async function detect(manual: boolean): Promise<void> {
    cancelDetection();
    const attempt = generation;
    const current = (): boolean => ctx.isValid && attempt === generation && url === pageKey();
    try {
      const [config, rules] = await Promise.all([getSettings(), getSiteRules()]);
      if (!current()) return;
      settings = config;
      const { policy } = resolveTriggerPolicy(url, rules, config.defaultTriggerMode);
      if (!manual && (policy === 'BLOCK' || policy === 'MANUAL_WAIT')) return;
      const mode = manual ? 'MANUAL' : policy === 'FORCE_ALLOW' ? 'WHITELIST' : 'AUTO';
      const result = startIfArticle(mode);
      if (
        result.isArticle ||
        manual ||
        result.rejectReason === 'EXCLUDED_URL' ||
        result.rejectReason === 'UNSUPPORTED_PROTOCOL' ||
        !document.body
      )
        return;

      const deadline = performance.now() + DETECTION_WINDOW_MS;
      probe = new MutationObserver(() => {
        if (probeTimer !== undefined) return;
        probeTimer = window.setTimeout(() => {
          probeTimer = undefined;
          if (!current() || performance.now() >= deadline) return;
          try {
            startIfArticle(mode);
          } catch {
            cancelDetection();
            logger.warn('Could not inspect the updated article');
          }
        }, MUTATION_PROBE_MS);
      });
      probe.observe(document.body, {
        childList: true,
        characterData: true,
        subtree: true,
        attributeFilter: ['class', 'style', 'hidden', 'aria-hidden'],
      });
      probeTimeout = window.setTimeout(cancelDetection, DETECTION_WINDOW_MS);
    } catch {
      if (!current()) return;
      cancelDetection();
      logger.warn('Could not start local reading tracking');
    }
  }

  function scheduleDetection(): void {
    probeTimer = window.setTimeout(() => {
      void detect(false);
    }, INITIAL_DETECTION_MS);
  }

  function closePage(): void {
    cancelDetection();
    controller?.stop();
    controller = null;
    isArticle = false;
  }

  function status(): ActiveTabStatus {
    return {
      isArticle,
      snapshot: controller?.getSnapshot() ?? null,
      assist: {
        rulerEnabled: settings.rulerDefaultEnabled,
        cleanTypographyEnabled: settings.cleanTypographyDefaultEnabled,
        pacerEnabled: false,
        pacerTargetWpm: null,
        hudCollapsed: settings.hudDefaultCollapsed,
      },
    };
  }

  async function toggle(action: unknown): Promise<MessageResult<ActiveTabStatus>> {
    if (action === 'START') {
      const state = controller?.getSnapshot().status;
      if (state === 'PAUSED') controller?.resume();
      else if (state !== 'ACTIVE') await detect(true);
    } else if (action === 'PAUSE') controller?.pause();
    else if (action === 'RESUME') controller?.resume();
    else if (action === 'STOP') {
      cancelDetection();
      controller?.stop();
    } else {
      return { ok: false, error: '阅读控制操作无效' };
    }
    return { ok: true, data: status() };
  }

  const onMessage = (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    respond: (response: MessageResult<ActiveTabStatus>) => void,
  ): boolean => {
    if (sender.id !== chrome.runtime.id || !isRecord(message) || !isRecord(message.payload))
      return false;
    if (message.type === 'GET_ACTIVE_TAB_STATUS' && Object.keys(message.payload).length === 0) {
      respond({ ok: true, data: status() });
    } else if (message.type === 'MANUAL_TOGGLE_TRACKING') {
      void toggle(message.payload.action).then(respond, () =>
        respond({ ok: false, error: '阅读控制操作失败' }),
      );
      return true;
    }
    return false;
  };

  function refreshLocation(): void {
    const next = pageKey();
    if (url === next || ctx.isInvalid) return;
    closePage();
    url = next;
    scheduleDetection();
  }

  const options = { passive: true };
  // WXT can dispatch on Navigation API's pre-commit navigate event.
  ctx.addEventListener(
    window,
    'wxt:locationchange',
    () => queueMicrotask(refreshLocation),
    options,
  );
  const navigation = (window as Window & { navigation?: EventTarget }).navigation;
  if (navigation) ctx.addEventListener(navigation, 'currententrychange', refreshLocation, options);
  ctx.addEventListener(window, 'pagehide', closePage, options);
  ctx.addEventListener(
    window,
    'pageshow',
    (event) => {
      if (event.persisted) scheduleDetection();
    },
    options,
  );
  chrome.runtime.onMessage.addListener(onMessage);
  ctx.onInvalidated(() => {
    closePage();
    chrome.runtime.onMessage.removeListener(onMessage);
  });
  scheduleDetection();
  return () => controller;
}
