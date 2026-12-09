import { getTodaySummary } from '@/storage/repositories/stats-repo';
import { isRulerHeightPx, updateHudSettings } from '@/storage/settings-store';
import type {
  BgMessageType,
  BgResponse,
  MessageResult,
  OpenDashboardPayload,
} from '@/types/messaging';
import { HUD_POSITIONS } from '@/types/storage';
import { isRecord } from '@/utils/is-record';
import { createLogger } from '@/utils/logger';
import { sendToTab } from './bus';
import { reconcileClosedTabSessions, trackTabMessage } from './tracking-lifecycle';

type BackgroundResponse = MessageResult<BgResponse<BgMessageType>>;

const logger = createLogger('Messaging');
let dashboardQueue = Promise.resolve();

function openDashboard(payload: OpenDashboardPayload): Promise<BgResponse<'OPEN_DASHBOARD'>> {
  const pending = dashboardQueue.then(async () => {
    const baseUrl = chrome.runtime.getURL('dashboard.html');
    const target = new URL(baseUrl);
    if (payload.route) {
      target.searchParams.set(payload.route === 'settings' ? 'tab' : 'route', payload.route);
    }
    if (payload.sessionId) target.searchParams.set('sessionId', payload.sessionId);

    const tabs = await chrome.tabs.query({});
    const existing = tabs.find((tab) => {
      const url = tab.pendingUrl || tab.url;
      return tab.id !== undefined && url?.split(/[?#]/, 1)[0] === baseUrl;
    });
    if (existing?.id === undefined) {
      const tab = await chrome.tabs.create({ url: target.href, active: true });
      if (tab.id === undefined) throw new Error('浏览器未返回看板标签页编号');
      return { tabId: tab.id };
    }

    const shouldNavigate =
      target.search !== '' && (existing.pendingUrl || existing.url) !== target.href;
    await chrome.tabs.update(existing.id, {
      active: true,
      ...(shouldNavigate && { url: target.href }),
    });
    await chrome.windows.update(existing.windowId, { focused: true });
    return { tabId: existing.id };
  });

  dashboardQueue = pending.then(
    () => undefined,
    () => undefined,
  );
  return pending;
}

async function handleMessage(
  message: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<BackgroundResponse> {
  if (!isRecord(message) || !isRecord(message.payload)) {
    return { ok: false, error: '消息格式无效' };
  }

  const { type, payload } = message;
  try {
    switch (type) {
      case 'PING':
        if (Object.keys(payload).length === 0) return { ok: true, data: { pong: true } };
        break;
      case 'OPEN_DASHBOARD': {
        const { route, sessionId } = payload;
        if (
          (route === undefined || typeof route === 'string') &&
          (sessionId === undefined || typeof sessionId === 'string')
        ) {
          return { ok: true, data: await openDashboard({ route, sessionId }) };
        }
        break;
      }
      case 'RECONCILE_STALE_SESSIONS':
        if (Object.keys(payload).length !== 0) break;
        await reconcileClosedTabSessions();
        return { ok: true, data: null };
      case 'GET_TODAY_SUMMARY':
        if (Object.keys(payload).length === 0) return { ok: true, data: await getTodaySummary() };
        break;
      case 'GET_ACTIVE_TAB_STATUS': {
        if (Object.keys(payload).length !== 0) break;
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        return tab?.id === undefined
          ? { ok: false, error: '当前没有可查询的标签页' }
          : await sendToTab(tab.id, { type, payload: {} });
      }
      case 'UPDATE_HUD_SETTINGS': {
        const position = HUD_POSITIONS.find((option) => option === payload.position);
        const { showTopProgressBar, rulerHeightPx } = payload;
        if (payload.position !== undefined && !position) break;
        if (showTopProgressBar !== undefined && typeof showTopProgressBar !== 'boolean') break;
        if (rulerHeightPx !== undefined && !isRulerHeightPx(rulerHeightPx)) break;
        if (
          position === undefined &&
          showTopProgressBar === undefined &&
          rulerHeightPx === undefined
        )
          break;
        if (!sender.url || !URL.canParse(sender.url)) break;
        const site = new URL(sender.url);
        if (site.protocol !== 'http:' && site.protocol !== 'https:') break;
        await updateHudSettings(site.hostname, { position, showTopProgressBar, rulerHeightPx });
        return { ok: true, data: null };
      }
      case 'SESSION_START':
      case 'SESSION_HEARTBEAT':
      case 'SESSION_SUBMIT_RATING':
      case 'SESSION_END':
        return await trackTabMessage(type, payload, sender);
      default:
        return { ok: false, error: '不支持的后台消息' };
    }
    return { ok: false, error: '消息负载无效' };
  } catch {
    logger.warn('Background route failed', type);
    return { ok: false, error: '后台请求失败，请重试' };
  }
}

export function registerBackgroundHandlers(): () => void {
  const onMessage = (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: BackgroundResponse) => void,
  ): true | false => {
    if (sender.id !== chrome.runtime.id) return false;
    void handleMessage(message, sender).then(sendResponse);
    return true;
  };
  chrome.runtime.onMessage.addListener(onMessage);
  return () => chrome.runtime.onMessage.removeListener(onMessage);
}
