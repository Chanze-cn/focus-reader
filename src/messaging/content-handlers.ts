import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import {
  detectAndExtractArticle,
  type ArticleDetectionResult,
} from '@/core/detector/article-detector';
import { resolveTriggerPolicy, type EffectiveTriggerPolicy } from '@/core/site-rules/rule-matcher';
import { SessionController } from '@/core/tracker/session-controller';
import {
  getSettings,
  getSiteRules,
  subscribeHistoryReset,
  subscribeSettings,
  subscribeSiteRules,
} from '@/storage/settings-store';
import type { InPageAssistState, TriggerMode } from '@/types/domain';
import type { ActiveTabStatus, InPageAssistPatch, MessageResult } from '@/types/messaging';
import { isRecord } from '@/utils/is-record';
import { createLogger } from '@/utils/logger';
import { normalizeArticleUrl } from '@/utils/url';
import { sendToBackground } from './bus';
import { createInPageControls, type InPageControls } from './inpage-controls';

const INITIAL_DETECTION_MS = 600;
const DETECTION_WINDOW_MS = 8_000;
const MUTATION_PROBE_MS = 500;
const LAZY_WAKEUP_DEBOUNCE_MS = 1_500;
const DYNAMIC_SYNC_DEBOUNCE_MS = 1_200;
const DYNAMIC_SYNC_MAX_WAIT_MS = 4_000;
const DYNAMIC_SYNC_MIN_STREAM_DELTA = 30;
const logger = createLogger('PageTracking');
const ASSIST_TOGGLES = ['rulerEnabled', 'cleanTypographyEnabled', 'pacerEnabled', 'hudCollapsed'];

function isFocusReaderMutation(records: readonly MutationRecord[]): boolean {
  return (
    records.length > 0 &&
    records.every((record) => {
      const target = record.target;
      if (target instanceof Element) {
        return target.localName === 'fr-reading-ui' || Boolean(target.closest('fr-reading-ui'));
      }
      return false;
    })
  );
}

type DetectionTrigger = 'scheduled' | 'manual' | 'site-rule';

interface ContentTrackingOptions {
  controls?: InPageControls;
  onControllerChange?: (controller: SessionController | null) => void;
}

function isAssistPatch(payload: Record<string, unknown>): payload is InPageAssistPatch {
  return Object.entries(payload).every(([key, value]) =>
    key === 'pacerTargetWpm'
      ? typeof value === 'number' && value >= 80 && value <= 800
      : ASSIST_TOGGLES.includes(key) && typeof value === 'boolean',
  );
}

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

export function registerContentTracking(
  ctx: ContentScriptContext,
  { controls = createInPageControls(), onControllerChange }: ContentTrackingOptions = {},
): () => SessionController | null {
  const pageKey = (): string => window.location.href.split('#', 1)[0] ?? '';
  let url = pageKey();
  let controller: SessionController | null = null;
  let settingsRevision = 0;
  let isArticle = false;
  let generation = 0;
  let pageRevision = 0;
  let pageHidden = false;
  let appliedPolicy: EffectiveTriggerPolicy | undefined;
  let activeMode: TriggerMode = 'AUTO';
  let detectionQueue = Promise.resolve();
  let probe: MutationObserver | undefined;
  let probeTimer: number | undefined;
  let probeTimeout: number | undefined;
  let syncObserver: MutationObserver | undefined;
  let syncDebounceTimer: number | undefined;
  let syncMaxWaitTimer: number | undefined;
  let lastSyncAt = 0;
  const unsubscribeSettings = subscribeSettings((settings) => {
    settingsRevision += 1;
    const previous = controls.getSnapshot().settings;
    controls.setSettings(settings);
    controller?.updateDisplayBaseline(settings.baselineWpm);
    if (
      previous.defaultTriggerMode !== settings.defaultTriggerMode ||
      previous.minArticleWords !== settings.minArticleWords
    ) {
      void requestDetection('scheduled');
    }
  });
  const unsubscribeSiteRules = subscribeSiteRules(() => void requestDetection('site-rule'));
  const unsubscribeHistoryReset = subscribeHistoryReset(closePage);

  function cancelDetection(): void {
    generation += 1;
    window.clearTimeout(probeTimer);
    window.clearTimeout(probeTimeout);
    probeTimer = undefined;
    probeTimeout = undefined;
    probe?.disconnect();
    probe = undefined;
  }

  function stopDynamicSync(): void {
    window.clearTimeout(syncDebounceTimer);
    window.clearTimeout(syncMaxWaitTimer);
    syncDebounceTimer = undefined;
    syncMaxWaitTimer = undefined;
    syncObserver?.disconnect();
    syncObserver = undefined;
  }

  function runDynamicSync(mode: TriggerMode, isStreamingFlush: boolean): void {
    window.clearTimeout(syncDebounceTimer);
    window.clearTimeout(syncMaxWaitTimer);
    syncDebounceTimer = undefined;
    syncMaxWaitTimer = undefined;
    if (
      !controller ||
      controller.getSnapshot().status !== 'ACTIVE' ||
      !ctx.isValid ||
      pageHidden ||
      url !== pageKey()
    ) {
      return;
    }
    lastSyncAt = Date.now();
    try {
      const { settings } = controls.getSnapshot();
      const next = detectAndExtractArticle(document, url, {
        baselineWpm: controller.baselineWpm,
        minArticleWords: settings.minArticleWords,
        forceManual: mode !== 'AUTO',
      });
      if (!next.isArticle) return;
      if (
        isStreamingFlush &&
        next.totalWords - controller.getSnapshot().totalWords < DYNAMIC_SYNC_MIN_STREAM_DELTA
      ) {
        return;
      }
      controller.syncArticle(next);
    } catch {
      logger.warn('Could not sync updated dynamic content');
    }
  }

  function startDynamicSync(mode: TriggerMode): void {
    stopDynamicSync();
    if (!document.body || !controller || controller.getSnapshot().status !== 'ACTIVE') return;
    lastSyncAt = Date.now();
    syncObserver = new MutationObserver((records) => {
      if (
        !controller ||
        controller.getSnapshot().status !== 'ACTIVE' ||
        isFocusReaderMutation(records)
      ) {
        return;
      }
      window.clearTimeout(syncDebounceTimer);
      syncDebounceTimer = window.setTimeout(() => {
        runDynamicSync(mode, false);
      }, DYNAMIC_SYNC_DEBOUNCE_MS);
      if (syncMaxWaitTimer === undefined) {
        const remaining = Math.max(0, DYNAMIC_SYNC_MAX_WAIT_MS - (Date.now() - lastSyncAt));
        syncMaxWaitTimer = window.setTimeout(() => {
          runDynamicSync(mode, true);
        }, remaining);
      }
    });
    syncObserver.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }

  function startLazyWakeup(
    mode: TriggerMode,
    attempt: number,
    current: () => boolean,
  ): void {
    probe?.disconnect();
    probe = undefined;
    window.clearTimeout(probeTimer);
    probeTimer = undefined;
    probeTimeout = undefined;
    if (!current() || attempt !== generation || !document.body) return;

    probe = new MutationObserver((records) => {
      if (isFocusReaderMutation(records)) return;
      window.clearTimeout(probeTimer);
      probeTimer = window.setTimeout(() => {
        probeTimer = undefined;
        if (!current() || attempt !== generation) return;
        try {
          startIfArticle(mode);
        } catch {
          cancelDetection();
          logger.warn('Could not inspect the updated article');
        }
      }, LAZY_WAKEUP_DEBOUNCE_MS);
    });
    probe.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  function startIfArticle(mode: TriggerMode): ArticleDetectionResult {
    const { settings } = controls.getSnapshot();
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
        rate: (payload) => sendToBackground({ type: 'SESSION_SUBMIT_RATING', payload }),
      },
    });
    activeMode = mode;
    cancelDetection();
    startDynamicSync(mode);
    onControllerChange?.(controller);
    return result;
  }

  function requestDetection(trigger: DetectionTrigger): Promise<void> {
    const revision = pageRevision;
    detectionQueue = detectionQueue.then(() => detect(trigger, revision));
    return detectionQueue;
  }

  async function detect(trigger: DetectionTrigger, page: number): Promise<void> {
    const current = (): boolean =>
      ctx.isValid && !pageHidden && page === pageRevision && url === pageKey();
    if (!current()) return;
    try {
      const revision = settingsRevision;
      const [config, rules] = await Promise.all([getSettings(), getSiteRules()]);
      if (!current()) return;
      if (revision === settingsRevision) controls.setSettings(config);
      const { settings } = controls.getSnapshot();
      const { policy } = resolveTriggerPolicy(url, rules, settings.defaultTriggerMode);
      if (trigger === 'site-rule' && policy === appliedPolicy) return;
      appliedPolicy = policy;
      if (policy === 'BLOCK') {
        resetPageSession();
        return;
      }

      const manual = trigger === 'manual';
      const state = controller?.getSnapshot().status;
      if (manual && state === 'PAUSED') controller?.resume();
      if (state === 'ACTIVE' || state === 'PAUSED') return;
      cancelDetection();
      if (!manual && policy === 'MANUAL_WAIT') return;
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
      const attempt = generation;
      probe = new MutationObserver(() => {
        if (probeTimer !== undefined) return;
        probeTimer = window.setTimeout(() => {
          probeTimer = undefined;
          if (!current() || attempt !== generation || performance.now() >= deadline) return;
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
      probeTimeout = window.setTimeout(() => {
        startLazyWakeup(mode, attempt, current);
      }, DETECTION_WINDOW_MS);
    } catch {
      if (!current()) return;
      cancelDetection();
      logger.warn('Could not start local reading tracking');
    }
  }

  function scheduleDetection(): void {
    probeTimer = window.setTimeout(() => {
      probeTimer = undefined;
      void requestDetection('scheduled');
    }, INITIAL_DETECTION_MS);
  }

  function resetPageSession(): void {
    cancelDetection();
    stopDynamicSync();
    if (controller) {
      controller.stop();
      controller = null;
      onControllerChange?.(null);
    }
    controls.resetAssist();
    isArticle = false;
  }

  function closePage(): void {
    pageRevision += 1;
    appliedPolicy = undefined;
    resetPageSession();
  }

  function status(): ActiveTabStatus {
    return {
      isArticle,
      snapshot: controller?.getSnapshot() ?? null,
      assist: controls.getSnapshot().assist,
    };
  }

  async function toggle(action: unknown): Promise<MessageResult<ActiveTabStatus>> {
    if (action === 'START') await requestDetection('manual');
    else if (action === 'RESCAN') {
      if (!controller || controller.getSnapshot().status === 'COMPLETED') {
        await requestDetection('manual');
      } else {
        const { settings } = controls.getSnapshot();
        const next = detectAndExtractArticle(document, url, {
          baselineWpm: controller.baselineWpm,
          minArticleWords: settings.minArticleWords,
          forceManual: true,
        });
        if (next.isArticle) controller.syncArticle(next);
      }
    } else if (action === 'PAUSE') {
      stopDynamicSync();
      controller?.pause();
    } else if (action === 'RESUME') {
      controller?.resume();
      startDynamicSync(activeMode);
    } else if (action === 'STOP') {
      pageRevision += 1;
      cancelDetection();
      stopDynamicSync();
      controller?.stop();
    } else {
      return { ok: false, error: '阅读控制操作无效' };
    }
    return { ok: true, data: status() };
  }

  const onMessage = (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    respond: (response: MessageResult<ActiveTabStatus | InPageAssistState>) => void,
  ): boolean => {
    if (sender.id !== chrome.runtime.id || !isRecord(message) || !isRecord(message.payload))
      return false;
    if (message.type === 'GET_ACTIVE_TAB_STATUS' && Object.keys(message.payload).length === 0) {
      controller?.touchPopupInspection();
      respond({ ok: true, data: status() });
    } else if (message.type === 'SITE_RULE_UPDATED' && Object.keys(message.payload).length === 0) {
      void requestDetection('site-rule').then(
        () => respond({ ok: true, data: status() }),
        () => respond({ ok: false, error: '站点规则应用失败' }),
      );
      return true;
    } else if (message.type === 'UPDATE_INPAGE_ASSIST') {
      respond(
        isAssistPatch(message.payload)
          ? { ok: true, data: controls.updateAssist(message.payload) }
          : { ok: false, error: '阅读辅助设置无效' },
      );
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
  ctx.addEventListener(
    window,
    'pagehide',
    () => {
      pageHidden = true;
      closePage();
    },
    options,
  );
  ctx.addEventListener(
    window,
    'pageshow',
    (event) => {
      if (event.persisted) {
        pageHidden = false;
        scheduleDetection();
      }
    },
    options,
  );
  chrome.runtime.onMessage.addListener(onMessage);
  ctx.onInvalidated(() => {
    unsubscribeSettings();
    unsubscribeSiteRules();
    unsubscribeHistoryReset();
    closePage();
    chrome.runtime.onMessage.removeListener(onMessage);
  });
  scheduleDetection();
  return () => controller;
}
